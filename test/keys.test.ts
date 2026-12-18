// Key turns across processes: the counter file and its lock (example tests: many real processes at once,
// which none of the property, end-to-end or differential kinds can drive inside one test process).
import { expect, test } from "bun:test";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { takeTurn } from "../src/web/keys.ts";
import { fakeDeps, host, io, scratch, searchOrderSettings } from "./helpers.ts";

test("8 processes taking 25 turns each at once get the numbers 0..199, each exactly once", async () => {
  const dir = scratch("web-turns-");
  const script = join(import.meta.dir, "..", "src", "web", "keys.ts");
  const code = `import { takeTurn } from ${JSON.stringify(script)}; const out = []; for (let i = 0; i < 25; i++) out.push(takeTurn(${JSON.stringify(dir)}, "exa")); console.log(JSON.stringify(out));`;
  const procs = Array.from({ length: 8 }, () => Bun.spawn(["bun", "-e", code], { stdout: "pipe" }));
  const outs = await Promise.all(procs.map(async (p) => JSON.parse(await new Response(p.stdout).text()) as Array<number | null>));
  const all = outs.flat();
  expect(all.includes(null)).toBe(false);
  expect([...all].sort((a, b) => a! - b!)).toEqual(Array.from({ length: 200 }, (_, i) => i));
  expect(takeTurn(dir, "exa")).toBe(200);
  expect(takeTurn(dir, "tinyfish")).toBe(0);
}, 30_000);

test("search: two keys take turns over calls through the real turn file", async () => {
  const dir = scratch("web-state-");
  const seen: string[] = [];
  const f = fakeDeps({ env: { EXA_API_KEY: "kA-test-key,kB-test-key", WEB_STATE_DIR: dir }, on: (c) => { seen.push(c.headers["x-api-key"]!); return new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.example/" }] }), { status: 200 }); } });
  delete (f.deps as { turn?: unknown }).turn;
  for (let i = 0; i < 4; i++) await main(f.deps, ["search", "q"], io().io);
  expect(seen).toEqual(["kA-test-key", "kB-test-key", "kA-test-key", "kB-test-key"]);
});

test("search: 429 waits the Retry-After the service sent, then the next service answers", async () => {
  const waits: number[] = [];
  const f = fakeDeps({
    env: { EXA_API_KEY: "e-test-key", TINYFISH_API_KEY: "t-test-key" },
    sleep: async (ms) => { waits.push(ms); },
    on: (c) => host(c.url) === "api.exa.ai"
      ? new Response("", { status: 429, headers: { "retry-after": "3" } })
      : new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.example/" }] }), { status: 200 }),
  });
  const o = io();
  expect(await main(f.deps, ["search", "q"], o.io)).toBe(0);
  expect(waits).toEqual([3000]);
  expect(o.out.at(-1)).toContain("provider=tinyfish results=1/5 tried=exa:429");
});

test("search: 429 without Retry-After goes to the next service without a wait (no built-in default)", async () => {
  const waits: number[] = [];
  const f = fakeDeps({
    env: { FIRECRAWL_API_KEY: "f-test-key", TINYFISH_API_KEY: "t-test-key" },
    settings: searchOrderSettings(["firecrawl", "tinyfish"]),
    sleep: async (ms) => { waits.push(ms); },
    on: (c) => host(c.url) === "api.firecrawl.dev" ? new Response("", { status: 429 }) : new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.example/" }] }), { status: 200 }),
  });
  expect(await main(f.deps, ["search", "q"], io().io)).toBe(0);
  expect(waits).toEqual([]);
});

test("fetch: a provider 429 waits, then the next route runs", async () => {
  const waits: number[] = [];
  const f = fakeDeps({
    env: { TINYFISH_API_KEY: "t-test-key", EXA_API_KEY: "e-test-key" },
    sleep: async (ms) => { waits.push(ms); },
    on: (c) => host(c.url) === "api.fetch.tinyfish.ai"
      ? new Response("", { status: 429, headers: { "retry-after": "2" } })
      : new Response(JSON.stringify({ results: [{ title: "T", text: "Body sentence. ".repeat(80) }] }), { status: 200 }),
  });
  const o = io();
  expect(await main(f.deps, ["fetch", "https://a.example/p"], o.io)).toBe(0);
  expect(waits).toEqual([2000]);
  expect(o.out[0]).toContain("via=exa tried=tinyfish:provider-http429");
});
