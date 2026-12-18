// web fetch through main() with fake http/exec: route order steps, provider
// fixtures, cache, grep, exit codes and the "Why" failures.
import { describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { main } from "../src/web/cli.ts";
import { join } from "node:path";
import { cachePath, grepPage, PLAIN_NOTE, WRAPPED_CONTEXT, WRAPPED_NOTE } from "../src/web/fetch.ts";
import { fakeDeps, fixture, fixtureText, host, io, KEYS, LONG_HTML, text } from "./helpers.ts";

const PAGE = "https://docs.example.com/guide";
const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });

async function run(f: ReturnType<typeof fakeDeps>, args: string[]) {
  const o = io();
  const code = await main(f.deps, ["fetch", ...args], o.io);
  return { code, ...o, header: o.out[0]?.split("\n")[0] ?? "" };
}

describe("route order", () => {
  test("step 1: a page read less than 60 minutes ago comes from the cache; --no-cache skips it", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: "k1-test-key" }, on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? fixture("tinyfish-fetch") : "network") });
    const first = await run(f, [PAGE]);
    expect(first.header).toContain("via=tinyfish");
    f.deps.now = () => Date.now() + 59 * 60 * 1000;
    const second = await run(f, [PAGE]);
    expect(second.header).toContain("via=cache(tinyfish)");
    expect(f.calls.length).toBe(1);
    await run(f, [PAGE, "--no-cache"]);
    expect(f.calls.length).toBe(2);
  });
  test("step 1: a cache file older than 60 minutes is not used", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: "k1-test-key" }, on: () => fixture("tinyfish-fetch") });
    const first = await run(f, [PAGE]);
    expect(first.header).toContain("via=tinyfish");
    f.deps.now = () => Date.now() + 61 * 60 * 1000;
    const second = await run(f, [PAGE]);
    expect(second.header).toContain("via=tinyfish");
  });
  test("step 2: bird reads an X status link with --backend fxtwitter, before any provider", async () => {
    const f = fakeDeps({ env: KEYS, programs: ["bird"], exec: () => ({ code: 0, stdout: fixtureText("bird-read.txt"), stderr: "", timedOut: false }) });
    const r = await run(f, ["https://x.com/jack/status/20"]);
    expect(r.header).toContain("via=bird");
    expect(f.execs[0]).toMatchObject({ program: "bird", args: ["--backend", "fxtwitter", "read", "https://x.com/jack/status/20", "--plain"] });
    expect(f.calls.length).toBe(0);
  });
  // Measured 2026-12-03: https://x.com/<handle> ended status=ok via=plain-html with a page shell after every
  // other route gave up. bird reads a profile's recent posts without a login.
  describe("X profile links", () => {
    const POSTS = "@jarredsumner (Jarred Sumner):\nfor Bun AoT (a compiler, not ML), I run\ndate: Sat Nov 28 18:29:44 +0000 2026\nurl: https://x.com/jarredsumner/status/2126745370910982561\n";
    test("a profile link is read through bird user-tweets with --backend fxtwitter: via=bird and the posts", async () => {
      const f = fakeDeps({ env: KEYS, programs: ["bird"], exec: () => ({ code: 0, stdout: POSTS, stderr: "[info] Looking up @jarredsumner...", timedOut: false }) });
      const r = await run(f, ["https://x.com/jarredsumner?lang=en"]);
      expect(r.header).toContain("via=bird");
      expect(r.out[0]).toContain("for Bun AoT");
      expect(f.execs[0]).toMatchObject({ program: "bird", args: ["--backend", "fxtwitter", "user-tweets", "jarredsumner", "--plain"] });
      expect(f.calls).toEqual([]);
    });
    test("reserved first segments and non-handles do not use the profile route", async () => {
      // Review 2026-12-03: X pages beyond bird's list (tos, privacy, login, ...) are not profiles either.
      for (const u of ["https://x.com/tos", "https://x.com/privacy", "https://x.com/login", "https://x.com/logout", "https://x.com/signup", "https://twitter.com/about", "https://x.com/jobs", "https://x.com/download", "https://x.com/bookmarks", "https://x.com/lists", "https://x.com/communities", "https://x.com/premium", "https://x.com/hashtag", "https://x.com/intent", "https://x.com/home", "https://x.com/search?q=bun", "https://x.com/i/flow/login", "https://twitter.com/explore", "https://x.com/settings", "https://x.com/jarred/likes", "https://x.com/a-b"]) {
        const f = fakeDeps({ programs: ["bird"], on: () => text(LONG_HTML) });
        await run(f, [u]);
        expect([u, f.execs.length]).toEqual([u, 0]);
      }
    });
    test("without bird the route is skipped; an x.com page shell from plain-html is not ok", async () => {
      const shell = "<html><head><title>X</title></head><body>" + "JavaScript is not available. We’ve detected that JavaScript is disabled in this browser. ".repeat(8) + "</body></html>";
      const f = fakeDeps({ on: () => text(shell) });
      const r = await run(f, ["https://x.com/jarredsumner"]);
      expect(f.execs).toEqual([]);
      expect(r.header).toMatch(/^# web fetch status=blocked url=https:\/\/x\.com\/jarredsumner tried=plain-html:x-shell skipped=5$/);
      expect(r.code).toBe(1);
      // The same page on another host is still judged by length.
      const g = fakeDeps({ on: () => text(shell) });
      expect((await run(g, ["https://example.com/jarredsumner"])).header).toContain("status=ok");
    });
  });
  // Amendment 2026-12-03: x.com/jack is now a profile link (bird user-tweets), and plain-html on x.com is
  // judged x-shell; this test keeps its point with a link that is neither a status nor a profile.
  test("step 2: bird is not used for a link that is neither a status nor a profile", async () => {
    const f = fakeDeps({ programs: ["bird"], on: () => text(LONG_HTML) });
    const r = await run(f, ["https://x.com/jack/likes"]);
    expect(f.execs.length).toBe(0);
    expect(r.header).toContain("tried=plain-html:x-shell");
  });
  test("step 3: a text-like URL is read plainly first with the markdown Accept header; a text answer ends it", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "raw.githubusercontent.com" ? text("# Readme\nhi", 200, "text/plain; charset=utf-8") : "network") });
    const r = await run(f, ["https://raw.githubusercontent.com/o/r/main/README"]);
    expect(r.header).toContain("via=plain tried=-");
    expect(f.calls.length).toBe(1);
    expect(f.calls[0]!.headers.accept).toBe("text/markdown, text/plain;q=0.9, */*;q=0.5");
  });
  test("step 3: an HTML answer to a .md URL is not the page; the next route runs", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: "k-test-key" }, on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? fixture("tinyfish-fetch") : text(LONG_HTML)) });
    const r = await run(f, ["https://example.com/doc.md"]);
    expect(r.header).toContain("via=tinyfish tried=plain:not-text");
  });
  test("default order: tinyfish, then firecrawl (scrapling not set up), then exa, each from its recorded answer", async () => {
    const order: string[] = [];
    const f = fakeDeps({
      env: KEYS,
      on: (c) => {
        order.push(host(c.url));
        if (host(c.url) === "api.fetch.tinyfish.ai") return new Response("", { status: 500 });
        if (host(c.url) === "api.firecrawl.dev") return new Response("", { status: 503 });
        if (host(c.url) === "api.exa.ai") return fixture("exa-contents");
        return "network";
      },
    });
    const r = await run(f, [PAGE]);
    expect(order).toEqual(["api.fetch.tinyfish.ai", "api.firecrawl.dev", "api.exa.ai"]);
    expect(r.header).toContain("via=exa tried=tinyfish:provider-http500,firecrawl:provider-http503 skipped=3");
    expect(r.header).toContain('title="Setup (/docs/xstate/v5/setup)"');
  });
  test("step 5: exa contents answer is the page", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: (c) => (host(c.url) === "api.exa.ai" ? fixture("exa-contents") : "network") });
    const r = await run(f, [PAGE]);
    expect(r.header).toContain("via=exa");
    expect(f.calls[0]!.body).toEqual({ urls: [PAGE], text: true, maxAgeHours: 1 });
  });
  test("step 7: stealth runs only after a blocked route, and sends proxy stealth", async () => {
    const bodies: unknown[] = [];
    const f = fakeDeps({
      env: { FIRECRAWL_API_KEY: "f-test-key" },
      on: (c) => {
        if (host(c.url) !== "api.firecrawl.dev") return "network";
        bodies.push(c.body);
        return (c.body as { proxy?: string }).proxy === "stealth" ? fixture("firecrawl-scrape") : json({ success: true, data: { markdown: "Just a moment...", metadata: { statusCode: 200 } } });
      },
    });
    const r = await run(f, [PAGE]);
    expect(r.header).toContain("via=firecrawl-stealth tried=firecrawl:challenge");
    expect((bodies[1] as { proxy: string }).proxy).toBe("stealth");
  });
  test("step 7: no stealth when the earlier route failed rather than blocked", async () => {
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => (host(c.url) === "api.firecrawl.dev" ? new Response("", { status: 500 }) : text(LONG_HTML)) });
    const r = await run(f, [PAGE]);
    expect(r.header).toContain("tried=firecrawl:provider-http500 ");
    expect(f.calls.filter((c) => host(c.url) === "api.firecrawl.dev").length).toBe(1);
  });
  test("step 8: the browser opens, reads the body and closes with session web-<pid>", async () => {
    const f = fakeDeps({
      programs: ["agent-browser"],
      on: (c) => text("<html>Just a moment...</html>", 200),
      exec: (_p, args) => ({ code: 0, stdout: args.includes("body") ? "Browser page text. ".repeat(40) : "T", stderr: "", timedOut: false }),
    });
    const r = await run(f, ["https://blocked.example.com/a"]);
    expect(r.header).toContain("via=browser");
    expect(f.execs.map((e) => e.args.join(" "))).toEqual([
      "--session web-4242 open https://blocked.example.com/a",
      "--session web-4242 get title",
      "--session web-4242 get text body",
      "--session web-4242 close",
    ]);
  });
  test("step 9: with no key and no browser, plain GET reduces HTML to text and keeps link targets", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    const r = await run(f, [PAGE]);
    expect(r.header).toContain('via=plain-html tried=- skipped=6 chars=');
    expect(r.header).toContain('title="Long page"');
    expect(r.all()).toContain("a link (https://example.org/x)");
    expect(r.all()).not.toContain("menu");
  });
});

describe("outcomes end to end", () => {
  test("missing stops every other route and exits 1", async () => {
    const f = fakeDeps({ env: KEYS, programs: ["agent-browser"], on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? fixture("tinyfish-fetch-404") : fixture("exa-contents")) });
    const r = await run(f, [PAGE]);
    expect(r.code).toBe(1);
    expect(r.out.join("\n")).toBe(`# web fetch status=missing url=${PAGE} tried=tinyfish:404 skipped=2`);
    expect(f.calls.length).toBe(1);
  });
  test("recorded exa and firecrawl 404 answers are missing", async () => {
    const e = fakeDeps({ env: { EXA_API_KEY: "e-test-key" }, on: (c) => (host(c.url) === "api.exa.ai" ? fixture("exa-contents-404") : "network") });
    expect((await run(e, [PAGE])).header).toBe(`# web fetch status=missing url=${PAGE} tried=exa:404 skipped=5`);
    const fc = fakeDeps({ env: { FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => (host(c.url) === "api.firecrawl.dev" ? fixture("firecrawl-scrape-404") : "network") });
    expect((await run(fc, [PAGE])).header).toBe(`# web fetch status=missing url=${PAGE} tried=firecrawl:404 skipped=5`);
  });
  test("every route blocked: status blocked, full tried list, the record-as-blocked line, nothing cached", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (c.url.startsWith(PAGE) ? text("", 403) : new Response("", { status: 429 })) });
    const r = await run(f, [PAGE]);
    expect(r.code).toBe(1);
    expect(r.out).toEqual([
      `# web fetch status=blocked url=${PAGE} tried=tinyfish:provider-http429,firecrawl:provider-http429,exa:provider-http429,plain-html:403 skipped=3\nOnly the routes in tried= ran; providers counted in skipped= and routes after a deadline did not. Read the source by a second, independent route, or record it as blocked with the tried list.`,
    ]);
  });
  test("all routes failed: status failed", async () => {
    const f = fakeDeps({ on: () => "network" });
    const r = await run(f, [PAGE]);
    expect(r.header).toBe(`# web fetch status=failed url=${PAGE} tried=plain-html:network skipped=6`);
  });
  test("a PDF goes to tinyfish, exa, then firecrawl (default pdf order); with none set up, failed with the reason", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("%PDF", 200, "application/pdf") });
    const r = await run(f, ["https://example.com/paper.pdf"]);
    expect(r.header).toBe("# web fetch status=failed url=https://example.com/paper.pdf tried=- skipped=4 reason=pdf-needs-firecrawl-or-tinyfish");
    const g = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.firecrawl.dev" ? fixture("firecrawl-scrape") : new Response("", { status: 500 })) });
    expect((await run(g, ["https://example.com/paper.pdf"])).header).toContain("via=firecrawl tried=tinyfish:provider-http500,exa:provider-http500 skipped=1");
  });
  test("401 on the first key goes on to the next key until every key was tried, then the provider counts as failed", async () => {
    const seen: string[] = [];
    const f = fakeDeps({ env: { EXA_API_KEY: "kA-test-key,kB-test-key,kC-test-key" }, on: (c) => { if (host(c.url) === "api.exa.ai") { seen.push(c.headers["x-api-key"]!); return new Response("", { status: 401 }); } return text(LONG_HTML); } });
    const r = await run(f, [PAGE]);
    expect(seen).toEqual(["kA-test-key", "kB-test-key", "kC-test-key"]);
    expect(r.header).toContain("tried=exa:provider-http401");
  });
});

describe("output", () => {
  test("a long page is cut at --max-chars with the cut line; --full prints it whole", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    const r = await run(f, [PAGE, "--max-chars", "100"]);
    expect(r.header).toMatch(/chars=100\/\d+ truncated=yes/);
    const total = Number(/chars=100\/(\d+)/.exec(r.header)![1]);
    expect(r.out[0]).toContain(`[cut at 100 of ${total} characters. The whole page is in the file above; read it there or use --grep.]`);
    const full = await run(f, [PAGE, "--full"]);
    expect(full.header).toContain(`chars=${total}/${total} truncated=no`);
  });
  test("the cache file holds the header line and the whole page", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    const r = await run(f, [PAGE, "--max-chars", "50"]);
    const file = /file=(\S+)/.exec(r.header)![1]!;
    const raw = await Bun.file(file).text();
    expect(raw.split("\n")[0]).toMatch(/^# web fetch status=ok url=https:\/\/docs\.example\.com\/guide via=plain-html /);
    expect(raw.length).toBeGreaterThan(1000);
  });
  test("--grep prints matching lines with 2 lines of context and matches=k; zero matches keeps the page size", async () => {
    const lines = Array.from({ length: 40 }, (_, i) => `line ${i} ${"pad ".repeat(10)}`);
    lines[20] = "the NEEDLE is here";
    const f = fakeDeps({ on: () => text(lines.join("\n"), 200, "text/plain") });
    const r = await run(f, ["https://example.com/a.txt", "--grep", "needle"]);
    expect(r.header).toContain("matches=1");
    expect(r.out[0]!.split("\n").slice(1)).toEqual(lines.slice(18, 23));
    const z = await run(f, ["https://example.com/a.txt", "--grep", "nomatchxyz"]);
    expect(z.code).toBe(0);
    expect(z.header).toMatch(/chars=0\/\d{3,} truncated=no matches=0/);
  });
  // Found on a live docs page: 125 matches printed 35,250 characters past --max-chars 300.
  test("--grep output is cut at --max-chars like the page, and says so", async () => {
    const lines = Array.from({ length: 200 }, (_, i) => `needle line ${i} ${"pad ".repeat(10)}`);
    const f = fakeDeps({ on: () => text(lines.join("\n"), 200, "text/plain") });
    const r = await run(f, ["https://example.com/many.txt", "--grep", "needle", "--max-chars", "300"]);
    expect(r.header).toMatch(/chars=300\/\d{4,} truncated=yes matches=200/);
    // A research run read "cut at N of <page size>" as "the page is cut" and gave up on the filing.
    expect(r.out[0]).toContain("[showing the first 300 characters of 200 matches. Narrow the pattern, or read the file above.]");
    expect(r.out[0]).not.toContain("[cut at");
    const full = await run(f, ["https://example.com/many.txt", "--grep", "needle", "--full"]);
    expect(full.header).toMatch(/truncated=no matches=200/);
  });
  // Research runs dropped an item when a phrase split by a hard wrap matched no line of a saved SEC filing.
  test("--grep: a phrase that crosses a line break in the saved SEC S-1/A is found, with context on both sides", async () => {
    const SEC = "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm";
    const f = fakeDeps(); // no network: the page comes from the cache, as in the runs
    mkdirSync(f.cache, { recursive: true });
    writeFileSync(cachePath(f.deps.env, SEC)!, `# web fetch status=ok url=${SEC} via=firecrawl tried=- chars=1/1 truncated=no title="S-1/A"\n${fixtureText("sec-sx1ax2-wrapped.txt")}`);
    const r = await run(f, [SEC, "--grep", "will be between"]);
    expect(r.code).toBe(0);
    expect(r.header).toContain("via=cache(firecrawl)");
    expect(r.header).toContain("matches=1");
    const body = r.out[0]!.split("\n").slice(1);
    expect(body[0]).toBe(WRAPPED_NOTE);
    expect(body.length).toBe(2);
    expect(body[1]).toContain("offering price per share will be between $70.00 and $78.00");
    const m = body[1]!.indexOf("will be between");
    expect(m).toBeGreaterThanOrEqual(WRAPPED_CONTEXT - 1); // context before (one leading space trimmed at most)
    expect(body[1]!.length - (m + "will be between".length)).toBeGreaterThanOrEqual(WRAPPED_CONTEXT - 1);
  });
  // Two agent runs (2026-12-03) grepped a saved SEC filing for 'between $70', got matches=0 because $ is a
  // regex anchor, and reported the price range as not in the filing. The pattern is retried as plain text.
  describe("--grep: a pattern with no regex match is read as plain text", () => {
    const SEC = "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm";
    const sec = () => {
      const f = fakeDeps();
      mkdirSync(f.cache, { recursive: true });
      writeFileSync(cachePath(f.deps.env, SEC)!, `# web fetch status=ok url=${SEC} via=firecrawl tried=- chars=1/1 truncated=no title="S-1/A"\n${fixtureText("sec-sx1ax2-wrapped.txt")}`);
      return f;
    };
    const body = (r: { out: string[] }) => r.out[0]!.split("\n").slice(1);
    test("'between $70' finds the line, under the plain-text note", async () => {
      const r = await run(sec(), [SEC, "--grep", "between $70"]);
      expect(r.header).toContain("matches=1");
      expect(body(r)[0]).toBe(PLAIN_NOTE);
      expect(body(r).some((l) => l.startsWith("between $70.00 and $78.00. We have applied"))).toBe(true);
    });
    test("'$70.00 and $78.00' finds it", async () => {
      const r = await run(sec(), [SEC, "--grep", "$70.00 and $78.00"]);
      expect(r.header).toContain("matches=1");
      expect(body(r)[0]).toBe(PLAIN_NOTE);
    });
    test("'will be between $70' finds it across the line break as plain text", async () => {
      const r = await run(sec(), [SEC, "--grep", "will be between $70"]);
      expect(r.header).toContain("matches=1");
      expect(body(r).slice(0, 2)).toEqual([PLAIN_NOTE, WRAPPED_NOTE]);
      expect(body(r)[2]).toContain("price per share will be between $70.00 and $78.00");
    });
    // The brief's example 'Class A (common' is not in this fixture; 'intelligence (“AI' is, with the same unclosed "(".
    test("an invalid regex such as 'intelligence (“AI' is read as plain text, not a usage error", async () => {
      const r = await run(sec(), [SEC, "--grep", "intelligence (“AI"]);
      expect(r.code).toBe(0);
      expect(r.err).toEqual([]);
      expect(r.header).toContain("matches=1");
      expect(body(r)[0]).toBe(PLAIN_NOTE);
      expect(body(r).some((l) => l.includes("artificial intelligence (“AI”) safety"))).toBe(true);
    });
    test("an invalid regex absent from the page as text too: matches=0, exit 0", async () => {
      const r = await run(sec(), [SEC, "--grep", "zzz (qqq"]);
      expect(r.code).toBe(0);
      expect(r.header).toContain("matches=0");
    });
    test("a pattern with regex matches prints no plain-text note", async () => {
      const r = await run(sec(), [SEC, "--grep", "between \\$70"]);
      expect(r.header).toContain("matches=1");
      expect(body(r)).not.toContain(PLAIN_NOTE);
      expect(body(r).some((l) => l.startsWith("between $70.00"))).toBe(true);
    });
  });
  // Review 2026-12-02 P1: the cross-line pass ran the pattern on the whole page joined into one line, so a
  // pattern with two ".*" that matched no line backtracked for minutes on a 1.7 M-character filing.
  // The grep runs in a child process because a running regular expression is synchronous: the test
  // runner's timeout cannot interrupt it in-process, but it can fail an await on a child. Timeout 10 s:
  // the bounded pass takes under 1 s for all three patterns here; the old one took 18.8 s for the mildest
  // and did not finish the other two in 60 s. The child is killed when the test ends either way.
  test("--grep: the cross-line pass stays bounded on a 1.7 M-character wrapped page", async () => {
    const script = `
      import { readFileSync } from "node:fs";
      import { grepPage } from ${JSON.stringify(join(import.meta.dir, "..", "src", "web", "fetch.ts"))};
      const unit = readFileSync(${JSON.stringify(join(import.meta.dir, "fixtures", "sec-sx1ax2-wrapped.txt"))}, "utf8");
      const page = unit.repeat(Math.ceil(1705207 / unit.length));
      const out = ["offering.*price.*2099", ".*zzqq", "price.*per share.*2099"].map((p) => [p, grepPage(page, { text: p, re: new RegExp(p, "i") }).matches]);
      console.log(JSON.stringify(out));`;
    const child = Bun.spawn([process.execPath, "-e", script], { stdout: "pipe", stderr: "inherit" });
    try {
      const out = await new Response(child.stdout).text();
      expect(await child.exited).toBe(0);
      expect(JSON.parse(out)).toEqual([["offering.*price.*2099", 0], [".*zzqq", 0], ["price.*per share.*2099", 0]]);
    } finally {
      child.kill();
    }
  }, 10_000);
  test("--grep: wrapped matches are separate groups split by --, merged when their context overlaps; matches= counts them", () => {
    const far = "x ".repeat(200);
    const g = grepPage(`alpha\nbeta ${far} alpha\nbeta alpha\nbeta`, { text: "alpha beta", re: /alpha beta/i });
    expect(g.matches).toBe(3);
    const parts = g.out.split("\n");
    expect(parts[0]).toBe(WRAPPED_NOTE);
    expect(parts.filter((p) => p === "--").length).toBe(1);
    expect(grepPage("one\ntwo", { text: "zzz", re: /zzz/i })).toEqual({ out: "", matches: 0 });
  });
  test("several URLs print in the order given, and the exit code is 1 when one fails", async () => {
    const f = fakeDeps({ on: async (c) => { if (c.url.endsWith("/slow")) await Bun.sleep(30); return c.url.endsWith("/gone") ? text("", 404) : text(LONG_HTML); } });
    const r = await run(f, ["https://a.example/slow", "https://a.example/gone", "https://a.example/fast"]);
    expect(r.out.map((o) => o.split("\n")[0]!.split(" ")[3])).toEqual(["status=ok", "status=missing", "status=ok"]);
    expect(r.code).toBe(1);
  });
  test("at most 5 URLs are fetched at a time", async () => {
    let live = 0, peak = 0;
    const f = fakeDeps({ on: async () => { live++; peak = Math.max(peak, live); await Bun.sleep(10); live--; return text(LONG_HTML); } });
    const urls = Array.from({ length: 12 }, (_, i) => `https://a.example/${i}`);
    const r = await run(f, urls);
    expect(r.code).toBe(0);
    expect(peak).toBe(5);
  });
  test("--json gives one document with the same facts", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    const r = await run(f, [PAGE, "--json"]);
    expect(r.out.length).toBe(1);
    const doc = JSON.parse(r.out[0]!);
    expect(doc.results[0]).toMatchObject({ url: PAGE, status: "ok", via: "plain-html", truncated: false, matches: null });
    // Providers not set up are in tried with no-key / no-tool; nothing that ran failed.
    expect(doc.results[0].tried.every((t: { detail: string }) => ["no-key", "no-tool"].includes(t.detail))).toBe(true);
  });
  test("no key is printed, also not in errors or --json", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => json({ echo: JSON.stringify(c.headers) }) });
    const r = await run(f, [PAGE, "--json"]);
    for (const k of Object.values(KEYS)) expect(r.all() + r.err.join("")).not.toContain(k);
  });
});

describe("failures listed under Why", () => {
  test("a blocked site is read by the browser instead of being given up", async () => {
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("", 403), exec: (_p, a) => ({ code: 0, stdout: a.includes("body") ? "B ".repeat(400) : "", stderr: "", timedOut: false }) });
    const r = await run(f, [PAGE]);
    expect(r.header).toContain("via=browser");
  });
  test("a URL already fetched in the same run is served from the cache, not fetched again", async () => {
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    await run(f, [PAGE]);
    await run(f, [PAGE]);
    expect(f.calls.length).toBe(1);
  });
  test("an empty grep result is told apart from a missing page", async () => {
    const f = fakeDeps({ on: (c) => (c.url.endsWith("/none") ? text("", 404) : text(LONG_HTML)) });
    const nomatch = await run(f, [PAGE, "--grep", "zzzz"]);
    const nopage = await run(f, ["https://docs.example.com/none", "--grep", "zzzz"]);
    expect(nomatch.header).toContain("status=ok");
    expect(nomatch.header).toContain("matches=0");
    expect(nopage.header).toContain("status=missing");
    expect(nomatch.code).not.toBe(nopage.code);
  });
});
