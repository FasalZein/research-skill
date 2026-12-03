// Provider detection, key choice and the provider calls. Every network call
// goes through deps.http; every program call through deps.exec.
import { htmlTitle, htmlToText } from "./html.ts";
import type { Deps, RouteAnswer, SearchProvider } from "./types.ts";

export const KEY_VARS: Record<SearchProvider, string> = {
  exa: "EXA_API_KEY",
  tinyfish: "TINYFISH_API_KEY",
  firecrawl: "FIRECRAWL_API_KEY",
};

export function keysOf(deps: Deps, provider: SearchProvider): string[] {
  return (deps.env[KEY_VARS[provider]] ?? "").split(",").map((k) => k.trim()).filter((k) => k.length > 0);
}

export function allKeys(deps: Deps): string[] {
  return (["exa", "tinyfish", "firecrawl"] as const).flatMap((p) => keysOf(deps, p));
}

/** Replaces every configured key value with *** so no key can reach the output or the cache. */
export function makeRedactor(deps: Deps): (s: string) => string {
  const keys = allKeys(deps).filter((k) => k.length >= 4);
  return (s) => keys.reduce((acc, k) => acc.split(k).join("***"), s);
}

export function isConfigured(deps: Deps, provider: SearchProvider): boolean {
  return keysOf(deps, provider).length > 0;
}

export interface Config {
  exa: boolean;
  tinyfish: boolean;
  firecrawl: boolean;
  browser: boolean;
  bird: boolean;
}

export function detect(deps: Deps): Config {
  return {
    exa: isConfigured(deps, "exa"),
    tinyfish: isConfigured(deps, "tinyfish"),
    firecrawl: isConfigured(deps, "firecrawl"),
    browser: deps.which("agent-browser"),
    bird: deps.which("bird"),
  };
}

export type HttpResult =
  | { kind: "response"; status: number; contentType: string; body: string }
  | { kind: "timeout" }
  | { kind: "error"; detail: string };

function isTimeout(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

export async function httpCall(deps: Deps, url: string, init: RequestInit, timeoutMs: number): Promise<HttpResult> {
  try {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = deps.signal ? AbortSignal.any([timeout, deps.signal]) : timeout;
    const res = await deps.http(url, { ...init, signal });
    const body = await res.text();
    return { kind: "response", status: res.status, contentType: res.headers.get("content-type") ?? "", body };
  } catch (e) {
    if (isTimeout(e)) return { kind: "timeout" };
    return { kind: "error", detail: "network" };
  }
}

/**
 * One call with a random key; on 401 or 402 one retry with another key
 * (spec "Providers"). No state file, no lock.
 */
export async function withKey(
  deps: Deps,
  provider: SearchProvider,
  call: (key: string) => Promise<HttpResult>,
): Promise<HttpResult> {
  const keys = keysOf(deps, provider);
  if (keys.length === 0) throw new Error(`withKey: ${KEY_VARS[provider]} is not set`);
  const first = Math.floor(deps.random() * keys.length) % keys.length;
  const r = await call(keys[first]!);
  if (r.kind === "response" && (r.status === 401 || r.status === 402) && keys.length > 1) {
    const others = keys.filter((_, i) => i !== first);
    return call(others[Math.floor(deps.random() * others.length) % others.length]!);
  }
  return r;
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
  | { kind: "skip"; http: string };

function siteQuery(q: SearchRequest): string {
  if (q.domains.length === 0) return q.query;
  return `${q.query} ${q.domains.map((d) => `site:${d}`).join(" OR ")}`;
}

function toDate(v: unknown): string | null {
  if (typeof v !== "string" || v.length < 10) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v);
  return m ? m[1]! : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function skipOf(r: HttpResult): SearchCall | null {
  if (r.kind === "timeout") return { kind: "skip", http: "timeout" };
  if (r.kind === "error") return { kind: "skip", http: r.detail };
  if (r.status < 200 || r.status >= 300) return { kind: "skip", http: String(r.status) };
  return null;
}

export async function searchWith(deps: Deps, provider: SearchProvider, q: SearchRequest): Promise<SearchCall> {
  const t = deps.searchTimeoutMs;
  if (provider === "exa") {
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
    const r = await withKey(deps, "exa", (key) =>
      httpCall(deps, "https://api.exa.ai/search", {
        method: "POST",
        headers: { "x-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }, t));
    const skip = skipOf(r);
    if (skip) return skip;
    const body = parseJson((r as { body: string }).body) as { results?: Array<Record<string, unknown>> } | undefined;
    if (!body || !Array.isArray(body.results)) return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: body.results.map((x) => ({
        title: str(x.title),
        url: str(x.url),
        date: toDate(x.publishedDate),
        snippet: Array.isArray(x.highlights) ? x.highlights.filter((h) => typeof h === "string").join(" ") : "",
      })),
    };
  }
  if (provider === "tinyfish") {
    const r = await withKey(deps, "tinyfish", (key) =>
      httpCall(deps, `https://api.search.tinyfish.ai?query=${encodeURIComponent(siteQuery(q))}`, {
        method: "GET",
        headers: { "X-API-Key": key },
      }, t));
    const skip = skipOf(r);
    if (skip) return skip;
    const body = parseJson((r as { body: string }).body) as { results?: Array<Record<string, unknown>> } | undefined;
    if (!body || !Array.isArray(body.results)) return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: body.results.map((x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.published_date ?? x.date), snippet: str(x.snippet) })),
    };
  }
  const r = await withKey(deps, "firecrawl", (key) =>
    httpCall(deps, "https://api.firecrawl.dev/v2/search", {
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
    hits: list.map((x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.date ?? x.publishedDate), snippet: str(x.description ?? x.markdown) })),
  };
}

// ---------- fetch routes ----------

function providerError(r: HttpResult): RouteAnswer | null {
  if (r.kind === "timeout") return { kind: "timeout" };
  if (r.kind === "error") return { kind: "error", detail: r.detail };
  // The provider itself refused or broke: that is a provider failure, not the site's status.
  if (r.status < 200 || r.status >= 300) return { kind: "error", detail: `provider-http${r.status}` };
  return null;
}

export async function fetchTinyfish(deps: Deps, url: string): Promise<RouteAnswer> {
  const r = await withKey(deps, "tinyfish", (key) =>
    httpCall(deps, "https://api.fetch.tinyfish.ai", {
      method: "POST",
      headers: { "X-API-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ urls: [url], format: "markdown", links: false, image_links: false }),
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

export async function fetchExa(deps: Deps, url: string): Promise<RouteAnswer> {
  const r = await withKey(deps, "exa", (key) =>
    httpCall(deps, "https://api.exa.ai/contents", {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ urls: [url], text: true }),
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

export async function fetchFirecrawl(deps: Deps, url: string, stealth: boolean, wait: number | null): Promise<RouteAnswer> {
  const payload: Record<string, unknown> = { url, formats: ["markdown"], onlyMainContent: true };
  if (wait !== null) payload.waitFor = wait;
  if (stealth) payload.proxy = "stealth";
  const r = await withKey(deps, "firecrawl", (key) =>
    httpCall(deps, "https://api.firecrawl.dev/v2/scrape", {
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
  if (!body || body.success !== true || !body.data) return { kind: "error", detail: "provider-error" };
  const meta = body.data.metadata ?? {};
  const title = Array.isArray(meta.title) ? (meta.title[0] ?? "") : (meta.title ?? "");
  return { kind: "page", status: typeof meta.statusCode === "number" ? meta.statusCode : 200, text: body.data.markdown ?? "", title };
}

const UA = "Mozilla/5.0 (compatible; web-fetch/1.0; +https://github.com/)";
const TEXT_TYPES = /^(text\/markdown|text\/x-markdown|text\/plain|application\/json|text\/csv|application\/x-yaml|text\/yaml|application\/yaml|application\/xml|text\/xml)/i;

/** Step 3: a text-like URL. Only a markdown, plain text or JSON answer counts as the page. */
export async function fetchPlainText(deps: Deps, url: string): Promise<RouteAnswer> {
  const r = await httpCall(deps, url, {
    headers: { Accept: "text/markdown, text/plain;q=0.9, */*;q=0.5", "User-Agent": UA },
    redirect: "follow",
  }, deps.fetchTimeoutMs);
  if (r.kind !== "response") return r.kind === "timeout" ? r : { kind: "error", detail: r.detail };
  const ok = r.status >= 200 && r.status < 300;
  if (ok && !TEXT_TYPES.test(r.contentType)) return { kind: "error", detail: "not-text" };
  return { kind: "page", status: r.status, text: ok ? r.body : r.body.slice(0, 2999), title: "", contentType: r.contentType };
}

/** Text, markdown, JSON, XML or HTML. Anything else (images, archives, octet-stream) is not a page. */
export function isTextType(contentType: string): boolean {
  return /^(text\/|application\/(xhtml\+xml|xml|json|[\w.+-]*\+(json|xml)|x-yaml|yaml|javascript|x-ndjson)\b)/i.test(contentType.trim());
}

/** Step 9: any page, HTML reduced to text. */
export async function fetchPlainHtml(deps: Deps, url: string): Promise<RouteAnswer> {
  const r = await httpCall(deps, url, {
    headers: { Accept: "text/html, text/markdown;q=0.9, */*;q=0.5", "User-Agent": UA },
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

let browserQueue: Promise<unknown> = Promise.resolve();

/** agent-browser with one session per process; calls are serialised so parallel URLs do not share a tab. */
export function fetchBrowser(deps: Deps, url: string, wait: number | null): Promise<RouteAnswer> {
  const run = async (): Promise<RouteAnswer> => {
    const session = `web-${deps.pid}`;
    const t = deps.fetchTimeoutMs;
    const start = deps.now();
    // The wait counts inside the route's time: later steps get what is left of it.
    const left = () => Math.max(1, t - (deps.now() - start));
    // The browser reports no HTTP status: probe it by plain HTTP first, so a 404 or 410 ends as missing.
    const probe = await httpCall(deps, url, { headers: { Accept: "text/html, */*;q=0.5", "User-Agent": UA }, redirect: "follow" }, t);
    if (probe.kind === "response" && (probe.status === 404 || probe.status === 410)) {
      return { kind: "page", status: probe.status, text: "", title: "" };
    }
    if (deps.signal?.aborted) return { kind: "timeout" };
    try {
      const open = await deps.exec("agent-browser", ["--session", session, "open", url], t, deps.signal);
      if (open.timedOut) return { kind: "timeout" };
      if (open.code !== 0) return { kind: "error", detail: "browser-open" };
      if (wait !== null) {
        if (wait >= left()) return { kind: "timeout" };
        const w = await deps.exec("agent-browser", ["--session", session, "wait", String(wait)], left(), deps.signal);
        if (w.timedOut) return { kind: "timeout" };
        if (w.code !== 0) return { kind: "error", detail: "browser-wait" };
      }
      const title = await deps.exec("agent-browser", ["--session", session, "get", "title"], Math.min(BROWSER_TITLE_TIMEOUT_MS, left()), deps.signal);
      if (title.timedOut) return { kind: "timeout" };
      const body = await deps.exec("agent-browser", ["--session", session, "get", "text", "body"], left(), deps.signal);
      if (body.timedOut) return { kind: "timeout" };
      if (body.code !== 0) return { kind: "error", detail: "browser-text" };
      return { kind: "page", status: 200, text: body.stdout.trim(), title: title.code === 0 ? title.stdout.trim() : "" };
    } finally {
      await deps.exec("agent-browser", ["--session", session, "close"], 15000);
    }
  };
  const p = browserQueue.then(run, run);
  browserQueue = p.catch(() => undefined);
  return p;
}

/**
 * bird, always with --backend fxtwitter (never the owner's X login): read for a status link, user-tweets
 * for a profile (handle given). A profile that bird cannot read is a failure, not missing: FxTwitter
 * sometimes answers "no profile" for an account that exists, so the other routes still run.
 */
export async function fetchBird(deps: Deps, url: string, handle: string | null = null): Promise<RouteAnswer> {
  const args = handle === null ? ["--backend", "fxtwitter", "read", url, "--plain"] : ["--backend", "fxtwitter", "user-tweets", handle, "--plain"];
  const r = await deps.exec("bird", args, deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut) return { kind: "timeout" };
  if (r.code !== 0 && handle !== null) return { kind: "error", detail: "bird-error" };
  if (r.code !== 0) {
    if (/not found|404|does not exist/i.test(r.stderr + r.stdout)) return { kind: "page", status: 404, text: "", title: "" };
    return { kind: "error", detail: "bird-error" };
  }
  const text = r.stdout.trim();
  const firstLine = text.split("\n").find((l) => l.trim().length > 0) ?? "";
  return { kind: "page", status: 200, text, title: firstLine.replace(/:$/, "").trim() };
}
