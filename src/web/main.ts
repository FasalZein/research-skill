// Entry point of the bundled web command (Node 22+ or Bun).
import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { main } from "./cli.ts";
import type { Deps, ExecResult } from "./types.ts";

function which(program: string): boolean {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    try {
      accessSync(join(dir, program), constants.X_OK);
      return true;
    } catch {
      // not in this directory
    }
  }
  return false;
}

const KEY_VARS = ["EXA_API_KEY", "TINYFISH_API_KEY", "FIRECRAWL_API_KEY"];

/** The environment for bird and agent-browser: everything but the provider keys. */
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !KEY_VARS.includes(k)));
}

function exec(program: string, args: string[], timeoutMs: number, signal?: AbortSignal): Promise<ExecResult> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: null, stdout: "", stderr: "", timedOut: true });
      return;
    }
    const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], env: childEnv(process.env) });
    const onAbort = () => {
      timedOut = true;
      child.kill("SIGKILL");
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString("utf8")));
    child.on("error", () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code: null, stdout, stderr, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

const deps: Deps = {
  http: fetch,
  env: process.env,
  which,
  exec,
  random: Math.random,
  now: Date.now,
  pid: process.pid,
  searchTimeoutMs: 30_000,
  fetchTimeoutMs: 60_000,
  urlTimeoutMs: 150_000,
};

const code = await main(deps, process.argv.slice(2), {
  out: (s) => process.stdout.write(`${s}\n`),
  err: (s) => process.stderr.write(`${s}\n`),
});
process.exitCode = code;
