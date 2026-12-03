// web fetch: route planning, the route runner, cache and output.
import { createHash } from "node:crypto";
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createActor } from "xstate";
import { fetchMachine } from "./fetch-machine.ts";
import { judge, MIN_PAGE_CHARS } from "./judge.ts";
import {
  type Config,
  fetchBird,
  fetchBrowser,
  fetchExa,
  fetchFirecrawl,
  fetchPlainHtml,
  fetchPlainText,
  fetchTinyfish,
  makeRedactor,
} from "./providers.ts";
import type { Deps, FinalStatus, Judged, RouteAnswer, RouteName, TriedEntry } from "./types.ts";

const TEXT_EXT = /\.(md|txt|json|xml|csv|yaml|yml)$/i;

export function isTextLike(url: URL): boolean {
  return url.hostname === "raw.githubusercontent.com" || TEXT_EXT.test(url.pathname);
}

export function isPdf(url: URL): boolean {
  return /\.pdf$/i.test(url.pathname);
}

export function isXStatus(url: URL): boolean {
  const host = url.hostname.replace(/^(www\.|mobile\.)/, "");
  if (host !== "x.com" && host !== "twitter.com") return false;
  return /^\/[^/]+\/status(es)?\/\d+/.test(url.pathname);
}

/**
 * First path segments of x.com pages that are not profiles: the list in bird's src/lib/normalize-handle.ts,
 * plus the site pages the review of 2026-12-03 found that bird does not list.
 */
const X_RESERVED = new Set([
  "home", "explore", "search", "notifications", "messages", "settings", "i", "compose",
  "tos", "privacy", "login", "logout", "signup", "about", "jobs", "download", "bookmarks", "lists", "communities", "premium", "hashtag", "intent",
]);

function isXHost(url: URL): boolean {
  const host = url.hostname.replace(/^(www\.|mobile\.)/, "");
  return host === "x.com" || host === "twitter.com";
}

/** The handle of an x.com or twitter.com profile link (one path segment that is a handle, any query), or null. */
export function xProfileHandle(url: URL): string | null {
  if (!isXHost(url)) return null;
  const m = /^\/([A-Za-z0-9_]{1,15})\/?$/.exec(url.pathname);
  if (!m || X_RESERVED.has(m[1]!.toLowerCase())) return null;
  return m[1]!;
}

/**
 * Configured routes for one URL in route order (spec steps 2-9; PDF per "Out of scope").
 * With --wait (wait not null) only routes that can wait may answer: firecrawl, firecrawl-stealth, browser.
 */
export function planRoutes(url: URL, cfg: Config, wait: number | null): RouteName[] {
  if (wait !== null) {
    const r: RouteName[] = [];
    if (cfg.firecrawl) r.push("firecrawl", "firecrawl-stealth");
    if (cfg.browser) r.push("browser");
    return r;
  }
  if (isPdf(url)) {
    const r: RouteName[] = [];
    if (cfg.firecrawl) r.push("firecrawl");
    if (cfg.tinyfish) r.push("tinyfish");
    return r;
  }
  const r: RouteName[] = [];
  if (cfg.bird && (isXStatus(url) || xProfileHandle(url) !== null)) r.push("bird");
  if (isTextLike(url)) r.push("plain");
  if (cfg.tinyfish) r.push("tinyfish");
  if (cfg.exa) r.push("exa");
  if (cfg.firecrawl) r.push("firecrawl", "firecrawl-stealth");
  if (cfg.browser) r.push("browser");
  r.push("plain-html");
  return r;
}

function runRoute(deps: Deps, route: RouteName, url: string, wait: number | null): Promise<RouteAnswer> {
  switch (route) {
    case "bird": return fetchBird(deps, url, xProfileHandle(new URL(url)));
    case "plain": return fetchPlainText(deps, url);
    case "tinyfish": return fetchTinyfish(deps, url);
    case "exa": return fetchExa(deps, url);
    case "firecrawl": return fetchFirecrawl(deps, url, false, wait);
    case "firecrawl-stealth": return fetchFirecrawl(deps, url, true, wait);
    case "browser": return fetchBrowser(deps, url, wait);
    case "plain-html": return fetchPlainHtml(deps, url);
  }
}

/** bird answers a single post, and step 3 a text file: both may be short. */
function minCharsFor(route: RouteName): number {
  return route === "plain" || route === "bird" ? 1 : MIN_PAGE_CHARS;
}

/**
 * The judge, plus one rule for plain-html on x.com and twitter.com: X serves plain HTTP only a script
 * shell (a profile page came back as a few hundred characters of "JavaScript is not available" and was
 * judged ok), so an answer that would be ok there is blocked with detail x-shell. Other routes render
 * the page (or are bird) and keep the plain judge.
 */
export function judgeRoute(answer: RouteAnswer, route: RouteName, url: string): Judged {
  const j = judge(answer, minCharsFor(route));
  if (route === "plain-html" && j.outcome === "ok" && isXHost(new URL(url))) return { outcome: "blocked", detail: "x-shell", timedOut: false };
  return j;
}

export interface Page {
  text: string;
  title: string;
}

export interface RouteRun {
  status: FinalStatus;
  via: RouteName | null;
  tried: TriedEntry[];
  page: Page | null;
}

/** Any throw inside a route is that route's failure, never the command's. */
async function safeRunRoute(deps: Deps, route: RouteName, url: string, wait: number | null): Promise<RouteAnswer> {
  try {
    return await runRoute(deps, route, url, wait);
  } catch {
    return { kind: "error", detail: "route-exception" };
  }
}

/** The route's answer, or "deadline" when the URL's time limit comes first. */
function beforeDeadline(p: Promise<RouteAnswer>, ms: number): Promise<RouteAnswer | "deadline"> {
  if (ms <= 0) return Promise.resolve("deadline");
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("deadline"), ms);
    p.then((a) => {
      clearTimeout(timer);
      resolve(a);
    });
  });
}

/** The route runner: sends outcomes to the machine and runs what it says. */
export async function runRoutes(deps: Deps, url: string, routes: RouteName[], wait: number | null = null): Promise<RouteRun> {
  const actor = createActor(fetchMachine, { input: { routes } });
  actor.start();
  const deadline = deps.now() + deps.urlTimeoutMs;
  const cut = new AbortController();
  const routeDeps: Deps = { ...deps, signal: cut.signal };
  let page: Page | null = null;
  for (;;) {
    const snap = actor.getSnapshot();
    if (snap.status === "done") break;
    if (snap.status === "error") throw snap.error;
    const route = snap.context.current;
    if (route === null) throw new Error(`runRoutes: machine in state ${String(snap.value)} without a route`);
    const answer = await beforeDeadline(safeRunRoute(routeDeps, route, url, wait), deadline - deps.now());
    if (answer === "deadline") {
      cut.abort();
      actor.send({ type: "DEADLINE" });
      continue;
    }
    const j = judgeRoute(answer, route, url);
    if (j.outcome === "ok" && answer.kind === "page") page = { text: answer.text, title: answer.title };
    actor.send({ type: "OUTCOME", outcome: j.outcome, detail: j.detail, timedOut: j.timedOut });
  }
  const out = actor.getSnapshot().output!;
  actor.stop();
  // tried= lists the routes before the one that answered (spec: "via=tinyfish tried=plain:403").
  const tried = out.tried.filter((t) => t.outcome !== "ok");
  return { status: out.status, via: out.via, tried, page: out.status === "ok" ? page : null };
}

// ---------- cache ----------

export function cacheDir(env: Record<string, string | undefined>): string {
  if (env.WEB_CACHE_DIR) return env.WEB_CACHE_DIR;
  if (env.TMPDIR) return join(env.TMPDIR, "web-cache");
  return "/tmp/web-cache";
}

export function cachePath(env: Record<string, string | undefined>, url: string): string {
  return join(cacheDir(env), `${createHash("sha1").update(url).digest("hex")}.md`);
}

export const CACHE_TTL_MS = 60 * 60 * 1000;

interface CacheHit {
  via: string;
  /** The --wait the page was read with, or null. */
  wait: number | null;
  title: string;
  text: string;
}

/** The header line of a cache file: what fetchOne wrote when it saved the page. */
export interface CacheHeader {
  url: string;
  via: string;
  title: string;
  /** The --wait the page was read with, or null. */
  wait: number | null;
}

/** The one parser of the cache-file header line (fetch's cache and check's saved copies both use it). */
export function parseCacheHeader(line: string): CacheHeader | null {
  if (!line.startsWith("# web fetch ")) return null;
  const url = /\burl=(\S+)/.exec(line)?.[1];
  const via = /\bvia=(\S+)/.exec(line)?.[1];
  if (!url || !via) return null;
  const w = /\bwait=(\d+)\b/.exec(line)?.[1];
  return { url, via, title: /\btitle="([^"]*)"/.exec(line)?.[1] ?? "", wait: w === undefined ? null : Number(w) };
}

/** A cache file split into its header and the page text, or null when it is not one. */
export function parseCacheFile(raw: string): { header: CacheHeader; text: string } | null {
  const nl = raw.indexOf("\n");
  const header = parseCacheHeader(nl === -1 ? raw : raw.slice(0, nl));
  return header === null ? null : { header, text: nl === -1 ? "" : raw.slice(nl + 1) };
}

function readCache(deps: Deps, file: string): CacheHit | null {
  let raw: string;
  try {
    const st = statSync(file);
    if (deps.now() - st.mtimeMs >= CACHE_TTL_MS) return null;
    raw = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const c = parseCacheFile(raw);
  if (c === null) return null;
  return { via: c.header.via.replace(/^cache\((.*)\)$/, "$1"), wait: c.header.wait, title: c.header.title, text: c.text };
}

function readPage(file: string): string | null {
  try {
    return parseCacheFile(readFileSync(file, "utf8"))?.text ?? null;
  } catch {
    return null;
  }
}

/** The first line of a file, read from its first 8 KB. */
function firstLine(file: string): string {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(8192);
    const n = readSync(fd, buf, 0, buf.length, 0);
    const s = buf.subarray(0, n).toString("utf8");
    const nl = s.indexOf("\n");
    return nl === -1 ? s : s.slice(0, nl);
  } finally {
    closeSync(fd);
  }
}

/**
 * Saved copies of pages, whatever their age (spec "check", rule g): for a URL, the cache file of the URL
 * as written, else of the URL without its #fragment, else the newest cache file whose header names the
 * URL without fragment. Gives the page text, or null. The header index is read once per lookup function.
 */
export function makeSavedCopy(env: Record<string, string | undefined>): (url: string) => string | null {
  let index: Map<string, { file: string; mtime: number }> | null = null;
  const noFrag = (u: string) => u.replace(/#.*$/, "");
  const fromIndex = (u: string): string | null => {
    if (index === null) {
      index = new Map();
      let names: string[] = [];
      try {
        names = readdirSync(cacheDir(env)).filter((n) => n.endsWith(".md"));
      } catch {
        names = [];
      }
      for (const n of names) {
        const file = join(cacheDir(env), n);
        try {
          const h = parseCacheHeader(firstLine(file));
          if (h === null) continue;
          const mtime = statSync(file).mtimeMs;
          const k = noFrag(h.url);
          const had = index.get(k);
          if (!had || had.mtime < mtime) index.set(k, { file, mtime });
        } catch {
          // a file that went away or cannot be read is no saved copy
        }
      }
    }
    return index.get(u)?.file ?? null;
  };
  return (url) => {
    for (const u of [url, noFrag(url)]) {
      const t = readPage(cachePath(env, u));
      if (t !== null) return t;
    }
    const file = fromIndex(noFrag(url));
    return file === null ? null : readPage(file);
  };
}

export function savedCopy(env: Record<string, string | undefined>, url: string): string | null {
  return makeSavedCopy(env)(url);
}

// ---------- one URL ----------

export interface FetchOptions {
  maxChars: number;
  full: boolean;
  /** --grep: the pattern as given, and as a regular expression (null when it is not a valid one). */
  grep: { text: string; re: RegExp | null } | null;
  noCache: boolean;
  /** --wait MS, or null. */
  wait: number | null;
}

export interface FetchResult {
  url: string;
  status: FinalStatus;
  via: string | null;
  tried: TriedEntry[];
  chars: number;
  total: number;
  truncated: boolean;
  title: string;
  file: string | null;
  /** The wait the page was read with (or, for a non-ok URL, the wait asked for). */
  wait: number | null;
  matches: number | null;
  text: string;
  reason: string | null;
}

function cleanTitle(t: string): string {
  return t.replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 200);
}

export function triedText(tried: TriedEntry[]): string {
  return tried.length === 0 ? "-" : tried.map((t) => `${t.route}:${t.outcome === "ok" ? "ok" : t.detail}`).join(",");
}

/**
 * Context on each side of a match that crosses line breaks, in characters. It stands in for the
 * 2 lines of context of a line match: in 194 cached pages (2026-12-03) the median non-empty line
 * is 51 characters (median over pages), so 2 lines are about 100 characters; the hard-wrapped SEC
 * S-1/A, the case this is for, has a median non-empty line of 104. Blank lines vanish when
 * whitespace is collapsed, so they are not counted.
 */
export const WRAPPED_CONTEXT = 100;

export const PLAIN_NOTE = "[no regular-expression match; the pattern was read as plain text]";

export const WRAPPED_NOTE = "[no line matched; these matches cross line breaks (whitespace joined to one space)]";

/**
 * Non-empty lines joined across a line break, for the cross-line pass. The pass is for a phrase cut by
 * a hard wrap, with blank lines between the two halves (the SEC S-1/A writes "will be" / blank /
 * "between $70.00"), so blank lines are skipped and a window holds WRAPPED_WINDOW non-empty lines: a
 * match starts in the first and may run into the next two. With the median non-empty line at 51
 * characters over 194 cached pages (104 in the SEC filing), that leaves room for about 100 characters
 * (200 in the filing) past the starting line, more than a grep phrase needs. The window bounds what one
 * regular-expression run can backtrack over, so the pass costs about the page length times the cost
 * of one window, where running on the whole page joined into one line cost minutes for "a.*b.*c".
 */
export const WRAPPED_WINDOW = 3;

/** The cross-line pass: re over each window of WRAPPED_WINDOW adjacent non-empty lines, whitespace runs made one space. */
export function grepWrapped(text: string, re: RegExp): { out: string; matches: number } {
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l !== "");
  const flat = lines.join(" ");
  const off: number[] = [];
  let at = 0;
  for (const l of lines) {
    off.push(at);
    at += l.length + 1;
  }
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const spans: Array<[number, number]> = [];
  let matches = 0;
  let lastEnd = 0; // in flat: matches do not overlap, as with one run over the joined page
  for (let i = 0; i < lines.length; i++) {
    const win = lines.slice(i, i + WRAPPED_WINDOW).join(" ");
    const firstLen = lines[i]!.length; // a match must start in the first line (or the space after it)
    g.lastIndex = Math.max(0, lastEnd - off[i]!);
    for (let m = g.exec(win); m !== null && m.index <= firstLen; m = g.exec(win)) {
      if (m[0].length === 0) {
        g.lastIndex++; // an empty match would loop; it also says nothing a line grep would not
        continue;
      }
      matches++;
      const start = off[i]! + m.index;
      lastEnd = start + m[0].length;
      const s0 = Math.max(0, start - WRAPPED_CONTEXT);
      const e0 = Math.min(flat.length, lastEnd + WRAPPED_CONTEXT);
      const last = spans[spans.length - 1];
      if (last && s0 <= last[1]) last[1] = Math.max(last[1], e0); // overlapping context: one group, as with lines
      else spans.push([s0, e0]);
    }
  }
  if (matches === 0) return { out: "", matches: 0 };
  return { out: [WRAPPED_NOTE, spans.map(([s0, e0]) => flat.slice(s0, e0).trim()).join("\n--\n")].join("\n"), matches };
}

/** Lines matching re, each with 2 lines of context; groups split by "--". */
export function grepByLine(text: string, re: RegExp): { out: string; matches: number } {
  const lines = text.split("\n");
  const hit: number[] = [];
  lines.forEach((l, i) => {
    re.lastIndex = 0;
    if (re.test(l)) hit.push(i);
  });
  if (hit.length === 0) return { out: "", matches: 0 };
  const keep = new Set<number>();
  for (const i of hit) for (let k = Math.max(0, i - 2); k <= Math.min(lines.length - 1, i + 2); k++) keep.add(k);
  const idx = [...keep].sort((a, b) => a - b);
  const parts: string[] = [];
  let prev = -2;
  for (const i of idx) {
    if (prev !== -2 && i !== prev + 1) parts.push("--");
    parts.push(lines[i]!);
    prev = i;
  }
  return { out: parts.join("\n"), matches: hit.length };
}

/** The line pass, then the cross-line pass when no line matches. */
function grepBoth(text: string, re: RegExp): { out: string; matches: number } {
  const r = grepByLine(text, re);
  return r.matches > 0 ? r : grepWrapped(text, re);
}

/**
 * --grep on a page: the pattern as a regular expression (lines, then across line breaks). When that
 * finds nothing, or the pattern is not a valid regular expression, the pattern is read once more as
 * plain text, case-insensitive, in the same two steps, under PLAIN_NOTE: an agent that greps for
 * "between $70" or "Class A (common" means the characters, and matches=0 would tell it the page lacks them.
 * A pattern with no special character reads the same both ways, so it is scanned once.
 */
export function grepPage(text: string, g: { text: string; re: RegExp | null }): { out: string; matches: number } {
  const escaped = g.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (g.re !== null) {
    const r = grepBoth(text, g.re);
    if (r.matches > 0 || escaped === g.text) return r;
  }
  const plain = grepBoth(text, new RegExp(escaped, "i"));
  if (plain.matches === 0) return plain;
  return { out: PLAIN_NOTE + "\n" + plain.out, matches: plain.matches };
}

/** Writes to a temp file in the cache folder, then renames it over the target. False when the cache cannot be written. */
function writeCache(deps: Deps, file: string, content: string): boolean {
  const tmp = `${file}.${deps.pid}.${Math.floor(deps.random() * 1e9)}.tmp`;
  try {
    mkdirSync(cacheDir(deps.env), { recursive: true });
    writeFileSync(tmp, content);
    renameSync(tmp, file);
    return true;
  } catch {
    try {
      unlinkSync(tmp);
    } catch {
      // no temp file left
    }
    return false;
  }
}

function shape(url: string, status: FinalStatus, via: string, wait: number | null, tried: TriedEntry[], page: Page, file: string | null, o: FetchOptions): FetchResult {
  const total = page.text.length;
  if (o.grep) {
    const g = grepPage(page.text, o.grep);
    const cutGrep = !o.full && g.out.length > o.maxChars;
    const shown = cutGrep ? g.out.slice(0, o.maxChars) : g.out;
    return { url, status, via, tried, chars: shown.length, total, truncated: cutGrep, title: cleanTitle(page.title), file, wait, matches: g.matches, text: shown, reason: null };
  }
  const cut = !o.full && total > o.maxChars;
  const text = cut ? page.text.slice(0, o.maxChars) : page.text;
  return { url, status, via, tried, chars: text.length, total, truncated: cut, title: cleanTitle(page.title), file, wait, matches: null, text, reason: null };
}

export async function fetchOne(deps: Deps, cfg: Config, rawUrl: string, o: FetchOptions): Promise<FetchResult> {
  const url = new URL(rawUrl);
  const file = cachePath(deps.env, rawUrl);
  if (!o.noCache) {
    const hit = readCache(deps, file);
    // A saved page answers a --wait call only when it was read with a wait of at least MS.
    const fits = hit !== null && (o.wait === null || (hit.wait !== null && hit.wait >= o.wait));
    if (hit && fits) return shape(rawUrl, "ok", `cache(${hit.via})`, hit.wait, [], { text: hit.text, title: hit.title }, file, o);
  }
  const routes = planRoutes(url, cfg, o.wait);
  const run = await runRoutes(deps, rawUrl, routes, o.wait);
  if (run.status !== "ok" || run.page === null || run.via === null) {
    const reason = routes.length > 0 ? null
      : o.wait !== null ? "wait-needs-firecrawl-or-browser"
      : isPdf(url) ? "pdf-needs-firecrawl-or-tinyfish" : null;
    return { url: rawUrl, status: run.status, via: null, tried: run.tried, chars: 0, total: 0, truncated: false, title: "", file: null, wait: o.wait, matches: null, text: "", reason };
  }
  const redact = makeRedactor(deps);
  const page: Page = { text: redact(run.page.text), title: redact(run.page.title) };
  const total = page.text.length;
  const header = `# web fetch status=ok url=${rawUrl} via=${run.via}${waitField(o.wait)} tried=${triedText(run.tried)} chars=${total}/${total} truncated=no title="${cleanTitle(page.title)}" file=${file}`;
  const written = writeCache(deps, file, `${header}\n${page.text}`);
  return shape(rawUrl, "ok", run.via, o.wait, run.tried, page, written ? file : null, o);
}

function waitField(wait: number | null): string {
  return wait === null ? "" : ` wait=${wait}`;
}

export function headerLine(r: FetchResult): string {
  if (r.status !== "ok") {
    return `# web fetch status=${r.status} url=${r.url}${waitField(r.wait)} tried=${triedText(r.tried)}${r.reason ? ` reason=${r.reason}` : ""}`;
  }
  const matches = r.matches === null ? "" : ` matches=${r.matches}`;
  const file = r.file === null ? "" : ` file=${r.file}`;
  return `# web fetch status=ok url=${r.url} via=${r.via}${waitField(r.wait)} tried=${triedText(r.tried)} chars=${r.chars}/${r.total} truncated=${r.truncated ? "yes" : "no"}${matches} title="${r.title}"${file}`;
}

export function renderText(r: FetchResult): string {
  const lines = [headerLine(r)];
  if (r.status === "blocked") lines.push("Every route was tried. Record this source as blocked, with the tried list.");
  if (r.status === "ok") {
    if (r.text.length > 0) lines.push(r.text);
    if (r.truncated && r.matches !== null) {
      lines.push(`[showing the first ${r.chars} characters of ${r.matches} matches. Narrow the pattern${r.file === null ? "" : ", or read the file above"}.]`);
    } else if (r.truncated) {
      lines.push(r.file === null
        ? `[cut at ${r.chars} of ${r.total} characters. The cache could not be written; use --full or --grep.]`
        : `[cut at ${r.chars} of ${r.total} characters. The whole page is in the file above; read it there or use --grep.]`);
    }
  }
  return lines.join("\n");
}

/** Runs the URLs at most 5 at a time and prints each in the order given as soon as its turn comes. */
export async function fetchAll(
  deps: Deps,
  cfg: Config,
  urls: string[],
  o: FetchOptions,
  onResult: (r: FetchResult, index: number) => void,
): Promise<FetchResult[]> {
  const results: Array<FetchResult | undefined> = new Array(urls.length);
  let next = 0;
  let printed = 0;
  const flush = () => {
    while (printed < urls.length && results[printed] !== undefined) {
      onResult(results[printed]!, printed);
      printed++;
    }
  };
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await fetchOne(deps, cfg, urls[i]!, o);
      flush();
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, urls.length) }, worker));
  return results as FetchResult[];
}
