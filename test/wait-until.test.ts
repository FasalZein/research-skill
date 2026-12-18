// Third round: web fetch --wait MS and web search --until YYYY-MM-DD.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { main } from "../src/web/cli.ts";
import { planRoutes } from "../src/web/fetch.ts";
import type { RouteName } from "../src/web/types.ts";
import { anyRunnable } from "../src/web/fetch.ts";
import { searchOrderSettings } from "./helpers.ts";
import { depsFor, fakeDeps, fixture, host, io, KEYS, LONG_HTML, text } from "./helpers.ts";

const PAGE = "https://register.example.org/firm?id=1";
async function run(f: ReturnType<typeof fakeDeps>, args: string[], sub = "fetch") {
  const o = io();
  const code = await main(f.deps, [sub, ...args], o.io);
  return { code, ...o, header: o.out[0]?.split("\n")[0] ?? "" };
}
const firecrawlPage = (c: { body: unknown }) => fixture("firecrawl-scrape");
const browserOk = (_p: string, a: string[]) => ({ code: 0, stdout: a.includes("body") ? "Register field: Firm reference number 123. ".repeat(20) : "Register", stderr: "", timedOut: false });

describe("--wait range", () => {
  test("a whole number from 1 to 30000 is accepted; anything else exits 2 naming the range", async () => {
    for (const bad of ["0", "30001", "-5", "1.5", "abc", ""]) {
      const r = await run(fakeDeps(), [PAGE, "--wait", bad]);
      expect(r.code).toBe(2);
      expect(r.err[0]).toContain("--wait must be a whole number from 1 to 30000");
    }
    for (const good of ["1", "30000"]) {
      const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: firecrawlPage });
      expect((await run(f, [PAGE, "--wait", good])).code).toBe(0);
    }
  });
});

describe("route list with --wait", () => {
  test("every combination of configured providers: only firecrawl, firecrawl-stealth and browser, in that order", () => {
    for (let m = 0; m < 32; m++) {
      const cfg = { exa: !!(m & 1), tinyfish: !!(m & 2), firecrawl: !!(m & 4), browser: !!(m & 8), bird: !!(m & 16) };
      const expected: RouteName[] = [...(cfg.firecrawl ? (["firecrawl", "firecrawl-stealth"] as const) : []), ...(cfg.browser ? (["browser"] as const) : [])];
      for (const u of [PAGE, "https://x.com/a/status/1", "https://example.com/a.md", "https://example.com/a.pdf"]) {
        const d = depsFor(cfg);
        expect(planRoutes(d, new URL(u), 5000).filter((x) => anyRunnable(d, [x]))).toEqual(expected);
      }
    }
  });
  test("neither firecrawl nor browser: failed with reason=wait-needs-firecrawl-or-browser, no route tried", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "e-test-key", TINYFISH_API_KEY: "t-test-key" }, programs: ["bird"], on: () => text(LONG_HTML) });
    const r = await run(f, [PAGE, "--wait", "3000"]);
    expect(r.code).toBe(1);
    expect(r.header).toBe(`# web fetch status=failed url=${PAGE} wait=3000 tried=- skipped=2 reason=wait-needs-firecrawl-or-browser`);
    expect(f.calls.length).toBe(0);
    expect(f.execs.length).toBe(0);
  });
  test("firecrawl scrape sends waitFor: MS, also with the stealth proxy", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => {
      bodies.push(c.body as Record<string, unknown>);
      return bodies.length === 1 ? new Response(JSON.stringify({ success: true, data: { markdown: "Just a moment...", metadata: { statusCode: 200 } } }), { status: 200 }) : fixture("firecrawl-scrape");
    } });
    const r = await run(f, [PAGE, "--wait", "6000"]);
    expect(bodies[0]).toMatchObject({ url: PAGE, waitFor: 6000 });
    expect(bodies[1]).toMatchObject({ waitFor: 6000, proxy: "stealth" });
    expect(r.header).toContain("via=firecrawl-stealth wait=6000 tried=firecrawl:challenge");
  });
  test("without --wait the firecrawl request has no waitFor", async () => {
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: firecrawlPage });
    await run(f, [PAGE]);
    expect(f.calls[0]!.body).not.toHaveProperty("waitFor");
  });
  test("the browser opens, waits MS, then reads the text", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("", 403), exec: browserOk });
    f.deps.fetchTimeoutMs = 60_000;
    const r = await run(f, [PAGE, "--wait", "4000"]);
    expect(r.header).toContain("via=browser wait=4000");
    const steps = f.execs.map((e) => e.args.slice(2).join(" "));
    expect(steps).toEqual(["open " + PAGE, "wait 4000", "get title", "get text body", "close"]);
    // the wait counts inside the route's time: its own timeout is above MS but not past the route's
    const w = f.execs[1]!;
    expect(w.timeoutMs).toBeGreaterThan(4000 - 1);
    expect(w.timeoutMs).toBeLessThanOrEqual(f.deps.fetchTimeoutMs);
  });
  test("a wait as long as the route's time left is a timeout, not a wait past the route's limit", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("", 403), exec: browserOk });
    f.deps.fetchTimeoutMs = 3000;
    const r = await run(f, [PAGE, "--wait", "3000"]);
    expect(r.header).toContain("tried=browser:timeout");
    expect(f.execs.some((e) => e.args.includes("wait"))).toBe(false);
  });
  test("without --wait the browser does not wait", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("", 403), exec: browserOk });
    await run(f, [PAGE]);
    expect(f.execs.some((e) => e.args.includes("wait"))).toBe(false);
  });
});

describe("cache with --wait", () => {
  test("a page saved without a wait does not answer a --wait call; the waited read replaces it", async () => {
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: firecrawlPage });
    const a = await run(f, [PAGE]);
    expect(a.header).toContain("via=firecrawl tried=");
    const b = await run(f, [PAGE, "--wait", "2000"]);
    expect(b.header).toContain("via=firecrawl wait=2000");
    expect(f.calls.length).toBe(2);
    const file = /file=(\S+)/.exec(b.header)![1]!;
    expect(readFileSync(file, "utf8").split("\n")[0]).toContain("via=firecrawl wait=2000 ");
  });
  test("a page saved with a shorter wait does not answer; one saved with a wait at least MS does", async () => {
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: firecrawlPage });
    await run(f, [PAGE, "--wait", "1000"]);
    const longer = await run(f, [PAGE, "--wait", "5000"]);
    expect(longer.header).toContain("via=firecrawl wait=5000");
    expect(f.calls.length).toBe(2);
    const shorter = await run(f, [PAGE, "--wait", "3000"]);
    expect(shorter.header).toContain("via=cache(firecrawl) wait=5000");
    const same = await run(f, [PAGE, "--wait", "5000"]);
    expect(same.header).toContain("via=cache(firecrawl) wait=5000");
    expect(f.calls.length).toBe(2);
  });
  test("a page saved with a wait answers a call without --wait", async () => {
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: firecrawlPage });
    await run(f, [PAGE, "--wait", "1000"]);
    const r = await run(f, [PAGE]);
    expect(r.header).toContain("via=cache(firecrawl) wait=1000");
    expect(f.calls.length).toBe(1);
  });
});

describe("search --until", () => {
  test("exa gets endPublishedDate", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: () => fixture("exa-search") });
    const r = await run(f, ["q", "--since", "2026-01-01", "--until", "2026-06-30"], "search");
    expect(r.code).toBe(0);
    expect(f.calls[0]!.body).toMatchObject({ startPublishedDate: "2026-01-01T00:00:00.000Z", endPublishedDate: "2026-06-30T23:59:59.999Z" });
    expect(r.out.join("\n")).not.toContain("until=ignored");
  });
  test("tinyfish and firecrawl ignore it and the last line says until=ignored", async () => {
    for (const env of [{ TINYFISH_API_KEY: "t-test-key" }, { FIRECRAWL_API_KEY: "f-test-key" }] as Array<Record<string, string>>) {
      const f = fakeDeps({ env, settings: searchOrderSettings(["exa", "tinyfish", "firecrawl"]), on: (c) => (host(c.url) === "api.search.tinyfish.ai" ? fixture("tinyfish-search") : fixture("firecrawl-search")) });
      const r = await run(f, ["q", "--until", "2026-06-30"], "search");
      expect(r.out.join("\n").split("\n").at(-1)).toMatch(/ until=ignored$/);
      expect(JSON.stringify(f.calls[0]!.body ?? "")).not.toContain("2026-06-30");
    }
  });
  test("--until earlier than --since, or not a date, is a usage error", async () => {
    const r = await run(fakeDeps({ env: KEYS }), ["q", "--since", "2026-06-01", "--until", "2026-05-31"], "search");
    expect(r.code).toBe(2);
    expect(r.err[0]).toContain("--until 2026-05-31 is earlier than --since 2026-06-01");
    expect((await run(fakeDeps({ env: KEYS }), ["q", "--until", "2026/05/31"], "search")).code).toBe(2);
    const same = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: () => fixture("exa-search") });
    expect((await run(same, ["q", "--since", "2026-06-01", "--until", "2026-06-01"], "search")).code).toBe(0);
  });
});
