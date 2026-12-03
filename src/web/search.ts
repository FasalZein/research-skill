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
  // Index in tried of the last provider that answered with zero results: when no provider has results it
  // answers the search (results=0, exit 0), also after later providers failed.
  let zeroAt = -1;
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!;
    const r = await searchWith(deps, p, q);
    if (r.kind === "hits" && (r.hits.length > 0 || forced !== null)) return answered(p, r.hits);
    // Zero results go on to the next provider unless --provider forced this one: one provider's index can
    // miss a site another has (exa answered 0 for --domain reddit.com where tinyfish found five threads).
    const zero = r.kind === "hits";
    tried.push({ provider: p, http: zero ? "0" : r.http });
    if (zero) zeroAt = tried.length - 1;
    if (i + 1 < order.length || !zero) {
      const line = `WARN provider=${p} ${zero ? "results=0" : `http=${r.http}`} trying=${order[i + 1] ?? "none"}`;
      warnings.push(line);
      onWarn(line);
    }
  }
  if (zeroAt !== -1) {
    const [z] = tried.splice(zeroAt, 1);
    return answered(z!.provider, []);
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
