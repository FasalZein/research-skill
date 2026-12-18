// The settings file, the default order from the provider replay, and the providers added in the provider round.
import { describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { main } from "../src/web/cli.ts";
import { defaultSettings, loadSettings, parseSettings, SettingsError, settingsPath } from "../src/web/settings.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, host, io, scratch } from "./helpers.ts";

const ok = (stdout: string): ExecResult => ({ code: 0, stdout, stderr: "", timedOut: false });
const hits = (n = 1) => new Response(JSON.stringify({ results: Array.from({ length: n }, (_, i) => ({ title: `t${i}`, url: `https://a.example/${i}` })) }), { status: 200 });
const LONG = "Body sentence with enough words. ".repeat(40);

async function web(f: ReturnType<typeof fakeDeps>, ...args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}

/** Fake deps that read the settings file (or the defaults) like the real command. */
function real(o: Parameters<typeof fakeDeps>[0] = {}) {
  return fakeDeps({ ...o, settings: "file" });
}

describe("where the settings file is", () => {
  test("the override variable wins; then XDG_CONFIG_HOME, then HOME/.config; Windows uses APPDATA", () => {
    expect(settingsPath({ RESEARCH_SKILL_SETTINGS: "x.json", HOME: "h" }, "darwin")).toBe("x.json");
    expect(settingsPath({ XDG_CONFIG_HOME: "cfg", HOME: "h" }, "linux")).toBe(join("cfg", "research-skill", "settings.json"));
    expect(settingsPath({ HOME: "h" }, "darwin")).toBe(join("h", ".config", "research-skill", "settings.json"));
    expect(settingsPath({ APPDATA: "AppData", HOME: "h" }, "win32")).toBe(join("AppData", "research-skill", "settings.json"));
    expect(settingsPath({}, "linux")).toBeNull();
  });
  test("no file: the defaults; web providers names the path and says defaults apply", async () => {
    const home = scratch("web-home-");
    const r = await web(real({ env: { HOME: home } }), "providers");
    expect(r.out).toContain(`settings: ${join(home, ".config", "research-skill", "settings.json")} (not found: defaults apply), profile research`);
    expect(r.out).toContain("search order: (exa: no-key) > (monid: no-tool) > (tinyfish: no-key)");
    expect(r.out).toContain("fetch order: cache > (tinyfish: no-key) > (scrapling: no-tool) > (firecrawl: no-key) > (exa: no-key) > (monid: no-tool) > (browser: no-tool) > plain-html");
    expect(r.out).toContain("kind x: search (bird: no-tool) > (browse-x: no-tool); fetch (bird: no-tool)");
    expect(r.out).toMatch(/missing: exa, tinyfish, firecrawl, monid/);
  });
});

describe("default order (owner, from the provider replay)", () => {
  test("search: exa, then monid context.dev, then tinyfish; firecrawl search is off", () => {
    const s = defaultSettings().profiles.research!;
    expect(s.search).toEqual(["exa", "monid", "tinyfish"]);
    expect(s.fetch).toEqual(["tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"]);
    expect(s.kinds.x?.fetch?.[0]).toBe("bird");
  });
  test("with every key set, search never calls firecrawl unless the file turns it on", async () => {
    const f = real({ env: { EXA_API_KEY: "e-test-key", TINYFISH_API_KEY: "t-test-key", FIRECRAWL_API_KEY: "f-test-key" }, on: (c) => (host(c.url) === "api.exa.ai" ? new Response("", { status: 500 }) : host(c.url) === "api.firecrawl.dev" ? new Response(JSON.stringify({ success: true, data: { web: [] } })) : hits()) });
    const r = await web(f, "search", "q");
    expect(r.code).toBe(0);
    expect(f.calls.map((c) => host(c.url))).toEqual(["api.exa.ai", "api.search.tinyfish.ai"]);
    expect(r.out).toContain("provider=tinyfish results=1/5 tried=exa:500 skipped=1");
  });
  test("monid context.dev answers search second, through the monid CLI", async () => {
    const f = real({ env: { EXA_API_KEY: "e-test-key" }, programs: ["monid"], on: () => new Response("", { status: 503 }),
      exec: (p, a) => (p === "monid" && a.includes("/web/search") ? ok(`Running...\n${JSON.stringify({ providerResponse: { httpStatus: 200 }, output: { results: [{ title: "Hit", url: "https://m.example/1", snippet: "s" }] } })}`) : ok("")) });
    const r = await web(f, "search", "q", "-n", "3");
    expect(r.out).toContain("provider=monid results=1/3 tried=exa:503");
    const call = f.execs.find((e) => e.program === "monid")!;
    expect(call.args.slice(0, 5)).toEqual(["run", "-p", "context.dev", "-e", "/web/search"]);
  });
  test("fetch: a tinyfish failure goes to scrapling next, which writes the page to {out}", async () => {
    const f = real({ env: { TINYFISH_API_KEY: "t-test-key", FIRECRAWL_API_KEY: "f-test-key" }, programs: ["scrapling"],
      on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? new Response(JSON.stringify({ results: [{ title: "", text: "short" }] })) : new Response("", { status: 500 })),
      exec: (p, a) => { if (p === "scrapling") writeFileSync(a[3]!, `# Scraped\n${LONG}`); return ok(""); } });
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).toContain("via=scrapling tried=tinyfish:short");
    expect(f.execs[0]!.args.slice(0, 3)).toEqual(["extract", "get", "https://a.example/p"]);
  });
  test("a provider with no key or missing tool is counted in skipped=, not listed in tried", async () => {
    const f = real({ on: () => new Response(`<html><title>P</title><body><p>${LONG}</p></body></html>`, { headers: { "content-type": "text/html" } }) });
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).toContain("via=plain-html tried=- skipped=6 ");
  });
  test("X post: browse-x answers a short post (one post is short, as with bird)", async () => {
    const f = real({ env: { HOME: scratch("web-home-"), BROWSE_X_SCRIPT: __filename }, programs: ["bun"], exec: (p) => (p === "bun" ? ok("## Post · 1/1 — jack (@jack)\n\njust setting up my twttr") : ok("")) });
    const r = await web(f, "fetch", "https://x.com/jack/status/20");
    expect(r.out).toContain("via=browse-x tried=- skipped=4");
  });
  test("X post: bird first", async () => {
    const f = real({ env: { TINYFISH_API_KEY: "t-test-key" }, programs: ["bird"], exec: (p) => (p === "bird" ? ok("@a:\nThe post text, long enough.") : ok("")) });
    const r = await web(f, "fetch", "https://x.com/a/status/123");
    expect(r.out).toContain("via=bird tried=-");
  });
});

test("bug (replay 2026-12-18): a Cloudflare page over 3,000 characters from scrapling is a challenge, not ok", async () => {
  const shell = `Just a moment... | Gartner\n\n[![](data:image/svg+xml;base64,${"A".repeat(3500)})](https://www.gartner.com/)\nVerifying you are human.`;
  const f = real({ env: { TINYFISH_API_KEY: "t-test-key", EXA_API_KEY: "e-test-key" }, programs: ["scrapling"],
    on: (c) => host(c.url) === "api.exa.ai" ? new Response(JSON.stringify({ results: [{ title: "Real", text: LONG }] })) : new Response(JSON.stringify({ errors: [{ error: "x" }] })),
    exec: (p, a) => { if (p === "scrapling") writeFileSync(a[3]!, shell); return ok(""); } });
  const r = await web(f, "fetch", "https://www.gartner.com/reviews/x");
  expect(r.out).toContain("via=exa tried=tinyfish:provider-error,scrapling:challenge skipped=3");
});

describe("settings file", () => {
  function withFile(doc: unknown, o: Parameters<typeof fakeDeps>[0] = {}) {
    const dir = scratch("web-settings-");
    const file = join(dir, "settings.json");
    writeFileSync(file, typeof doc === "string" ? doc : JSON.stringify(doc));
    return real({ ...o, env: { RESEARCH_SKILL_SETTINGS: file, ...(o.env ?? {}) } });
  }
  test("a profile picked by flag or env sets the order; keys come from $VAR references; several keys take turns", async () => {
    const doc = { profiles: { cheap: { search: ["tinyfish"], fetch: ["scrapling"] } }, providers: { tinyfish: { keys: ["$TF_A", "$TF_B"] } } };
    const seen: string[] = [];
    const f = withFile(doc, { env: { TF_A: "kA-test-key", TF_B: "kB-test-key", WEB_STATE_DIR: scratch("web-state-") }, on: (c) => { seen.push(c.headers["x-api-key"]!); return hits(); } });
    delete (f.deps as { turn?: unknown }).turn;
    expect((await web(f, "search", "q", "--profile", "cheap")).out).toContain("provider=tinyfish");
    f.deps.env.RESEARCH_SKILL_PROFILE = "cheap";
    await web(f, "search", "q");
    expect(seen).toEqual(["kA-test-key", "kB-test-key"]);
    const p = await web(f, "providers", "--json");
    expect(JSON.parse(p.out).settings.profile).toBe("cheap");
  });
  test("firecrawl search runs when the file turns it on", async () => {
    const f = withFile({ profiles: { research: { search: ["firecrawl"] } } }, { env: { FIRECRAWL_API_KEY: "f-test-key" }, on: () => new Response(JSON.stringify({ success: true, data: { web: [{ title: "F", url: "https://f.example/" }] } })) });
    expect((await web(f, "search", "q")).out).toContain("provider=firecrawl results=1/5");
  });
  test("a command provider with {url} {out} and {query}", async () => {
    const doc = { providers: { mine: { type: "command", fetch: ["myfetch", "--to", "{out}", "{url}"], search: ["mysearch", "{query}", "{n}"] } }, profiles: { research: { search: ["mine"], fetch: ["mine"] } } };
    const f = withFile(doc, { programs: ["myfetch", "mysearch"], exec: (p, a) => {
      if (p === "myfetch") writeFileSync(a[1]!, LONG);
      return p === "mysearch" ? ok(JSON.stringify([{ title: "C", url: "https://c.example/", snippet: a[0] }])) : ok("");
    } });
    expect((await web(f, "fetch", "https://a.example/p")).out).toContain("via=mine tried=-");
    const s = await web(f, "search", "hello world", "-n", "2");
    expect(s.out).toContain("hello world");
    expect(f.execs.find((e) => e.program === "mysearch")!.args).toEqual(["hello world", "2"]);
  });
  test("a literal key works and is redacted from the output", async () => {
    const f = withFile({ providers: { exa: { keys: ["literal-secret-key"] } } }, { on: (c) => new Response(JSON.stringify({ results: [{ title: c.headers["x-api-key"], url: "https://a.example/" }] })) });
    const r = await web(f, "search", "q");
    expect(r.out).not.toContain("literal-secret-key");
    expect(r.out).toContain("***");
    const p = await web(f, "providers");
    expect(p.out).toContain("literal key in the file: prefer a $VAR reference");
  });
  test("an invalid file exits 2 with the field named", async () => {
    const cases: Array<[unknown, string]> = [
      ["{not json", "is not valid JSON"],
      [{ profiles: { research: { search: ["nosuch"] } } }, "profiles.research.search[0] names \"nosuch\""],
      [{ profiles: { research: { fetch: ["openalex"] } } }, "profiles.research.fetch[0]: \"openalex\" (type openalex) cannot fetch"],
      [{ providers: { x1: { fetch: ["a"] } } }, "providers.x1.type must be one of"],
      [{ providers: { c: { type: "command", fetch: ["a", "{out}"] } } }, "providers.c.fetch must contain {url}"],
      [{ providers: { exa: { keys: 5 } } }, "providers.exa.keys must be a list"],
      [{ profiles: { research: { kinds: { video: {} } } } }, "profiles.research.kinds.video is not a known field"],
      [{ profile: "nope" }, "profile must name one of the profiles"],
      [{ extra: 1 }, "settings.extra is not a known field"],
    ];
    for (const [doc, msg] of cases) {
      const r = await web(withFile(doc), "search", "q");
      expect(r.code).toBe(2);
      expect(r.err).toContain(msg);
    }
    const r = await web(withFile({}), "search", "q", "--profile", "ghost");
    expect(r.code).toBe(2);
    expect(r.err).toContain("the profile asked for");
    expect(r.err).toContain("is not defined");
  });
});

test("property: any unknown field anywhere in a provider or profile is refused with its full path", () =>
  hegel.test((tc) => {
    const where = tc.draw(gs.sampledFrom(["provider", "profile", "kind"]), "where");
    const name = tc.draw(gs.sampledFrom(["exa", "tinyfish", "scrapling", "monid"]), "provider");
    const field = tc.draw(gs.sampledFrom(["key", "Keys", "order", "url", "timeout"]), "field");
    const doc = where === "provider" ? { providers: { [name]: { [field]: 1 } } }
      : where === "profile" ? { profiles: { p1: { [field]: 1 } } }
      : { profiles: { p1: { kinds: { papers: { [field]: 1 } } } } };
    const path = where === "provider" ? `providers.${name}.${field}` : where === "profile" ? `profiles.p1.${field}` : `profiles.p1.kinds.papers.${field}`;
    try {
      parseSettings(doc);
    } catch (e) {
      if (!(e instanceof SettingsError) || !e.message.includes(path)) throw new Error(`message ${String(e)} lacks ${path}`);
      return;
    }
    throw new Error(`accepted ${JSON.stringify(doc)}`);
  }));

test("property: a valid order of known providers round-trips into the profile", () =>
  hegel.test((tc) => {
    const search = tc.draw(gs.arrays(gs.sampledFrom(["exa", "tinyfish", "firecrawl", "monid", "semanticscholar", "openalex", "bird"]), { minSize: 1, maxSize: 6 }), "search");
    const fetch = tc.draw(gs.arrays(gs.sampledFrom(["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish", "scrapling", "browser"]), { minSize: 1, maxSize: 6 }), "fetch");
    const uniq = (a: string[]) => [...new Set(a)];
    const s = parseSettings({ profiles: { p: { search: uniq(search), fetch: uniq(fetch) } }, profile: "p" });
    const l = loadSettings({}, null, () => null);
    if (s.profiles.p!.search.join() !== uniq(search).join() || s.profiles.p!.fetch.join() !== uniq(fetch).join() || s.defaultProfile !== "p") throw new Error("order changed");
    if (l.profile !== "research") throw new Error("no file must give the research profile");
  }));

describe("papers, retraction and X providers", () => {
  test("--kind papers: OpenAlex, arXiv, then Semantic Scholar (here the first two fail); the hit links the DOI", async () => {
    const f = real({ on: (c) => (host(c.url) === "api.semanticscholar.org" ? new Response(JSON.stringify({ data: [{ title: "P", year: 2024, externalIds: { DOI: "10.1/abc" }, venue: "Nature", citationCount: 3, abstract: "A" }] })) : new Response("", { status: 500 })) });
    const r = await web(f, "search", "protein folding", "--kind", "papers", "--since", "2020-01-01");
    expect(r.out).toContain("https://doi.org/10.1/abc");
    expect(r.out).toContain("provider=semanticscholar results=1/5 tried=openalex:500,arxiv:500");
    expect(r.out).not.toContain("since=ignored");
    expect(f.calls.find((c) => host(c.url) === "api.semanticscholar.org")!.url).toContain("publicationDateOrYear=2020-01-01%3A");
  });
  test("rate limit (429) with Retry-After: wait what OpenAlex asks, then arXiv; a RETRACTED OpenAlex hit says so", async () => {
    const waits: number[] = [];
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2210.03629v3</id><published>2022-10-06T01:00:00Z</published><title>ReAct: Synergizing Reasoning and Acting in Language Models</title><summary>We explore LLMs.</summary><author><name>Shunyu Yao</name></author></entry></feed>`;
    const f = real({ sleep: async (ms) => { waits.push(ms); }, on: (c) => host(c.url) === "api.openalex.org" ? new Response("", { status: 429, headers: { "retry-after": "2" } }) : new Response(atom, { headers: { "content-type": "application/atom+xml" } }) });
    const r = await web(f, "search", "react reasoning acting", "--kind", "papers");
    expect(waits).toEqual([2000]);
    expect(r.out).toContain("https://arxiv.org/abs/2210.03629v3");
    expect(r.out).toContain("overview: https://alphaxiv.org/overview/2210.03629");
    expect(r.out).toContain("provider=arxiv results=1/5 tried=openalex:429");
    const o = real({ on: () => new Response(JSON.stringify({ results: [{ title: "W", doi: "https://doi.org/10.2/x", publication_date: "2023-04-01", is_retracted: true, cited_by_count: 9 }] })) });
    expect((await web(o, "search", "q", "--kind", "papers")).out).toContain("RETRACTED");
  });
  test("web retraction: a Crossref retraction notice marks the DOI retracted; no notice is none", async () => {
    const f = real({ on: (c) => {
      if (c.url.includes("filter=updates%3A10.1%2Fbad") || c.url.includes("filter=updates:10.1%2Fbad")) return new Response(JSON.stringify({ message: { "total-results": 1, items: [{ DOI: "10.1/notice", "update-to": [{ DOI: "10.1/bad", type: "retraction", updated: { "date-parts": [[2021, 3, 4]] } }] }] } }));
      if (c.url.includes("filter=updates")) return new Response(JSON.stringify({ message: { "total-results": 0, items: [] } }));
      return new Response(JSON.stringify({ message: { DOI: "10.1/good" } }), { status: 200 });
    } });
    const r = await web(f, "retraction", "https://doi.org/10.1/bad", "10.1/good");
    expect(r.out).toContain("# web retraction doi=10.1/bad status=retracted retraction 10.1/notice 2021-03-04");
    expect(r.out).toContain("# web retraction doi=10.1/good status=none");
    expect(r.code).toBe(0);
  });
  test("--kind x searches with bird (read only search command), then browse-x", async () => {
    const f = real({ programs: ["bird"], exec: (p, a) => (p === "bird" && a[0] === "search" ? ok(JSON.stringify([{ id: "9", text: "hello", author: { username: "u" }, createdAt: "2026-12-01T00:00:00Z" }])) : ok("")) });
    const r = await web(f, "search", "q", "--kind", "x");
    expect(r.out).toContain("https://x.com/u/status/9");
    expect(r.out).toContain("provider=bird results=1/5 tried=-");
  });
});
