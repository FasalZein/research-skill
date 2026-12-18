// Final repair (review-providers-closure.md): one failing-first test per finding fixed. Red on 79d09cc, green after.
import { describe, expect, test } from "bun:test";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { takeTurn, providerFolder } from "../src/web/keys.ts";
import * as P from "../src/web/providers.ts";
import { parseSettings, resolveKeys, SettingsError } from "../src/web/settings.ts";
import * as Sp from "../src/web/spawn.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, host, io, scratch } from "./helpers.ts";

const ok = (stdout: string, code = 0, stderr = ""): ExecResult => ({ code, stdout, stderr, timedOut: false });
const LONG = "Body sentence with enough words. ".repeat(40);
const hits = (title = "t") => new Response(JSON.stringify({ results: [{ title, url: "https://a.example/" }] }));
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

describe("S1 one settings snapshot for the child environment", () => {
  test("the launcher reads no settings; programs get the variables the command's own snapshot names", async () => {
    expect(readFileSync(join(import.meta.dir, "..", "src", "web", "main.ts"), "utf8")).not.toContain("loadSettings");
    const seen: Array<string[] | undefined> = [];
    const f = withFile({ providers: { exa: { keys: ["$MY_EXA_KEY"] }, mine: { type: "command", search: ["mysearch", "{query}"] } }, profiles: { research: { search: ["mine"] } } }, { programs: ["mysearch"], exec: () => ok(JSON.stringify([{ title: "C", url: "https://c.example/" }])) });
    const orig = f.deps.exec;
    f.deps.exec = (p, a, t, s, secrets) => { seen.push(secrets); return orig(p, a, t, s, secrets); };
    await web(f, "search", "q");
    expect(seen[0]).toContain("MY_EXA_KEY");
    expect(seen[0]).toContain("TINYFISH_API_KEY");
  });
});

describe("S2 key masking", () => {
  test("a variable value shorter than 8 characters is not used as a key", async () => {
    const r = await web(fakeDeps({ env: { EXA_API_KEY: "abc" }, on: () => hits() }), "search", "q", "--provider", "exa");
    expect(r.code).toBe(1);
  });
  test("a key equal to a JSON field name leaves --json intact", async () => {
    const r = await web(fakeDeps({ env: { EXA_API_KEY: "providers" } }), "providers", "--json");
    const doc = JSON.parse(r.out);
    expect(Array.isArray(doc.providers)).toBe(true);
  });
  test("a JSON-escaped echo of a key is masked in the decoded --json value", async () => {
    const key = 'k3y"with/slash+plus';
    const f = fakeDeps({ env: { EXA_API_KEY: key }, on: () => hits(`echo ${JSON.stringify(key).slice(1, -1)}`) });
    const doc = JSON.parse((await web(f, "search", "q", "--json")).out);
    expect(doc.results[0].title).not.toContain(JSON.stringify(key).slice(1, -1));
    expect(doc.results[0].title).not.toContain(key);
  });
  test("an invalid profile equal to a key is not echoed", async () => {
    const key = "sk-profile-secret-1";
    const r = await web(fakeDeps({ settings: "file", env: { EXA_API_KEY: key, RESEARCH_SKILL_PROFILE: key } }), "providers");
    expect(r.code).toBe(2);
    expect(r.err).not.toContain(key);
  });
  test("a key inside WEB_CACHE_DIR is masked in the printed header and the saved header", async () => {
    const key = "sk-cachedir-secret-1";
    const dir = join(scratch("web-cache-"), key);
    const f = fakeDeps({ env: { EXA_API_KEY: key, WEB_CACHE_DIR: dir }, on: (c) => (host(c.url) === "a.example" ? new Response(`<html><title>P</title><p>${LONG}</p></html>`, { headers: { "content-type": "text/html" } }) : new Response("", { status: 500 })) });
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).not.toContain(key);
    const saved = readdirSync(dir).map((n) => readFileSync(join(dir, n), "utf8").split("\n")[0]).join("\n");
    expect(saved).not.toContain(key);
  });
});

test("A: an option's value is never read as --profile", async () => {
  const doc = { profiles: { free: { fetch: ["tinyfish"] }, research: { fetch: ["exa"] } } };
  const f = withFile(doc, { env: { RESEARCH_SKILL_PROFILE: "free", EXA_API_KEY: "ex-0123456789" }, on: () => new Response(`<html><p>${LONG}</p></html>`, { headers: { "content-type": "text/html" } }) });
  await web(f, "fetch", "https://example.org/", "--no-cache", "--grep", "--profile=research");
  expect(f.calls.filter((c) => host(c.url) === "api.exa.ai").length).toBe(0);
});

test("B: a claimer that listed before a cleanup never gets a number handed out before", () => {
  const dir = scratch("web-turns-");
  const folder = join(dir, providerFolder("exa"));
  mkdirSync(folder, { recursive: true });
  for (let n = 0; n < 2000; n++) writeFileSync(join(folder, `${n}.turn`), "");
  expect(takeTurn(dir, "exa")).toBe(2000); // retires block 0: files 0..999 removed
  const stale = takeTurn(dir, "exa", { listTop: () => -1 }); // listed the empty folder long ago
  expect(stale).not.toBeNull();
  expect(stale!).toBeGreaterThan(2000);
});

test("C: with only relative temp variables, no state or cache path is relative", () => {
  const code = `import { tempBase, stateDir } from ${JSON.stringify(join(import.meta.dir, "..", "src", "web", "keys.ts"))}; import { cacheDir } from ${JSON.stringify(join(import.meta.dir, "..", "src", "web", "fetch.ts"))}; const v = [tempBase(process.env), stateDir(process.env), cacheDir(process.env)]; console.log(JSON.stringify(v));`;
  const p = Bun.spawnSync(["bun", "-e", code], { env: { PATH: process.env.PATH!, HOME: process.env.HOME!, TMPDIR: "relative/tmp", TEMP: "rel2", TMP: "" } });
  const vals = JSON.parse(p.stdout.toString()) as Array<string | null>;
  for (const v of vals) expect(v === null || v.startsWith("/")).toBe(true);
});

describe("D: exhaustion by service, not label", () => {
  test("search: after a 429 from exa, an alias of the same service with the same key is not called", async () => {
    const f = withFile({ providers: { other: { type: "exa", keys: ["$EXA_API_KEY"] } }, profiles: { research: { search: ["exa", "other", "tinyfish"] } } }, { env: { EXA_API_KEY: "ex-0123456789", TINYFISH_API_KEY: "tf-0123456789" }, on: (c) => (host(c.url) === "api.exa.ai" ? new Response("", { status: 429 }) : hits()) });
    const r = await web(f, "search", "q");
    expect(f.calls.filter((c) => host(c.url) === "api.exa.ai").length).toBe(1);
    expect(r.out).toContain("tried=exa:429,other:same-service");
  });
  test("fetch: after a 401 from exa, the alias does not run", async () => {
    const f = withFile({ providers: { other: { type: "exa", keys: ["$EXA_API_KEY"] } }, profiles: { research: { fetch: ["exa", "other"] } } }, { env: { EXA_API_KEY: "ex-0123456789" }, on: (c) => (host(c.url) === "api.exa.ai" ? new Response("", { status: 401 }) : new Response("", { status: 500 })) });
    await web(f, "fetch", "https://a.example/p");
    expect(f.calls.filter((c) => host(c.url) === "api.exa.ai").length).toBe(1);
  });
});

describe("E: a rate-limit wait from every adapter, under the selected name", () => {
  test("Monid search 429 waits the provider's default", async () => {
    const waits: number[] = [];
    const f = withFile({ providers: { monid: { retryAfterDefault: 2 } }, profiles: { research: { search: ["monid", "tinyfish"] } } }, { env: { TINYFISH_API_KEY: "tf-0123456789" }, programs: ["monid"], sleep: async (ms) => { waits.push(ms); }, exec: () => ok(JSON.stringify({ status: "FAILED", providerResponse: { httpStatus: 429 } }), 1), on: () => hits() });
    await web(f, "search", "q");
    expect(waits).toEqual([2000]);
  });
  test("an OpenAlex alias takes its own retryAfterDefault", async () => {
    const waits: number[] = [];
    const f = withFile({ providers: { oa2: { type: "openalex", retryAfterDefault: 2 } }, profiles: { research: { kinds: { papers: { search: ["oa2", "arxiv"] } } } } }, { sleep: async (ms) => { waits.push(ms); }, on: (c) => (host(c.url) === "api.openalex.org" ? new Response("", { status: 429 }) : new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>')) });
    await web(f, "search", "q", "--kind", "papers");
    expect(waits).toEqual([2000]);
  });
  test("browse-x: a fetch 429 carries a wait; the whole Retry-After date is read", async () => {
    const f = fakeDeps({ env: { BROWSE_X_SCRIPT: "/x/b.ts" }, exec: () => ok("", 1, "browse-x: HTTP 429 from https://mdfromx.com/x\nretry-after: 3\n") });
    const a = await P.fetchBrowseX(f.deps, "https://x.com/u/status/1");
    expect(a).toMatchObject({ kind: "error", detail: "provider-http429", waitMs: 3000 });
    expect(P.retryAfterIn("x\nretry-after: Fri, 18 Dec 2026 19:00:22 GMT\n")).toBe("Fri, 18 Dec 2026 19:00:22 GMT");
  });
});

describe("F: one absolute deadline", () => {
  test("time spent taking the key turn counts: no request starts after the budget", async () => {
    let clock = 0;
    const f = fakeDeps({ env: { EXA_API_KEY: "ex-aaaa1111,ex-bbbb2222" }, on: () => hits() });
    f.deps.now = () => clock;
    f.deps.turn = () => { clock += 60; return 0; };
    f.deps.searchTimeoutMs = 50;
    await web(f, "search", "q", "--provider", "exa");
    expect(f.calls.length).toBe(0);
  });
  test("an answer after the deadline is a timeout, not a result", async () => {
    let clock = 0;
    const f = fakeDeps({ env: { EXA_API_KEY: "ex-0123456789" }, on: () => { clock += 100; return hits(); } });
    f.deps.now = () => clock;
    f.deps.searchTimeoutMs = 50;
    const r = await web(f, "search", "q", "--provider", "exa");
    expect(r.out).toContain("provider=none");
  });
  test("a wait that uses the URL's time leaves the next route unsent and out of tried", async () => {
    let clock = 0;
    const f = withFile({ profiles: { research: { fetch: ["tinyfish", "exa"] } } }, { env: { TINYFISH_API_KEY: "tf-0123456789", EXA_API_KEY: "ex-0123456789" }, urlTimeoutMs: 1000, sleep: async (ms) => { clock += ms; }, on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? new Response("", { status: 429, headers: { "retry-after": "5" } }) : new Response("", { status: 500 })) });
    f.deps.now = () => clock;
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).toContain("tried=tinyfish:provider-http429");
    expect(r.out).not.toContain("exa:");
  });
});

describe("G: a retraction check is conclusive only on positive evidence", () => {
  const run = async (updates: unknown, work: unknown) => {
    const f = fakeDeps({ on: (c) => new Response(JSON.stringify(c.url.includes("filter=updates") ? updates : work)) });
    return (await P.checkRetraction(f.deps, "10.1/x")).status;
  };
  test("a notice without update-to, a missing total, a total the items do not reach, a foreign work: error", async () => {
    expect(await run({ message: { items: [{}], "total-results": 1 } }, { message: { DOI: "10.1/x" } })).toBe("error");
    expect(await run({ message: { items: [] } }, { message: { DOI: "10.1/x" } })).toBe("error");
    expect(await run({ message: { items: [], "total-results": 42 } }, { message: { DOI: "10.1/x" } })).toBe("error");
    expect(await run({ message: { items: [], "total-results": 0 } }, { message: { DOI: "10.9/other" } })).toBe("error");
    const corr = Array.from({ length: 100 }, (_, i) => ({ DOI: `10.9/${i}`, "update-to": [{ DOI: "10.1/x", type: "correction" }] }));
    expect(await run({ message: { items: corr, "total-results": 101 } }, {})).toBe("error");
    expect(await run({ message: { items: [], "total-results": 0 } }, { message: { DOI: "10.1/X" } })).toBe("none");
  });
});

test("H: a failed Monid run is never evidence, whatever HTTP status it embeds", async () => {
  const f = fakeDeps({ programs: ["monid"], exec: () => ok(JSON.stringify({ status: "FAILED", providerResponse: { httpStatus: 200 }, output: { results: [{ title: "H", url: "https://m.example/" }], markdown: LONG } }), 1) });
  expect(await P.searchMonid(f.deps, "monid", { query: "q", n: 5, domains: [], since: null, until: null })).toMatchObject({ kind: "skip" });
  expect((await P.fetchMonid(f.deps, "https://a.example/", false)).kind).toBe("error");
});

test("I: source URLs are parsed, not prefix-checked; the overview id comes from the path only", () => {
  const m = (url: string) => ({ title: "t", url, date: null, snippet: "" });
  const got = P.validHits([{ u: "https://" }, { u: "https://a b.example/" }, { u: "HTTPS://A.EXAMPLE/x" }], (x) => m(String(x.u)));
  expect(got.map((h) => h.url)).toEqual(["https://a.example/x"]);
  expect(P.arxivId("https://alphaxiv.org/other?cite=arxiv.org/abs/2210.03629")).toBeNull();
  expect(P.arxivId("https://arxiv.org/abs/2210.036299")).toBeNull();
  expect(P.arxivId("https://arxiv.org/abs/2210.03629v3")).toBe("2210.03629");
});

test("J: dates are UTC days and real calendar days", () => {
  expect(P.toDate("2025-12-31T23:50:00-01:00")).toBe("2026-01-01");
  expect(P.toDate("2026-02-30")).toBeNull();
  expect(P.xDate("Sun Dec 31 23:50:00 -0030 2017")).toBe("2018-01-01");
});

describe("K: parser and schema agree", () => {
  const bad: unknown[] = [
    { $schema: false },
    { providers: { command: { fetch: ["x", "{url}"] } } },
    { providers: { c: { type: null } } },
    { providers: { c: { type: "command", fetch: ["", "{url}"] } } },
    { providers: { c: { type: "command", fetch: ["{url}", "x"] } } },
    { providers: { cr2: { type: "crossref" } } },
    { providers: { scrapling: { retryAfterDefault: 2 } } },
  ];
  const good: unknown[] = [{}, { providers: { c: { type: "command", fetch: ["my-fetch", "{url}"] } } }, JSON.parse(readFileSync(join(import.meta.dir, "..", "schema", "settings.example.json"), "utf8"))];
  test("the parser refuses each structural mistake", () => {
    for (const d of bad) expect(() => parseSettings(d)).toThrow(SettingsError);
    for (const d of good) expect(() => parseSettings(d)).not.toThrow();
  });
  test("the JSON schema (Draft 2020-12, python jsonschema) gives the same verdicts", () => {
    const schema = join(import.meta.dir, "..", "schema", "settings.schema.json");
    const docs = JSON.stringify([...bad.map((d) => [d, false]), ...good.map((d) => [d, true])]);
    const py = "import json,sys,jsonschema\ns=json.load(open(sys.argv[1]))\nv=jsonschema.Draft202012Validator(s)\nprint(json.dumps([v.is_valid(d)==want for d,want in json.loads(sys.stdin.read())]))";
    const p = Bun.spawnSync(["python3", "-c", py, schema], { stdin: new TextEncoder().encode(docs) });
    expect(p.exitCode).toBe(0); // needs python3 with jsonschema (4.x)
    expect(JSON.parse(p.stdout.toString()).every(Boolean)).toBe(true);
  });
});

describe("L: safe references and diagnostics", () => {
  test("inherited names are no variables; odd types and lone surrogates are SettingsErrors; diagnostics are one line", () => {
    expect(resolveKeys(["$constructor", "$toString", "$__proto__"], {})).toEqual([]);
    expect(() => parseSettings({ providers: { c: { type: { toString: false } } } })).toThrow(SettingsError);
    expect(() => parseSettings({ providers: { exa: { keys: ["abcdefgh\uD800"] } } })).toThrow(SettingsError);
    let msg = "";
    try { parseSettings({ providers: { "a\nb": {} } }); } catch (e) { msg = (e as Error).message; }
    expect(msg.split("\n").length).toBe(1);
  });
});

describe("M: readiness as execution sees it", () => {
  test("a command whose search program is missing is not ready for search", async () => {
    const f = withFile({ providers: { mine: { type: "command", search: ["nosearch", "{query}"], fetch: ["myfetch", "{url}"] } }, profiles: { research: { search: ["mine"] } } }, { programs: ["myfetch"] });
    const r = await web(f, "providers");
    expect(r.out).toContain("search order: (mine: no-tool)");
  });
  test("Windows: an explicit .cmd is not found (it would be refused at start); a folder is no program", () => {
    expect(Sp.resolveProgram("C:\\npm\\monid.cmd", {}, "win32", () => true)).toBeNull();
    expect(Sp.fileExists("darwin")(scratch("web-dir-"))).toBe(false);
  });
});

test("N: recorded fixtures hold no account, run, person or local-path data", () => {
  const dir = join(import.meta.dir, "fixtures", "recorded");
  const FORBIDDEN_KEYS = /^(tenantId|request_id|requestId|runId|run_id|orcid|email|author|authors|authorships|affiliations|institutions|raw_author_name|accountId|userId|workspaceId)$/;
  const FORBIDDEN_TEXT = [/\/Users\//, /\/var\/folders\//, /orcid\.org/i, /\b01[0-9A-Z]{24}\b/, /[\w.+-]+@[\w-]+\.[\w.]+/, /@(?!example_user\b)[A-Za-z0-9_]{2,15}\b/];
  const walk = (v: unknown, where: string): void => {
    if (typeof v === "string") {
      for (const re of FORBIDDEN_TEXT) if (re.test(v)) throw new Error(`FIXTURE ${where}: matches ${re}`);
      const t = v.trim();
      if (t.startsWith("{") || t.startsWith("[")) { try { walk(JSON.parse(t), `${where}(json)`); } catch (e) { if ((e as Error).message.startsWith("FIXTURE")) throw e; } }
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${where}[${i}]`));
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (FORBIDDEN_KEYS.test(k)) throw new Error(`FIXTURE ${where}.${k}: forbidden field`); walk(x, `${where}.${k}`); }
  };
  for (const n of readdirSync(dir)) walk(JSON.parse(readFileSync(join(dir, n), "utf8")), n);
});

test("O: a command provider works through both output channels (search via {out}, fetch via stdout)", async () => {
  const f = withFile({ providers: { mine: { type: "command", search: ["mysearch", "{query}", "{out}"], fetch: ["myfetch", "{url}"] } }, profiles: { research: { search: ["mine"], fetch: ["mine"] } } }, { programs: ["mysearch", "myfetch"], exec: (p, a) => {
    if (p === "mysearch") { writeFileSync(a[1]!, JSON.stringify({ results: [{ title: "C", url: "https://c.example/" }] })); return ok(""); }
    return ok(LONG);
  } });
  expect((await web(f, "search", "q")).out).toContain("provider=mine results=1/5");
  expect((await web(f, "fetch", "https://a.example/p")).out).toContain("via=mine tried=-");
});

test("P: the starter's research papers order is the default (Exa last)", () => {
  const s = parseSettings(JSON.parse(readFileSync(join(import.meta.dir, "..", "schema", "settings.example.json"), "utf8")));
  expect(s.profiles.research!.kinds.papers!.search).toEqual(["openalex", "arxiv", "semanticscholar", "exa"]);
});
