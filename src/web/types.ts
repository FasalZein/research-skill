// Shared types for the web command.

export type SearchProvider = "exa" | "tinyfish" | "firecrawl";
export const SEARCH_PROVIDERS: readonly SearchProvider[] = ["exa", "tinyfish", "firecrawl"];

/** One step of the fetch route order (spec "Route order for one URL", steps 2-9). */
export type RouteName =
  | "bird"
  | "plain" // step 3: text-like URL, Accept: text/markdown
  | "tinyfish"
  | "exa"
  | "firecrawl"
  | "firecrawl-stealth"
  | "browser"
  | "plain-html"; // step 9: HTML reduced to text

export type Outcome = "ok" | "blocked" | "missing" | "failed";
export type FinalStatus = Outcome;

/** What one route attempt produced, before it is judged. */
export type RouteAnswer =
  | { kind: "page"; status: number; text: string; title: string; contentType?: string }
  | { kind: "timeout" }
  | { kind: "error"; detail: string };

export interface Judged {
  outcome: Outcome;
  /** Short reason for the tried list, e.g. "403", "short", "challenge", "timeout". */
  detail: string;
  timedOut: boolean;
}

export interface TriedEntry {
  route: RouteName;
  outcome: Outcome;
  detail: string;
}

export interface ExecResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/** Everything the command touches outside itself; tests replace it. */
export interface Deps {
  /** The one network function. Tests replace it with recorded answers. */
  http: typeof fetch;
  env: Record<string, string | undefined>;
  /** True when the program is on PATH. No network. */
  which(program: string): boolean;
  /** Runs a program without the provider key variables in its environment; signal kills it. */
  exec(program: string, args: string[], timeoutMs: number, signal?: AbortSignal): Promise<ExecResult>;
  random(): number;
  now(): number;
  pid: number;
  /** Timeout for one provider call in ms (spec: 30 s for search). */
  searchTimeoutMs: number;
  /** Timeout for one fetch route in ms (60 s). */
  fetchTimeoutMs: number;
  /** Time limit for all routes of one URL in ms (150 s). */
  urlTimeoutMs: number;
  /** Set by the route runner: aborted when the URL's time limit is reached. */
  signal?: AbortSignal;
}
