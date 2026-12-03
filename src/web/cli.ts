// Argument parsing and the four subcommands.
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type CheckResult, checkReport, closingText, type OpenItem, renderCheck } from "./check.ts";
import type { Lookup } from "./quotes.ts";
import { cacheDir, cachePath } from "./fetch.ts";
import { fetchAll, type FetchOptions, renderText } from "./fetch.ts";
import { detect, keysOf, makeRedactor } from "./providers.ts";
import { lastLine, NO_PROVIDER_MESSAGE, renderSearch, runSearch, searchOrder, shapeHit } from "./search.ts";
import { type Deps, SEARCH_PROVIDERS, type SearchProvider } from "./types.ts";
import { planRoutes } from "./fetch.ts";

export interface Io {
  out(s: string): void;
  err(s: string): void;
}

class UsageError extends Error {}

const USAGE = `usage:
  web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--provider exa|tinyfish|firecrawl] [--json]
  web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--json]
  web providers [--json]
  web check <report.md>... [--json]`;

const ACCEPTED: Record<string, string[]> = {
  search: ["-n", "--domain", "--since", "--until", "--provider", "--json"],
  fetch: ["--max-chars", "--grep", "--full", "--no-cache", "--wait", "--json"],
  providers: ["--json"],
  check: ["--json"],
};
const TAKES_VALUE = new Set(["-n", "--domain", "--since", "--until", "--provider", "--max-chars", "--grep", "--wait"]);

interface Parsed {
  positional: string[];
  opts: Map<string, string[]>;
}

function parse(sub: string, args: string[]): Parsed {
  const accepted = ACCEPTED[sub]!;
  const positional: string[] = [];
  const opts = new Map<string, string[]>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (a.startsWith("-") && a.length > 1) {
      let name = a;
      let value: string | undefined;
      const eq = a.indexOf("=");
      if (a.startsWith("--") && eq !== -1) {
        name = a.slice(0, eq);
        value = a.slice(eq + 1);
      }
      if (!accepted.includes(name)) throw new UsageError(`web ${sub}: unknown option ${name}. Accepted: ${accepted.join(" ")}`);
      if (TAKES_VALUE.has(name)) {
        if (value === undefined) {
          value = args[++i];
          if (value === undefined) throw new UsageError(`web ${sub}: option ${name} needs a value`);
        }
      } else if (value !== undefined) {
        throw new UsageError(`web ${sub}: option ${name} takes no value`);
      } else value = "";
      opts.set(name, [...(opts.get(name) ?? []), value]);
      continue;
    }
    positional.push(a);
  }
  return { positional, opts };
}

function one(p: Parsed, sub: string, name: string): string | undefined {
  const v = p.opts.get(name);
  if (!v) return undefined;
  if (v.length > 1) throw new UsageError(`web ${sub}: option ${name} given more than once`);
  return v[0];
}

function intIn(sub: string, name: string, v: string, min: number, max: number): number {
  if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) {
    throw new UsageError(`web ${sub}: ${name} must be a whole number from ${min} to ${max}, got "${v}"`);
  }
  return Number(v);
}

function dateOpt(p: Parsed, name: "--since" | "--until"): string | null {
  const v = one(p, "search", name) ?? null;
  if (v !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) {
    throw new UsageError(`web search: ${name} must be YYYY-MM-DD, got "${v}"`);
  }
  return v;
}

async function cmdSearch(deps: Deps, io: Io, args: string[]): Promise<number> {
  const p = parse("search", args);
  if (p.positional.length !== 1 || p.positional[0]!.trim() === "") throw new UsageError("web search: give exactly one query in quotes");
  const nRaw = one(p, "search", "-n");
  const n = nRaw === undefined ? 5 : intIn("search", "-n", nRaw, 1, 20);
  const since = dateOpt(p, "--since");
  const until = dateOpt(p, "--until");
  if (since !== null && until !== null && until < since) {
    throw new UsageError(`web search: --until ${until} is earlier than --since ${since}`);
  }
  const providerRaw = one(p, "search", "--provider");
  let forced: SearchProvider | null = null;
  if (providerRaw !== undefined) {
    if (!(SEARCH_PROVIDERS as readonly string[]).includes(providerRaw)) {
      throw new UsageError(`web search: --provider must be one of ${SEARCH_PROVIDERS.join(", ")}, got "${providerRaw}"`);
    }
    forced = providerRaw as SearchProvider;
  }
  const domains = p.opts.get("--domain") ?? [];
  for (const d of domains) if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)) throw new UsageError(`web search: --domain must be a host name, got "${d}"`);
  const json = p.opts.has("--json");

  if (forced !== null && keysOf(deps, forced).length === 0) {
    io.err(`web search: --provider ${forced} is not configured (${forced.toUpperCase()}_API_KEY not set)`);
    return 1;
  }
  if (forced === null && searchOrder(deps).length === 0) {
    io.err(NO_PROVIDER_MESSAGE);
    return 1;
  }
  const r = await runSearch(deps, { query: p.positional[0]!, n, domains, since, until }, forced, (w) => {
    if (!json) io.out(w);
  });
  if (json) {
    io.out(JSON.stringify({
      provider: r.provider,
      tried: r.tried,
      requested: r.requested,
      since: since === null ? null : r.sinceIgnored ? "ignored" : since,
      until: until === null ? null : r.untilIgnored ? "ignored" : until,
      warnings: r.warnings,
      results: r.results.map(shapeHit),
    }));
  } else {
    io.out(renderSearch(r));
  }
  return r.provider === null ? 1 : 0;
}

async function cmdFetch(deps: Deps, io: Io, args: string[]): Promise<number> {
  const p = parse("fetch", args);
  if (p.positional.length === 0) throw new UsageError("web fetch: give at least one URL");
  for (const u of p.positional) {
    let ok = false;
    try {
      const x = new URL(u);
      ok = x.protocol === "http:" || x.protocol === "https:";
    } catch {
      ok = false;
    }
    if (!ok) throw new UsageError(`web fetch: not an http(s) URL: "${u}"`);
  }
  const maxRaw = one(p, "fetch", "--max-chars");
  const grepRaw = one(p, "fetch", "--grep");
  const waitRaw = one(p, "fetch", "--wait");
  let grep: FetchOptions["grep"] = null;
  if (grepRaw !== undefined) {
    let re: RegExp | null;
    try {
      re = new RegExp(grepRaw, "i");
    } catch {
      re = null; // not a regular expression: the agent meant the characters; fetch reads it as plain text
    }
    grep = { text: grepRaw, re };
  }
  const o: FetchOptions = {
    maxChars: maxRaw === undefined ? 12000 : intIn("fetch", "--max-chars", maxRaw, 1, 100_000_000),
    full: p.opts.has("--full"),
    grep,
    noCache: p.opts.has("--no-cache"),
    wait: waitRaw === undefined ? null : intIn("fetch", "--wait", waitRaw, 1, 30_000),
  };
  const json = p.opts.has("--json");
  const cfg = detect(deps);
  const results = await fetchAll(deps, cfg, p.positional, o, (r) => {
    if (!json) io.out(renderText(r));
  });
  if (json) {
    io.out(JSON.stringify({
      results: results.map((r) => ({
        url: r.url, status: r.status, via: r.via, tried: r.tried, chars: r.chars, total: r.total,
        truncated: r.truncated, title: r.title, file: r.file, wait: r.wait, matches: r.matches, text: r.text, reason: r.reason,
      })),
    }));
  }
  return results.every((r) => r.status === "ok") ? 0 : 1;
}

function cmdProviders(deps: Deps, io: Io, args: string[]): number {
  const p = parse("providers", args);
  if (p.positional.length > 0) throw new UsageError(`web providers: takes no arguments, got "${p.positional[0]}"`);
  const cfg = detect(deps);
  const keyLine = (prov: SearchProvider) => {
    const n = keysOf(deps, prov).length;
    const v = `${prov.toUpperCase()}_API_KEY`;
    return n > 0 ? { configured: true, why: `${n} key${n === 1 ? "" : "s"} in ${v}` } : { configured: false, why: `${v} not set` };
  };
  const rows = [
    { name: "exa", ...keyLine("exa"), serves: "search, fetch" },
    { name: "tinyfish", ...keyLine("tinyfish"), serves: "search (free), fetch" },
    { name: "firecrawl", ...keyLine("firecrawl"), serves: "search, fetch (also stealth proxy after a block)" },
    { name: "plain", configured: true, why: "always", serves: "fetch" },
    { name: "browser", configured: cfg.browser, why: cfg.browser ? "agent-browser on PATH" : "agent-browser not on PATH", serves: "fetch" },
    { name: "bird", configured: cfg.bird, why: cfg.bird ? "bird on PATH" : "bird not on PATH", serves: "fetch of x.com/twitter.com status and profile links (--backend fxtwitter)" },
  ];
  const sOrder = searchOrder(deps);
  const fOrder = ["cache", ...planRoutes(new URL("https://x.com/a/status/1.md"), cfg, null).map((r) =>
    r === "plain" ? "plain(text-like URL)" : r === "bird" ? "bird(X status or profile link)" : r === "firecrawl-stealth" ? "firecrawl-stealth(after a block)" : r)];
  if (p.opts.has("--json")) {
    io.out(JSON.stringify({ providers: rows, searchOrder: sOrder, fetchOrder: fOrder }));
    return 0;
  }
  for (const r of rows) {
    io.out(`${r.name.padEnd(10)} ${(r.configured ? "configured" : "not configured").padEnd(15)} ${r.why.padEnd(28)} ${r.serves}`);
  }
  io.out(`search order: ${sOrder.length > 0 ? sOrder.join(" > ") : "none (no search key set)"}`);
  io.out(`fetch order: ${fOrder.join(" > ")}`);
  return 0;
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** The first bytes of a file, enough for a cache header line. */
function head(file: string): string {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(8192);
    const n = readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

/**
 * Saved pages for the quote check (spec "check", rule g). A URL's saved copy is its cache file, whatever
 * its age: the file named by the sha1 of the URL as written, else of the URL without its #fragment, else
 * the newest cache file whose header names the URL without fragment (a page fetched with a fragment and
 * cited without, or the other way round). A local path ("/", "~/", "./", "../") is read as the file
 * itself, relative paths from the report's folder. The page text is the cache file without its header line.
 */
function savedPages(env: Record<string, string | undefined>, reportFile: string): Lookup {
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
          const url = /^# web fetch \S+ url=(\S+)/.exec(head(file))?.[1];
          if (!url) continue;
          const mtime = statSync(file).mtimeMs;
          const k = noFrag(url);
          const had = index.get(k);
          if (!had || had.mtime < mtime) index.set(k, { file, mtime });
        } catch {
          // a file that went away or cannot be read is no saved copy
        }
      }
    }
    return index.get(u)?.file ?? null;
  };
  const stripHeader = (t: string) => (t.startsWith("# web fetch ") ? t.slice(t.indexOf("\n") + 1) : t);
  return (src) => {
    if (/^https?:\/\//i.test(src)) {
      for (const u of [src, noFrag(src)]) {
        const t = readText(cachePath(env, u));
        if (t !== null) return stripHeader(t);
      }
      const f = fromIndex(noFrag(src));
      const t = f === null ? null : readText(f);
      return t === null ? null : stripHeader(t);
    }
    const path = src.startsWith("~/") ? join(env.HOME ?? "~", src.slice(2)) : resolve(dirname(resolve(reportFile)), src);
    return readText(path);
  };
}

interface CheckReport extends Omit<CheckResult, "open"> {
  file: string;
  open: number;
  items: OpenItem[];
  error: string | null;
}

/** Reads each report and the saved pages its quotes name (the only I/O) and lists its open items; an unreadable report is a failed input (exit 1), like a failed URL. */
function cmdCheck(deps: Deps, io: Io, args: string[]): number {
  const p = parse("check", args);
  if (p.positional.length === 0) throw new UsageError("web check: give at least one report file");
  const json = p.opts.has("--json");
  const reports: CheckReport[] = [];
  for (const file of p.positional) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      reports.push({ file, open: 0, brief: null, rows: 0, quotes: { found: 0, total: 0 }, items: [], error: reason });
      if (!json) io.out(`# web check file=${file} error="${reason.replace(/"/g, "'")}"`);
      continue;
    }
    const r = checkReport(text, savedPages(deps.env, file));
    reports.push({ file, open: r.open.length, brief: r.brief, rows: r.rows, quotes: r.quotes, items: r.open, error: null });
    if (!json) io.out(renderCheck(file, r));
  }
  const message = closingText(reports.flatMap((r) => r.items));
  if (json) io.out(JSON.stringify({ reports, message }));
  else if (message !== null) io.out(message);
  return reports.every((r) => r.error === null && r.open === 0) ? 0 : 1;
}

export async function main(deps: Deps, argv: string[], rawIo: Io): Promise<number> {
  const redact = makeRedactor(deps);
  const io: Io = { out: (s) => rawIo.out(redact(s)), err: (s) => rawIo.err(redact(s)) };
  const [sub, ...rest] = argv;
  try {
    switch (sub) {
      case "search": return await cmdSearch(deps, io, rest);
      case "fetch": return await cmdFetch(deps, io, rest);
      case "providers": return cmdProviders(deps, io, rest);
      case "check": return cmdCheck(deps, io, rest);
      default:
        throw new UsageError(sub === undefined ? "web: give a subcommand. Accepted: search fetch providers check" : `web: unknown subcommand "${sub}". Accepted: search fetch providers check`);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.err(e.message);
      io.err(USAGE);
      return 2;
    }
    // One redacted line, never a stack trace (which would bypass the redactor).
    io.err(`web: internal error: ${e instanceof Error ? e.message : String(e)}`.split("\n")[0]!);
    return 1;
  }
}
