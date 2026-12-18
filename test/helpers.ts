// Fake Deps: http answers from recorded fixtures or inline handlers; no real provider is called.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Deps, ExecResult } from "../src/web/types.ts";
import { defaultSettings, type Loaded } from "../src/web/settings.ts";


export interface Call {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

export type Handler = (call: Call) => Response | Promise<Response> | "timeout" | "network";

export function fixture(name: string): Response {
  const f = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", `${name}.json`), "utf8")) as { status: number; contentType: string; body: unknown };
  return new Response(typeof f.body === "string" ? f.body : JSON.stringify(f.body), { status: f.status, headers: { "content-type": f.contentType } });
}

// Every temporary folder a test makes is listed here. test/setup.ts (preloaded by bunfig.toml) removes them
// after each test file, also after a failure.
const made: string[] = [];
export function cleanScratch(): void {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}
/** A new temporary folder, removed after the test file. */
export function scratch(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  made.push(d);
  return d;
}

export function fixtureText(name: string): string {
  return readFileSync(join(import.meta.dir, "fixtures", name), "utf8");
}

export function text(body: string, status = 200, contentType = "text/html"): Response {
  return new Response(body, { status, headers: { "content-type": contentType } });
}

export const LONG_HTML = `<html><head><title>Long page</title></head><body><nav>menu</nav><p>${"Real content sentence. ".repeat(60)}</p><a href="https://example.org/x">a link</a></body></html>`;

export interface FakeOpts {
  env?: Record<string, string>;
  on?: Handler;
  programs?: string[];
  exec?: (program: string, args: string[]) => ExecResult | "timeout";
  urlTimeoutMs?: number;
  /** Settings to use; default (or "file"): the settings file named by env, else the built-in defaults. */
  settings?: Loaded | "file";
  sleep?: (ms: number) => Promise<void>;
}

export function fakeDeps(o: FakeOpts = {}) {
  const calls: Call[] = [];
  const execs: Array<{ program: string; args: string[]; timeoutMs: number }> = [];
  const cache = scratch("web-test-cache-");
  const deps: Deps = {
    env: { WEB_CACHE_DIR: cache, ...(o.env ?? {}) },
    http: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const headers = Object.fromEntries(new Headers(init?.headers).entries());
      const body = typeof init?.body === "string" ? (() => { try { return JSON.parse(init.body as string); } catch { return init.body; } })() : undefined;
      const call = { url, method: init?.method ?? "GET", body, headers };
      calls.push(call);
      const r = o.on ? await o.on(call) : "network";
      if (r === "timeout") throw new DOMException("timed out", "TimeoutError");
      if (r === "network") throw new TypeError("fetch failed");
      return r;
    }) as typeof fetch,
    which: (p) => (o.programs ?? []).includes(p),
    exec: async (program, args, timeoutMs) => {
      execs.push({ program, args, timeoutMs });
      const r = o.exec ? o.exec(program, args) : { code: 1, stdout: "", stderr: "no exec", timedOut: false };
      return r === "timeout" ? { code: null, stdout: "", stderr: "", timedOut: true } : r;
    },
    random: () => 0,
    now: () => Date.now(),
    pid: 4242,
    searchTimeoutMs: 1000,
    fetchTimeoutMs: 1000,
    urlTimeoutMs: o.urlTimeoutMs ?? 5000,
    // Default: the built-in defaults (no settings file in env). A test that needs the legacy order names it.
    settings: o.settings === "file" || o.settings === undefined ? undefined : o.settings,
    // Key turns in tests: always the first key (as random() = 0 did); the shared turn file has tests of its own.
    turn: () => 0,
    sleep: o.sleep ?? (async () => {}),
  };
  return { deps, calls, execs, cache };
}


export function io() {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) }, out, err, all: () => out.join("\n") };
}

export const KEYS = { EXA_API_KEY: "exa-secret-1", TINYFISH_API_KEY: "tf-secret-1", FIRECRAWL_API_KEY: "fc-secret-1" };

export function host(url: string): string {
  return new URL(url).host;
}

/** Fake deps with the given providers set up (keys for exa, tinyfish, firecrawl; programs for browser and bird). */
export function depsFor(cfg: { exa: boolean; tinyfish: boolean; firecrawl: boolean; browser: boolean; bird: boolean }): Deps {
  const env: Record<string, string> = {};
  if (cfg.exa) env.EXA_API_KEY = "e-test-key";
  if (cfg.tinyfish) env.TINYFISH_API_KEY = "t-test-key";
  if (cfg.firecrawl) env.FIRECRAWL_API_KEY = "f-test-key";
  const programs = [...(cfg.browser ? ["agent-browser"] : []), ...(cfg.bird ? ["bird"] : [])];
  return fakeDeps({ env, programs }).deps;
}

/** The default settings with another research search order (tests of a fallback across providers the default leaves out, such as Firecrawl search). */
export function searchOrderSettings(search: string[]): Loaded {
  const s = defaultSettings();
  s.profiles.research = { ...s.profiles.research!, search };
  return { settings: s, path: null, found: false, profile: "research" };
}
