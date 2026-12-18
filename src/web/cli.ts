// Argument parsing and the four subcommands.
import { closeSync, fstatSync, openSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { type CheckResult, checkReport, closingText, type OpenItem, renderCheck } from "./check.ts";
import type { Lookup } from "./quotes.ts";
import { fetchAll, type FetchOptions, makePinnedLookup, makeSavedCopy, type OpenedCopy, planRoutes, renderText } from "./fetch.ts";
import { canDo, checkRetraction, entryOf, holdsKey, isIsoDay, keysOf, loaded, makeEnvRedactor, makeRedactor, missing, secretVars } from "./providers.ts";
import { NO_PROVIDER_MESSAGE, renderSearch, runSearch, searchOrder, searchPlan, shapeHit } from "./search.ts";
import type { Deps, SearchProvider } from "./types.ts";
import { defaultSettings, KINDS, type Kind, loadSettings, orderFor, SettingsError } from "./settings.ts";

/**
 * Characters fetch prints when --max-chars is not given. Measured on the 24 runs of the 2026-12-18 benchmark:
 * half of 900 quoted passages end within the first 4,000 characters of their page, and the rest were reached
 * through the saved file or --grep; 4,000 prints 44% of what 12,000 printed.
 */
export const FETCH_PRINT_DEFAULT = 4000;

export interface Io {
  out(s: string): void;
  err(s: string): void;
  /** One JSON document; key values are masked inside its strings before serialisation. */
  json?(v: unknown): void;
}

class UsageError extends Error {}

const USAGE = `usage:
  web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--kind papers|x] [--provider NAME] [--profile P] [--json]
  web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--pin DIR] [--profile P] [--json]
  web retraction <doi>... [--json]
  web providers [--profile P] [--json]
  web check <report.md>... [--json]`;

const ACCEPTED: Record<string, string[]> = {
  search: ["-n", "--domain", "--since", "--until", "--provider", "--kind", "--profile", "--json"],
  fetch: ["--max-chars", "--grep", "--full", "--no-cache", "--wait", "--pin", "--profile", "--json"],
  retraction: ["--json"],
  providers: ["--profile", "--json"],
  check: ["--json"],
};
const TAKES_VALUE = new Set(["-n", "--domain", "--since", "--until", "--provider", "--kind", "--profile", "--max-chars", "--grep", "--wait", "--pin"]);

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
  if (v !== null && !isIsoDay(v)) {
    throw new UsageError(`web search: ${name} must be YYYY-MM-DD, got "${v}"`);
  }
  return v;
}

async function cmdSearch(deps: Deps, io: Io, p: Parsed): Promise<number> {
  const kindRaw = one(p, "search", "--kind");
  if (kindRaw !== undefined && !(KINDS as readonly string[]).includes(kindRaw) || kindRaw === "pdf") {
    throw new UsageError(`web search: --kind must be papers or x, got "${kindRaw}"`);
  }
  const kind = (kindRaw ?? null) as Kind | null;
  if (p.positional.length !== 1 || p.positional[0]!.trim() === "") throw new UsageError("web search: give exactly one query in quotes");
  // The query goes to a third party as written: one that holds a key value is refused before any I/O.
  if (holdsKey(deps, p.positional[0]!)) throw new UsageError("web search: the query holds a key value; remove it (the query is sent to the search provider)");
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
    const names = Object.keys(loaded(deps).settings.providers).filter((n) => canDo(deps, n, "search"));
    if (!names.includes(providerRaw)) {
      throw new UsageError(`web search: --provider must be one of ${names.join(", ")}, got "${providerRaw}"`);
    }
    forced = providerRaw as SearchProvider;
  }
  const domains = p.opts.get("--domain") ?? [];
  for (const d of domains) if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)) throw new UsageError(`web search: --domain must be a host name, got "${d}"`);
  const json = p.opts.has("--json");

  if (forced !== null && missing(deps, forced, "search") !== null) {
    io.err(`web search: --provider ${forced} is not configured (${missingText(deps, forced, "search")})`);
    return 1;
  }
  if (forced === null && searchOrder(deps, kind).length === 0) {
    io.err(NO_PROVIDER_MESSAGE);
    return 1;
  }
  const r = await runSearch(deps, { query: p.positional[0]!, n, domains, since, until }, forced, (w) => {
    if (!json) io.out(w);
  }, kind);
  if (json) {
    io.json!(({
      provider: r.provider,
      tried: r.tried,
      skipped: r.skipped,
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

async function cmdFetch(deps: Deps, io: Io, p: Parsed): Promise<number> {
  if (p.positional.length === 0) throw new UsageError("web fetch: give at least one URL");
  for (const [i, u] of p.positional.entries()) {
    // Checked before any route, cache or diagnostic: the URL is sent as written to remote readers and tools.
    // A refused URL is named by its position only, so a secret in it is never echoed.
    let x: URL | null = null;
    try {
      x = new URL(u);
    } catch {
      x = null;
    }
    if (x === null || (x.protocol !== "http:" && x.protocol !== "https:")) throw new UsageError(`web fetch: URL ${i + 1} is not an http(s) URL`);
    if (x.username !== "" || x.password !== "" || /^[a-z][a-z0-9+.-]*:\/*[^/?#]*@/i.test(u.trim())) {
      throw new UsageError(`web fetch: URL ${i + 1} holds a user name or password (user:pass@host); remove it: URLs go to remote readers as written`);
    }
    if (holdsKey(deps, u)) throw new UsageError(`web fetch: URL ${i + 1} holds a key value; remove it: URLs go to remote readers as written`);
  }
  const maxRaw = one(p, "fetch", "--max-chars");
  const grepRaw = one(p, "fetch", "--grep");
  const waitRaw = one(p, "fetch", "--wait");
  const pinRaw = one(p, "fetch", "--pin");
  if (pinRaw !== undefined && pinRaw.trim() === "") throw new UsageError("web fetch: --pin needs the evidence folder");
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
    maxChars: maxRaw === undefined ? FETCH_PRINT_DEFAULT : intIn("fetch", "--max-chars", maxRaw, 1, 100_000_000),
    full: p.opts.has("--full"),
    grep,
    noCache: p.opts.has("--no-cache"),
    wait: waitRaw === undefined ? null : intIn("fetch", "--wait", waitRaw, 1, 30_000),
    pin: pinRaw === undefined ? null : resolve(pinRaw),
  };
  const json = p.opts.has("--json");
  const results = await fetchAll(deps, p.positional, o, (r) => {
    if (!json) io.out(renderText(r));
  });
  if (json) {
    io.json!(({
      results: results.map((r) => ({
        url: r.url, status: r.status, via: r.via, tried: r.tried, skipped: r.skipped ?? [], chars: r.chars, total: r.total,
        truncated: r.truncated, title: r.title, file: r.file, wait: r.wait, matches: r.matches, text: r.text, reason: r.reason,
        pin: r.pin ?? null, pinError: r.pinError ?? null,
      })),
    }));
  }
  return results.every((r) => r.status === "ok") ? 0 : 1;
}

/** Why a provider is not set up, in words. */
function missingText(deps: Deps, name: string, job?: "search" | "fetch"): string {
  const e = entryOf(deps, name);
  const why = missing(deps, name, job);
  if (!e || why === null) return "ready";
  if (why === "off") return "turned off in the settings";
  if (why === "no-key") return `no key: ${e.keys.length === 0 ? "none listed" : e.keys.map((k) => (k.startsWith("$") ? `${k} not set` : "literal key empty")).join(", ")}`;
  if (e.type === "monid" || e.type === "monid-tinyfish") return "monid CLI not on PATH (npm i -g @monid-ai/cli, then add a key with monid keys)";
  if (e.type === "scrapling") return `${e.fetch?.[0] ?? "scrapling"} not on PATH (pip install "scrapling[fetchers,rag]")`;
  if (e.type === "browser") return "agent-browser not on PATH";
  if (e.type === "bird") return "bird not on PATH";
  if (e.type === "browse-x") return "bun or the browse-x script (BROWSE_X_SCRIPT) not found";
  if (e.type === "alphaxiv") return "bash or the alphaxiv script (ALPHAXIV_SCRIPT, else skills/research/scripts/alphaxiv.sh) not found";
  const prog = job === "search" ? e.search?.[0] : job === "fetch" ? e.fetch?.[0] : (e.fetch ?? e.search)?.[0];
  return `${prog ?? "?"} not on PATH`;
}

function keyText(deps: Deps, name: string): string {
  const e = entryOf(deps, name);
  if (!e || e.keys.length === 0) return "";
  const n = keysOf(deps, name).length;
  const literal = e.keys.some((k) => !k.startsWith("$"));
  return `${n} key${n === 1 ? "" : "s"}${n > 1 ? " (taken in turn)" : ""}${literal ? " (literal key in the file: prefer a $VAR reference)" : ""}`;
}

function cmdProviders(deps: Deps, io: Io, p: Parsed): number {
  if (p.positional.length > 0) throw new UsageError(`web providers: takes no arguments, got "${p.positional[0]}"`);
  const l = loaded(deps);
  const names = Object.keys(l.settings.providers);
  const rows = names.map((name) => {
    const e = l.settings.providers[name]!;
    // Readiness per job, by the same check the search loop and the route planner use.
    const jobList = (["search", "fetch"] as const).filter((j) => canDo(deps, name, j));
    const ready = jobList.filter((j) => missing(deps, name, j) === null);
    const firstJob = jobList[0];
    const why = jobList.length === 0 ? missing(deps, name) : ready.length > 0 ? null : missing(deps, name, firstJob);
    const partial = ready.length > 0 && ready.length < jobList.length ? ` (${ready.join(", ")} only: ${missingText(deps, name, jobList.find((j) => !ready.includes(j)))})` : "";
    const jobs = [...jobList, ...(e.type === "crossref" ? ["retraction"] : [])].join(", ");
    const keyInfo = keyText(deps, name);
    const status = why === null ? (e.type.startsWith("monid") ? "CLI present; active account not checked (Monid bills the CLI's active key)" : keyInfo || "ready") : `${missingText(deps, name, firstJob)}${keyInfo ? `; ${keyInfo}` : ""}`;
    return { name, type: e.type, configured: why === null, ready, missing: why, why: status + partial, serves: jobs };
  });
  const searchO = searchPlan(deps);
  const sample = (u: string) => planRoutes(deps, new URL(u), null);
  const kinds = Object.fromEntries(KINDS.map((k) => [k, { search: orderFor(l, "search", k), fetch: orderFor(l, "fetch", k) }]));
  const fOrder = ["cache", ...sample("https://example.org/page")];
  const mark = (job: "search" | "fetch") => (n: string) => (n === "cache" || n === "plain" || n === "plain-html" || n.endsWith("-stealth") || missing(deps, n, job) === null ? n : `(${n}: ${missing(deps, n, job)})`);
  if (p.opts.has("--json")) {
    io.json!(({ settings: { path: l.path, found: l.found, profile: l.profile }, providers: rows, searchOrder: searchO, fetchOrder: fOrder, kinds }));
    return 0;
  }
  io.out(`settings: ${l.path ?? "no config folder"} (${l.found ? "found" : "not found: defaults apply"}), profile ${l.profile}`);
  for (const r of rows) io.out(`${r.name.padEnd(16)} ${(r.configured ? "ready" : "not set up").padEnd(11)} ${r.serves.padEnd(15)} ${r.why}`);
  io.out(`search order: ${searchO.map(mark("search")).join(" > ") || "none"}`);
  io.out(`fetch order: ${fOrder.map(mark("fetch")).join(" > ")}`);
  for (const k of KINDS) {
    const o = kinds[k]!;
    io.out(`kind ${k}: ${k === "pdf" ? "" : `search ${o.search.map(mark("search")).join(" > ")}; `}fetch ${o.fetch.map(mark("fetch")).join(" > ")}`);
  }
  const missingNames = rows.filter((r) => !r.configured).map((r) => r.name);
  io.out(`missing: ${missingNames.length === 0 ? "none" : missingNames.join(", ")}`);
  return 0;
}

/** web retraction: Crossref notices (retraction, withdrawal, correction) for each DOI. */
async function cmdRetraction(deps: Deps, io: Io, p: Parsed): Promise<number> {
  if (p.positional.length === 0) throw new UsageError("web retraction: give at least one DOI");
  // The check runs only when the crossref provider is set up and on (no I/O otherwise).
  const why = missing(deps, "crossref");
  if (why !== null) {
    io.err(`web retraction: crossref is not set up (${why})`);
    return 1;
  }
  const out = [];
  for (const [i, doi] of p.positional.entries()) {
    const r = await checkRetraction(deps, doi);
    out.push(r);
    // A 429: wait what the call machine decided (Crossref's Retry-After) before the next DOI.
    if (r.waitMs && i + 1 < p.positional.length) {
      const ms = r.waitMs;
      if (ms > 0) await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    if (!p.opts.has("--json")) io.out(`# web retraction doi=${r.doi} status=${r.status} ${r.detail}`);
  }
  if (p.opts.has("--json")) io.json!(({ results: out }));
  return out.every((r) => r.status !== "error") ? 0 : 1;
}

/** A local file as opened: its text and the opened descriptor's device and inode. */
function readOpened(file: string): OpenedCopy | null {
  try {
    const fd = openSync(file, "r");
    try {
      const st = fstatSync(fd);
      return { text: readFileSync(fd, "utf8"), dev: st.dev, ino: st.ino };
    } finally {
      closeSync(fd);
    }
  } catch {
    return null;
  }
}

/**
 * Saved pages for the quote check (spec "check", rule g). A URL: its copy pinned by web fetch --pin in the
 * evidence folder beside the report (<report name>.evidence/ for report.md or report.evidence.md alike, or report.md.evidence/),
 * else its saved copy in the web cache (fetch.ts makeSavedCopy): the pinned copy is the page the reader read,
 * while the cache slot can be replaced by a later read of the URL. A local path ("/", "~/", "./", "../") is read as the file itself, relative
 * paths from the report's folder, percent-escapes decoded when the literal path is not there. The report
 * itself is refused: a report cannot be its own source.
 */
/**
 * Pages are compared as saved, unmasked: masking is for output only (a mask would make two different values
 * equal). Every source, URL copy or local file, is compared with the report by the opened file's device and
 * inode, so no spelling, symlink or hard link of the report (in the evidence folder or the cache) is its source.
 */
function savedPages(env: Record<string, string | undefined>, reportFile: string, reportId: { dev: number; ino: number } | null): Lookup {
  const self = resolve(reportFile);
  const isSelf = (c: OpenedCopy) => reportId !== null && c.dev === reportId.dev && c.ino === reportId.ino;
  let sawSelf = false;
  const skip = (c: OpenedCopy) => {
    if (!isSelf(c)) return false;
    sawSelf = true;
    return true;
  };
  const urls = makeSavedCopy(env, skip);
  const refused = { refused: "a report cannot be its own source" };
  // <report name>.evidence/ (report.md -> report.evidence/, report.evidence.md -> report.evidence/), and
  // report.md.evidence/, the name some readers gave the folder in the 2026-12-19 benchmark.
  const stem = basename(self).replace(/\.md$/i, "").replace(/(?:\.evidence)?$/, ".evidence");
  const pinned = [...new Set([stem, basename(self) + ".evidence"])].map((d) => makePinnedLookup(join(dirname(self), d), skip));
  const local = (path: string) => {
    if (path === self) return refused;
    const c = readOpened(path);
    return c === null ? null : isSelf(c) ? refused : c.text;
  };
  return (src) => {
    if (/^https?:\/\//i.test(src)) {
      sawSelf = false;
      for (const p of pinned) {
        const c = p(src);
        if (c !== null) return c.text;
      }
      const c = urls(src);
      // Only the report answered for this URL: say so, as for a local path.
      return c !== null ? c.text : sawSelf ? refused : null;
    }
    const path = src.startsWith("~/") ? join(env.HOME ?? "~", src.slice(2)) : resolve(dirname(self), src);
    const t = local(path);
    if (t !== null || !/%[0-9a-f]{2}/i.test(path)) return t;
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return null;
    }
    return local(decoded);
  };
}

interface CheckReport extends Omit<CheckResult, "open"> {
  file: string;
  open: number;
  items: OpenItem[];
  error: string | null;
}

/** Reads each report and the saved pages its quotes name (the only I/O) and lists its open items; an unreadable report is a failed input (exit 1), like a failed URL. */
function cmdCheck(deps: Deps, io: Io, p: Parsed): number {
  if (p.positional.length === 0) throw new UsageError("web check: give at least one report file");
  const json = p.opts.has("--json");
  const reports: CheckReport[] = [];
  for (const file of p.positional) {
    let text: string;
    let reportId: { dev: number; ino: number } | null = null;
    try {
      const fd = openSync(file, "r");
      try {
        const st = fstatSync(fd);
        reportId = { dev: st.dev, ino: st.ino };
        text = readFileSync(fd, "utf8");
      } finally {
        closeSync(fd);
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      reports.push({ file, open: 0, brief: null, rows: 0, quotes: { found: 0, total: 0 }, items: [], error: reason });
      if (!json) io.out(`# web check file=${file} error="${reason.replace(/"/g, "'")}"`);
      continue;
    }
    // The day the report was last written is its observation day: an "on <date>" of that day is when a fact was read.
    let written = deps.now();
    try {
      written = statSync(file).mtimeMs;
    } catch {
      // read above; a race leaves the clock
    }
    const d = new Date(written);
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    // Report and pages are compared as written; each diagnostic is masked before it is cut (a key cut short
    // would escape the output mask), and the whole output is masked again on the way out.
    const r = checkReport(text, savedPages(deps.env, file, reportId), { today, mask: makeRedactor(deps) });
    reports.push({ file, open: r.open.length, brief: r.brief, rows: r.rows, quotes: r.quotes, items: r.open, error: null });
    if (!json) io.out(renderCheck(file, r));
  }
  const message = closingText(reports.flatMap((r) => r.items));
  if (json) io.json!(({ reports, message }));
  else if (message !== null) io.out(message);
  return reports.every((r) => r.error === null && r.open === 0) ? 0 : 1;
}

const SUBCOMMANDS = ["search", "fetch", "retraction", "providers", "check"] as const;

/** Key values in a structured value, replaced at the string level before serialisation (field names and JSON syntax stay intact). */
function redactDeep(v: unknown, redact: (s: string) => string): unknown {
  if (typeof v === "string") return redact(v);
  if (Array.isArray(v)) return v.map((x) => redactDeep(x, redact));
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x, redact)]));
  return v;
}

export async function main(deps0: Deps, argv: string[], rawIo: Io): Promise<number> {
  const [sub, ...rest] = argv;
  // Before any settings are read, output can only be masked with the built-in key variables.
  const early = makeEnvRedactor(deps0.env);
  if (!(SUBCOMMANDS as readonly string[]).includes(sub ?? "")) {
    rawIo.err(early(sub === undefined ? "web: give a subcommand. Accepted: search fetch retraction providers check" : `web: unknown subcommand "${sub}". Accepted: search fetch retraction providers check`));
    rawIo.err(USAGE);
    return 2;
  }
  // One parse of the options per command: the --profile it finds is the only profile flag (an option's value is never read as one).
  let p: Parsed;
  try {
    p = parse(sub!, rest);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    rawIo.err(early(e.message));
    rawIo.err(USAGE);
    return 2;
  }
  const flags = p.opts.get("--profile");
  if (flags && flags.length > 1) {
    rawIo.err(`web ${sub}: option --profile given more than once`);
    return 2;
  }
  // One settings snapshot per command, read once: it drives the plans, the output masking and the child environment.
  let deps = deps0;
  if (!deps.settings || flags) {
    try {
      deps = { ...deps, settings: loadSettings(deps.env, flags?.[0] ?? null) };
    } catch (e) {
      if (!(e instanceof SettingsError)) throw e;
      if (sub !== "check") {
        rawIo.err(early(e.message));
        return 2;
      }
      // web check reads no provider: it warns and runs with the built-in defaults (keys from the variables).
      rawIo.err(early(`web check: ${e.message}; settings ignored for this check`));
      deps = { ...deps, settings: { settings: defaultSettings(), path: null, found: false, profile: "research" } };
    }
  }
  const redact = makeRedactor(deps);
  // Programs get the environment without every variable this snapshot names as a key (and the built-in five).
  const secrets = secretVars(deps);
  const exec0 = deps.exec;
  deps = { ...deps, exec: (program, args, timeoutMs, signal) => exec0(program, args, timeoutMs, signal, secrets) };
  const io: Io = {
    out: (s) => rawIo.out(redact(s)),
    err: (s) => rawIo.err(redact(s)),
    json: (v) => rawIo.out(JSON.stringify(redactDeep(v, redact))),
  };
  try {
    switch (sub) {
      case "search": return await cmdSearch(deps, io, p);
      case "fetch": return await cmdFetch(deps, io, p);
      case "providers": return cmdProviders(deps, io, p);
      case "retraction": return await cmdRetraction(deps, io, p);
      default: return cmdCheck(deps, io, p);
    }
  } catch (e) {
    if (e instanceof SettingsError) {
      io.err(e.message);
      return 2;
    }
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
