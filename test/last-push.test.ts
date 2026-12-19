// Last repair push: one failing-first test per open finding (PROVIDERS.md "Last repair push").
import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { parseSettings } from "../src/web/settings.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, host, io, scratch } from "./helpers.ts";

const ok = (stdout: string): ExecResult => ({ code: 0, stdout, stderr: "", timedOut: false });
const LONG = "Body sentence with enough words. ".repeat(40);

async function web(f: ReturnType<typeof fakeDeps>, ...args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}
function withFile(doc: unknown, o: Parameters<typeof fakeDeps>[0] = {}) {
  const file = join(scratch("web-settings-"), "settings.json");
  writeFileSync(file, typeof doc === "string" ? doc : JSON.stringify(doc));
  return fakeDeps({ ...o, settings: "file", env: { RESEARCH_SKILL_SETTINGS: file, ...(o.env ?? {}) } });
}

test("401/402 retries over several keys share one time budget", async () => {
  let calls = 0;
  const f = fakeDeps({ env: { EXA_API_KEY: "key-aaaa1,key-bbbb2,key-cccc3,key-dddd4" }, on: async () => { calls++; await Bun.sleep(40); return new Response("", { status: 401 }); } });
  f.deps.searchTimeoutMs = 60;
  const t0 = Date.now();
  await web(f, "search", "q", "--provider", "exa");
  expect(calls).toBeLessThanOrEqual(2);
  expect(Date.now() - t0).toBeLessThan(150);
});

test("--profile beats an invalid RESEARCH_SKILL_PROFILE; the env value errors only without a flag", async () => {
  const doc = { profiles: { free: { search: ["tinyfish"] } } };
  const f = withFile(doc, { env: { RESEARCH_SKILL_PROFILE: "absent" } });
  expect((await web(f, "providers", "--profile", "free")).code).toBe(0);
  expect((await web(f, "providers")).code).toBe(2);
});

test("web check works with a broken settings file: a warning, not a failure", async () => {
  const report = join(scratch("web-check-"), "r.md");
  writeFileSync(report, "# r\n");
  const f = withFile("{broken");
  const r = await web(f, "check", report);
  expect(r.err).toContain("settings");
  expect(r.err).not.toContain("internal error");
  expect(r.out).toContain("# web check");
});

test("schema/settings.schema.json is generated from the parser's own definitions", async () => {
  const { settingsSchema } = await import("../src/web/settings-schema.ts");
  const file = JSON.parse(readFileSync(join(import.meta.dir, "..", "schema", "settings.schema.json"), "utf8"));
  expect(file).toEqual(settingsSchema());
});

test("the parser refuses settings the adapters would ignore (argv on a built-in adapter, a pdf search list)", () => {
  expect(() => parseSettings({ providers: { exa: { fetch: ["x", "{url}"] } } })).toThrow("providers.exa.fetch");
  expect(() => parseSettings({ profiles: { research: { kinds: { pdf: { search: ["exa"] } } } } })).toThrow("kinds.pdf.search");
});

test("a renamed Firecrawl keeps its stealth step; a renamed bird keeps the short-post rule", async () => {
  const fc = withFile({ providers: { fc2: { type: "firecrawl", keys: ["$FC2"] } }, profiles: { research: { fetch: ["fc2"] } } }, { env: { FC2: "fc-0123456789" },
    on: (c) => host(c.url) === "api.firecrawl.dev" ? new Response(JSON.stringify({ success: true, data: { markdown: (c.body as { proxy?: string }).proxy === "stealth" ? LONG : "short", metadata: { statusCode: 200 } } })) : new Response("", { status: 500 }) });
  const a = await web(fc, "fetch", "https://a.example/p");
  expect(a.out).toContain("via=fc2-stealth tried=fc2:short");
  const b = withFile({ providers: { b2: { type: "bird" } }, profiles: { research: { kinds: { x: { fetch: ["b2"] } } } } }, { programs: ["bird"], exec: (p) => (p === "bird" ? ok("@jack:\njust setting up my twttr") : ok("")) });
  const r = await web(b, "fetch", "https://x.com/jack/status/20");
  expect(r.out).toContain("via=b2");
});

test("a command provider's readiness is checked per job", async () => {
  const f = withFile({ providers: { mine: { type: "command", search: ["mysearch", "{query}"], fetch: ["nofetch", "{url}"] } }, profiles: { research: { search: ["mine"] } } }, { programs: ["mysearch"], exec: () => ok(JSON.stringify([{ title: "C", url: "https://c.example/" }])) });
  const r = await web(f, "search", "q");
  expect(r.out).toContain("provider=mine results=1/5");
});

test("papers order: OpenAlex, arXiv, Semantic Scholar, then Exa only when the others found nothing", async () => {
  const f = fakeDeps({ settings: "file", env: { EXA_API_KEY: "ex-0123456789" }, on: (c) => host(c.url) === "api.exa.ai" ? new Response(JSON.stringify({ results: [{ title: "E", url: "https://e.example/" }] })) : host(c.url) === "export.arxiv.org" ? new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>') : new Response(JSON.stringify({ results: [], data: [] })) });
  const r = await web(f, "search", "q", "--kind", "papers");
  expect(r.out).toContain("provider=exa results=1/5 tried=openalex:0,arxiv:0,semanticscholar:0");
});

test("dead code is gone: no isConfigured, detect or SEARCH_PROVIDERS", () => {
  const src = ["providers.ts", "types.ts"].map((f) => readFileSync(join(import.meta.dir, "..", "src", "web", f), "utf8")).join("\n");
  expect(src).not.toMatch(/export function (isConfigured|detect)\b|SEARCH_PROVIDERS/);
});

test("docs/how-it-works.md Tool chain names the default orders and commands the code has", () => {
  const doc = readFileSync(join(import.meta.dir, "..", "docs", "how-it-works.md"), "utf8");
  const start = doc.indexOf("## Tool chain");
  expect(start).toBeGreaterThan(-1);
  const chain = doc.slice(start);
  expect(chain).toContain("Exa, then Monid context.dev, then TinyFish");
  expect(chain).toContain("TinyFish, Scrapling, Firecrawl (its stealth proxy after a block), Exa, Monid, a browser");
  expect(chain).toContain("`web retraction`");
  expect(chain).toContain("OpenAlex, arXiv, Semantic Scholar, then Exa");
  expect(chain).not.toContain("Exa, then TinyFish, then Firecrawl");
});
