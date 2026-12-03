// web search: provider order, fallback and output.
import { isConfigured, type SearchHit, type SearchRequest, searchWith } from "./providers.ts";
import { type Deps, SEARCH_PROVIDERS, type SearchProvider } from "./types.ts";

export interface SearchResult {
  provider: SearchProvider | null;
  tried: Array<{ provider: SearchProvider; http: string }>;
  results: SearchHit[];
  requested: number;
  sinceIgnored: boolean;
  untilIgnored: boolean;
  warnings: string[];
}

export const NO_PROVIDER_MESSAGE =
  "web search: no search provider configured. Set EXA_API_KEY, TINYFISH_API_KEY or FIRECRAWL_API_KEY; TinyFish search is free (https://agent.tinyfish.ai/api-keys).";

export function searchOrder(deps: Deps): SearchProvider[] {
  return SEARCH_PROVIDERS.filter((p) => isConfigured(deps, p));
}

export async function runSearch(
  deps: Deps,
  q: SearchRequest,
  forced: SearchProvider | null,
  onWarn: (line: string) => void,
): Promise<SearchResult> {
  const order = forced ? [forced] : searchOrder(deps);
  const tried: SearchResult["tried"] = [];
  const warnings: string[] = [];
  const answered = (p: SearchProvider, hits: SearchHit[]): SearchResult => ({
    provider: p,
    tried,
    results: hits.slice(0, q.n),
    requested: q.n,
    sinceIgnored: q.since !== null && p !== "exa",
    untilIgnored: q.until !== null && p !== "exa",
    warnings,
  });
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!;
    const r = await searchWith(deps, p, q);
    if (r.kind === "hits" && (r.hits.length > 0 || forced !== null)) return answered(p, r.hits);
    // Zero results go on to the next provider unless --provider forced this one: one provider's index can
    // miss a site another has (exa answered 0 for --domain reddit.com where tinyfish found five threads).
    const http = r.kind === "hits" ? "0" : r.http;
    tried.push({ provider: p, http });
    const line = `WARN provider=${p} ${http === "0" ? "results=0" : `http=${http}`} trying=${order[i + 1] ?? "none"}`;
    if (i + 1 < order.length || http !== "0") {
      warnings.push(line);
      onWarn(line);
    }
  }
  // No provider had results: the last one that answered with zero results answers the search (exit 0, results=0).
  const z = tried.map((t) => t.http).lastIndexOf("0");
  if (z !== -1) {
    const p = tried[z]!.provider;
    tried.splice(z, 1);
    return answered(p, []);
  }
  return { provider: null, tried, results: [], requested: q.n, sinceIgnored: false, untilIgnored: false, warnings };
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
  return `# web search provider=${r.provider ?? "none"} results=${r.results.length}/${r.requested} tried=${tried}${r.sinceIgnored ? " since=ignored" : ""}${r.untilIgnored ? " until=ignored" : ""}`;
}

export function renderSearch(r: SearchResult): string {
  const blocks = r.results.map((raw, i) => {
    const h = shapeHit(raw);
    return `${i + 1}. ${h.title}\n   ${h.url}\n   ${h.date ?? "no date"}\n   ${h.snippet}`;
  });
  return [...blocks, lastLine(r)].join("\n");
}
