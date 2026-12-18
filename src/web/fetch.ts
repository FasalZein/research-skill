// web fetch: route planning, the route runner, cache and output.
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, closeSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { basename, join } from "node:path";
import { createActor } from "xstate";
import { fetchMachine, isStealth } from "./fetch-machine.ts";
import { tempBase, userTag } from "./keys.ts";
import { judge, MIN_PAGE_CHARS } from "./judge.ts";
import {
  entryOf,
  fetchBird,
  fetchBrowser,
  fetchBrowseX,
  fetchCommand,
  fetchExa,
  fetchFirecrawl,
  fetchMonid,
  fetchAlphaxiv,
  fetchPlainHtml,
  fetchPlainText,
  fetchTinyfish,
  loaded,
  makeRedactor,
  missing,
  serviceId,
  arxivId,
} from "./providers.ts";
import { type Kind, orderFor } from "./settings.ts";
import type { Deps, FinalStatus, Judged, RouteAnswer, RouteName, TriedEntry } from "./types.ts";

const TEXT_EXT = /\.(md|txt|json|xml|csv|yaml|yml)$/i;

export function isTextLike(url: URL): boolean {
  return url.hostname === "raw.githubusercontent.com" || TEXT_EXT.test(url.pathname);
}

/** Hosts whose answers are API data (JSON) for any path: a remote reader adds nothing there and may serve an old copy. */
const API_HOSTS = new Set(["registry.npmjs.org", "api.npmjs.org"]);

/**
 * An API endpoint: a host named api.* (api.github.com), a known API host (API_HOSTS), or a path under /api/,
 * or a PyPI JSON path (/pypi/<name>/json). Such a URL is read by plain HTTP first: the site's own current
 * answer, where a remote reader served a cached one (2026-12-18: TinyFish gave GitHub's previous release).
 */
export function isApiUrl(url: URL): boolean {
  const h = url.hostname.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("api.") || API_HOSTS.has(h)) return true;
  if (/^\/api(\/|$)/i.test(url.pathname)) return true;
  return h === "pypi.org" && /^\/pypi\/[^/]+(\/[^/]+)?\/json\/?$/i.test(url.pathname);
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

/** The kind of a URL for the settings' per-kind fetch order: x (post or profile), pdf, or none. */
export function fetchKind(url: URL): Kind | null {
  if (isXStatus(url) || xProfileHandle(url) !== null) return "x";
  if (url.hostname.replace(/^www\./, "") === "alphaxiv.org" && arxivId(url.href) !== null) return "papers";
  if (isPdf(url)) return "pdf";
  return null;
}

/**
 * The routes for one URL in the order of the settings (profile, kind), docs "Route order for one URL".
 * Providers that cannot run here stay in the list: their route answers no-key, no-tool or off at once, so
 * the header's tried list names them. The built-in steps: plain first for a text-like URL, firecrawl-stealth
 * after firecrawl (it runs only after a block), plain-html last (not for a PDF).
 * With --wait only routes that can wait may answer: firecrawl, firecrawl-stealth, browser.
 */
export function planRoutes(deps: Deps, url: URL, wait: number | null): RouteName[] {
  const kind = fetchKind(url);
  // --wait: only the waiting routes count, in the profile's general order (a kind's order holds none of them for PDFs).
  const order = orderFor(loaded(deps), "fetch", wait !== null ? null : kind);
  const xUrl = kind === "x";
  const r: RouteName[] = [];
  for (const name of order) {
    const type = entryOf(deps, name)?.type;
    if (wait !== null && type !== "firecrawl" && type !== "browser") continue;
    if ((type === "bird" || type === "browse-x") && !xUrl) continue;
    r.push(name);
    // Stealth only when that Firecrawl-type provider can run (by type, so a renamed Firecrawl keeps it).
    if (type === "firecrawl" && missing(deps, name) === null) r.push(`${name}-stealth`);
  }
  if (wait !== null) return r;
  if (isTextLike(url) || isApiUrl(url)) r.unshift("plain");
  if (kind !== "pdf") r.push("plain-html");
  return r;
}

/** Provider types that read a URL on a third party's servers: they receive the whole URL. */
const REMOTE_READERS = new Set(["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish"]);

/**
 * A URL only this machine or its network can reach: localhost, a loopback, private, link-local or unique-local
 * address, a .local or .localhost name. Such a URL is read only by local routes, never sent to a remote reader.
 */
export function isLocalUrl(url: URL): boolean {
  const h = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "0.0.0.0" || h === "::" || h === "::1") return true;
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 127 || a === 10 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return /^(fe[89ab][0-9a-f]?:|f[cd][0-9a-f]{0,2}:|::ffff:)/.test(h);
}

/**
 * The routes of the plan that can run here, and the names of the providers skipped: not set up here, or a
 * remote reader for a local URL (isLocalUrl).
 */
export function planRun(deps: Deps, url: URL, wait: number | null): { routes: RouteName[]; skipped: string[] } {
  const all = planRoutes(deps, url, wait);
  const builtin = (r: RouteName) => r === "plain" || r === "plain-html";
  const local = isLocalUrl(url);
  const runs = (r: RouteName) => builtin(r) || (missing(deps, baseOf(r), "fetch") === null && !(local && REMOTE_READERS.has(entryOf(deps, baseOf(r))?.type ?? "")));
  return { routes: all.filter(runs), skipped: all.filter((r) => !runs(r) && !isStealth(r)) };
}

/** True when some route of the plan can run here. */
export function anyRunnable(deps: Deps, routes: RouteName[]): boolean {
  return routes.some((r) => r === "plain" || r === "plain-html" || missing(deps, baseOf(r), "fetch") === null);
}

/** fresh (--no-cache): every route asks for a live read, also from a remote reader's own cache. */
function runRoute(deps: Deps, route: RouteName, url: string, wait: number | null, fresh: boolean): Promise<RouteAnswer> {
  if (route === "plain") return fetchPlainText(deps, url, fresh);
  if (route === "plain-html") return fetchPlainHtml(deps, url, fresh);
  const name = baseOf(route);
  const why = missing(deps, name, "fetch");
  if (why !== null) return Promise.resolve({ kind: "error", detail: why });
  const type = entryOf(deps, name)!.type;
  switch (type) {
    case "bird": return fetchBird(deps, url, xProfileHandle(new URL(url)), name);
    case "browse-x": return fetchBrowseX(deps, url, name);
    case "tinyfish": return fetchTinyfish(deps, url, name, fresh);
    case "exa": return fetchExa(deps, url, name, fresh);
    case "firecrawl": return fetchFirecrawl(deps, url, isStealth(route), wait, name, fresh);
    case "browser": return fetchBrowser(deps, url, wait);
    case "monid": return fetchMonid(deps, url, false, name, fresh);
    case "alphaxiv": return fetchAlphaxiv(deps, url);
    case "monid-tinyfish": return fetchMonid(deps, url, true, name, fresh);
    case "scrapling": case "command": return fetchCommand(deps, name, url);
    default: return Promise.resolve({ kind: "error", detail: "cannot-fetch" });
  }
}

/** bird and browse-x answer a single post, and step 3 a text file: all may be short. */
/** The provider of a route: a stealth step belongs to the provider it follows. */
export function baseOf(route: RouteName): string {
  return isStealth(route) ? route.slice(0, -"-stealth".length) : route;
}

function minCharsFor(route: RouteName, type?: string): number {
  if (type === "bird" || type === "browse-x") return 1;
  return route === "plain" || route === "bird" || route === "browse-x" ? 1 : MIN_PAGE_CHARS;
}

/**
 * The judge, plus one rule for plain-html on x.com and twitter.com: X serves plain HTTP only a script
 * shell (a profile page came back as a few hundred characters of "JavaScript is not available" and was
 * judged ok), so an answer that would be ok there is blocked with detail x-shell. Other routes render
 * the page (or are bird) and keep the plain judge.
 */
export function judgeRoute(answer: RouteAnswer, route: RouteName, url: string, type?: string): Judged {
  const j = judge(answer, minCharsFor(route, type));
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
async function safeRunRoute(deps: Deps, route: RouteName, url: string, wait: number | null, fresh: boolean): Promise<RouteAnswer> {
  try {
    return await runRoute(deps, route, url, wait, fresh);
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
export async function runRoutes(deps: Deps, url: string, routes: RouteName[], wait: number | null = null, fresh = false): Promise<RouteRun> {
  const services: Record<string, string> = {};
  for (const r of routes) {
    const t = entryOf(deps, baseOf(r))?.type;
    // Every provider route is tracked by its service (not its name): after a 401/402, a 429 or a paid
    // timeout no other route of that service runs for this URL (aliases and stealth steps included).
    if (t !== undefined) services[r] = serviceId(deps, baseOf(r));
  }
  const actor = createActor(fetchMachine, { input: { routes, services } });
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
    // No route starts after the URL's time is used up (a 429 wait can use it); that route was never sent.
    if (deadline - deps.now() <= 0) {
      cut.abort();
      actor.send({ type: "EXPIRED" });
      continue;
    }
    const answer = await beforeDeadline(safeRunRoute(routeDeps, route, url, wait, fresh), deadline - deps.now());
    if (answer === "deadline") {
      cut.abort();
      actor.send({ type: "DEADLINE" });
      continue;
    }
    if (answer.kind === "error" && answer.waitMs !== undefined) {
      // A 429: the call machine decided the wait; wait it (within the URL's time), then the next route.
      const ms = Math.min(answer.waitMs, Math.max(0, deadline - deps.now()));
      if (ms > 0) await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    // Judging a malformed answer is that route's failure too (like safeRunRoute), never the URL's or the batch's.
    let j: Judged;
    try {
      j = judgeRoute(answer, route, url, entryOf(deps, baseOf(route))?.type);
    } catch {
      j = { outcome: "failed", detail: "route-exception", timedOut: false };
    }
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

/**
 * The cache folder: WEB_CACHE_DIR as given, else web-cache-<user> in the first non-empty absolute TMPDIR, TEMP
 * or TMP, else in the OS temp folder (one folder per user: a shared temp root never mixes users' pages). Null
 * when no absolute temp folder exists: then nothing is cached (never a folder relative to the working directory).
 */
export function cacheDir(env: Record<string, string | undefined>): string | null {
  if (env.WEB_CACHE_DIR) return env.WEB_CACHE_DIR;
  const base = tempBase(env);
  return base === null ? null : join(base, `web-cache-${userTag()}`);
}

/**
 * True when dir is a private folder of this user: created 0700 when absent, a real directory (no symlink)
 * owned by this user, group and other permissions removed. Pages are neither read from nor written to a
 * folder another user owns or can write. Platforms without POSIX owners (Windows) skip the owner test.
 */
export function privateDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const st = lstatSync(dir);
    if (!st.isDirectory()) return false;
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    if (uid !== null && st.uid !== uid) return false;
    if (uid !== null && (st.mode & 0o077) !== 0) chmodSync(dir, st.mode & 0o700);
    return true;
  } catch {
    return false;
  }
}

/** The cache folder when it is private to this user (privateDir), else null: no cache read or written. */
export function usableCacheDir(env: Record<string, string | undefined>): string | null {
  const dir = cacheDir(env);
  return dir !== null && privateDir(dir) ? dir : null;
}

/**
 * The cache folder for a read that must change nothing (web check): an existing real directory owned by this
 * user that no other user can write, else null (a miss). Never creates the folder or changes its mode.
 */
export function readableCacheDir(env: Record<string, string | undefined>): string | null {
  const dir = cacheDir(env);
  if (dir === null) return null;
  try {
    const st = lstatSync(dir);
    if (!st.isDirectory()) return null;
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    if (uid !== null && (st.uid !== uid || (st.mode & 0o022) !== 0)) return null;
    return dir;
  } catch {
    return null;
  }
}

export function cachePath(env: Record<string, string | undefined>, url: string): string | null {
  const dir = cacheDir(env);
  return dir === null ? null : join(dir, `${createHash("sha1").update(url).digest("hex")}.md`);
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

/**
 * The one parser of the cache-file header line (fetch's cache and check's saved copies both use it). Fields
 * are read by position, never searched for in the whole line: url= and via= open the line, wait= can only
 * follow via= directly, and title= follows truncated=, so a URL holding "wait=6000" or "via=x" sets nothing.
 */
export function parseCacheHeader(line: string): CacheHeader | null {
  const m = /^# web fetch (?:status=\S+ )?url=(\S+) via=(\S+)( wait=(\d+))?(?= |$)(.*)$/.exec(line);
  if (!m) return null;
  const rest = m[5]!;
  const title = /^ tried=.*? chars=\d+\/\d+ truncated=(?:yes|no)(?: matches=\d+)? title="([^"]*)"/.exec(rest)?.[1] ?? "";
  return { url: m[1]!, via: m[2]!, title, wait: m[4] === undefined ? null : Number(m[4]) };
}

/** A URL in the form saved-copy lookups compare: parsed and printed again, without its #fragment. */
export function urlKey(u: string): string {
  try {
    const x = new URL(u);
    x.hash = "";
    return x.href;
  } catch {
    return u.replace(/#.*$/, "");
  }
}

/** A cache file split into its header and the page text, or null when it is not one. */
export function parseCacheFile(raw: string): { header: CacheHeader; text: string } | null {
  const nl = raw.indexOf("\n");
  const header = parseCacheHeader(nl === -1 ? raw : raw.slice(0, nl));
  return header === null ? null : { header, text: nl === -1 ? "" : raw.slice(nl + 1) };
}

/** A cache hit, with the one buffer it was parsed from (a pin copies that buffer, never a second read). */
function readCache(deps: Deps, file: string, url: string): (CacheHit & { raw: string }) | null {
  if (usableCacheDir(deps.env) === null) return null;
  let raw: string;
  try {
    const fd = openSync(file, "r");
    try {
      if (deps.now() - fstatSync(fd).mtimeMs >= CACHE_TTL_MS) return null;
      raw = readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
  } catch {
    return null;
  }
  const c = parseCacheFile(raw);
  if (c === null || urlKey(c.header.url) !== urlKey(url)) return null;
  return { via: c.header.via.replace(/^cache\((.*)\)$/, "$1"), wait: c.header.wait, title: c.header.title, text: c.text, raw };
}

/** A saved copy as opened: the page text and the opened file's device and inode (identity checks use the descriptor, not the name). */
export interface OpenedCopy {
  text: string;
  dev: number;
  ino: number;
}

/** The page text of a saved copy, only when its header names the URL wanted (urlKey); null otherwise. */
function readPage(file: string, url: string): OpenedCopy | null {
  try {
    const fd = openSync(file, "r");
    try {
      const st = fstatSync(fd);
      const c = parseCacheFile(readFileSync(fd, "utf8"));
      return c !== null && urlKey(c.header.url) === urlKey(url) ? { text: c.text, dev: st.dev, ino: st.ino } : null;
    } finally {
      closeSync(fd);
    }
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
 * The files in dir per header URL, newest first: under the full URL as written (fragment kept) and under its
 * urlKey, so a lookup prefers the copy of its own #fragment route. A missing folder holds nothing.
 */
function headerIndex(dir: string | null): Map<string, string[]> {
  const m = new Map<string, Array<{ file: string; mtime: number }>>();
  let names: string[] = [];
  try {
    names = dir === null ? [] : readdirSync(dir).filter((n) => n.endsWith(".md"));
  } catch {
    names = [];
  }
  for (const n of names) {
    const file = join(dir!, n);
    try {
      const h = parseCacheHeader(firstLine(file));
      if (h === null) continue;
      const mtime = statSync(file).mtimeMs;
      for (const k of new Set([`=${h.url}`, urlKey(h.url)])) m.set(k, [...(m.get(k) ?? []), { file, mtime }]);
    } catch {
      // a file that went away or cannot be read is no saved copy
    }
  }
  return new Map([...m].map(([k, v]) => [k, v.sort((a, b) => b.mtime - a.mtime).map((x) => x.file)]));
}

/** The newest indexed copy of url (its own #fragment route first) that skip does not refuse. */
function fromIndex(index: Map<string, string[]>, url: string, skip: (c: OpenedCopy) => boolean): OpenedCopy | null {
  for (const file of [...(index.get(`=${url}`) ?? []), ...(index.get(urlKey(url)) ?? [])]) {
    const c = readPage(file, url);
    if (c !== null && !skip(c)) return c;
  }
  return null;
}

/** Which opened copies a lookup may not answer with (web check: the report itself, by device and inode). */
export type SkipCopy = (c: OpenedCopy) => boolean;
const NO_SKIP: SkipCopy = () => false;

/**
 * Saved copies of pages, whatever their age (spec "check", rule g): for a URL, the cache file of the URL
 * as written, else of the URL without its #fragment, else the newest cache file whose header names the
 * URL. Every copy is used only when its own header names the URL (urlKey: fragment dropped). Gives the page
 * text, or null. The header index is read once per lookup function.
 */
export function makeSavedCopy(env: Record<string, string | undefined>, skip: SkipCopy = NO_SKIP): (url: string) => OpenedCopy | null {
  let index: Map<string, string[]> | null = null;
  return (url) => {
    // Read-only: a missing or unsuitable cache folder is a miss, never created or changed (web check writes nothing).
    const dir = readableCacheDir(env);
    if (dir === null) return null;
    for (const u of [url, url.replace(/#.*$/, "")]) {
      const p = cachePath(env, u);
      const t = p === null ? null : readPage(p, url);
      if (t !== null && !skip(t)) return t;
    }
    index ??= headerIndex(dir);
    return fromIndex(index, url, skip);
  };
}

/**
 * Pinned copies in an evidence folder (final fixes): for a URL, the newest saved copy in dir whose header
 * names the URL (urlKey: with or without its #fragment). A file whose header names another URL is never the
 * URL's copy, whatever its name. Gives the page text, or null. The folder is listed once per lookup function.
 */
export function makePinnedLookup(dir: string, skip: SkipCopy = NO_SKIP): (url: string) => OpenedCopy | null {
  let index: Map<string, string[]> | null = null;
  return (url) => {
    index ??= headerIndex(dir);
    return fromIndex(index, url, skip);
  };
}

export function makePinnedCopy(dir: string): (url: string) => string | null {
  const look = makePinnedLookup(dir);
  return (url) => look(url)?.text ?? null;
}

export function savedCopy(env: Record<string, string | undefined>, url: string): string | null {
  return makeSavedCopy(env)(url)?.text ?? null;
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
  /** --pin DIR: the absolute evidence folder each page read is also saved into, or null. */
  pin?: string | null;
}

export interface FetchResult {
  /** Providers of the plan that are not set up here (not run; the count goes in the header). */
  skipped?: string[];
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
  /** With --pin: the saved copy's path as the evidence file cites it (./<pin folder name>/<name>.md). */
  pin?: string;
  /** With --pin: why the copy could not be written. */
  pinError?: string;
}

/**
 * The file name (without .md) a pinned copy of url gets: host without www., path and query, lower-case,
 * every run of other characters made one hyphen, at most PIN_NAME_MAX characters; "page" when nothing is left.
 */
export const PIN_NAME_MAX = 80;
export function pinName(url: string): string {
  let s = url;
  try {
    const x = new URL(url);
    s = x.hostname.replace(/^www\./, "") + x.pathname + x.search;
  } catch {
    // not a URL: the string itself is named
  }
  const slug = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, PIN_NAME_MAX).replace(/-+$/, "");
  return slug === "" ? "page" : slug;
}

const PIN_LOCK = ".web-pin.lock";
const PIN_LOCK_WAIT_MS = 5_000;

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function codeOf(e: unknown): string | undefined {
  return (e as { code?: string } | null)?.code;
}

/** A held pin lock: its path and the line this writer wrote into it (who owns it). */
export interface PinLock {
  path: string;
  token: string;
}

function lockText(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** True for a lock line this tool wrote on this host for a process that no longer runs. Anything else is never broken. */
function deadOwner(text: string): boolean {
  const m = /^web-pin (\S+) (\d+) \S+\n$/.exec(text);
  if (m === null || m[1] !== hostname()) return false;
  try {
    process.kill(Number(m[2]), 0);
    return false; // the writer runs: its lock stands, however old
  } catch (e) {
    return codeOf(e) === "ESRCH";
  }
}

/**
 * Takes the evidence folder's pin lock: exclusive create, with a line naming this host, process and a random
 * token. A lock is broken only when its line names a process of this host that has ended (never on age: a
 * paused writer keeps its lock), by moving it aside and checking that the moved file is the dead writer's.
 * A file at the lock name that this tool did not write is never removed: the pin fails as busy.
 */
export function takePinLock(dir: string, waitMs = PIN_LOCK_WAIT_MS): PinLock | null {
  const path = join(dir, PIN_LOCK);
  const token = `web-pin ${hostname()} ${process.pid} ${randomBytes(9).toString("hex")}\n`;
  const until = Date.now() + waitMs;
  for (;;) {
    try {
      writeFileSync(path, token, { flag: "wx", mode: 0o600 });
      return { path, token };
    } catch (e) {
      if (codeOf(e) !== "EEXIST") throw e;
    }
    const held = lockText(path);
    if (held !== null && deadOwner(held)) {
      const aside = `${path}.${randomBytes(6).toString("hex")}.stale`;
      try {
        renameSync(path, aside);
        if (lockText(aside) === held) unlinkSync(aside);
        else {
          // Another writer took the lock between the read and the move: give it back (no-replace) and wait.
          try {
            linkSync(aside, path);
          } catch {
            // the name was taken again meanwhile; that writer holds it
          }
          unlinkSync(aside);
        }
      } catch {
        // the lock went away meanwhile
      }
      continue;
    }
    if (Date.now() > until) return null;
    sleepSync(20);
  }
}

/** Lets the lock go only while it still holds this writer's line; a lock another writer holds stays. */
export function releasePinLock(lock: PinLock): void {
  if (lockText(lock.path) !== lock.token) return;
  try {
    unlinkSync(lock.path);
  } catch {
    // already gone
  }
}

export interface PinOptions {
  /** How long to wait for the folder's pin lock. */
  lockWaitMs?: number;
  /** The no-replace install (tests replace it to model a folder without hard links). */
  link?: (from: string, to: string) => void;
}

/**
 * Saves a page's copy (its cache-file content: header line and page text) into the evidence folder dir, at
 * <pinName>.md, or <pinName>-2.md, -3.md, ... when that name holds a copy of another URL (the full URL as
 * written, #fragment included: two routes of one page are two copies), a file that is no saved copy or a file
 * that cannot be read: a copy is replaced only by a later read of its own URL, and the reader's own files never.
 * A new folder is made 0700 and the copy is 0600 (parents that exist keep their modes). The copy is staged in a
 * file of its own (exclusive create) and installed without clobbering by a hard link, or replaces its own URL's
 * copy by rename; a folder without hard links gets pin-error, never a partly written copy. The folder's pin lock
 * serialises the owner checks of concurrent writers. The staged file goes in every case.
 * Gives the path as the evidence file beside dir cites it, ./<dir name>/<name>.md, or the reason it failed.
 */
export function pinPage(dir: string, headerUrl: string, url: string, content: string, opts: PinOptions = {}): { pin: string } | { error: string } {
  let tmp: string | null = null;
  let lock: PinLock | null = null;
  const link = opts.link ?? linkSync;
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    lock = takePinLock(dir, opts.lockWaitMs);
    if (lock === null) return { error: `evidence folder busy (${PIN_LOCK} held)` };
    const base = pinName(url);
    tmp = join(dir, `.${base}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
    writeFileSync(tmp, content, { flag: "wx", mode: 0o600 });
    const cite = (name: string) => ({ pin: `./${basename(dir)}/${name}.md` });
    for (let n = 1; n <= 1000; n++) {
      const name = n === 1 ? base : `${base}-${n}`;
      const target = join(dir, name + ".md");
      let owner: string | null | undefined; // undefined: no file there
      try {
        owner = parseCacheHeader(firstLine(target))?.url ?? null;
      } catch (e) {
        if (codeOf(e) !== "ENOENT") continue; // there but unreadable: someone's file, never replaced
        owner = undefined;
      }
      if (owner === undefined) {
        try {
          link(tmp, target);
        } catch (e) {
          if (codeOf(e) === "EEXIST") continue;
          return { error: `cannot install the copy without replacing a file (${codeOf(e) ?? "link failed"}: no hard links in this folder)` };
        }
        return cite(name);
      }
      if (owner !== headerUrl) continue;
      renameSync(tmp, target);
      tmp = null;
      return cite(name);
    }
    return { error: "no free name" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (tmp !== null) {
      try {
        unlinkSync(tmp);
      } catch {
        // already gone
      }
    }
    if (lock !== null) releasePinLock(lock);
  }
}

/**
 * The content of a pinned copy: masked with the keys of this run (also a cache file written before a key was
 * configured) and its header without file=, the machine's cache path, so the copy carries no local path.
 */
export function pinContent(raw: string, redact: (s: string) => string): string {
  const nl = raw.indexOf("\n");
  const head = nl === -1 ? raw : raw.slice(0, nl);
  const portable = head.replace(/^(.*? title="[^"]*") file=.*$/, "$1").replace(/ file=\S*$/, "");
  return redact(portable + (nl === -1 ? "" : raw.slice(nl)));
}

/** Adds the --pin copy to an ok result; the copy's name comes from the masked URL. */
function withPin(deps: Deps, r: FetchResult, o: FetchOptions, raw: string): FetchResult {
  if (!o.pin) return r;
  const redact = makeRedactor(deps);
  const content = pinContent(raw, redact);
  const headerUrl = parseCacheFile(content)?.header.url ?? redact(r.url);
  const p = pinPage(o.pin, headerUrl, redact(r.url), content);
  return "pin" in p ? { ...r, pin: p.pin } : { ...r, pinError: p.error };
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
function writeCache(deps: Deps, file: string | null, content: string): boolean {
  const dir = usableCacheDir(deps.env);
  if (file === null || dir === null) return false;
  const tmp = `${file}.${deps.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    // Only this user reads the cache: the file is created 0600 (exclusive), whatever the umask.
    writeFileSync(tmp, content, { flag: "wx", mode: 0o600 });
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

export async function fetchOne(deps: Deps, rawUrl: string, o: FetchOptions): Promise<FetchResult> {
  const url = new URL(rawUrl);
  const file = cachePath(deps.env, rawUrl);
  if (!o.noCache) {
    const hit = file === null ? null : readCache(deps, file, rawUrl);
    // A saved page answers a --wait call only when it was read with a wait of at least MS.
    const fits = hit !== null && (o.wait === null || (hit.wait !== null && hit.wait >= o.wait));
    if (hit && fits) {
      // The printed page and the pinned copy are the one buffer read (no second read a writer could replace).
      // Masked before grep, title cleaning and cutting: a page saved before a key was configured is cut only
      // after the key is replaced, so no fragment of it is printed.
      const redact = makeRedactor(deps);
      const r = shape(rawUrl, "ok", `cache(${hit.via})`, hit.wait, [], { text: redact(hit.text), title: redact(hit.title) }, file, o);
      return withPin(deps, r, o, hit.raw);
    }
  }
  const plan = planRun(deps, url, o.wait);
  const routes = plan.routes;
  const run = await runRoutes(deps, rawUrl, routes, o.wait, o.noCache);
  if (run.status !== "ok" || run.page === null || run.via === null) {
    const reason = anyRunnable(deps, routes) ? null
      : o.wait !== null ? "wait-needs-firecrawl-or-browser"
      : isPdf(url) ? "pdf-needs-firecrawl-or-tinyfish" : null;
    return { url: rawUrl, status: run.status, via: null, tried: run.tried, skipped: plan.skipped, chars: 0, total: 0, truncated: false, title: "", file: null, wait: o.wait, matches: null, text: "", reason };
  }
  const redact = makeRedactor(deps);
  const page: Page = { text: redact(run.page.text), title: redact(run.page.title) };
  const total = page.text.length;
  // The whole header line is masked (URL, via, tried, title and the file path, which WEB_CACHE_DIR can hold).
  const header = redact(`# web fetch status=ok url=${rawUrl.replace(/\s/g, encodeURIComponent)} via=${run.via}${waitField(o.wait)} tried=${triedText(run.tried)} chars=${total}/${total} truncated=no title="${cleanTitle(page.title)}" file=${file}`);
  const written = writeCache(deps, file, `${header}\n${page.text}`);
  const r: FetchResult = { ...shape(rawUrl, "ok", run.via, o.wait, run.tried, page, written ? file : null, o), skipped: plan.skipped };
  return withPin(deps, r, o, `${header}\n${page.text}`);
}

function waitField(wait: number | null): string {
  return wait === null ? "" : ` wait=${wait}`;
}

/** skipped=N: providers of the plan not set up here; their names are in web providers. Not shown for a cache hit. */
function skippedField(r: FetchResult): string {
  const n = r.skipped?.length ?? 0;
  return n > 0 ? ` skipped=${n}` : "";
}

/** pin=<path the evidence file cites>, or pin-error="<why>" when the copy could not be written; nothing without --pin. */
function pinField(r: FetchResult): string {
  if (r.pin !== undefined) return ` pin=${r.pin}`;
  if (r.pinError !== undefined) return ` pin-error="${r.pinError.replace(/"/g, "'").replace(/\s+/g, " ")}"`;
  return "";
}

export function headerLine(r: FetchResult): string {
  if (r.status !== "ok") {
    return `# web fetch status=${r.status} url=${r.url}${waitField(r.wait)} tried=${triedText(r.tried)}${skippedField(r)}${r.reason ? ` reason=${r.reason}` : ""}`;
  }
  const matches = r.matches === null ? "" : ` matches=${r.matches}`;
  const file = r.file === null ? "" : ` file=${r.file}`;
  return `# web fetch status=ok url=${r.url} via=${r.via}${waitField(r.wait)} tried=${triedText(r.tried)}${skippedField(r)} chars=${r.chars}/${r.total} truncated=${r.truncated ? "yes" : "no"}${matches} title="${r.title}"${file}${pinField(r)}`;
}

export function renderText(r: FetchResult): string {
  const lines = [headerLine(r)];
  if (r.status === "blocked") lines.push("Only the routes in tried= ran; providers counted in skipped= and routes after a deadline did not. Read the source by a second, independent route, or record it as blocked with the tried list.");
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
      // One URL's failure never stops another URL's header line (docs "fetch").
      try {
        results[i] = await fetchOne(deps, urls[i]!, o);
      } catch {
        results[i] = { url: urls[i]!, status: "failed", via: null, tried: [], chars: 0, total: 0, truncated: false, title: "", file: null, wait: o.wait, matches: null, text: "", reason: "internal-error" };
      }
      flush();
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, urls.length) }, worker));
  return results as FetchResult[];
}
