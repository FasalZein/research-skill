// Parsers on recorded real answers (test/fixtures/recorded, recorded 2026-12-18; run ids and local paths scrubbed).
import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { checkRetraction, fetchAlphaxiv, fetchBird, fetchBrowseX, fetchCommand, fetchMonid, resetBirdLogin, searchBird, searchBrowseX } from "../src/web/providers.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, io } from "./helpers.ts";

type Http = { status: number; contentType: string; retryAfter: string | null; body: string };
type Exec = { code: number; stdout: string; stderr: string; out?: string };
const rec = <T>(name: string): T => JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "recorded", `${name}.json`), "utf8")) as T;
const answer = (h: Http) => new Response(h.body, { status: h.status, headers: { "content-type": h.contentType, ...(h.retryAfter ? { "retry-after": h.retryAfter } : {}) } });
const ran = (e: Exec): ExecResult => ({ code: e.code, stdout: e.stdout, stderr: e.stderr, timedOut: false });
const Q = { query: "q", n: 5, domains: [], since: null, until: null };

async function search(on: () => Response, provider: string) {
  const o = io();
  const code = await main(fakeDeps({ on }).deps, ["search", "q", "--kind", "papers", "--provider", provider], o.io);
  return { code, out: o.out.join("\n") };
}

test("OpenAlex: a recorded search answer gives hits with DOI or OpenAlex links", async () => {
  const r = await search(() => answer(rec<Http>("openalex-search")), "openalex");
  expect(r.code).toBe(0);
  expect(r.out).toMatch(/provider=openalex results=3\/5/);
  expect(r.out).toMatch(/https:\/\/(doi\.org|openalex\.org)\//);
});

test("arXiv: a recorded Atom answer gives arxiv.org/abs hits with their AlphaXiv overview link", async () => {
  const r = await search(() => answer(rec<Http>("arxiv-search")), "arxiv");
  expect(r.out).toMatch(/provider=arxiv results=[1-3]\/5/);
  expect(r.out).toMatch(/https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}/);
  expect(r.out).toContain("overview: https://alphaxiv.org/overview/");
});

test("Semantic Scholar: the recorded keyless 429 is a skip with http 429", async () => {
  const r = await search(() => answer(rec<Http>("semanticscholar-search-429")), "semanticscholar");
  expect(r.out).toContain("tried=semanticscholar:429");
});

test("Crossref: recorded notices mark the Wakefield DOI retracted; a recorded clean DOI is none", async () => {
  const f = fakeDeps({ on: (c) => answer(rec<Http>(c.url.includes("filter=updates") ? "crossref-updates-retracted" : "crossref-work-clean")) });
  expect((await checkRetraction(f.deps, "10.1016/S0140-6736(97)11096-0")).status).toBe("retracted");
  const g = fakeDeps({ on: (c) => answer(rec<Http>(c.url.includes("filter=updates") ? "crossref-updates-clean" : "crossref-work-clean")) });
  expect((await checkRetraction(g.deps, "10.1038/nature12373")).status).toBe("none");
});

test("Monid: recorded context.dev search, scrape and tinyfish free fetch parse", async () => {
  const f = fakeDeps({ programs: ["monid"], exec: (_p, a) => ran(rec<Exec>(a.includes("/web/search") ? "monid-search" : a.includes("/web/scrape/markdown") ? "monid-scrape" : "monid-tinyfish-free-fetch")) });
  const o = io();
  await main(f.deps, ["search", "xstate v5 setup", "--provider", "monid"], o.io);
  expect(o.out.join("\n")).toMatch(/provider=monid results=[1-5]\/5/);
  const page = await fetchMonid(f.deps, "https://example.com/", false);
  expect(page.kind === "page" && page.text.includes("for use in documentation examples")).toBe(true);
  const free = await fetchMonid(f.deps, "https://example.com/", true);
  expect(free.kind === "page" && free.title === "Example Domain" && free.text.includes("documentation examples")).toBe(true);
});

test("Scrapling: the recorded page written to {out} is the page", async () => {
  const r = rec<Exec>("scrapling-get");
  const f = fakeDeps({ programs: ["scrapling"], exec: (_p, a) => { writeFileSync(a[3]!, r.out!); return { code: r.code, stdout: "", stderr: "", timedOut: false }; } });
  const page = await fetchCommand(f.deps, "scrapling", "https://example.com/");
  expect(page.kind === "page" && page.text.includes("Example Domain")).toBe(true);
});

test("AlphaXiv: the recorded overview parses with the paper's title", async () => {
  const f = fakeDeps({ env: { ALPHAXIV_SCRIPT: "/x/alphaxiv.sh" }, exec: () => ran(rec<Exec>("alphaxiv-overview")) });
  const page = await fetchAlphaxiv(f.deps, "https://alphaxiv.org/overview/2210.03629");
  expect(page.kind === "page" && /react/i.test(page.title)).toBe(true);
});

test("browse-x: the recorded post parses; the recorded search 503 is a skip with 503", async () => {
  const f = fakeDeps({ env: { BROWSE_X_SCRIPT: "/x/browse-x.ts" }, exec: (_p, a) => ran(rec<Exec>(a[1] === "search" ? "browse-x-search" : "browse-x-status")) });
  const page = await fetchBrowseX(f.deps, "https://x.com/example_user/status/1");
  expect(page.kind === "page" && page.text.includes("an example post text")).toBe(true);
  expect(await searchBrowseX(f.deps, Q)).toMatchObject({ kind: "skip", http: "503" });
});

test("bird: the recorded fxtwitter read parses; the recorded failed check makes search no-login", async () => {
  resetBirdLogin();
  const f = fakeDeps({ exec: (_p, a) => ran(rec<Exec>(a[0] === "check" ? "bird-check" : "bird-read")) });
  const page = await fetchBird(f.deps, "https://x.com/example_user/status/1");
  expect(page.kind === "page" && page.text.includes("an example post text")).toBe(true);
  expect(await searchBird(f.deps, Q)).toMatchObject({ kind: "skip", http: "no-login" });
  resetBirdLogin();
});
