// Key turns (docs/web-command.md "Keys"): one key is used as is; several take turns per call. A turn is
// taken by creating the file <n>.turn with O_EXCL in the provider's folder: the first process to create
// a number owns it, so parallel runs and processes each get their own number. No lock is held, so a
// crash leaves nothing to reclaim. 401 and 402 move to the next key until all are tried.
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, unlinkSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { isAbsolute, join } from "node:path";

type Env = Record<string, string | undefined>;

function nonEmptyAbs(v: string | undefined): string | null {
  return v !== undefined && v.trim() !== "" && isAbsolute(v) ? v : null;
}

/** The OS temp folder from env (TMPDIR, TEMP, TMP: the first non-empty absolute one), else os.tmpdir(). */
export function tempBase(env: Env): string | null {
  const sys = tmpdir();
  return nonEmptyAbs(env.TMPDIR) ?? nonEmptyAbs(env.TEMP) ?? nonEmptyAbs(env.TMP) ?? (isAbsolute(sys) ? sys : null);
}

/** This user's id (uid, else name) as a file-name part, for per-user folders under a shared temp root. */
export function userTag(): string {
  try {
    const u = userInfo();
    return String(u.uid >= 0 ? u.uid : u.username).replace(/[^a-z0-9._-]/gi, "_");
  } catch {
    return "user";
  }
}

/** Folder for the turn files: WEB_STATE_DIR, else research-skill-state-<user> in the OS temp folder (private to the user). */
export function stateDir(env: Env): string | null {
  if (env.WEB_STATE_DIR && env.WEB_STATE_DIR.trim() !== "") return env.WEB_STATE_DIR;
  // No absolute temp folder (all variables relative or empty): no state file, keys are picked at random.
  const base = tempBase(env);
  return base === null ? null : join(base, `research-skill-state-${userTag()}`);
}

/** A folder name per provider that differs for names that differ only in case (case-insensitive volumes). */
export function providerFolder(provider: string): string {
  const safe = provider.toLowerCase().replace(/[^a-z0-9._-]/g, "_");
  return `${safe}-${createHash("sha1").update(provider).digest("hex").slice(0, 8)}`;
}

/** Key indexes to try, in order: the turn's key first, then the others in turn order. A permutation of 0..n-1. */
export function keyOrder(start: number, n: number): number[] {
  if (n <= 0) return [];
  const s = ((start % n) + n) % n;
  return Array.from({ length: n }, (_, i) => (s + i) % n);
}

/** Turns are grouped in blocks of this many; a block is retired (its claim files removed) two blocks later. */
export const BLOCK = 1000;
/** Numbers tried above the listed top before the folder is listed again, and how many listings one call makes before it gives up (then the caller picks a key at random). */
export const TRIES_PER_ROUND = 16;
export const TURN_ROUNDS = 32;

function topOf(names: string[]): number {
  let top = -1;
  for (const n of names) {
    const m = /^(\d+)\.turn$/.exec(n);
    if (m) top = Math.max(top, Number(m[1]));
    const r = /^retired-(\d+)$/.exec(n);
    if (r) top = Math.max(top, (Number(r[1]) + 1) * BLOCK - 1);
  }
  return top;
}

/**
 * Takes the next turn number of a provider; a number is never handed out twice, also across cleanup.
 * A claim is the file <n>.turn created with O_EXCL. Cleanup retires whole blocks: it first creates the
 * marker retired-<b> (kept for good), then removes block b's claim files. A claimer checks the marker of
 * its block after its create succeeded: a create can only succeed on a removed number after the marker
 * existed, so a stale claimer (one that listed the folder before the cleanup) sees the marker and moves on.
 * opts.listTop is for tests: it replaces the first listing (a claimer that listed long ago).
 */
export function takeTurn(dir: string, provider: string, opts: { listTop?: () => number } = {}): number | null {
  const folder = join(dir, providerFolder(provider));
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
  } catch (e) {
    // Two processes making the folder at once: Bun's recursive mkdir can report EEXIST to the slower one.
    if ((e as { code?: string }).code !== "EEXIST") return null;
  }
  for (let round = 0; round < TURN_ROUNDS; round++) {
    let top: number;
    if (round === 0 && opts.listTop) top = opts.listTop();
    else {
      try {
        top = topOf(readdirSync(folder));
      } catch {
        return null;
      }
    }
    for (let i = 1; i <= TRIES_PER_ROUND; i++) {
      const n = top + i;
      try {
        closeSync(openSync(join(folder, `${n}.turn`), "wx", 0o600));
      } catch (e) {
        if ((e as { code?: string }).code === "EEXIST") continue;
        return null;
      }
      if (existsSync(join(folder, `retired-${Math.floor(n / BLOCK)}`))) {
        // A number of a retired block: it may have been handed out before. Leave the file; list again.
        try {
          unlinkSync(join(folder, `${n}.turn`));
        } catch {
          // gone already
        }
        break;
      }
      if (n % BLOCK === 0 && n >= 2 * BLOCK) retire(folder, n / BLOCK - 2);
      return n;
    }
  }
  return null;
}

function retire(folder: string, block: number): void {
  try {
    closeSync(openSync(join(folder, `retired-${block}`), "wx", 0o600));
  } catch {
    return; // another process retires it
  }
  let names: string[] = [];
  try {
    names = readdirSync(folder);
  } catch {
    return;
  }
  for (const name of names) {
    const m = /^(\d+)\.turn$/.exec(name);
    if (m && Math.floor(Number(m[1]) / BLOCK) === block) {
      try {
        unlinkSync(join(folder, name));
      } catch {
        // removed by another process
      }
    }
  }
}

export type KeyAnswer<R> = { result: R; status: number | null };

/**
 * The reference model of one call's key decisions (the call machine in call-machine.ts runs them; a property
 * test checks the two agree). Calls with the keys in turn order. 401 and 402 (bad or spent key) go on to the next key until every key
 * was tried; any other answer, 429 included, is returned at once (429 means: wait, then the next service).
 * Returns the last answer and the keys tried, as indexes.
 */
export async function withKeys<R>(
  keys: string[],
  start: number,
  call: (key: string) => Promise<KeyAnswer<R>>,
): Promise<{ result: R; tried: number[] }> {
  if (keys.length === 0) throw new Error("withKeys: no keys");
  const tried: number[] = [];
  let last: R | undefined;
  for (const i of keyOrder(start, keys.length)) {
    tried.push(i);
    const a = await call(keys[i]!);
    last = a.result;
    if (a.status !== 401 && a.status !== 402) break;
  }
  return { result: last as R, tried };
}

/** Longest wait after a 429 before going on to the next service; a service that asks for more is not waited for. */
export const MAX_RETRY_WAIT_MS = 30_000;

/**
 * What to wait after a 429, in ms: Retry-After (seconds or an HTTP date) when the service sends one, else the
 * provider's default. Capped at MAX_RETRY_WAIT_MS; a longer ask gives 0 (go on without waiting).
 */
export function retryWaitMs(retryAfter: string | null, defaultSeconds: number, now: number): number {
  let ms = defaultSeconds * 1000;
  if (retryAfter !== null && retryAfter.trim() !== "") {
    const t = retryAfter.trim();
    if (/^\d+(\.\d+)?$/.test(t)) ms = Number(t) * 1000;
    else {
      const d = Date.parse(t);
      if (!Number.isNaN(d)) ms = Math.max(0, d - now);
    }
  }
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return ms > MAX_RETRY_WAIT_MS ? 0 : Math.round(ms);
}

/**
 * No built-in wait after a 429 without Retry-After: none of the services documents a figure we could check
 * on 2026-12-18, and the replay measured no wait-then-next-service spacing (provider-replay-2026-12-18:
 * its retries were serial calls 1.5 s and 2 s apart to the same service). Without Retry-After the command
 * goes to the next service at once; retryAfterDefault in the settings file sets a wait.
 */
export const DEFAULT_RETRY_SECONDS: Record<string, number> = {
  // arXiv API Terms of Use, "Rate limits": "make no more than one request every three seconds"
  // (https://info.arxiv.org/help/api/tou.html, read 2026-12-18). Its 429 carries no Retry-After.
  arxiv: 3,
};
