// web search through main() with recorded provider answers.
import { describe, expect, test } from "bun:test";
import { main } from "../src/web/cli.ts";
import { fakeDeps as fakeDepsDefault, fixture, host, io, KEYS, searchOrderSettings } from "./helpers.ts";

// These tests are about fallback across three search providers, Firecrawl included, which the default order
// leaves out (owner decision): they run with Firecrawl search turned on, the default order otherwise.
const fakeDeps = (o: Parameters<typeof fakeDepsDefault>[0] = {}) => fakeDepsDefault({ settings: searchOrderSettings(["exa", "tinyfish", "firecrawl"]), ...o });

async function run(f: ReturnType<typeof fakeDeps>, args: string[]) {
  const o = io();
  const code = await main(f.deps, ["search", ...args], o.io);
  return { code, ...o };
}
const lines = (r: { out: string[] }) => r.out.join("\n").split("\n");

describe("search", () => {
  test("exa answer: every result shown as 4 lines, last line names provider and count (Why: 1 of 4.4 results seen)", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? fixture("exa-search") : "network") });
    const r = await run(f, ["xstate setup", "-n", "3"]);
    const l = lines(r);
    expect(r.code).toBe(0);
    expect(l.length).toBe(3 * 4 + 1);
    expect(l[0]).toBe("1. Setup (/docs/xstate/v5/setup)");
    expect(l[1]).toBe("   https://stately.ai/docs/xstate/v5/setup");
    expect(l[2]).toMatch(/^   (\d{4}-\d{2}-\d{2}|no date)$/);
    for (const i of [3, 7, 11]) expect(l[i]!.length).toBeLessThanOrEqual(303);
    expect(l.at(-1)).toBe("# web search provider=exa results=3/3 tried=-");
    expect(f.calls[0]!.body).toMatchObject({ numResults: 3, contents: { highlights: { maxCharacters: 300 } } });
  });
  test("tinyfish and firecrawl answers parse; fallback order exa > tinyfish > firecrawl with WARN lines", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? new Response("", { status: 429 }) : host(c.url) === "api.search.tinyfish.ai" ? "timeout" : fixture("firecrawl-search")) });
    const r = await run(f, ["xstate setup"]);
    expect(r.out[0]).toBe("WARN provider=exa http=429 trying=tinyfish");
    expect(r.out[1]).toBe("WARN provider=tinyfish http=timeout trying=firecrawl");
    expect(lines(r).at(-1)).toBe("# web search provider=firecrawl results=3/5 tried=exa:429,tinyfish:timeout");
    const t = fakeDeps({ env: { TINYFISH_API_KEY: "t-test-key" }, on: () => fixture("tinyfish-search") });
    const tr = await run(t, ["xstate setup", "-n", "2"]);
    expect(lines(tr)[0]).toBe("1. Setup");
    expect(lines(tr).at(-1)).toBe("# web search provider=tinyfish results=2/2 tried=- skipped=1");
  });
  test("402, 401 after the second key and 5xx are skipped too", async () => {
    let exaCalls = 0;
    const f = fakeDeps({ env: { EXA_API_KEY: "a-test-key,b-test-key", TINYFISH_API_KEY: "t-test-key", FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => {
      if (host(c.url) === "api.exa.ai") { exaCalls++; return new Response("", { status: 401 }); }
      if (host(c.url) === "api.search.tinyfish.ai") return new Response("", { status: 502 });
      return new Response("", { status: 402 });
    } });
    const r = await run(f, ["q"]);
    expect(exaCalls).toBe(2);
    expect(r.code).toBe(1);
    expect(lines(r).at(-1)).toBe("# web search provider=none results=0/5 tried=exa:401,tinyfish:502,firecrawl:402");
  });
  // Measured 2026-12-03: exa answered results=0 for three --domain reddit.com searches that tinyfish and
  // firecrawl answered with five threads each; the agent reported Reddit as unsearchable.
  describe("zero results go on to the next provider", () => {
    const empty = (h: string) => new Response(h === "api.exa.ai" ? JSON.stringify({ results: [] }) : h === "api.search.tinyfish.ai" ? JSON.stringify({ results: [] }) : JSON.stringify({ success: true, data: { web: [] } }), { status: 200, headers: { "content-type": "application/json" } });
    test("zero from exa, then tinyfish answers: tried=exa:0", async () => {
      const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? empty("api.exa.ai") : fixture("tinyfish-search")) });
      const r = await run(f, ["bun memory leak", "--domain", "reddit.com", "-n", "2"]);
      expect(r.code).toBe(0);
      expect(r.out[0]).toBe("WARN provider=exa results=0 trying=tinyfish");
      expect(lines(r).at(-1)).toBe("# web search provider=tinyfish results=2/2 tried=exa:0");
      expect(f.calls.map((c) => host(c.url))).toEqual(["api.exa.ai", "api.search.tinyfish.ai"]);
    });
    test("zero from every provider: results=0, exit 0, the last provider answered and the others are in tried", async () => {
      const f = fakeDeps({ env: KEYS, on: (c) => empty(host(c.url)) });
      const r = await run(f, ["q"]);
      expect(r.code).toBe(0);
      expect(lines(r).at(-1)).toBe("# web search provider=firecrawl results=0/5 tried=exa:0,tinyfish:0");
      expect(f.calls.length).toBe(3);
    });
    test("a zero answer stands when the providers after it fail", async () => {
      const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? empty("api.exa.ai") : new Response("", { status: 502 })) });
      const r = await run(f, ["q"]);
      expect(r.code).toBe(0);
      expect(lines(r).at(-1)).toBe("# web search provider=exa results=0/5 tried=tinyfish:502,firecrawl:502");
    });
    test("a forced provider with zero results does not fall through", async () => {
      const f = fakeDeps({ env: KEYS, on: (c) => empty(host(c.url)) });
      const r = await run(f, ["q", "--provider", "exa"]);
      expect(r.code).toBe(0);
      expect(f.calls.map((c) => host(c.url))).toEqual(["api.exa.ai"]);
      expect(lines(r).at(-1)).toBe("# web search provider=exa results=0/5 tried=-");
    });
    // Review 2026-12-03: after exa's zero, an answering provider that does not filter by date says so.
    test("--since and --until after a zero: the last line says the answering provider ignored them", async () => {
      const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? empty("api.exa.ai") : fixture("tinyfish-search")) });
      const r = await run(f, ["q", "--since", "2026-01-01", "--until", "2026-06-30", "-n", "2"]);
      expect(lines(r).at(-1)).toBe("# web search provider=tinyfish results=2/2 tried=exa:0 since=ignored until=ignored");
    });
    test("a provider with results is not followed by another call", async () => {
      const f = fakeDeps({ env: KEYS, on: () => fixture("exa-search") });
      await run(f, ["q"]);
      expect(f.calls.length).toBe(1);
    });
  });
  test("--provider forces one provider and turns the fallback off", async () => {
    const f = fakeDeps({ env: KEYS, on: () => new Response("", { status: 500 }) });
    const r = await run(f, ["q", "--provider", "tinyfish"]);
    expect(f.calls.map((c) => host(c.url))).toEqual(["api.search.tinyfish.ai"]);
    expect(r.code).toBe(1);
  });
  test("no provider configured: exit 1 with one line naming the three variables and that TinyFish is free", async () => {
    const r = await run(fakeDeps(), ["q"]);
    expect(r.code).toBe(1);
    expect(r.err.length).toBe(1);
    for (const v of ["EXA_API_KEY", "TINYFISH_API_KEY", "TinyFish search is free", "settings file"]) expect(r.err[0]).toContain(v);
  });
  test("zero results is exit 0 with results=0/5", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: () => new Response(JSON.stringify({ results: [] }), { status: 200 }) });
    const r = await run(f, ["q"]);
    expect(r.code).toBe(0);
    expect(r.out).toEqual(["# web search provider=exa results=0/5 tried=- skipped=2"]);
  });
  test("--since goes to exa as startPublishedDate; other providers say since=ignored", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? fixture("exa-search") : fixture("tinyfish-search")) });
    await run(f, ["q", "--since", "2026-01-01", "--domain", "stately.ai"]);
    expect(f.calls[0]!.body).toMatchObject({ startPublishedDate: "2026-01-01T00:00:00.000Z", includeDomains: ["stately.ai"] });
    const t = fakeDeps({ env: { TINYFISH_API_KEY: "t-test-key" }, on: () => fixture("tinyfish-search") });
    const r = await run(t, ["q", "--since", "2026-01-01"]);
    expect(lines(r).at(-1)).toMatch(/ since=ignored$/);
  });
  test("bad usage exits 2 with the accepted list, never a default", async () => {
    for (const args of [["q", "-n", "21"], ["q", "-n", "x"], ["q", "--provider", "bogus"], ["q", "--since", "2026/01/01"], ["q", "--bogus"], []]) {
      const r = await run(fakeDeps({ env: KEYS }), args);
      expect(r.code).toBe(2);
    }
    const o = io();
    expect(await main(fakeDeps().deps, ["crawl"], o.io)).toBe(2);
    expect(o.err[0]).toContain("Accepted: search fetch retraction providers check");
  });
  test("--json is one document with provider, tried and results", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.exa.ai" ? new Response("", { status: 429 }) : fixture("tinyfish-search")) });
    const r = await run(f, ["q", "--json"]);
    expect(r.out.length).toBe(1);
    const d = JSON.parse(r.out[0]!);
    expect(d.provider).toBe("tinyfish");
    expect(d.tried).toEqual([{ provider: "exa", http: "429" }]);
    expect(d.results.length).toBe(5);
  });
});
