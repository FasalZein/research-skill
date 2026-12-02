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
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!;
    const r = await searchWith(deps, p, q);
    if (r.kind === "hits") {
      return {
        provider: p,
        tried,
        results: r.hits.slice(0, q.n),
        requested: q.n,
        sinceIgnored: q.since !== null && p !== "exa",
        untilIgnored: q.until !== null && p !== "exa",
        warnings,
      };
    }
    tried.push({ provider: p, http: r.http });
    const line = `WARN provider=${p} http=${r.http} trying=${order[i + 1] ?? "none"}`;
    warnings.push(line);
    onWarn(line);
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
