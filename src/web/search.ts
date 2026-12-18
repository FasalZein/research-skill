// web search: provider order, fallback and output.
import { canDo, entryOf, loaded, makeRedactor, missing, serviceId, type SearchCall, type SearchHit, type SearchRequest, searchWith } from "./providers.ts";
import { type Kind, orderFor } from "./settings.ts";
import type { Deps, SearchProvider } from "./types.ts";

export interface SearchResult {
  provider: SearchProvider | null;
  tried: Array<{ provider: SearchProvider; http: string }>;
  results: SearchHit[];
  requested: number;
  sinceIgnored: boolean;
  untilIgnored: boolean;
  warnings: string[];
  /** Providers of the order not set up here (not run). */
  skipped: string[];
}

export const NO_PROVIDER_MESSAGE =
  "web search: no search provider configured. Set EXA_API_KEY or TINYFISH_API_KEY (TinyFish search is free: https://agent.tinyfish.ai/api-keys), install the monid CLI, or list providers in the settings file (web providers prints its path).";

/** The search order of the profile (and kind), every name, runnable or not. */
export function searchPlan(deps: Deps, kind: Kind | null = null): SearchProvider[] {
  return orderFor(loaded(deps), "search", kind).filter((p) => canDo(deps, p, "search"));
}

/** The providers of the search order that can run here. */
export function searchOrder(deps: Deps, kind: Kind | null = null): SearchProvider[] {
  return searchPlan(deps, kind).filter((p) => missing(deps, p, "search") === null);
}

/** Providers that apply --domain themselves (site: or includeDomains). */
const SITE_FILTERING = ["exa", "tinyfish", "firecrawl", "monid"];

/** Providers whose search honours --since and --until. */
function datesHonoured(deps: Deps, p: string): boolean {
  const t = entryOf(deps, p)?.type;
  return t === "exa" || t === "semanticscholar" || t === "openalex";
}

export async function runSearch(
  deps: Deps,
  q: SearchRequest,
  forced: SearchProvider | null,
  onWarn: (line: string) => void,
  kind: Kind | null = null,
): Promise<SearchResult> {
  const order = forced ? [forced] : searchPlan(deps, kind);
  const tried: SearchResult["tried"] = [];
  const skipped: string[] = [];
  const exhausted = new Set<string>();
  const warnings: string[] = [];
  // Hits are masked whole, before any line is cut short (shapeHit): a cut key would escape the mask.
  const redact = makeRedactor(deps);
  const answered = (p: SearchProvider, hits: SearchHit[]): SearchResult => ({
    provider: p,
    tried,
    results: hits.slice(0, q.n).map((h) => ({ title: redact(h.title), url: redact(h.url), date: h.date, snippet: redact(h.snippet) })),
    requested: q.n,
    sinceIgnored: q.since !== null && !datesHonoured(deps, p),
    untilIgnored: q.until !== null && !datesHonoured(deps, p),
    warnings,
    skipped,
  });
  // Index in tried of the last provider that answered with zero results: when no provider has results it
  // answers the search (results=0, exit 0), also after later providers failed.
  let zeroAt = -1;
  // The one dispatch rule, used for the run and for the warning's trying=: set up, and its service not used up.
  const eligible = (x: SearchProvider) => !exhausted.has(serviceId(deps, x)) && missing(deps, x, "search") === null;
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!;
    if (exhausted.has(serviceId(deps, p))) {
      // Same service as a provider that answered 401/402 (keys used up), 429 or timed out: the next service.
      tried.push({ provider: p, http: "same-service" });
      continue;
    }
    const why = missing(deps, p, "search");
    if (why !== null) {
      // Not set up here: counted in skipped=, named in web providers; no warning line.
      skipped.push(p);
      continue;
    }
    let r: SearchCall;
    try {
      r = await searchWith(deps, p, q);
    } catch {
      r = { kind: "skip", http: "provider-exception" };
    }
    if (r.kind === "hits" && q.domains.length > 0 && !SITE_FILTERING.includes(entryOf(deps, p)?.type ?? "")) {
      // Providers that cannot filter by site (papers, X, commands): keep only hits on the asked hosts.
      const hosts = q.domains.map((d) => d.toLowerCase());
      r = { kind: "hits", hits: r.hits.filter((h) => { try { const host = new URL(h.url).hostname.toLowerCase(); return hosts.some((d) => host === d || host.endsWith(`.${d}`)); } catch { return false; } }) };
    }
    if (r.kind === "skip" && r.waitMs !== undefined) {
      // A 429: the call machine (call-machine.ts) decided the wait; wait it, then the next service.
      const ms = r.waitMs;
      if (ms > 0 && i + 1 < order.length) await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    if (r.kind === "hits" && (r.hits.length > 0 || forced !== null)) return answered(p, r.hits);
    // Zero results go on to the next provider unless --provider forced this one: one provider's index can
    // miss a site another has (exa answered 0 for --domain reddit.com where tinyfish found five threads).
    const zero = r.kind === "hits";
    const http = r.kind === "skip" ? r.http : "0";
    tried.push({ provider: p, http });
    if (/^(401|402|429|timeout)$/.test(http)) exhausted.add(serviceId(deps, p));
    if (zero) zeroAt = tried.length - 1;
    const next = order.slice(i + 1).find(eligible);
    if (next !== undefined || !zero) {
      const line = `WARN provider=${p} ${zero ? "results=0" : `http=${http}`} trying=${next ?? "none"}`;
      warnings.push(line);
      onWarn(line);
    }
  }
  if (zeroAt !== -1) {
    const [z] = tried.splice(zeroAt, 1);
    return answered(z!.provider, []);
  }
  return { provider: null, tried, skipped, results: [], requested: q.n, sinceIgnored: false, untilIgnored: false, warnings };
}

function oneLine(s: string, max: number): string {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}

export function shapeHit(h: SearchHit): SearchHit {
  return { title: oneLine(h.title, 300) || "no title", url: h.url, date: h.date, snippet: oneLine(h.snippet, 300) };
}

export function lastLine(r: SearchResult): string {
  const tried = r.tried.length === 0 ? "-" : r.tried.map((t) => `${t.provider}:${t.http}`).join(",");
  return `# web search provider=${r.provider ?? "none"} results=${r.results.length}/${r.requested} tried=${tried}${r.skipped.length > 0 ? ` skipped=${r.skipped.length}` : ""}${r.sinceIgnored ? " since=ignored" : ""}${r.untilIgnored ? " until=ignored" : ""}`;
}

export function renderSearch(r: SearchResult): string {
  const blocks = r.results.map((raw, i) => {
    const h = shapeHit(raw);
    return `${i + 1}. ${h.title}\n   ${h.url}\n   ${h.date ?? "no date"}\n   ${h.snippet}`;
  });
  return [...blocks, lastLine(r)].join("\n");
}
