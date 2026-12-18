// Entry point of the bundled web command (Node 22+ or Bun).
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { childEnv, fileExists, resolveProgram, spawnPlan } from "./spawn.ts";
import { fileURLToPath } from "node:url";
import { main } from "./cli.ts";
import { BUILTIN_KEY_VARS } from "./providers.ts";
import type { Deps, ExecResult } from "./types.ts";

const PLATFORM = process.platform;

function which(program: string): boolean {
  return resolveProgram(program, process.env, PLATFORM, fileExists(PLATFORM)) !== null;
}


/** secrets: the variables to leave out of the child's environment; the CLI passes those of its one settings snapshot. */
function exec(program: string, args: string[], timeoutMs: number, signal?: AbortSignal, secrets: string[] = BUILTIN_KEY_VARS): Promise<ExecResult> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: null, stdout: "", stderr: "", timedOut: true });
      return;
    }
    const plan = spawnPlan(program, args, process.env, PLATFORM, fileExists(PLATFORM));
    if ("refuse" in plan) {
      resolve({ code: null, stdout: "", stderr: plan.refuse, timedOut: false });
      return;
    }
    const child = spawn(plan.file, plan.args, { stdio: ["ignore", "pipe", "pipe"], env: childEnv(process.env, [...BUILTIN_KEY_VARS, ...secrets], PLATFORM), shell: false, windowsHide: true });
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
  alphaxivDefault: join(dirname(fileURLToPath(import.meta.url)), "..", "..", "research", "scripts", "alphaxiv.sh"),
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

/** A reader that closed the pipe (`web ... | head`) ends output, not the command: later writes are dropped, so pins and the cache still finish. */
function pipeWriter(stream: NodeJS.WriteStream): (s: string) => void {
  let closed = false;
  const isPipe = (e: unknown) => (e as { code?: string } | null)?.code === "EPIPE";
  stream.on("error", (e) => {
    if (isPipe(e)) closed = true;
    else throw e;
  });
  return (s) => {
    if (closed) return;
    try {
      stream.write(`${s}\n`);
    } catch (e) {
      if (isPipe(e)) closed = true;
      else throw e;
    }
  };
}

const code = await main(deps, process.argv.slice(2), {
  out: pipeWriter(process.stdout),
  err: pipeWriter(process.stderr),
});
process.exitCode = code;
