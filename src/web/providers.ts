import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { createActor } from "xstate";
import { callMachine, currentKey } from "./call-machine.ts";
import { DEFAULT_RETRY_SECONDS, stateDir, takeTurn, tempBase } from "./keys.ts";
import { CAN, keyVars, type Loaded, loadSettings, type ProviderEntry, resolveKeys } from "./settings.ts";
// Provider detection, key choice and the provider calls. Every network call
// goes through deps.http; every program call through deps.exec.
import { htmlTitle, htmlToText } from "./html.ts";
import type { Deps, RouteAnswer } from "./types.ts";

const loadedCache = new WeakMap<object, Loaded>();

/** The settings in use: deps.settings when the CLI loaded them, else the file (or defaults) for deps.env. */
export function loaded(deps: Deps): Loaded {
  if (deps.settings) return deps.settings;
  let l = loadedCache.get(deps.env);
  if (!l) {
    l = loadSettings(deps.env);
    loadedCache.set(deps.env, l);
  }
  return l;
}

export function entryOf(deps: Deps, provider: string): ProviderEntry | undefined {
  return loaded(deps).settings.providers[provider];
}

export function keysOf(deps: Deps, provider: string): string[] {
  const e = entryOf(deps, provider);
  return e ? resolveKeys(e.keys, deps.env) : [];
}

export function allKeys(deps: Deps): string[] {
  return Object.keys(loaded(deps).settings.providers).flatMap((p) => keysOf(deps, p));
}

/** The variables the built-in providers read keys from: always left out of a child's environment and masked. */
export const BUILTIN_KEY_VARS = ["EXA_API_KEY", "TINYFISH_API_KEY", "FIRECRAWL_API_KEY", "MONID_API_KEY", "SEMANTIC_SCHOLAR_API_KEY"];

/** Env variables that hold keys in this settings snapshot, plus the built-in five: left out of every program's environment. */
export function secretVars(deps: Deps): string[] {
  return [...new Set([...BUILTIN_KEY_VARS, ...keyVars(loaded(deps).settings)])];
}

/** A redactor from the built-in key variables only, for output before the settings are read. */
export function makeEnvRedactor(env: Record<string, string | undefined>): (s: string) => string {
  return redactorFor(BUILTIN_KEY_VARS.flatMap((v) => resolveKeys([`$${v}`], env)));
}

/**
 * Every key value this snapshot can see, one union for every sink: the built-in five variables (also when the
 * settings give their provider other keys, and MONID_API_KEY, which no provider entry names), every variable
 * the settings name, and every literal key in the settings.
 */
export function secretValues(deps: Deps): string[] {
  const vars = secretVars(deps).flatMap((v) => resolveKeys([`$${v}`], deps.env));
  return [...new Set([...vars, ...allKeys(deps)])];
}

/**
 * Replaces every configured key value with *** so no key can reach the output or the cache: as written,
 * JSON-escaped and percent-encoded. Keys from the settings are at least MIN_KEY_CHARS long; variable keys
 * under 4 characters are not redacted (they would erase ordinary text) and are no real API keys.
 */
export function makeRedactor(deps: Deps): (s: string) => string {
  return redactorFor(secretValues(deps));
}

/** True when s holds a key value of this snapshot in any form the redactor masks (as written, JSON-escaped, percent-encoded). */
export function holdsKey(deps: Deps, s: string): boolean {
  return makeRedactor(deps)(s) !== s;
}

/** Masks each key as written, JSON-escaped and percent-encoded (every key in use is at least MIN_KEY_CHARS long). */
export function redactorFor(keys: string[]): (s: string) => string {
  const forms = new Set<string>();
  for (const k of keys) {
    if (k.length === 0) continue;
    forms.add(k);
    forms.add(JSON.stringify(k).slice(1, -1));
    try {
      forms.add(encodeURIComponent(k));
    } catch {
      // an unpaired surrogate has no percent form (such keys are refused by the settings)
    }
  }
  const list = [...forms].sort((a, b) => b.length - a.length);
  return (s) => list.reduce((acc, k) => acc.split(k).join("***"), s);
}

/** The alphaxiv overview script the research skill carries: ALPHAXIV_SCRIPT, else ../../research/scripts/alphaxiv.sh from this bundle. */
export function alphaxivScript(deps: Deps): string | null {
  if (deps.env.ALPHAXIV_SCRIPT) return deps.env.ALPHAXIV_SCRIPT;
  return deps.alphaxivDefault ?? null;
}

/** The browse-x script: BROWSE_X_SCRIPT, else the pi skill's copy under HOME. */
export function browseXScript(deps: Deps): string | null {
  if (deps.env.BROWSE_X_SCRIPT) return deps.env.BROWSE_X_SCRIPT;
  return deps.env.HOME ? join(deps.env.HOME, ".pi", "agent", "skills", "browse-x", "scripts", "browse-x.ts") : null;
}

/**
 * The service a provider calls, independent of its name: its type plus, for keyed types, the keys it uses
 * (two names of one type with the same keys are one service). Monid types share the CLI's one login.
 */
export function serviceId(deps: Deps, provider: string): string {
  const e = entryOf(deps, provider);
  if (!e) return `unknown:${provider}`;
  if (e.type === "monid" || e.type === "monid-tinyfish") return "monid";
  if (e.type === "command") return `command:${provider}`;
  const keys = keysOf(deps, provider);
  if (keys.length === 0) return e.type;
  return `${e.type}:${createHash("sha256").update([...keys].sort().join("\n")).digest("hex").slice(0, 16)}`;
}

/** Why a provider cannot run here ("no-key", "no-tool", "off"), or null when it can. */
/** job: the job asked (a command provider is ready per job, by that job's program); absent: ready for any job. */
export function missing(deps: Deps, provider: string, job?: "search" | "fetch"): string | null {
  const e = entryOf(deps, provider);
  if (!e) return "unknown";
  if (!e.enabled) return "off";
  switch (e.type) {
    case "exa": case "tinyfish": case "firecrawl":
      return keysOf(deps, provider).length > 0 ? null : "no-key";
    case "monid": case "monid-tinyfish":
      return deps.which("monid") ? null : "no-tool";
    case "scrapling":
      return deps.which(e.fetch?.[0] ?? "scrapling") ? null : "no-tool";
    case "command": {
      const progs = (job === undefined ? [e.search, e.fetch] : [job === "search" ? e.search : e.fetch]).filter((x): x is string[] => x !== null).map((a) => a[0]!);
      return progs.some((p) => deps.which(p)) ? null : "no-tool";
    }
    case "browser": return deps.which("agent-browser") ? null : "no-tool";
    case "bird": return deps.which("bird") ? null : "no-tool";
    case "browse-x": {
      const f = browseXScript(deps);
      return deps.which("bun") && f !== null && existsSync(f) ? null : "no-tool";
    }
    case "semanticscholar": case "openalex": case "crossref": case "arxiv":
      return null;
    case "alphaxiv": {
      const f = alphaxivScript(deps);
      return deps.which("bash") && f !== null && existsSync(f) ? null : "no-tool";
    }
  }
}

export function canDo(deps: Deps, provider: string, job: "search" | "fetch"): boolean {
  const e = entryOf(deps, provider);
  if (!e) return false;
  return e.type === "command" ? (job === "search" ? e.search !== null : e.fetch !== null) : CAN[e.type][job];
}

export type HttpResult =
  | { kind: "response"; status: number; contentType: string; body: string; retryAfter?: string | null; waitMs?: number }
  | { kind: "timeout" }
  | { kind: "error"; detail: string };

function isTimeout(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

/**
 * One HTTP request. A provider API call (no redirect asked) never follows a redirect: its key header must not
 * go to another origin, so a 3xx answer is the error "provider-redirect". Page reads ask redirect "follow".
 */
export async function httpCall(deps: Deps, url: string, init: RequestInit, timeoutMs: number): Promise<HttpResult> {
  try {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = deps.signal ? AbortSignal.any([timeout, deps.signal]) : timeout;
    const redirect = init.redirect ?? "manual";
    const res = await deps.http(url, { ...init, redirect, signal });
    if (redirect !== "follow" && (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400))) {
      await res.body?.cancel().catch(() => undefined);
      return { kind: "error", detail: "provider-redirect" };
    }
    const body = await res.text();
    return { kind: "response", status: res.status, contentType: res.headers.get("content-type") ?? "", body, retryAfter: res.headers.get("retry-after") };
  } catch (e) {
    if (isTimeout(e)) return { kind: "timeout" };
    return { kind: "error", detail: "network" };
  }
}

/** The first key index for this call: the provider's next turn (shared across processes), or random when the counter is not usable. */
export function turnOf(deps: Deps, provider: string, n: number): number {
  if (n <= 1) return 0;
  const dir = stateDir(deps.env);
  const t = deps.turn ? deps.turn(provider) : dir === null ? null : takeTurn(dir, provider);
  return t ?? Math.floor(deps.random() * n);
}

/**
 * One provider call, its decisions taken by the call machine (call-machine.ts): the keys in turn order
 * (keyless providers: one attempt), 401/402 to the next key while keys and the call's one time budget last,
 * and a 429 ends the call with the wait before the next service (on the answer as waitMs).
 */
export async function withKey(
  deps: Deps,
  provider: string,
  budgetMs: number,
  call: (key: string | null, d: Deps) => Promise<HttpResult>,
): Promise<HttpResult> {
  // One absolute deadline, set before the key turn is taken: taking the turn counts against the budget.
  const deadline = deps.now() + budgetMs;
  const keys = keysOf(deps, provider);
  const actor = createActor(callMachine, { input: { keyCount: Math.max(1, keys.length), start: keys.length > 0 ? turnOf(deps, provider, keys.length) : 0, retryDefaultS: retryDefault(deps, provider) } });
  actor.start();
  let last: HttpResult = { kind: "timeout" };
  while (actor.getSnapshot().status !== "done") {
    const left = deadline - deps.now();
    if (left <= 0 || deps.signal?.aborted) {
      actor.send({ type: "OUT_OF_TIME" });
      continue;
    }
    const budget = AbortSignal.timeout(left);
    const d: Deps = { ...deps, signal: deps.signal ? AbortSignal.any([deps.signal, budget]) : budget };
    const key = keys.length > 0 ? keys[currentKey(actor.getSnapshot().context)]! : null;
    last = await call(key, d);
    // An answer that comes after the deadline is no answer: the call timed out.
    if (deps.now() > deadline || deps.signal?.aborted) {
      last = { kind: "timeout" };
      actor.send({ type: "OUT_OF_TIME" });
      continue;
    }
    actor.send({ type: "RESULT", status: last.kind === "response" ? last.status : null, retryAfter: last.kind === "response" ? (last.retryAfter ?? null) : null, now: Date.now() });
  }
  const out = actor.getSnapshot().output!;
  actor.stop();
  if (out.timedOut) return { kind: "timeout" };
  return out.kind === "rateLimited" && last.kind === "response" ? { ...last, waitMs: out.waitMs } : last;
}

/** The wait after a 429 seen outside an HTTP call (a CLI's answer), decided by the same call machine. */
export function decide429(deps: Deps, provider: string, retryAfter: string | null): number {
  const actor = createActor(callMachine, { input: { keyCount: 1, start: 0, retryDefaultS: retryDefault(deps, provider) } });
  actor.start();
  actor.send({ type: "RESULT", status: 429, retryAfter, now: Date.now() });
  const w = actor.getSnapshot().output!.waitMs;
  actor.stop();
  return w;
}

/** Seconds to wait after a 429 with no Retry-After: the settings' retryAfterDefault, else the built-in default. */
export function retryDefault(deps: Deps, provider: string): number {
  const e = entryOf(deps, provider);
  return e?.retryAfterDefault ?? DEFAULT_RETRY_SECONDS[e?.type ?? provider] ?? 0;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

// ---------- search ----------

export interface SearchHit {
  title: string;
  url: string;
  date: string | null;
  snippet: string;
}

export interface SearchRequest {
  query: string;
  n: number;
  domains: string[];
  since: string | null;
  until: string | null;
}

export type SearchCall =
  | { kind: "hits"; hits: SearchHit[] }
  | { kind: "skip"; http: string; waitMs?: number };

function siteQuery(q: SearchRequest): string {
  if (q.domains.length === 0) return q.query;
  return `${q.query} ${q.domains.map((d) => `site:${d}`).join(" OR ")}`;
}

/**
 * A date as YYYY-MM-DD: a date-only value only when it is a real calendar day; a timestamp with a time is an
 * instant, converted to its UTC day (2025-12-31T23:50:00-01:00 is 2026-01-01).
 */
export function toDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(t);
  if (!m) return null;
  if (!isCalendarDay(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  if (m[4] === "") return `${m[1]}-${m[2]}-${m[3]}`;
  if (!/^[T ]\d{2}:\d{2}/.test(m[4]!)) return null;
  const inst = Date.parse(t.replace(" ", "T"));
  return Number.isNaN(inst) ? null : new Date(inst).toISOString().slice(0, 10);
}

/** True when y-m-d is a real day of the proleptic Gregorian calendar (no rollover: 2026-02-30 is not one). */
export function isCalendarDay(y: number, m: number, d: number): boolean {
  if (![y, m, d].every(Number.isInteger) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate() - (m === 2 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 1 : 0);
}

/** A YYYY-MM-DD string that is a real calendar day. */
export function isIsoDay(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m !== null && isCalendarDay(Number(m[1]), Number(m[2]), Number(m[3]));
}

/** Crossref date-parts: [year], [year, month] or [year, month, day], each part present a real calendar value. */
export function crossrefDate(parts: unknown): string | null {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 3 || parts.some((n) => typeof n !== "number" || !Number.isInteger(n))) return null;
  const [y, m = 1, d = 1] = parts as number[];
  if (!isCalendarDay(y!, m, d)) return null;
  return (parts as number[]).map((n, i) => (i === 0 ? String(n).padStart(4, "0") : String(n).padStart(2, "0"))).join("-");
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function skipOf(r: HttpResult): SearchCall | null {
  if (r.kind === "timeout") return { kind: "skip", http: "timeout" };
  if (r.kind === "error") return { kind: "skip", http: r.detail };
  if (r.status < 200 || r.status >= 300) return { kind: "skip", http: String(r.status), waitMs: r.waitMs };
  return null;
}

export async function searchWith(deps: Deps, provider: string, q: SearchRequest): Promise<SearchCall> {
  const t = deps.searchTimeoutMs;
  const type = entryOf(deps, provider)?.type ?? provider;
  switch (type) {
    case "monid": return searchMonid(deps, provider, q);
    case "semanticscholar": return searchSemanticScholar(deps, provider, q);
    case "openalex": return searchOpenAlex(deps, q, provider);
    case "arxiv": return searchArxiv(deps, q, provider);
    case "bird": return searchBird(deps, q, provider);
    case "browse-x": return searchBrowseX(deps, q, provider);
    case "command": return searchCommand(deps, provider, q);
    case "exa": case "tinyfish": case "firecrawl": break;
    default: return { kind: "skip", http: "cannot-search" };
  }
  if (type === "exa") {
    const payload: Record<string, unknown> = {
      query: q.query,
      numResults: q.n,
      type: "auto",
      // highlights.maxCharacters bounds a highlight; numSentences does not (seen live: 6,627 characters).
      contents: { highlights: { maxCharacters: 300 } },
    };
    if (q.domains.length > 0) payload.includeDomains = q.domains;
    if (q.since) payload.startPublishedDate = `${q.since}T00:00:00.000Z`;
    if (q.until) payload.endPublishedDate = `${q.until}T23:59:59.999Z`;
    const r = await withKey(deps, provider, t, (key, d) =>
      httpCall(d, "https://api.exa.ai/search", {
        method: "POST",
        headers: { "x-api-key": key ?? "", "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }, t));
    const skip = skipOf(r);
    if (skip) return skip;
    const body = parseJson((r as { body: string }).body) as { results?: Array<Record<string, unknown>> } | undefined;
    if (!body || !Array.isArray(body.results)) return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: validHits(body.results, (x) => ({
        title: str(x.title),
        url: str(x.url),
        date: toDate(x.publishedDate),
        snippet: Array.isArray(x.highlights) ? x.highlights.filter((h) => typeof h === "string").join(" ") : "",
      })),
    };
  }
  if (type === "tinyfish") {
    const r = await withKey(deps, provider, t, (key, d) =>
      httpCall(d, `https://api.search.tinyfish.ai?query=${encodeURIComponent(siteQuery(q))}`, {
        method: "GET",
        headers: { "X-API-Key": key ?? "" },
      }, t));
    const skip = skipOf(r);
    if (skip) return skip;
    const body = parseJson((r as { body: string }).body) as { results?: Array<Record<string, unknown>> } | undefined;
    if (!body || !Array.isArray(body.results)) return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: validHits(body.results, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.published_date ?? x.date), snippet: str(x.snippet) })),
    };
  }
  const r = await withKey(deps, provider, t, (key, d) =>
    httpCall(d, "https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: siteQuery(q), limit: q.n }),
    }, t));
  const skip = skipOf(r);
  if (skip) return skip;
  const body = parseJson((r as { body: string }).body) as { success?: boolean; data?: { web?: Array<Record<string, unknown>> } | Array<Record<string, unknown>> } | undefined;
  if (!body || body.success !== true || !body.data) return { kind: "skip", http: "bad-answer" };
  const list = Array.isArray(body.data) ? body.data : (body.data.web ?? []);
  return {
    kind: "hits",
    hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.date ?? x.publishedDate), snippet: str(x.description ?? x.markdown) })),
  };
}

// ---------- fetch routes ----------

function providerError(r: HttpResult): RouteAnswer | null {
  if (r.kind === "timeout") return { kind: "timeout" };
  if (r.kind === "error") return { kind: "error", detail: r.detail };
  // The provider itself refused or broke: that is a provider failure, not the site's status.
  if (r.status < 200 || r.status >= 300) return { kind: "error", detail: `provider-http${r.status}`, waitMs: r.status === 429 ? (r.waitMs ?? 0) : undefined };
  return null;
}

/**
 * The oldest copy, in seconds, a remote reader may serve from its own cache: the age of the command's own
 * cache (CACHE_TTL_MS in fetch.ts), or 0 under --no-cache (a live read). Without it TinyFish serves any cached
 * copy (docs.tinyfish.ai/tinyfetch/how-to/keep-content-fresh.md), Firecrawl one up to 2 days old
 * (docs.firecrawl.dev/features/fast-scraping), context.dev one up to 1 day old (monid inspect), and Exa its
 * cache whenever it has one (exa.ai/docs/reference/get-contents, maxAgeHours). Seen 2026-12-18: TinyFish gave
 * an old GitHub release (v2.9.8) under --no-cache in 35 ms; with ttl 0 it gave the current one (v2.9.9).
 */
export const READER_MAX_AGE_S = 3600;

/** The reader's maximum age for one call: 0 for a fresh read (--no-cache), else READER_MAX_AGE_S. */
export function readerMaxAge(fresh: boolean): number {
  return fresh ? 0 : READER_MAX_AGE_S;
}

export async function fetchTinyfish(deps: Deps, url: string, provider = "tinyfish", fresh = false): Promise<RouteAnswer> {
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) =>
    httpCall(d, "https://api.fetch.tinyfish.ai", {
      method: "POST",
      headers: { "X-API-Key": key ?? "", "Content-Type": "application/json" },
      // ttl: seconds; 0 asks for a live fetch (docs.tinyfish.ai/tinyfetch/how-to/keep-content-fresh.md).
      body: JSON.stringify({ urls: [url], format: "markdown", links: false, image_links: false, ttl: readerMaxAge(fresh) }),
    }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err) return err;
  const body = parseJson((r as { body: string }).body) as {
    results?: Array<Record<string, unknown>>;
    errors?: Array<{ status?: number; error?: string }>;
  } | undefined;
  const hit = body?.results?.[0];
  if (hit) {
    const text = typeof hit.text === "string" ? hit.text : hit.text == null ? "" : JSON.stringify(hit.text);
    return { kind: "page", status: 200, text, title: str(hit.title) };
  }
  const e = body?.errors?.[0];
  if (e && typeof e.status === "number") return { kind: "page", status: e.status, text: "", title: "" };
  return { kind: "error", detail: "provider-error" };
}

export async function fetchExa(deps: Deps, url: string, provider = "exa", fresh = false): Promise<RouteAnswer> {
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) =>
    httpCall(d, "https://api.exa.ai/contents", {
      method: "POST",
      headers: { "x-api-key": key ?? "", "Content-Type": "application/json" },
      // maxAgeHours: 0 fetches fresh content (exa.ai/docs/reference/get-contents).
      body: JSON.stringify({ urls: [url], text: true, maxAgeHours: readerMaxAge(fresh) / 3600 }),
    }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err) return err;
  const body = parseJson((r as { body: string }).body) as {
    results?: Array<Record<string, unknown>>;
    statuses?: Array<{ status?: string; error?: { httpStatusCode?: number } }>;
  } | undefined;
  const hit = body?.results?.[0];
  if (hit) return { kind: "page", status: 200, text: str(hit.text), title: str(hit.title) };
  const code = body?.statuses?.[0]?.error?.httpStatusCode;
  if (typeof code === "number") return { kind: "page", status: code, text: "", title: "" };
  return { kind: "error", detail: "provider-error" };
}

export async function fetchFirecrawl(deps: Deps, url: string, stealth: boolean, wait: number | null, provider = "firecrawl", fresh = false): Promise<RouteAnswer> {
  // maxAge: milliseconds; 0 always scrapes (docs.firecrawl.dev/features/fast-scraping).
  const payload: Record<string, unknown> = { url, formats: ["markdown"], onlyMainContent: true, maxAge: readerMaxAge(fresh) * 1000 };
  if (wait !== null) payload.waitFor = wait;
  if (stealth) payload.proxy = "stealth";
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) =>
    httpCall(d, "https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err) return err;
  const body = parseJson((r as { body: string }).body) as {
    success?: boolean;
    data?: { markdown?: string; metadata?: { statusCode?: number; title?: string | string[] } };
  } | undefined;
  if (!isRec(body) || body.success !== true || !isRec(body.data)) return { kind: "error", detail: "provider-error" };
  // Every field is checked: a malformed answer is this route's failure, never a throw in the judge.
  const meta: Record<string, unknown> = isRec(body.data.metadata) ? body.data.metadata : {};
  const t0 = Array.isArray(meta.title) ? meta.title[0] : meta.title;
  const md = body.data.markdown;
  if (md !== undefined && md !== null && typeof md !== "string") return { kind: "error", detail: "provider-error" };
  const title = typeof t0 === "string" ? t0 : "";
  return { kind: "page", status: typeof meta.statusCode === "number" ? meta.statusCode : 200, text: md ?? "", title };
}

const UA = "Mozilla/5.0 (compatible; web-fetch/1.0; +https://github.com/)";
const TEXT_TYPES = /^(text\/markdown|text\/x-markdown|text\/plain|application\/json|text\/csv|application\/x-yaml|text\/yaml|application\/yaml|application\/xml|text\/xml)/i;

/**
 * A JSON answer printed with one field per line (2-space indent), so --grep shows the matching field and its
 * neighbours, not one minified line (GitHub's API answers on one line of 100 KB). Any other body, or JSON that
 * does not parse, stays as sent.
 */
export function indentJson(body: string, contentType: string): string {
  if (!/^application\/([\w.+-]*\+)?json\b/i.test(contentType.trim())) return body;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

/** Step 3: a text-like URL. Only a markdown, plain text or JSON answer counts as the page. */
/** Request headers of the plain routes: under --no-cache a shared cache on the way must check with the site (RFC 9111, 5.2.1.4). */
function plainHeaders(accept: string, fresh: boolean): Record<string, string> {
  return fresh ? { Accept: accept, "User-Agent": UA, "Cache-Control": "no-cache" } : { Accept: accept, "User-Agent": UA };
}

export async function fetchPlainText(deps: Deps, url: string, fresh = false): Promise<RouteAnswer> {
  const r = await httpCall(deps, url, {
    headers: plainHeaders("text/markdown, text/plain;q=0.9, */*;q=0.5", fresh),
    redirect: "follow",
  }, deps.fetchTimeoutMs);
  if (r.kind !== "response") return r.kind === "timeout" ? r : { kind: "error", detail: r.detail };
  const ok = r.status >= 200 && r.status < 300;
  if (ok && !TEXT_TYPES.test(r.contentType)) return { kind: "error", detail: "not-text" };
  return { kind: "page", status: r.status, text: ok ? indentJson(r.body, r.contentType) : r.body.slice(0, 2999), title: "", contentType: r.contentType };
}

/** Text, markdown, JSON, XML or HTML. Anything else (images, archives, octet-stream) is not a page. */
export function isTextType(contentType: string): boolean {
  return /^(text\/|application\/(xhtml\+xml|xml|json|[\w.+-]*\+(json|xml)|x-yaml|yaml|javascript|x-ndjson)\b)/i.test(contentType.trim());
}

/** Step 9: any page, HTML reduced to text. */
export async function fetchPlainHtml(deps: Deps, url: string, fresh = false): Promise<RouteAnswer> {
  const r = await httpCall(deps, url, {
    headers: plainHeaders("text/html, text/markdown;q=0.9, */*;q=0.5", fresh),
    redirect: "follow",
  }, deps.fetchTimeoutMs);
  if (r.kind !== "response") return r.kind === "timeout" ? r : { kind: "error", detail: r.detail };
  if (/^application\/pdf/i.test(r.contentType)) return { kind: "error", detail: "pdf" };
  const sniffHtml = /^\s*<(!doctype|html)/i.test(r.body);
  if (!isTextType(r.contentType) && !(r.contentType === "" && sniffHtml)) return { kind: "error", detail: "not-text" };
  const isHtml = /html/i.test(r.contentType) || sniffHtml;
  const text = isHtml ? htmlToText(r.body) : r.body;
  return { kind: "page", status: r.status, text, title: isHtml ? htmlTitle(r.body) : "", contentType: r.contentType };
}

export const BROWSER_TITLE_TIMEOUT_MS = 10_000;
/** The session close after the route: it runs after the answer is given, and the next queued call waits for it. */
export const BROWSER_CLOSE_TIMEOUT_MS = 5_000;

let browserQueue: Promise<unknown> = Promise.resolve();

/** agent-browser with one session per process; calls are serialised so parallel URLs do not share a tab. */
export function fetchBrowser(deps: Deps, url: string, wait: number | null): Promise<RouteAnswer> {
  // One deadline from dispatch: the wait in the queue, probe, open, wait, title and body share fetchTimeoutMs,
  // and no step starts once it has passed (a call whose time ran out in the queue runs nothing).
  const deadline = deps.now() + deps.fetchTimeoutMs;
  const left = () => deadline - deps.now();
  const over = () => left() <= 0 || deps.signal?.aborted === true;
  let answered!: (a: RouteAnswer) => void;
  let failed!: (e: unknown) => void;
  const answer = new Promise<RouteAnswer>((res, rej) => {
    answered = res;
    failed = rej;
  });
  // The session close is no part of the answer: the caller gets the page (or timeout) at once, and the queue
  // holds the next call until the close ends (bounded by BROWSER_CLOSE_TIMEOUT_MS), so tabs are never shared.
  const close = async (session: string) => {
    await deps.exec("agent-browser", ["--session", session, "close"], BROWSER_CLOSE_TIMEOUT_MS);
  };
  const run = async (): Promise<void> => {
    const session = `web-${deps.pid}`;
    if (over()) {
      answered({ kind: "timeout" });
      return;
    }
    let opened = false;
    try {
      const r = await steps(session, () => {
        opened = true;
      });
      answered(r);
    } catch (e) {
      failed(e);
    } finally {
      if (opened) await close(session).catch(() => undefined);
    }
  };
  const steps = async (session: string, markOpened: () => void): Promise<RouteAnswer> => {
    // The browser reports no HTTP status: probe it by plain HTTP first, so a 404 or 410 ends as missing.
    const probe = await httpCall(deps, url, { headers: { Accept: "text/html, */*;q=0.5", "User-Agent": UA }, redirect: "follow" }, left());
    if (probe.kind === "response" && (probe.status === 404 || probe.status === 410)) {
      return { kind: "page", status: probe.status, text: "", title: "" };
    }
    if (over()) return { kind: "timeout" };
    {
      markOpened();
      const open = await deps.exec("agent-browser", ["--session", session, "open", url], left(), deps.signal);
      if (open.timedOut || over()) return { kind: "timeout" };
      if (open.code !== 0) return { kind: "error", detail: "browser-open" };
      if (wait !== null) {
        if (wait >= left()) return { kind: "timeout" };
        const w = await deps.exec("agent-browser", ["--session", session, "wait", String(wait)], left(), deps.signal);
        if (w.timedOut || over()) return { kind: "timeout" };
        if (w.code !== 0) return { kind: "error", detail: "browser-wait" };
      }
      const title = await deps.exec("agent-browser", ["--session", session, "get", "title"], Math.min(BROWSER_TITLE_TIMEOUT_MS, left()), deps.signal);
      if (title.timedOut || over()) return { kind: "timeout" };
      const body = await deps.exec("agent-browser", ["--session", session, "get", "text", "body"], left(), deps.signal);
      if (body.timedOut || over()) return { kind: "timeout" };
      if (body.code !== 0) return { kind: "error", detail: "browser-text" };
      return { kind: "page", status: 200, text: body.stdout.trim(), title: title.code === 0 ? title.stdout.trim() : "" };
    }
  };
  const p = browserQueue.then(run, run);
  browserQueue = p.catch(() => undefined);
  return answer;
}

/**
 * bird, always with --backend fxtwitter (never the owner's X login): read for a status link, user-tweets
 * for a profile (handle given). A profile that bird cannot read is a failure, not missing: FxTwitter
 * sometimes answers "no profile" for an account that exists, so the other routes still run.
 */
export async function fetchBird(deps: Deps, url: string, handle: string | null = null, provider = "bird"): Promise<RouteAnswer> {
  const args = handle === null ? ["--backend", "fxtwitter", "read", url, "--plain"] : ["--backend", "fxtwitter", "user-tweets", handle, "--plain"];
  const r = await deps.exec("bird", args, deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut) return { kind: "timeout" };
  if (r.code !== 0 && /\b429\b|rate limit/i.test(r.stderr)) return { kind: "error", detail: "provider-http429", waitMs: decide429(deps, provider, retryAfterIn(r.stderr)) };
  if (r.code !== 0 && handle !== null) return { kind: "error", detail: "bird-error" };
  if (r.code !== 0) {
    if (/not found|404|does not exist/i.test(r.stderr + r.stdout)) return { kind: "page", status: 404, text: "", title: "" };
    return { kind: "error", detail: "bird-error" };
  }
  const text = r.stdout.trim();
  const firstLine = text.split("\n").find((l) => l.trim().length > 0) ?? "";
  return { kind: "page", status: 200, text, title: firstLine.replace(/:$/, "").trim() };
}

// ---------- providers added in the provider round (2026-12-18) ----------

function parseLooseJson(out: string): unknown {
  const i = out.indexOf("{");
  return i === -1 ? undefined : parseJson(out.slice(i));
}

/** One Monid endpoint run through the monid CLI with its stored login (CLI 0.1.7 reads no key variable). */
export async function monidRun(deps: Deps, provider: string, endpoint: string, args: { input?: unknown; query?: unknown }, timeoutMs: number): Promise<{ kind: "ok"; status: number; output: unknown } | { kind: "timeout" } | { kind: "error"; detail: string }> {
  const a = ["run", "-p", provider, "-e", endpoint, "-w", String(Math.max(5, Math.floor(timeoutMs / 1000) - 2)), "-j"];
  if (args.input !== undefined) a.push("-i", JSON.stringify(args.input));
  if (args.query !== undefined) a.push("--query", JSON.stringify(args.query));
  const r = await deps.exec("monid", a, timeoutMs, deps.signal);
  if (r.timedOut) return { kind: "timeout" };
  const j = parseLooseJson(r.stdout) as { status?: unknown; providerResponse?: { httpStatus?: number }; output?: unknown } | undefined;
  if (!j || typeof j !== "object") return { kind: "error", detail: r.code === 0 ? "monid-bad-answer" : "monid-error" };
  const status = typeof j.providerResponse?.httpStatus === "number" ? j.providerResponse.httpStatus : 0;
  // A failed run is never evidence: only exit 0 with a completed run gives output. A refusal (non-2xx) is
  // kept as its status so the caller can fall back (and wait after a 429).
  if (status !== 0 && (status < 200 || status >= 300)) return { kind: "ok", status, output: undefined };
  if (r.code !== 0 || (j.status !== undefined && j.status !== "COMPLETED")) return { kind: "error", detail: "monid-run-failed" };
  return { kind: "ok", status: status || 200, output: j.output };
}

/** Monid context.dev /web/search ($0.002 a call in the replay). */
export async function searchMonid(deps: Deps, provider: string, q: SearchRequest): Promise<SearchCall> {
  const r = await monidRun(deps, "context.dev", "/web/search", { input: { query: siteQuery(q), numResults: Math.max(q.n, 5) } }, deps.searchTimeoutMs);
  if (r.kind === "timeout") return { kind: "skip", http: "timeout" };
  if (r.kind === "error") return { kind: "skip", http: r.detail };
  if (r.status < 200 || r.status >= 300) return { kind: "skip", http: String(r.status), waitMs: r.status === 429 ? decide429(deps, provider, null) : undefined };
  const o = r.output as { results?: Array<Record<string, unknown>>; data?: Array<Record<string, unknown>> } | undefined;
  const list = o?.results ?? o?.data;
  if (!Array.isArray(list)) return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.publishedDate ?? x.date ?? x.published_date), snippet: str(x.snippet ?? x.description ?? x.text) })) };
}

/** Monid context.dev /web/scrape/markdown, or tinyfish /free/fetch for the monid-tinyfish type. */
export async function fetchMonid(deps: Deps, url: string, free: boolean, provider = free ? "monid-tinyfish" : "monid", fresh = false): Promise<RouteAnswer> {
  // Freshness fields from `monid inspect` (2026-12-18): tinyfish ttl in seconds, context.dev maxAgeMs; 0 is a live read.
  const r = free
    ? await monidRun(deps, "tinyfish", "/free/fetch", { input: { urls: [url], ttl: readerMaxAge(fresh) } }, deps.fetchTimeoutMs)
    : await monidRun(deps, "context.dev", "/web/scrape/markdown", { query: { url, maxAgeMs: readerMaxAge(fresh) * 1000 } }, deps.fetchTimeoutMs);
  if (r.kind !== "ok") return r;
  if (r.status < 200 || r.status >= 300) return { kind: "error", detail: `provider-http${r.status}`, waitMs: r.status === 429 ? decide429(deps, provider, null) : undefined };
  const o = r.output as Record<string, unknown> | undefined;
  if (free) {
    const hit = (o?.results as Array<Record<string, unknown>> | undefined)?.[0];
    if (!hit) return { kind: "error", detail: "provider-error" };
    const text = typeof hit.text === "string" ? hit.text : hit.text == null ? "" : JSON.stringify(hit.text);
    return { kind: "page", status: 200, text, title: str(hit.title) };
  }
  const md = o?.markdown;
  if (typeof md !== "string") return { kind: "error", detail: "provider-error" };
  const title = /^#\s+(.+)$/m.exec(md)?.[1] ?? "";
  return { kind: "page", status: 200, text: md, title };
}

/** Fills {url} {out} {query} {n} in a command line. */
export function fillArgs(argv: string[], vars: Record<string, string>): string[] {
  return argv.map((a) => a.replace(/\{(url|out|query|n)\}/g, (m, k: string) => vars[k] ?? m));
}

function scratchFile(deps: Deps): { dir: string; out: string } {
  const base = tempBase(deps.env);
  // No absolute temp folder: the command does not write a scratch file into the working directory.
  if (base === null) throw new Error("no absolute temp folder (TMPDIR, TEMP, TMP)");
  const dir = mkdtempSync(join(base, "web-cmd-"));
  return { dir, out: join(dir, "page.md") };
}

export const SCRAPLING_FETCH = ["scrapling", "extract", "get", "{url}", "{out}"];

/**
 * A command provider's fetch (Scrapling is one, with SCRAPLING_FETCH): the program writes the page to {out}
 * (or prints it when the line has no {out}). Exit code not 0 or no text is a failure.
 */
export async function fetchCommand(deps: Deps, provider: string, url: string): Promise<RouteAnswer> {
  const e = entryOf(deps, provider);
  const argv = e?.fetch ?? (e?.type === "scrapling" ? SCRAPLING_FETCH : null);
  if (!argv) return { kind: "error", detail: "no-command" };
  const { dir, out } = scratchFile(deps);
  try {
    const args = fillArgs(argv, { url, out });
    const r = await deps.exec(args[0]!, args.slice(1), deps.fetchTimeoutMs, deps.signal);
    if (r.timedOut) return { kind: "timeout" };
    let text = "";
    if (argv.some((a) => a.includes("{out}"))) {
      try {
        text = readFileSync(out, "utf8");
      } catch {
        text = "";
      }
    } else text = r.stdout;
    // Only a command that ended well counts: partial output of a failed run is no page.
    if (r.code !== 0) return { kind: "error", detail: "command-error" };
    if (text.trim() === "") return { kind: "error", detail: "command-empty" };
    const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? "";
    return { kind: "page", status: 200, text: text.trim(), title };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A command provider's search: the program prints (or writes to {out}) JSON hits: a list, or {results: [...]}, of {title, url, date?, snippet?}. */
export async function searchCommand(deps: Deps, provider: string, q: SearchRequest): Promise<SearchCall> {
  const e = entryOf(deps, provider);
  if (!e?.search) return { kind: "skip", http: "no-command" };
  const { dir, out } = scratchFile(deps);
  try {
    const args = fillArgs(e.search, { query: siteQuery(q), out, n: String(q.n) });
    const r = await deps.exec(args[0]!, args.slice(1), deps.searchTimeoutMs, deps.signal);
    if (r.timedOut) return { kind: "skip", http: "timeout" };
    let raw = r.stdout;
    if (e.search.some((a) => a.includes("{out}"))) {
      try {
        raw = readFileSync(out, "utf8");
      } catch {
        raw = "";
      }
    }
    if (r.code !== 0) return { kind: "skip", http: "command-error" };
    const j = parseJson(raw.trim()) as unknown;
    const list = Array.isArray(j) ? j : (j as { results?: unknown } | undefined)?.results;
    if (!Array.isArray(list)) return { kind: "skip", http: "bad-answer" };
    return { kind: "hits", hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.date), snippet: str(x.snippet) })) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const POLITE = (deps: Deps) => (deps.env.RESEARCH_SKILL_MAILTO ? { "User-Agent": `research-skill (mailto:${deps.env.RESEARCH_SKILL_MAILTO})` } : { "User-Agent": "research-skill" });

/** Semantic Scholar paper search (free; a key raises the rate limit). The hit links to the DOI when there is one. */
export async function searchSemanticScholar(deps: Deps, provider: string, q: SearchRequest): Promise<SearchCall> {
  const params = new URLSearchParams({ query: q.query, limit: String(q.n), fields: "title,url,year,publicationDate,externalIds,abstract,venue,citationCount" });
  if (q.since || q.until) params.set("publicationDateOrYear", `${q.since ?? ""}:${q.until ?? ""}`);
  const u = `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
  const call = (key: string | null, d: Deps) => httpCall(d, u, { headers: { ...POLITE(deps), ...(key ? { "x-api-key": key } : {}) } }, deps.searchTimeoutMs);
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (k, d) => call(k, d));
  const skip = skipOf(r);
  if (skip) return skip;
  const body = parseJson((r as { body: string }).body) as { data?: Array<Record<string, unknown>> } | undefined;
  if (!body || !Array.isArray(body.data)) return { kind: "skip", http: "bad-answer" };
  return {
    kind: "hits",
    hits: validHits(body.data, (x) => {
      const doi = str((x.externalIds as Record<string, unknown> | undefined)?.DOI);
      const meta = [str(x.venue), typeof x.citationCount === "number" ? `${x.citationCount} citations` : "", doi ? `doi:${doi}` : ""].filter(Boolean).join("; ");
      // A year without a day stays a year (in the snippet), never a made-up January 1.
      const year = typeof x.year === "number" ? String(x.year) : "";
      const date = toDate(x.publicationDate);
      return { title: str(x.title), url: doi ? `https://doi.org/${doi}` : str(x.url), date, snippet: [date === null && year ? `year ${year}` : "", meta, str(x.abstract)].filter(Boolean).join(" | ") };
    }),
  };
}

/** OpenAlex works search (free, no key; mailto puts calls in the polite pool). */
export async function searchOpenAlex(deps: Deps, q: SearchRequest, provider = "openalex"): Promise<SearchCall> {
  const params = new URLSearchParams({ search: q.query, "per-page": String(q.n) });
  const filters: string[] = [];
  if (q.since) filters.push(`from_publication_date:${q.since}`);
  if (q.until) filters.push(`to_publication_date:${q.until}`);
  if (filters.length > 0) params.set("filter", filters.join(","));
  if (deps.env.RESEARCH_SKILL_MAILTO) params.set("mailto", deps.env.RESEARCH_SKILL_MAILTO);
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.openalex.org/works?${params}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
  const skip = skipOf(r);
  if (skip) return skip;
  const body = parseJson((r as { body: string }).body) as { results?: Array<Record<string, unknown>> } | undefined;
  if (!body || !Array.isArray(body.results)) return { kind: "skip", http: "bad-answer" };
  return {
    kind: "hits",
    hits: validHits(body.results, (x) => {
      const doi = str(x.doi);
      const loc = x.primary_location as { source?: { display_name?: string } } | undefined;
      const meta = [str(loc?.source?.display_name), typeof x.cited_by_count === "number" ? `${x.cited_by_count} citations` : "", x.is_retracted === true ? "RETRACTED" : ""].filter(Boolean).join("; ");
      return { title: str(x.title ?? x.display_name), url: doi || str(x.id), date: toDate(x.publication_date), snippet: meta };
    }),
  };
}

export interface RetractionResult {
  doi: string;
  status: "retracted" | "notice" | "none" | "not-found" | "error";
  notices: Array<{ type: string; doi: string; date: string | null }>;
  detail: string;
  /** After a 429: the wait before the next DOI, decided by the call machine. */
  waitMs?: number;
}

/** Most pages of 100 notices read for one DOI; more is an incomplete check (status error). */
export const CROSSREF_MAX_PAGES = 10;

/**
 * Crossref retraction check for one DOI: every notice that updates it (filter updates:DOI, paged with a
 * cursor to the end, which covers the Retraction Watch data Crossref holds), then the work itself. Any
 * failed, throttled or malformed answer is status error: an incomplete check never reads as clean.
 */
export async function checkRetraction(deps: Deps, rawDoi: string): Promise<RetractionResult> {
  const doi = rawDoi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:/i, "").trim();
  const mailto = deps.env.RESEARCH_SKILL_MAILTO ? `&mailto=${encodeURIComponent(deps.env.RESEARCH_SKILL_MAILTO)}` : "";
  const fail = (detail: string, waitMs?: number): RetractionResult => ({ doi, status: "error", notices: [], detail, waitMs });
  // Conclusive only on positive evidence: every page read to Crossref's own total, every notice well formed
  // and naming this DOI, and (for "none") a work record for this very DOI. Anything else is status error.
  const items: Array<Record<string, unknown>> = [];
  let cursor = "*";
  let total: number | null = null;
  for (let page = 0; ; page++) {
    if (page >= CROSSREF_MAX_PAGES) return fail(`more than ${CROSSREF_MAX_PAGES * 100} notices; check incomplete`);
    const r = await withKey(deps, "crossref", deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.crossref.org/v1/works?filter=updates:${encodeURIComponent(doi)}&rows=100&cursor=${encodeURIComponent(cursor)}${mailto}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
    if (r.kind !== "response") return fail(r.kind === "timeout" ? "timeout" : r.detail);
    if (r.status !== 200) return fail(`http${r.status}`, r.waitMs);
    const body = parseJson(r.body) as { message?: { items?: unknown; "next-cursor"?: unknown; "total-results"?: unknown } } | undefined;
    const got = body?.message?.items;
    const t = body?.message?.["total-results"];
    if (!Array.isArray(got) || got.some((x) => !isRec(x)) || typeof t !== "number" || !Number.isInteger(t) || t < 0) return fail("bad-answer");
    if (total !== null && t !== total) return fail("total changed between pages; check incomplete");
    total = t;
    items.push(...(got as Array<Record<string, unknown>>));
    if (items.length > total) return fail("more notices than Crossref's total; check incomplete");
    if (items.length === total) break;
    const next = body?.message?.["next-cursor"];
    if (got.length === 0 || typeof next !== "string" || next === "" || next === cursor) return fail(`${items.length} of ${total} notices and no next page; check incomplete`);
    cursor = next;
  }
  const notices: RetractionResult["notices"] = [];
  const target = doi.toLowerCase();
  for (const it of items) {
    const ups = it["update-to"];
    if (!Array.isArray(ups) || ups.some((u) => !isRec(u))) return fail("bad-answer: a notice without update-to");
    const mine = (ups as Array<Record<string, unknown>>).filter((u) => str(u.DOI).toLowerCase() === target);
    if (mine.length === 0) return fail("bad-answer: a notice that does not name this DOI");
    for (const u of mine) {
      const type = str(u.type).trim();
      const noticeDoi = str(it.DOI).trim();
      if (type === "" || noticeDoi === "") return fail("bad-answer: a notice without type or DOI");
      let date: string | null = null;
      if (u.updated !== undefined) {
        const parts = (u.updated as { "date-parts"?: unknown } | undefined)?.["date-parts"];
        const first = Array.isArray(parts) && Array.isArray(parts[0]) ? (parts[0] as unknown[]) : null;
        date = crossrefDate(first);
        if (date === null) return fail("bad-answer: a notice date");
      }
      notices.push({ type, doi: noticeDoi, date });
    }
  }
  if (notices.length === 0) {
    const w = await withKey(deps, "crossref", deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.crossref.org/v1/works/${encodeURIComponent(doi)}${mailto ? `?${mailto.slice(1)}` : ""}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
    if (w.kind !== "response") return fail(w.kind === "timeout" ? "timeout" : w.detail);
    if (w.status === 404) return { doi, status: "not-found", notices: [], detail: "crossref has no such DOI" };
    if (w.status !== 200) return fail(`work http${w.status}`, w.waitMs);
    const wb = parseJson(w.body) as { message?: unknown } | undefined;
    if (!isRec(wb?.message) || str(wb.message.DOI).toLowerCase() !== target) return fail("bad-answer: the work record is not this DOI");
    return { doi, status: "none", notices: [], detail: "no retraction or correction notice in Crossref" };
  }
  const retracted = notices.some((n) => /retract|withdraw|removal/i.test(n.type));
  return { doi, status: retracted ? "retracted" : "notice", notices, detail: notices.map((n) => `${n.type} ${n.doi}${n.date ? ` ${n.date}` : ""}`).join("; ") };
}

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** An http(s) URL with a real host (parsed, not a prefix check), in its normal form; null otherwise. */
export function webUrl(v: string): string | null {
  if (/\s/.test(v.trim())) return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!/^[a-z0-9.-]+\.[a-z0-9-]+$|^\[[0-9a-f:]+\]$/i.test(u.hostname) || u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}

/** Rows with a valid http(s) URL (normalised); the rest of a malformed list is dropped. */
export function validHits(list: unknown[], map: (x: Record<string, unknown>) => SearchHit): SearchHit[] {
  return list.filter(isRec).map(map).flatMap((h) => {
    const url = webUrl(h.url);
    return url === null ? [] : [{ ...h, url }];
  });
}

let birdLogin: Promise<boolean> | null = null;

/** bird check: are the owner's X cookies there? Asked once per process; makes no request to X. */
export function birdLoggedIn(deps: Deps, timeoutMs = 15_000): Promise<boolean> {
  if (!birdLogin) birdLogin = deps.exec("bird", ["check"], timeoutMs, deps.signal).then((r) => r.code === 0);
  return birdLogin;
}

/** For tests: forget the cached bird check. */
export function resetBirdLogin(): void {
  birdLogin = null;
}

/**
 * X post search through bird: only when bird check finds the owner's login; read only, exactly one page
 * (--all --max-pages 1, cut to n here), the query after -- so it is never read as an option.
 */
export async function searchBird(deps: Deps, q: SearchRequest, provider = "bird"): Promise<SearchCall> {
  // One time budget for the login check and the search together.
  const deadline = deps.now() + deps.searchTimeoutMs;
  if (!(await birdLoggedIn(deps, Math.min(15_000, deps.searchTimeoutMs)))) return { kind: "skip", http: "no-login" };
  const left = deadline - deps.now();
  if (left <= 0) return { kind: "skip", http: "timeout" };
  const r = await deps.exec("bird", ["search", "--all", "--max-pages", "1", "--json", "--", q.query], left, deps.signal);
  if (r.timedOut) return { kind: "skip", http: "timeout" };
  if (r.code !== 0) {
    if (/missing required credentials|auth_token/i.test(r.stderr)) return { kind: "skip", http: "no-login" };
    if (/\b429\b|rate limit/i.test(r.stderr)) return { kind: "skip", http: "429", waitMs: decide429(deps, provider, retryAfterIn(r.stderr)) };
    return { kind: "skip", http: "bird-error" };
  }
  const j = parseJson(r.stdout.trim()) as unknown;
  const list = Array.isArray(j) ? j : isRec(j) ? (j.tweets ?? j.data) : undefined;
  if (!Array.isArray(list)) return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, xHit).slice(0, q.n) };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** An ISO date, or X's legacy created_at ("Wed Oct 10 20:19:24 +0000 2018"), as YYYY-MM-DD (UTC). */
export function xDate(v: unknown): string | null {
  const iso = toDate(v);
  if (iso) return iso;
  if (typeof v !== "string") return null;
  const m = /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-]\d{4}) (\d{4})$/.exec(v.trim());
  if (!m) return null;
  const mon = MONTHS.indexOf(m[1]!.toLowerCase());
  if (mon === -1 || !isCalendarDay(Number(m[7]), mon + 1, Number(m[2]))) return null;
  if (Number(m[3]) > 23 || Number(m[4]) > 59 || Number(m[5]) > 60 || Number(m[6]!.slice(1, 3)) > 23 || Number(m[6]!.slice(3)) > 59) return null;
  // The sign comes from the character itself, so -0030 is thirty minutes west, not east.
  const sign = m[6]!.startsWith("-") ? -1 : 1;
  const off = sign * (Number(m[6]!.slice(1, 3)) * 60 + Number(m[6]!.slice(3))) * 60_000;
  const t = Date.UTC(Number(m[7]), mon, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])) - off;
  return new Date(t).toISOString().slice(0, 10);
}

function xHit(x: Record<string, unknown>): SearchHit {
  const author = isRec(x.author) ? x.author : {};
  const user = str(author.username ?? author.screen_name ?? x.username);
  const id = str(x.id ?? x.id_str);
  const url = str(x.url) || (user && id ? `https://x.com/${user}/status/${id}` : "");
  return { title: user ? `@${user}` : "X post", url, date: xDate(x.createdAt ?? x.created_at ?? x.date), snippet: str(x.text ?? x.full_text) };
}

/** The whole Retry-After value printed in a CLI's error output (seconds or an HTTP date), or null. */
export function retryAfterIn(text: string): string | null {
  return /^retry-after:\s*(.+?)\s*$/im.exec(text)?.[1] ?? null;
}

/** Public X search through browse-x (no login; it reads through mdfromx.com). A 429 or 503 keeps its Retry-After. */
export async function searchBrowseX(deps: Deps, q: SearchRequest, provider = "browse-x"): Promise<SearchCall> {
  const f = browseXScript(deps);
  if (f === null) return { kind: "skip", http: "no-tool" };
  // browse-x takes no "--": the query goes first, right after the subcommand.
  const r = await deps.exec("bun", [f, "search", q.query, "--json", "--limit", String(Math.min(q.n, 20))], deps.searchTimeoutMs, deps.signal);
  if (r.timedOut) return { kind: "skip", http: "timeout" };
  if (r.code !== 0) {
    const code = /HTTP (\d{3})/.exec(r.stderr)?.[1];
    return { kind: "skip", http: code ?? "browse-x-error", waitMs: code === "429" ? decide429(deps, provider, retryAfterIn(r.stderr)) : undefined };
  }
  const j = parseJson(r.stdout.trim()) as unknown;
  const list = Array.isArray(j) ? j : isRec(j) ? (j.posts ?? j.tweets ?? j.results) : undefined;
  if (!Array.isArray(list)) return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, xHit) };
}

/** arXiv search through the arXiv API (Atom), newest relevant first; free, no key. */
export async function searchArxiv(deps: Deps, q: SearchRequest, provider = "arxiv"): Promise<SearchCall> {
  const terms = q.query.split(/\s+/).filter(Boolean).map((w) => `all:${w.replace(/[():"]/g, "")}`).join(" AND ");
  const params = new URLSearchParams({ search_query: terms, start: "0", max_results: String(q.n), sortBy: "relevance" });
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://export.arxiv.org/api/query?${params}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
  const skip = skipOf(r);
  if (skip) return skip;
  const body = (r as { body: string }).body;
  if (!/<feed[\s>]/.test(body)) return { kind: "skip", http: "bad-answer" };
  const entries = body.split("<entry>").slice(1);
  const tag = (e: string, t: string) => (new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(e)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const hits = entries.map((e) => {
    const id = tag(e, "id").replace(/^http:/, "https:");
    const absId = /arxiv\.org\/abs\/([^v\s]+)/.exec(id)?.[1] ?? "";
    const date = toDate(tag(e, "published"));
    const authors = [...e.matchAll(/<name>([^<]+)<\/name>/g)].map((m) => m[1]!.trim());
    const who = authors.length > 2 ? `${authors[0]} et al.` : authors.join(", ");
    const overview = absId ? `overview: https://alphaxiv.org/overview/${absId}` : "";
    return { title: tag(e, "title"), url: id, date, snippet: [who, overview, tag(e, "summary")].filter(Boolean).join(" | ") };
  });
  return { kind: "hits", hits: hits.flatMap((h) => { const u = webUrl(h.url); return u !== null && arxivId(u) !== null && /^https:\/\/arxiv\.org\/abs\//.test(u) ? [{ ...h, url: u }] : []; }) };
}

/**
 * The arXiv id of a paper link: host arxiv.org (abs, pdf) or alphaxiv.org (abs, overview) and exactly one id
 * segment as the path (a version suffix allowed). Text inside a query never counts.
 */
export function arxivId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  const m = /^\/(abs|pdf|overview)\/(\d{4}\.\d{4,5})(v\d+)?(\.pdf)?\/?$/.exec(u.pathname);
  if (!m) return null;
  if (host === "arxiv.org" && (m[1] === "abs" || m[1] === "pdf")) return m[2]!;
  if (host === "alphaxiv.org" && (m[1] === "abs" || m[1] === "overview") && !m[4]) return m[2]!;
  return null;
}

/** AlphaXiv's overview of an arXiv paper through the research skill's alphaxiv.sh (a pointer to the paper, not the paper). */
export async function fetchAlphaxiv(deps: Deps, url: string): Promise<RouteAnswer> {
  const id = arxivId(url);
  if (id === null) return { kind: "error", detail: "not-arxiv" };
  const f = alphaxivScript(deps);
  if (f === null) return { kind: "error", detail: "no-tool" };
  const r = await deps.exec("bash", [f, "overview", id], deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut) return { kind: "timeout" };
  if (r.code !== 0 || r.stdout.trim() === "") return { kind: "error", detail: "alphaxiv-error" };
  const text = r.stdout.trim();
  return { kind: "page", status: 200, text, title: (text.split("\n").find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").slice(0, 200) };
}

/** One X post or profile through browse-x (public, no login), as markdown. */
export async function fetchBrowseX(deps: Deps, url: string, provider = "browse-x"): Promise<RouteAnswer> {
  const f = browseXScript(deps);
  if (f === null) return { kind: "error", detail: "no-tool" };
  const r = await deps.exec("bun", [f, url, "--format", "markdown"], deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut) return { kind: "timeout" };
  if (r.code !== 0) {
    const code = /HTTP (\d{3})/.exec(r.stderr)?.[1];
    if (code === "404" || code === "410") return { kind: "page", status: Number(code), text: "", title: "" };
    if (code !== undefined) return { kind: "error", detail: `provider-http${code}`, waitMs: code === "429" ? decide429(deps, provider, retryAfterIn(r.stderr)) : undefined };
    return { kind: "error", detail: "browse-x-error" };
  }
  const text = r.stdout.trim();
  return { kind: "page", status: 200, text, title: (text.split("\n").find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").slice(0, 200) };
}
