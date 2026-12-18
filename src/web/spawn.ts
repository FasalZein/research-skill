// How the command starts a program: always argv straight to the program, never through a shell, so a
// query, a URL or JSON stays one argument on every OS (review 2026-12-18: Node's shell mode on Windows
// joins argv into one command line for cmd.exe).
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, extname, isAbsolute, join } from "node:path";

/** Extensions a program may have on Windows and be started without a shell. .cmd/.bat need cmd.exe: refused. */
export const WIN_DIRECT = [".exe", ".com"];

export type SpawnPlan = { file: string; args: string[]; shell: false } | { refuse: string };

/**
 * Where a program is: an explicit path as such, else the first PATH folder that holds it (on Windows with
 * a direct extension). null when it is nowhere.
 */
export function resolveProgram(program: string, env: Record<string, string | undefined>, platform: string, exists: (p: string) => boolean): string | null {
  const win = platform === "win32";
  // On Windows only .exe and .com can start without a shell: an explicit other suffix (.cmd, .bat, .ps1) is
  // not found, so discovery and start agree.
  if (win && extname(program) && !WIN_DIRECT.includes(extname(program).toLowerCase())) return null;
  const exts = win ? (extname(program) ? [""] : WIN_DIRECT) : [""];
  if (isAbsolute(program) || program.includes("/") || (win && program.includes("\\"))) {
    for (const e of exts) if (exists(program + e)) return program + e;
    return null;
  }
  const sep = win ? ";" : delimiter;
  for (const dir of (env.PATH ?? env.Path ?? "").split(sep)) {
    if (!dir) continue;
    for (const e of exts) {
      const p = join(dir, program + e);
      if (exists(p)) return p;
    }
  }
  return null;
}

/** The spawn call for one program: direct argv; on Windows a .cmd or .bat shim is refused (it would need the shell). */
export function spawnPlan(program: string, args: string[], env: Record<string, string | undefined>, platform: string, exists: (p: string) => boolean): SpawnPlan {
  if (platform !== "win32") return { file: program, args, shell: false };
  const file = resolveProgram(program, env, platform, exists);
  if (file === null) return { refuse: `${program} not found as .exe or .com (a .cmd or .bat shim needs cmd.exe, which would split the arguments)` };
  if (!WIN_DIRECT.includes(extname(file).toLowerCase())) return { refuse: `${file}: only .exe and .com programs are started on Windows` };
  return { file, args, shell: false };
}

export function fileExists(platform: string): (p: string) => boolean {
  return (p) => {
    try {
      accessSync(p, platform === "win32" ? constants.F_OK : constants.X_OK);
      return statSync(p).isFile();
    } catch {
      return false;
    }
  };
}

/**
 * The environment for programs the command runs: everything but the variables that hold provider keys.
 * Windows variable names are case-insensitive, so there the names are compared in upper case.
 */
export function childEnv(env: Record<string, string | undefined>, secrets: string[], platform: string): Record<string, string> {
  const norm = (k: string) => (platform === "win32" ? k.toUpperCase() : k);
  const drop = new Set(secrets.map(norm));
  return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && !drop.has(norm(e[0]))));
}
