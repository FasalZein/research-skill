// Shared types for the web command.

/** A provider name from the settings (built-in names: exa, tinyfish, firecrawl, monid, ...). */
export type SearchProvider = string;

/** One step of the fetch route order: plain, plain-html, <provider>-stealth, or any fetch provider name from the settings (scrapling, monid, a command provider). */
export type RouteName = string;

export type Outcome = "ok" | "blocked" | "missing" | "failed";
export type FinalStatus = Outcome;

/** What one route attempt produced, before it is judged. */
export type RouteAnswer =
  | { kind: "page"; status: number; text: string; title: string; contentType?: string }
  | { kind: "timeout" }
  | { kind: "error"; detail: string; waitMs?: number };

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
  /** secrets: variable names to leave out of the program's environment (the CLI passes its snapshot's key variables). */
  exec(program: string, args: string[], timeoutMs: number, signal?: AbortSignal, secrets?: string[]): Promise<ExecResult>;
  /** Settings loaded by the CLI (file, profile); absent: the file or defaults for env. */
  settings?: import("./settings.ts").Loaded;
  /** Next key turn of a provider (tests); absent: the shared turn file. */
  turn?(provider: string): number | null;
  /** The alphaxiv script next to this bundle (skills/research/scripts/alphaxiv.sh), set by main.ts. */
  alphaxivDefault?: string;
  /** Waits ms (the 429 wait); absent: a real timer. */
  sleep?(ms: number): Promise<void>;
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
