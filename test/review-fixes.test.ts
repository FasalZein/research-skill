// One failing-first test per review finding fixed in the repair round (review-providers.md, 2026-12-18).
// Each ran red on a24de3a (before the fixes) and green after; see PROVIDERS.md "Repair round".
import { describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { main } from "../src/web/cli.ts";
import { judge } from "../src/web/judge.ts";
import { stateDir, takeTurn } from "../src/web/keys.ts";
import { parseSettings, resolveKeys, SettingsError } from "../src/web/settings.ts";
import type { ExecResult } from "../src/web/types.ts";
import { fakeDeps, host, io, scratch } from "./helpers.ts";

const ok = (stdout: string): ExecResult => ({ code: 0, stdout, stderr: "", timedOut: false });
const LONG = "Body sentence with enough words. ".repeat(40);

async function web(f: ReturnType<typeof fakeDeps>, ...args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}
const real = (o: Parameters<typeof fakeDeps>[0] = {}) => fakeDeps({ ...o, settings: "file" });
function withFile(doc: unknown, o: Parameters<typeof fakeDeps>[0] = {}) {
  const file = join(scratch("web-settings-"), "settings.json");
  writeFileSync(file, typeof doc === "string" ? doc : JSON.stringify(doc));
  return real({ ...o, env: { RESEARCH_SKILL_SETTINGS: file, ...(o.env ?? {}) } });
}

describe("P0 Windows argument integrity", () => {
  test("programs are spawned with argv straight to the program, never through a shell", () => {
    const src = readFileSync(join(import.meta.dir, "..", "src", "web", "main.ts"), "utf8");
    expect(src).not.toMatch(/shell:\s*WIN/);
    expect(src).toContain("shell: false");
  });
});

describe("P0 secret handling", () => {
  test("a key is redacted also JSON-escaped and percent-encoded", async () => {
    const key = 'k3y"with/slash+plus';
    const f = fakeDeps({ env: { EXA_API_KEY: key }, on: () => new Response(JSON.stringify({ results: [{ title: `${JSON.stringify(key).slice(1, -1)} and ${encodeURIComponent(key)}`, url: "https://a.example/" }] })) });
    const r = await web(f, "search", "q", "--json");
    expect(r.out).not.toContain(JSON.stringify(key).slice(1, -1));
    expect(r.out).not.toContain(encodeURIComponent(key));
  });
  test("a malformed settings file is reported by path only, never with its text", async () => {
    const r = await web(withFile('{"providers":{"exa":{"keys":["sk-very-secret-literal"]}'), "providers");
    expect(r.code).toBe(2);
    expect(r.err).not.toContain("sk-very-secret");
  });
  test("a literal key shorter than 8 characters is refused (it could not be redacted safely)", () => {
    expect(() => parseSettings({ providers: { exa: { keys: ["abc"] } } })).toThrow("a literal key is at least 8 characters");
  });
});

describe("P1 key turns: no lock to steal", () => {
  test("an old lock folder that cannot be removed does not stall the turn (it used to loop)", async () => {
    const dir = scratch("web-turns-");
    mkdirSync(join(dir, "exa.lock"), { recursive: true });
    writeFileSync(join(dir, "exa.lock", "x"), "");
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(dir, "exa.lock"), old, old);
    const t0 = Date.now();
    const n = takeTurn(dir, "exa");
    expect(Date.now() - t0).toBeLessThan(2500);
    expect(n).toBe(0);
  }, 10_000);
  test("an empty TMPDIR does not make a relative state folder", () => {
    expect(isAbsolute(stateDir({ TMPDIR: "", TEMP: "/tmp" })!)).toBe(true);
  });
});

describe("P1 Monid uses its CLI's stored login only", () => {
  test("keys on monid are a settings error; the CLI never gets MONID_API_KEY from us", async () => {
    const r = await web(withFile({ providers: { monid: { keys: ["$MONID_API_KEY"] } } }), "providers");
    expect(r.code).toBe(2);
    expect(r.err).toContain("providers.monid.keys");
    const seen: Array<string[] | undefined> = [];
    const f = real({ env: { MONID_API_KEY: "mk-0123456789" }, programs: ["monid"], exec: (p) => ok(p === "monid" ? JSON.stringify({ providerResponse: { httpStatus: 200 }, output: { results: [{ title: "H", url: "https://m.example/" }] } }) : "") });
    const orig = f.deps.exec;
    f.deps.exec = (p, a, t, s, secrets) => { seen.push(secrets); return orig(p, a, t, s, secrets); };
    await web(f, "search", "q");
    // The CLI passes the variables to leave out of the child's environment: MONID_API_KEY is among them.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((e) => e !== undefined && e.includes("MONID_API_KEY"))).toBe(true);
  });
});

describe("P1 retraction: an incomplete check is never clean", () => {
  test("no notice, then the work lookup fails: status=error and exit 1", async () => {
    const f = real({ on: (c) => (c.url.includes("filter=updates") ? new Response(JSON.stringify({ message: { items: [] } })) : new Response("", { status: 503 })) });
    const r = await web(f, "retraction", "10.1/x");
    expect(r.out).toContain("status=error");
    expect(r.code).toBe(1);
  });
  test("a retraction on the second page of notices is found", async () => {
    const filler = Array.from({ length: 100 }, (_, i) => ({ DOI: `10.9/c${i}`, "update-to": [{ DOI: "10.1/x", type: "correction" }] }));
    const f = real({ on: (c) => {
      if (c.url.includes("cursor=*") || c.url.includes("cursor=%2A")) return new Response(JSON.stringify({ message: { "total-results": 101, items: filler, "next-cursor": "N2" } }));
      if (c.url.includes("cursor=N2")) return new Response(JSON.stringify({ message: { "total-results": 101, items: [{ DOI: "10.9/r", "update-to": [{ DOI: "10.1/x", type: "retraction" }] }], "next-cursor": "N3" } }));
      return new Response("{}", { status: 500 });
    } });
    const r = await web(f, "retraction", "10.1/x");
    expect(r.out).toContain("status=retracted");
  });
  test("crossref turned off: no request is sent", async () => {
    const f = withFile({ providers: { crossref: { enabled: false } } }, { on: () => new Response("{}") });
    const r = await web(f, "retraction", "10.1/x");
    expect(f.calls.length).toBe(0);
    expect(r.code).toBe(1);
  });
});

describe("P1/P2 429 waits: no invented numbers", () => {
  test("a 429 without Retry-After goes to the next service at once (no 6 s for Firecrawl)", async () => {
    const waits: number[] = [];
    const f = withFile({ profiles: { research: { search: ["firecrawl", "tinyfish"] } } }, { env: { FIRECRAWL_API_KEY: "fc-0123456789", TINYFISH_API_KEY: "tf-0123456789" }, sleep: async (ms) => { waits.push(ms); },
      on: (c) => host(c.url) === "api.firecrawl.dev" ? new Response("", { status: 429 }) : new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.example/" }] })) });
    expect((await web(f, "search", "q")).code).toBe(0);
    expect(waits).toEqual([]);
  });
  test("after a Firecrawl 429, Firecrawl stealth does not run for that URL", async () => {
    const f = withFile({ profiles: { research: { fetch: ["exa", "firecrawl"] } } }, { env: { EXA_API_KEY: "ex-0123456789", FIRECRAWL_API_KEY: "fc-0123456789" },
      on: (c) => host(c.url) === "api.exa.ai" ? new Response(JSON.stringify({ results: [{ title: "", text: "short" }] })) : host(c.url) === "api.firecrawl.dev" ? new Response("", { status: 429 }) : new Response("", { status: 500 }) });
    await web(f, "fetch", "https://a.example/p");
    expect(f.calls.filter((c) => host(c.url) === "api.firecrawl.dev").length).toBe(1);
  });
});

describe("header size: skipped providers are a count", () => {
  test("a user with no keys sees tried=- skipped=N, not every provider", async () => {
    const f = real({ on: () => new Response(`<html><title>P</title><body><p>${LONG}</p></body></html>`, { headers: { "content-type": "text/html" } }) });
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).toContain("via=plain-html tried=- skipped=6 chars=");
  });
});

describe("P1 command and judge", () => {
  test("a command that exits non-zero is a failure even with output", async () => {
    const f = withFile({ providers: { mine: { type: "command", fetch: ["myfetch", "{url}"] } }, profiles: { research: { fetch: ["mine"] } } }, { programs: ["myfetch"], exec: () => ({ code: 1, stdout: LONG, stderr: "", timedOut: false }), on: () => new Response("", { status: 500 }) });
    const r = await web(f, "fetch", "https://a.example/p");
    expect(r.out).toContain("tried=mine:command-error");
  });
  test("an article whose heading only contains the words is not a challenge", () => {
    const t = `Attention required for a school grant\n${LONG}${LONG}${LONG}`;
    expect(judge({ kind: "page", status: 200, text: t, title: "Attention required for a school grant" }, 500).outcome).toBe("ok");
  });
});

describe("P1 settings", () => {
  test("a settings path that exists but cannot be read (a folder) is an error, not the defaults", async () => {
    const dir = scratch("web-settings-dir-");
    const r = await web(real({ env: { RESEARCH_SKILL_SETTINGS: dir } }), "providers");
    expect(r.code).toBe(2);
  });
  test("a literal key is one key as written", () => {
    expect(resolveKeys(["literal,with,commas"], {})).toEqual(["literal,with,commas"]);
  });
  test("an inherited object name is no provider: SettingsError, not TypeError", () => {
    expect(() => parseSettings({ profiles: { p: { search: ["constructor"] } } })).toThrow(SettingsError);
  });
  test("a provider listed twice is refused", () => {
    expect(() => parseSettings({ profiles: { p: { fetch: ["tinyfish", "tinyfish"] } } })).toThrow("listed twice");
  });
});

describe("P1 provider rows and dates", () => {
  test("a malformed row from one provider does not end the search", async () => {
    const f = withFile({ profiles: { research: { search: ["openalex", "tinyfish"] } } }, { env: { TINYFISH_API_KEY: "tf-0123456789" }, on: (c) => host(c.url) === "api.openalex.org" ? new Response(JSON.stringify({ results: [null] })) : new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.example/" }] })) });
    const r = await web(f, "search", "q");
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("internal error");
  });
  test("a Semantic Scholar paper with a year only gets no made-up January 1", async () => {
    const f = withFile({ profiles: { research: { search: ["semanticscholar"] } } }, { on: () => new Response(JSON.stringify({ data: [{ title: "P", year: 2024, url: "https://s.example/p" }] })) });
    const r = await web(f, "search", "q");
    expect(r.out).not.toContain("2024-01-01");
  });
});
