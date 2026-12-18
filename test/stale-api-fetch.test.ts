// Stale reads (release proof 2026-12-18, "What failed" 3): `web fetch --no-cache` of GitHub's latest-release API
// gave v2.9.8 through TinyFish, which served its own cached copy; GitHub said v2.9.9. API URLs are read by plain
// HTTP first, and every remote reader is told how old a copy it may serve: none under --no-cache, else one hour.
import { describe, expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { main } from "../src/web/cli.ts";
import { CACHE_TTL_MS, isApiUrl, isTextLike, planRoutes } from "../src/web/fetch.ts";
import { fetchMonid, indentJson, READER_MAX_AGE_S } from "../src/web/providers.ts";
import { fakeDeps, fixture, host, io, KEYS, LONG_HTML, text } from "./helpers.ts";

const API = "https://api.github.com/repos/denoland/deno/releases/latest";
const PAGE = "https://docs.example.com/guide";

async function run(f: ReturnType<typeof fakeDeps>, args: string[]) {
  const o = io();
  const code = await main(f.deps, ["fetch", ...args], o.io);
  return { code, ...o, header: o.out[0]?.split("\n")[0] ?? "" };
}

/** TinyFish as seen live: its cached copy (v2.9.8) unless the request asks for ttl 0. */
const tinyfish = (c: { body: unknown }) => fixture((c.body as { ttl?: number }).ttl === 0 ? "tinyfish-fetch-live-release" : "tinyfish-fetch-stale-release");

describe("an API URL gets the site's current answer", () => {
  test("--no-cache on GitHub's latest-release API: plain HTTP first, the current tag (the release-proof repro)", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.github.com" ? fixture("github-release-latest") : host(c.url) === "api.fetch.tinyfish.ai" ? tinyfish(c) : "network") });
    const r = await run(f, [API, "--no-cache", "--grep", "tag_name"]);
    expect(r.code).toBe(0);
    expect(r.header).toContain("via=plain ");
    // One field per line: --grep shows the field and its neighbours, not GitHub's one minified line.
    expect(r.out[0]!.split("\n").slice(1)).toContain('  "tag_name": "v2.9.9",');
    expect(r.all()).not.toContain("v2.9.8");
    expect(f.calls.map((c) => host(c.url))).toEqual(["api.github.com"]);
  });
  test("plain refused (GitHub's rate limit, 403): TinyFish reads it live under --no-cache, never its old copy", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.github.com" ? text('{"message":"API rate limit exceeded"}', 403, "application/json") : host(c.url) === "api.fetch.tinyfish.ai" ? tinyfish(c) : "network") });
    const r = await run(f, [API, "--no-cache", "--grep", "tag_name"]);
    expect(r.header).toContain("via=tinyfish tried=plain:403");
    expect(r.all()).toContain("v2.9.9");
    expect(r.all()).not.toContain("v2.9.8");
  });
  test("without --no-cache TinyFish may serve a copy up to an hour old (ttl 3600), never one of any age", async () => {
    const f = fakeDeps({ env: KEYS, on: (c) => (host(c.url) === "api.fetch.tinyfish.ai" ? tinyfish(c) : "network") });
    await run(f, [PAGE]);
    expect((f.calls[0]!.body as { ttl?: number }).ttl).toBe(3600);
  });
});

describe("remote readers are asked for a fresh copy under --no-cache", () => {
  const routeBodies = async (args: string[]) => {
    const f = fakeDeps({ env: KEYS, settings: undefined, on: (c) => (host(c.url) === "docs.example.com" ? text(LONG_HTML) : new Response("", { status: 500 })) });
    await run(f, [PAGE, ...args]);
    const by = (h: string) => f.calls.filter((c) => host(c.url) === h).map((c) => c.body as Record<string, unknown>);
    return { tinyfish: by("api.fetch.tinyfish.ai"), firecrawl: by("api.firecrawl.dev"), exa: by("api.exa.ai"), plain: f.calls.filter((c) => host(c.url) === "docs.example.com").map((c) => c.headers) };
  };
  test("--no-cache: TinyFish ttl 0, Firecrawl maxAge 0, Exa maxAgeHours 0, plain HTTP Cache-Control no-cache", async () => {
    const b = await routeBodies(["--no-cache"]);
    expect(b.tinyfish.map((x) => x.ttl)).toEqual([0]);
    expect(b.firecrawl.length).toBeGreaterThan(0);
    for (const x of b.firecrawl) expect(x.maxAge).toBe(0);
    expect(b.exa.map((x) => x.maxAgeHours)).toEqual([0]);
    expect(b.plain.map((h) => h["cache-control"])).toEqual(["no-cache"]);
  });
  test("default: each reader's age limit is the command's own cache age (one hour); plain HTTP sends no Cache-Control", async () => {
    expect(READER_MAX_AGE_S * 1000).toBe(CACHE_TTL_MS);
    const b = await routeBodies([]);
    expect(b.tinyfish.map((x) => x.ttl)).toEqual([3600]);
    for (const x of b.firecrawl) expect(x.maxAge).toBe(3_600_000);
    expect(b.exa.map((x) => x.maxAgeHours)).toEqual([1]);
    expect(b.plain.map((h) => h["cache-control"])).toEqual([undefined]);
  });
  test("monid: tinyfish /free/fetch gets ttl, context.dev gets maxAgeMs, 0 when fresh", async () => {
    const f = fakeDeps({ programs: ["monid"], exec: () => ({ code: 0, stdout: JSON.stringify({ status: "COMPLETED", output: { markdown: "# T\n" + "x".repeat(600) } }), stderr: "", timedOut: false }) });
    await fetchMonid(f.deps, PAGE, true, "monid-tinyfish", true);
    await fetchMonid(f.deps, PAGE, false, "monid", true);
    await fetchMonid(f.deps, PAGE, false, "monid", false);
    const arg = (k: number, flag: string) => JSON.parse(f.execs[k]!.args[f.execs[k]!.args.indexOf(flag) + 1]!);
    expect(arg(0, "-i")).toEqual({ urls: [PAGE], ttl: 0 });
    expect(arg(1, "--query")).toEqual({ url: PAGE, maxAgeMs: 0 });
    expect(arg(2, "--query")).toEqual({ url: PAGE, maxAgeMs: 3_600_000 });
  });
});

describe("indentJson", () => {
  test("property: a JSON answer keeps its value, one field per line; any other body stays as sent", () =>
    hegel.test((tc) => {
      const keys = tc.draw(gs.arrays(gs.sampledFrom(["tag_name", "name", "a b", "ü", "x\"y"]), { minSize: 0, maxSize: 5 }), "keys");
      const vals = tc.draw(gs.arrays(gs.integers({ minValue: -1000, maxValue: 1000 }), { minSize: keys.length, maxSize: keys.length }), "vals");
      const o = Object.fromEntries(keys.map((k, i) => [k, vals[i]!]));
      const ct = tc.draw(gs.sampledFrom(["application/json", "application/json; charset=utf-8", "application/vnd.github+json", "text/plain", "text/markdown"]), "ct");
      const body = JSON.stringify(o);
      const out = indentJson(body, ct);
      if (ct.startsWith("text/")) {
        if (out !== body) throw new Error("non-JSON type changed");
        return;
      }
      if (JSON.stringify(JSON.parse(out)) !== body) throw new Error("value changed");
      if (Object.keys(o).length > 0 && out.split("\n").length !== Object.keys(o).length + 2) throw new Error("not one field per line: " + out);
      if (indentJson(body.slice(0, -1) || "{", ct) !== (body.slice(0, -1) || "{")) throw new Error("broken JSON changed");
    }, { testCases: 300 }));
});

describe("isApiUrl", () => {
  test("examples", () => {
    for (const u of [API, "https://api.npmjs.org/downloads/point/last-week/bun", "https://registry.npmjs.org/xstate", "https://crates.io/api/v1/crates/serde", "https://pypi.org/pypi/requests/json", "https://pypi.org/pypi/requests/2.32.0/json", "https://API.Example.com./v1"]) expect([u, isApiUrl(new URL(u))]).toEqual([u, true]);
    for (const u of [PAGE, "https://github.com/denoland/deno/releases/latest", "https://pypi.org/project/requests/", "https://example.com/docs/api/", "https://rapi.example.com/x", "https://example.com/apis"]) expect([u, isApiUrl(new URL(u))]).toEqual([u, false]);
  });
  test("property: plain HTTP is the first route exactly for text-like and API URLs (no --wait)", () =>
    hegel.test((tc) => {
      const sub = tc.draw(gs.sampledFrom(["api.", "", "www.", "docs.", "apis.", "rapi."]), "sub");
      const dom = tc.draw(gs.sampledFrom(["github.com", "example.org", "npmjs.org", "pypi.org"]), "dom");
      const path = tc.draw(gs.sampledFrom(["/", "/api", "/api/v1/x", "/docs/api/", "/pypi/requests/json", "/x.json", "/guide", "/apis/x", "/a.pdf"]), "path");
      const url = new URL(`https://${sub}${dom}${path}`);
      const routes = planRoutes(fakeDeps({ env: KEYS }).deps, url, null);
      const expected = isTextLike(url) || isApiUrl(url);
      if ((routes[0] === "plain") !== expected) throw new Error(`${url.href}: ${routes.join(",")}`);
      if (sub === "api." && routes[0] !== "plain") throw new Error(`${url.href}: an api.* host must start with plain`);
    }, { testCases: 300 }));
});
