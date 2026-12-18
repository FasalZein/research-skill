// Repair round after the review of ddcf3df: one test per finding, through main() with fakes.
import { describe, expect, test } from "bun:test";
import { chmodSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { main } from "../src/web/cli.ts";
import { htmlToText } from "../src/web/html.ts";
import { fakeDeps, fixture, host, io, KEYS, LONG_HTML, text } from "./helpers.ts";

const PAGE = "https://docs.example.com/guide";
async function run(f: ReturnType<typeof fakeDeps>, args: string[], sub = "fetch") {
  const o = io();
  const code = await main(f.deps, [sub, ...args], o.io);
  return { code, ...o, header: o.out[0]?.split("\n")[0] ?? "" };
}

describe("1: a throw inside one route never stops the command", () => {
  test("an entity above U+10FFFF decodes to U+FFFD instead of throwing", () => {
    expect(htmlToText("<p>a &#x110000; b &#99999999; c &#xD800;</p>")).toBe("a \uFFFD b \uFFFD c \uFFFD");
  });
  test("a route that throws is the outcome failed (route-exception) and the next route runs", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text(LONG_HTML), exec: () => { throw new Error("boom"); } });
    const r = await run(f, [PAGE]);
    expect(r.code).toBe(0);
    expect(r.header).toContain("via=plain-html tried=browser:route-exception");
  });
  test("an unwritable cache dir still prints the page, without file=", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    f.deps.env.WEB_CACHE_DIR = "/dev/null/not-a-dir";
    const r = await run(f, [PAGE, "https://docs.example.com/other"]);
    expect(r.code).toBe(0);
    expect(r.out.length).toBe(2);
    expect(r.header).toContain("status=ok");
    expect(r.header).not.toContain("file=");
  });
});

describe("2: the browser route does not turn a 404 into ok", () => {
  test("a plain status probe before the browser ends the URL as missing on 404 or 410", async () => {
    for (const status of [404, 410]) {
      const f = fakeDeps({ programs: ["agent-browser"], on: () => text("Page not found ".repeat(200), status),
        exec: (_p, a) => ({ code: 0, stdout: a.includes("body") ? "Page not found ".repeat(200) : "404 Not Found", stderr: "", timedOut: false }) });
      const r = await run(f, [PAGE]);
      expect(r.code).toBe(1);
      expect(r.header).toBe(`# web fetch status=missing url=${PAGE} tried=browser:${status} skipped=5`);
      expect(f.execs.length).toBe(0);
    }
  });
});

describe("3: the cache file is replaced whole", () => {
  test("the page goes to a temp file in the cache folder, then is renamed over the target", async () => {
    // A read-only old cache file cannot be written in place, but a rename over it works:
    // so this passes only when the page is written elsewhere and renamed.
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    const first = await run(f, [PAGE]);
    const file = /file=(\S+)/.exec(first.header)![1]!;
    writeFileSync(file, "# web fetch status=ok via=old\nOLD");
    chmodSync(file, 0o444);
    const r = await run(f, [PAGE, "--no-cache"]);
    expect(r.header).toContain(`file=${file}`);
    const raw = readFileSync(file, "utf8");
    expect(raw).not.toContain("OLD");
    expect(raw.split("\n")[0]).toContain("via=plain-html");
    expect(readdirSync(f.cache).filter((n) => n.includes(".tmp"))).toEqual([]);
  });
});

describe("4: a non-text answer is not a page", () => {
  test("image/png from plain-html is failed with reason not-text and is not cached", async () => {
    const png = new Response(new Uint8Array(800).fill(137), { headers: { "content-type": "image/png" } });
    const f = fakeDeps({ on: () => png });
    const r = await run(f, ["https://example.com/picture"]);
    expect(r.code).toBe(1);
    expect(r.header).toBe("# web fetch status=failed url=https://example.com/picture tried=plain-html:not-text skipped=6");
    expect(readdirSync(f.cache)).toEqual([]);
  });
});

describe("5: a paid route that timed out is not tried again", () => {
  test("blocked first, then a firecrawl timeout: firecrawl-stealth never runs", async () => {
    const fc: unknown[] = [];
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => {
      if (host(c.url) === "api.firecrawl.dev") { fc.push(c.body); return "timeout"; }
      return text("", 403);
    } });
    const r = await run(f, ["https://example.com/doc.md"]);
    expect(fc.length).toBe(1);
    expect(r.header).toBe("# web fetch status=blocked url=https://example.com/doc.md tried=plain:403,firecrawl:timeout,plain-html:403 skipped=5");
  });
});

describe("6: no key is printed", () => {
  test("a page that holds a key does not show it on stdout, in --json or in the cache file", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => host(c.url) === "api.fetch.tinyfish.ai"
      ? new Response(JSON.stringify({ results: [{ title: `T ${KEYS.EXA_API_KEY}`, text: `leak ${KEYS.TINYFISH_API_KEY} ${KEYS.FIRECRAWL_API_KEY} ${"x".repeat(600)}` }] }), { status: 200 })
      : "network" });
    const a = await run(f, [PAGE]);
    const b = await run(f, [PAGE, "--json", "--no-cache"]);
    const file = /file=(\S+)/.exec(a.header)![1]!;
    const seen = a.all() + a.err.join("") + b.all() + b.err.join("") + readFileSync(file, "utf8");
    expect(seen).toContain("leak");
    for (const k of Object.values(KEYS)) expect(seen).not.toContain(k);
  });
  test("an internal error in one URL is that URL's failed header (redacted, no stack trace)", async () => {
    const f = fakeDeps({ env: KEYS, on: () => text(LONG_HTML) });
    f.deps.now = () => { throw new Error(`now failed ${KEYS.EXA_API_KEY}`); };
    const r = await run(f, [PAGE]);
    expect(r.code).toBe(1);
    expect(r.err).toEqual([]);
    expect(r.all()).toBe(`# web fetch status=failed url=${PAGE} tried=- reason=internal-error`);
    expect(r.all()).not.toContain(KEYS.EXA_API_KEY);
  });
});

describe("8: only x.com and twitter.com status links go to bird", () => {
  test("a t.co link takes the normal routes", async () => {
    const f = fakeDeps({ programs: ["bird"], on: () => text(LONG_HTML), exec: () => ({ code: 0, stdout: "post", stderr: "", timedOut: false }) });
    const r = await run(f, ["https://t.co/abc123"]);
    expect(f.execs.length).toBe(0);
    expect(r.header).toContain("via=plain-html");
    const g = fakeDeps({ programs: ["bird"], exec: () => ({ code: 0, stdout: "post", stderr: "", timedOut: false }) });
    expect((await run(g, ["https://twitter.com/a/status/1"])).header).toContain("via=bird");
  });
});

describe("9: time limits", () => {
  test("the URL ends at its time limit with the outcomes so far; the cut route says timeout", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: "t-test-key", EXA_API_KEY: "e-test-key" }, urlTimeoutMs: 100, on: (c) => {
      if (host(c.url) === "api.fetch.tinyfish.ai") return fixture("tinyfish-fetch-404").status === 200
        ? new Response(JSON.stringify({ results: [], errors: [{ status: 403 }] }), { status: 200 }) : "network";
      return new Promise<Response>(() => {});
    } });
    const t0 = Date.now();
    const r = await run(f, [PAGE]);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(r.header).toBe(`# web fetch status=blocked url=${PAGE} tried=tinyfish:403,exa:timeout skipped=4`);
  });
  test("the browser's title call has a timeout of its own (10 s), and a title timeout ends the route", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: (c) => text("", 403),
      exec: (_p, a) => (a.includes("title") ? "timeout" : { code: 0, stdout: "B ".repeat(400), stderr: "", timedOut: false }) });
    f.deps.fetchTimeoutMs = 60_000;
    const r = await run(f, [PAGE]);
    expect(f.execs.find((e) => e.args.includes("title"))!.timeoutMs).toBe(10_000);
    expect(r.header).toContain("tried=browser:timeout");
  });
});

describe("10: url= is the second field of every fetch header", () => {
  test("ok, missing and blocked headers carry the URL as given", async () => {
    const f = fakeDeps({ on: (c) => (c.url.endsWith("/gone") ? text("", 404) : c.url.endsWith("/no") ? text("", 403) : text(LONG_HTML)) });
    const r = await run(f, ["https://a.example/x?q=1", "https://a.example/gone", "https://a.example/no"]);
    const heads = r.out.map((o) => o.split("\n")[0]!.split(" "));
    expect(heads.map((h) => h[4])).toEqual(["url=https://a.example/x?q=1", "url=https://a.example/gone", "url=https://a.example/no"]);
    expect(heads.map((h) => h[3]!.split("=")[0])).toEqual(["status", "status", "status"]);
  });
});

describe("11: exa search snippets come from a bounded highlight", () => {
  test("the request asks for highlights of at most 300 characters and no text", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: () => fixture("exa-search") });
    const r = await run(f, ["xstate setup", "-n", "3"], "search");
    expect((f.calls[0]!.body as { contents: unknown }).contents).toEqual({ highlights: { maxCharacters: 300 } });
    const fx = JSON.parse(readFileSync(new URL("./fixtures/exa-search.json", import.meta.url), "utf8")).body.results[0];
    expect(fx.text).toBeUndefined();
    const snippet = r.all().split("\n")[3]!.trim();
    expect(snippet.slice(0, 40)).toBe(fx.highlights[0].replace(/\s+/g, " ").trim().slice(0, 40));
  });
});
