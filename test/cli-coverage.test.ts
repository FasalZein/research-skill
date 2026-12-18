// Behaviour of main() paths the other suites do not reach: argument forms,
// providers output, unreadable inputs, entity decoding, odd provider and bird answers.
import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { cacheDir, grepWrapped } from "../src/web/fetch.ts";
import { htmlToText } from "../src/web/html.ts";
import { userTag } from "../src/web/keys.ts";
import { judge } from "../src/web/judge.ts";
import { fetchBird, fetchTinyfish } from "../src/web/providers.ts";
import { fakeDeps, io, KEYS, LONG_HTML, text, scratch } from "./helpers.ts";

async function web(f: ReturnType<typeof fakeDeps>, ...args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}

test("a -- ends the options: what follows is a URL even when it starts with a dash", async () => {
  const f = fakeDeps({ on: () => text(LONG_HTML) });
  const r = await web(f, "fetch", "--max-chars=100", "--", "https://example.org/page");
  expect(r.code).toBe(0);
  expect(r.out).toContain("url=https://example.org/page");
  expect(r.out).toContain("[cut at 100 of");
});

test("a flag given a value with = is a usage error", async () => {
  const r = await web(fakeDeps(), "providers", "--json=yes");
  expect(r.code).toBe(2);
  expect(r.err).toContain("web providers: option --json takes no value");
});

test("providers takes no arguments", async () => {
  const r = await web(fakeDeps(), "providers", "extra");
  expect(r.code).toBe(2);
  expect(r.err).toContain('takes no arguments, got "extra"');
});

test("providers names keys, tools and both orders, as text and as JSON", async () => {
  const f = fakeDeps({ env: { ...KEYS, EXA_API_KEY: "a-test-key,b-test-key" }, programs: ["agent-browser", "bird"] });
  const t = await web(f, "providers");
  expect(t.code).toBe(0);
  expect(t.out).toContain("exa              ready       search, fetch   2 keys (taken in turn)");
  expect(t.out).toContain("tinyfish         ready       search, fetch   1 key");
  expect(t.out).toContain("browser          ready       fetch           ready");
  expect(t.out).toContain("search order: exa > (monid: no-tool) > tinyfish");
  expect(t.out).toContain("kind x: search bird > (browse-x: no-tool); fetch bird > (browse-x: no-tool) > tinyfish");
  expect(t.out).toContain("kind papers: search openalex > arxiv > semanticscholar > exa");
  expect(t.out).toContain("firecrawl > firecrawl-stealth > exa > (monid: no-tool) > browser");
  expect(t.out).toContain("missing: monid, monid-tinyfish, scrapling, browse-x, alphaxiv");
  expect(t.out).not.toContain("a,b");
  const j = await web(f, "providers", "--json");
  const parsed = JSON.parse(j.out) as { providers: Array<{ name: string; configured: boolean }>; searchOrder: string[]; fetchOrder: string[] };
  expect(parsed.providers.map((p) => p.name)).toEqual(["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish", "scrapling", "browser", "bird", "browse-x", "semanticscholar", "openalex", "arxiv", "alphaxiv", "crossref"]);
  expect(parsed.providers.filter((p) => p.configured).map((p) => p.name)).toEqual(["exa", "tinyfish", "firecrawl", "browser", "bird", "semanticscholar", "openalex", "arxiv", "crossref"]);
  expect(parsed.fetchOrder[0]).toBe("cache");
  const none = await web(fakeDeps(), "providers");
  expect(none.out).toContain("search order: (exa: no-key) > (monid: no-tool) > (tinyfish: no-key)");
  expect(none.out).toContain("bird             not set up  search, fetch   bird not on PATH");
});

test("search with a --provider whose key is not set exits 1 and names the variable", async () => {
  const r = await web(fakeDeps({ env: { TINYFISH_API_KEY: "t-test-key" } }), "search", "q", "--provider", "exa");
  expect(r.code).toBe(1);
  expect(r.err).toContain("--provider exa is not configured (no key: $EXA_API_KEY not set)");
});

test("fetch refuses a string that is no URL at all", async () => {
  const r = await web(fakeDeps(), "fetch", "not a url");
  expect(r.code).toBe(2);
  expect(r.err).toContain('not an http(s) URL: "not a url"');
});

test("check reads a percent-escaped local source by its decoded path, and an unreadable one counts as not saved", async () => {
  const dir = scratch("web-check-src-");
  writeFileSync(join(dir, "my page.txt"), "The sky over the harbour was a clear and bright blue all afternoon.");
  const report = join(dir, "report.md");
  writeFileSync(report, [
    "# Report",
    "",
    "## Key Findings",
    "",
    '1. The sky was blue. [page](./my%20page.txt) quote: "the sky over the harbour was a clear and bright blue"',
    '2. Not saved. [gone](./gone%20page.txt) quote: "a sentence that no saved page holds at all here"',
    '3. Broken escape. [bad](./bad%E0%A4%A.txt) quote: "a sentence that no saved page holds at all here"',
    "## Brief check",
    "- [x] sky: (1)",
    "- [x] other: (2, 3)",
    "",
  ].join("\n"));
  const r = await web(fakeDeps(), "check", report, "--json");
  const j = JSON.parse(r.out) as { reports: Array<{ quotes: { found: number; total: number }; items: Array<{ kind: string; line: number; text: string }>; error: string | null }> };
  expect(j.reports[0]!.error).toBeNull();
  expect(j.reports[0]!.quotes).toEqual({ found: 1, total: 3 });
  // exactly the two sources with no readable copy are open, each named (closure review: assert the diagnostics, not an absence)
  expect(j.reports[0]!.items.map((i) => [i.kind, i.line])).toEqual([["quote-no-copy", 6], ["quote-no-copy", 7]]);
  expect(j.reports[0]!.items[0]!.text).toContain("file not found: ./gone%20page.txt");
  expect(j.reports[0]!.items[1]!.text).toContain("file not found: ./bad%E0%A4%A.txt");
  expect(r.code).toBe(1);
});

test("cache folder: WEB_CACHE_DIR, else TMPDIR (TEMP, TMP)/web-cache-<user>, else the OS temp folder", () => {
  const name = `web-cache-${userTag()}`;
  expect(cacheDir({ WEB_CACHE_DIR: "/x" })).toBe("/x");
  expect(cacheDir({ TMPDIR: "/t" })).toBe(`/t/${name}`);
  expect(cacheDir({ TEMP: "/abs/temp" })).toBe(join("/abs/temp", name));
  // A relative variable is no temp folder: the next one (or the OS folder) is used, never the working directory.
  expect(cacheDir({ TMPDIR: "relative", TEMP: "/abs/temp" })).toBe(join("/abs/temp", name));
  expect(cacheDir({})).toBe(join(tmpdir(), name));
});

test("entities: numeric ones become characters, unknown named ones stay as written", () => {
  expect(htmlToText("<p>&#65;&#x42; &bogus; &amp;</p>")).toBe("AB &bogus; &");
});

test("an unusual status such as 304 or 100 is a failure named by its code", () => {
  expect(judge({ kind: "page", status: 304, text: "x".repeat(600), title: "" }, 500)).toEqual({ outcome: "failed", detail: "304", timedOut: false });
});

test("a provider answer that is not JSON is an error, not a page", async () => {
  const f = fakeDeps({ env: KEYS, on: () => text("<html>gateway</html>", 200, "text/html") });
  const a = await fetchTinyfish(f.deps, "https://example.org/");
  expect(a.kind).toBe("error");
});

test("bird: a status bird reports as not found is missing; any other failure is an error", async () => {
  const nf = fakeDeps({ exec: () => ({ code: 1, stdout: "", stderr: "Tweet not found", timedOut: false }) });
  expect(await fetchBird(nf.deps, "https://x.com/a/status/1")).toEqual({ kind: "page", status: 404, text: "", title: "" });
  const other = fakeDeps({ exec: () => ({ code: 1, stdout: "", stderr: "boom", timedOut: false }) });
  expect(await fetchBird(other.deps, "https://x.com/a/status/1")).toEqual({ kind: "error", detail: "bird-error" });
});

test("check with no cache folder yet: a URL source has no saved copy", async () => {
  const dir = scratch("web-check-nocache-");
  const report = join(dir, "r.md");
  writeFileSync(report, '# R\n\n## Key Findings\n\n1. x [s](https://example.org/a) quote: "some words that are here"\n## Brief check\n- [x] x: (1)\n');
  const f = fakeDeps();
  f.deps.env.WEB_CACHE_DIR = join(dir, "does-not-exist");
  const r = await web(f, "check", report, "--json");
  const j = JSON.parse(r.out) as { reports: Array<{ quotes: { found: number; total: number }; items: Array<{ kind: string; line: number; text: string }>; error: string | null }> };
  expect(j.reports[0]!.error).toBeNull();
  expect(j.reports[0]!.quotes).toEqual({ found: 0, total: 1 });
  expect(j.reports[0]!.items.map((i) => [i.kind, i.line])).toEqual([["quote-no-copy", 5]]);
  expect(j.reports[0]!.items[0]!.text).toContain("no saved copy of https://example.org/a: web fetch https://example.org/a");
  expect(r.code).toBe(1);
});

test("a --grep pattern that can match the empty string still finds the real matches", async () => {
  const f = fakeDeps({ on: () => text("alpha\nbeta NEEDLE\ngamma\n", 200, "text/plain") });
  const r = await web(f, "fetch", "https://example.org/a.txt", "--grep", "N?EEDLE|z*");
  expect(r.code).toBe(0);
  expect(r.out).toContain("beta NEEDLE");
});

test("a cut page whose cache cannot be written says so and points to --full or --grep", async () => {
  const dir = scratch("web-nocache-");
  const blocker = join(dir, "file");
  writeFileSync(blocker, "not a folder");
  const f = fakeDeps({ on: () => text(LONG_HTML) });
  f.deps.env.WEB_CACHE_DIR = join(blocker, "cache");
  const r = await web(f, "fetch", "https://example.org/page", "--max-chars", "100");
  expect(r.out).toContain("The cache could not be written; use --full or --grep.");
});

test("the cross-line grep pass finds a phrase broken over two lines, and counts no empty match", () => {
  const r = grepWrapped("one two\nthree four\n", /q*two three/);
  expect(r.matches).toBe(1);
  // the empty alternative wins at every position (regex order), so nothing is a match, and the pass ends
  const e = grepWrapped("one two\nthree four\n", /q*|two three/);
  expect(e.matches).toBe(0);
});

test("fetch prints the first 4,000 characters by default and saves the whole page (measured default, BUILD.md of research-skill v1)", async () => {
  const body = "<html><body><main>" + Array.from({ length: 400 }, (_, i) => `<p>Sentence number ${i} of a long page about one topic.</p>`).join("") + "</main></body></html>";
  const f = fakeDeps({ on: () => text(body) });
  const r = await web(f, "fetch", "https://example.org/long");
  expect(r.code).toBe(0);
  expect(r.out).toMatch(/chars=4000\/\d+ truncated=yes/);
  expect(r.out).toContain("[cut at 4000 of");
  // the body between the header and the cut line is exactly 4,000 characters, and the saved file holds the end of the page
  const lines = r.out.split("\n");
  const cutAt = lines.findIndex((l) => l.startsWith("[cut at 4000 of"));
  expect(lines.slice(1, cutAt).join("\n").replace(/\n$/, "").length).toBe(4000);
  const file = /file=(\S+)/.exec(lines[0]!)![1]!;
  const saved = readFileSync(file, "utf8");
  expect(saved).toContain("Sentence number 399 of a long page about one topic.");
  expect(saved.length).toBeGreaterThan(4000);
});

test("check reads a report whose name starts with a dash when it follows --", async () => {
  const dir = scratch("web-check-dash-");
  writeFileSync(join(dir, "-r.md"), "## Key Findings\n1. Two times three own: 2 x 3 = 6\n## Brief check\n- [x] product: (1)\n");
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const r = await web(fakeDeps(), "check", "--", "-r.md");
    expect(r.code).toBe(0);
    expect(r.out).toBe("# web check file=-r.md open=0 brief=1/1 quotes=0/0 rows=0");
  } finally {
    process.chdir(cwd);
  }
});
