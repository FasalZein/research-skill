// Closing release review 2026-12-18 (review-release-closure.md): findings 2, 3, 4, 5, 7, 23, 29, N1, N2.
// Each test failed on 2413d2f before its fix.
import { describe, expect, test } from "bun:test";
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, chmodSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import * as fetchMod from "../src/web/fetch.ts";
import { makePinnedCopy, pinPage } from "../src/web/fetch.ts";
import { fetchBrowser } from "../src/web/providers.ts";
import type { Deps, ExecResult } from "../src/web/types.ts";
import { fakeDeps, io, scratch, text } from "./helpers.ts";

const HTML = (body: string) => `<html><head><title>T</title></head><body><main><p>${body}</p>${"<p>filler text for the reader. </p>".repeat(30)}</main></body></html>`;

async function web(f: { deps: Deps }, args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}

const head = (u: string) => `# web fetch status=ok url=${u} via=plain-html tried=- chars=1/1 truncated=no title=""`;

describe("finding 2: no URL rejection echoes the argument", () => {
  test("a userinfo URL with a non-numeric port, or another scheme, is named by position only", async () => {
    const f = fakeDeps({ on: () => text(HTML("page")) });
    for (const u of ["https://alice:synthpw-7781@example.org:abc/", "ftp://alice:synthpw-7781@example.org/", "not a url synthpw-7781"]) {
      const r = await web(f, ["fetch", "https://example.org/ok", u]);
      expect(r.code).toBe(2);
      expect(r.out + r.err).not.toContain("synthpw-7781");
      expect(r.err).toContain("URL 2");
    }
    expect(f.calls.length).toBe(0);
  });
});

describe("finding 3: a cache hit is masked before it is cut", () => {
  const M = "zqxvmarker-synthetic-0042";
  test("text, --grep and --json never show a fragment of a newly configured key", async () => {
    const f = fakeDeps({ on: () => text(HTML(`prefix words ${M} suffix words`)) });
    const u = "https://example.org/marker";
    const first = await web(f, ["fetch", u, "--full", "--json"]);
    const page = JSON.parse(first.out).results[0].text as string;
    const at = page.indexOf(M);
    expect(at).toBeGreaterThan(0);
    const g = { deps: { ...f.deps, env: { ...f.deps.env, EXA_API_KEY: M } } };
    for (const extra of [[], ["--json"], ["--grep", "prefix"], ["--grep", "prefix", "--json"]]) {
      for (const n of [at + 4, at + 9, at + 15]) {
        const r = await web(g, ["fetch", u, "--max-chars", String(n), ...extra]);
        expect(r.code).toBe(0);
        expect(r.out).toMatch(/via(=|":")cache\(/);
        expect(r.out + r.err).not.toContain("zqxv");
      }
    }
  });
});

describe("finding 4: pin replacement and lock ownership", () => {
  test("two hash routes of one page keep two pins, each found by its own URL", () => {
    const dir = join(scratch("pin-hash-"), "ev");
    const a = "https://example.org/test#/one";
    const b = "https://example.org/test#/two";
    const ra = pinPage(dir, a, a, head(a) + "\nbody one");
    const rb = pinPage(dir, b, b, head(b) + "\nbody two");
    expect("pin" in ra && "pin" in rb).toBe(true);
    expect((ra as { pin: string }).pin).not.toBe((rb as { pin: string }).pin);
    const look = makePinnedCopy(dir);
    expect(look(a)).toBe("body one");
    expect(look(b)).toBe("body two");
    // A later read of the same full URL still replaces its own copy.
    const ra2 = pinPage(dir, a, a, head(a) + "\nbody one again");
    expect(ra2).toEqual(ra);
    expect(readdirSync(dir).filter((n) => n.endsWith(".md")).length).toBe(2);
  });
  test("an old file at the lock name that is no lock of this tool is never removed", () => {
    const dir = scratch("pin-foreign-lock-");
    writeFileSync(join(dir, ".web-pin.lock"), "someone's file");
    const old = new Date(Date.now() - 120_000);
    utimesSync(join(dir, ".web-pin.lock"), old, old);
    const r = pinPage(dir, "https://example.org/a", "https://example.org/a", head("https://example.org/a") + "\nX", { lockWaitMs: 100 });
    expect("error" in r).toBe(true);
    expect(readFileSync(join(dir, ".web-pin.lock"), "utf8")).toBe("someone's file");
  });
  test("a live writer's lock is not expired on age; a dead writer's lock is broken", () => {
    const dir = scratch("pin-live-lock-");
    const lock = join(dir, ".web-pin.lock");
    const old = new Date(Date.now() - 120_000);
    const host = require("node:os").hostname();
    writeFileSync(lock, `web-pin ${host} ${process.pid} livetoken\n`);
    utimesSync(lock, old, old);
    const live = pinPage(dir, "https://example.org/a", "https://example.org/a", head("https://example.org/a") + "\nX", { lockWaitMs: 100 });
    expect("error" in live).toBe(true);
    expect(readFileSync(lock, "utf8")).toContain("livetoken");
    const dead = Bun.spawnSync(["true"]).pid;
    writeFileSync(lock, `web-pin ${host} ${dead} deadtoken\n`);
    const ok = pinPage(dir, "https://example.org/a", "https://example.org/a", head("https://example.org/a") + "\nX", { lockWaitMs: 100 });
    expect("pin" in ok).toBe(true);
    expect(readdirSync(dir)).toEqual(["example-org-a.md"]);
  });
  test("releasing a lock another writer now holds leaves that lock in place", () => {
    const take = (fetchMod as Record<string, unknown>).takePinLock as (dir: string, waitMs?: number) => { path: string; token: string } | null;
    const release = (fetchMod as Record<string, unknown>).releasePinLock as (l: { path: string; token: string }) => void;
    expect(typeof take).toBe("function");
    const dir = scratch("pin-release-");
    const l = take(dir)!;
    writeFileSync(l.path, "web-pin otherhost 1 othertoken\n");
    release(l);
    expect(readFileSync(join(dir, ".web-pin.lock"), "utf8")).toContain("othertoken");
  });
});

describe("finding 5: new evidence is private", () => {
  test("a new pin folder is 0700 and its copy 0600 under umask 022", () => {
    const old = process.umask(0o022);
    try {
      const dir = join(scratch("pin-mode-"), "new", "ev");
      const r = pinPage(dir, "https://example.org/a", "https://example.org/a", head("https://example.org/a") + "\nX");
      expect("pin" in r).toBe(true);
      expect(statSync(dir).mode & 0o777).toBe(0o700);
      expect(statSync(join(dir, "example-org-a.md")).mode & 0o777).toBe(0o600);
    } finally {
      process.umask(old);
    }
  });
});

describe("finding N2: no partial copy is published", () => {
  test("a folder without hard links gives pin-error and no .md and no staging file", () => {
    const dir = scratch("pin-nolink-");
    const link = () => {
      throw Object.assign(new Error("operation not permitted"), { code: "EPERM" });
    };
    const r = pinPage(dir, "https://example.org/a", "https://example.org/a", head("https://example.org/a") + "\nX", { link } as never);
    expect("error" in r).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });
});

const quoteReport = (src: string, q = "The fee is $25 per month for each seat.") => `# Research: fees\n\n## Key Findings\n1. The fee is $25 a seat. [Fees](${src}) quote: "${q}"\n`;

describe("finding 7: a URL lookup never answers with the report itself", () => {
  const U = "https://example.org/fees";
  const report = `${head(U)}\n${quoteReport(U)}The fee is $25 per month for each seat.\n`;
  test("a hard link of the report in its evidence folder is no copy", async () => {
    const run = scratch("own-pin-");
    writeFileSync(join(run, "report.md"), report);
    mkdirSync(join(run, "report.evidence"));
    linkSync(join(run, "report.md"), join(run, "report.evidence", "shadow.md"));
    const f = fakeDeps();
    const r = await web(f, ["check", join(run, "report.md")]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("own source");
  });
  test("a hard link of the report in the cache is no copy", async () => {
    const run = scratch("own-cache-");
    writeFileSync(join(run, "report.md"), report);
    const f = fakeDeps();
    linkSync(join(run, "report.md"), join(f.cache, "shadow.md"));
    const r = await web(f, ["check", join(run, "report.md")]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("own source");
  });
});

describe("finding 29: web check writes nothing", () => {
  test("a missing cache folder is not created; a 0755 one keeps its mode; the temp folder stays empty", async () => {
    const run = scratch("check-ro-");
    writeFileSync(join(run, "report.md"), quoteReport("https://example.org/x"));
    const missingDir = join(run, "no-cache");
    const f = fakeDeps();
    await web({ deps: { ...f.deps, env: { ...f.deps.env, WEB_CACHE_DIR: missingDir } } }, ["check", join(run, "report.md")]);
    expect(existsSync(missingDir)).toBe(false);
    const open = join(run, "open-cache");
    mkdirSync(open);
    chmodSync(open, 0o755);
    await web({ deps: { ...f.deps, env: { ...f.deps.env, WEB_CACHE_DIR: open } } }, ["check", join(run, "report.md")]);
    expect(statSync(open).mode & 0o777).toBe(0o755);
    const tmp = scratch("check-tmp-");
    const env: Record<string, string | undefined> = { ...f.deps.env, TMPDIR: tmp };
    delete env.WEB_CACHE_DIR;
    await web({ deps: { ...f.deps, env } }, ["check", join(run, "report.md")]);
    expect(readdirSync(tmp)).toEqual([]);
  });
});

describe("finding N1: masking is for output, not for the comparison", () => {
  const A = "labelalpha-synthetic-0001";
  const B = "labelbeta-synthetic-00002";
  test("two different configured values never make a quote match", async () => {
    const run = scratch("mask-verdict-");
    writeFileSync(join(run, "page.md"), `The plan code is ${B} for each seat.\n`);
    writeFileSync(join(run, "report.md"), quoteReport("./page.md", `The plan code is ${A} for each seat.`));
    const f = fakeDeps();
    const plain = await web(f, ["check", join(run, "report.md")]);
    const masked = await web({ deps: { ...f.deps, env: { ...f.deps.env, EXA_API_KEY: A, TINYFISH_API_KEY: B } } }, ["check", join(run, "report.md")]);
    expect(plain.code).toBe(1);
    expect(masked.code).toBe(1);
    expect(masked.out).toContain("quotes=0/1");
    expect(masked.out + masked.err).not.toContain("labelalpha");
  });
  test("a diagnostic cut inside a key shows no part of it", async () => {
    const run = scratch("mask-cut-");
    const q = "x".repeat(4) + " " + "word ".repeat(14) + A + " and the rest of the sentence";
    writeFileSync(join(run, "page.md"), "nothing here that matches\n");
    writeFileSync(join(run, "report.md"), quoteReport("./page.md", q));
    const f = fakeDeps();
    const r = await web({ deps: { ...f.deps, env: { ...f.deps.env, EXA_API_KEY: A } } }, ["check", join(run, "report.md"), "--json"]);
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("labela");
  });
});

describe("finding 23: the browser route keeps the dispatch deadline", () => {
  function browserDeps(delays: Record<string, number>) {
    const f = fakeDeps({ programs: ["agent-browser"] });
    const calls: string[] = [];
    const exec = (program: string, args: string[], timeoutMs: number): Promise<ExecResult> => {
      const step = args[2]!;
      calls.push(step);
      const d = delays[step] ?? 0;
      return new Promise((res) => {
        if (d > timeoutMs) setTimeout(() => res({ code: null, stdout: "", stderr: "", timedOut: true }), Math.max(0, timeoutMs));
        else setTimeout(() => res({ code: 0, stdout: step === "text" ? "body text" : "Title", stderr: "", timedOut: false }), d);
      });
    };
    return { deps: { ...f.deps, exec, fetchTimeoutMs: 1000 } as Deps, calls };
  }
  test("a slow session close does not delay the answer", async () => {
    const { deps } = browserDeps({ close: 600 });
    const t0 = Date.now();
    const r = await fetchBrowser(deps, "https://example.org/slow-close", null);
    expect(r.kind).toBe("page");
    expect(Date.now() - t0).toBeLessThan(400);
    await new Promise((res) => setTimeout(res, 700));
  });
  test("a queued call counts its wait: two calls end within the deadline from dispatch", async () => {
    const { deps } = browserDeps({ open: 600 });
    const t0 = Date.now();
    const ends: number[] = [];
    const rs = await Promise.all([1, 2].map((i) => fetchBrowser(deps, `https://example.org/q${i}`, null).then((r) => (ends.push(Date.now() - t0), r))));
    expect(rs[0]!.kind).toBe("page");
    for (const e of ends) expect(e).toBeLessThan(1150);
    await new Promise((res) => setTimeout(res, 300));
  });
  test("a call whose deadline passed while queued runs no browser step", async () => {
    const { deps, calls } = browserDeps({ open: 1100 });
    const both = [fetchBrowser(deps, "https://example.org/e1", null), fetchBrowser(deps, "https://example.org/e2", null)];
    const [, second] = await Promise.all(both);
    expect(second!.kind).toBe("timeout");
    expect(calls.filter((c) => c === "open").length).toBe(1);
    await new Promise((res) => setTimeout(res, 200));
  });
});
