// Properties for the release-review security fixes (findings 2, 3, 4, 9, 22): input spaces drawn by Hegel.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { parseCacheHeader, pinPage } from "../src/web/fetch.ts";
import { BUILTIN_KEY_VARS, isCalendarDay, makeRedactor } from "../src/web/providers.ts";
import { defaultSettings } from "../src/web/settings.ts";
import { fakeDeps, io, scratch } from "./helpers.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

const URL_PIECES = ["a", "b", "/", "?", "&", "=", "wait=6000", "via=firecrawl", "title=\"x\"", "tried=-", "%20", "#frag", "-", "chars=1/1"];

test("finding 9: header fields come back exactly as written, whatever the URL holds", () =>
  hegel.test((tc) => {
    const url = "https://example.org/" + tc.draw(gs.arrays(gs.sampledFrom(URL_PIECES), { maxSize: 12 }), "path").join("");
    const via = tc.draw(gs.sampledFrom(["plain-html", "tinyfish", "firecrawl-stealth", "browser"]), "via");
    const wait = tc.draw(gs.sampledFrom([null, 1, 6000, 30000]), "wait");
    const title = tc.draw(gs.sampledFrom(["", "T", "wait=5 via=x", "a title"]), "title");
    const line = `# web fetch status=ok url=${url} via=${via}${wait === null ? "" : ` wait=${wait}`} tried=- chars=9/9 truncated=no title="${title}" file=/tmp/x.md`;
    const h = parseCacheHeader(line);
    if (h === null || h.url !== url || h.via !== via || h.wait !== wait || h.title !== title) fail(`${line} -> ${JSON.stringify(h)}`);
  }, { testCases: 400 }));

test("finding 22: isCalendarDay is exactly the days a UTC calendar has (no rollover)", () =>
  hegel.test((tc) => {
    const y = tc.draw(gs.integers({ minValue: 1, maxValue: 9999 }), "y");
    const m = tc.draw(gs.integers({ minValue: -1, maxValue: 14 }), "m");
    const d = tc.draw(gs.integers({ minValue: -1, maxValue: 33 }), "d");
    const t = new Date(0);
    t.setUTCFullYear(y, m - 1, d);
    const real = t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
    if (isCalendarDay(y, m, d) !== real) fail(`${y}-${m}-${d}: ${isCalendarDay(y, m, d)} vs ${real}`);
  }, { testCases: 2000 }));

const KEY_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789-_".split("");

test("finding 3: every built-in and configured key value is masked, whatever keys the settings give a provider", () =>
  hegel.test((tc) => {
    const key = () => "k" + tc.draw(gs.arrays(gs.sampledFrom(KEY_CHARS), { minSize: 9, maxSize: 20 }), "key").join("");
    const env: Record<string, string> = {};
    for (const v of BUILTIN_KEY_VARS) if (tc.draw(gs.booleans(), `set ${v}`)) env[v] = key();
    const s = defaultSettings();
    for (const p of ["exa", "tinyfish", "firecrawl"]) {
      if (tc.draw(gs.booleans(), `override ${p}`)) {
        env[`MY_${p.toUpperCase()}`] = key();
        s.providers[p] = { ...s.providers[p]!, keys: [`$MY_${p.toUpperCase()}`] };
      }
    }
    const f = fakeDeps({ env, settings: { settings: s, path: null, found: false, profile: "research" } });
    const redact = makeRedactor(f.deps);
    const values = Object.entries(env).filter(([k]) => k !== "WEB_CACHE_DIR").map(([, v]) => v);
    const out = redact(values.map((v, i) => `${i}:${v} "${JSON.stringify(v)}" ${encodeURIComponent(v)}`).join(" | "));
    for (const v of values) if (out.includes(v)) fail(`${v} not masked in ${out}`);
  }, { testCases: 200 }));

test("finding 2: any URL with userinfo is refused before a request, and its secret is never printed", () =>
  hegel.testAsync(async (tc) => {
    const user = tc.draw(gs.arrays(gs.sampledFrom(KEY_CHARS), { minSize: 1, maxSize: 8 }), "user").join("");
    const pass = tc.draw(gs.sampledFrom([null, "s3cretpw", "p%40ss", "x"]), "pass");
    const u = `https://${user}${pass === null ? "" : `:${pass}`}@example.org/p`;
    const f = fakeDeps({ env: { TINYFISH_API_KEY: "tf-synthetic-key-0001" }, on: () => new Response("x") });
    const o = io();
    const code = await main(f.deps, ["fetch", u], o.io);
    const all = o.out.join("") + o.err.join("");
    if (code !== 2 || f.calls.length !== 0) fail(`${u}: exit ${code}, ${f.calls.length} calls`);
    if (pass !== null && pass.length > 1 && all.includes(pass)) fail(`${u}: password printed`);
  }, { testCases: 100 }));

test("finding 4: any sequence of pins keeps each file its own URL's copy and never replaces a foreign file", () =>
  hegel.test((tc) => {
    const dir = scratch("pin-prop-");
    writeFileSync(join(dir, "example-org-a-b.md"), "reader's notes");
    const urls = ["https://example.org/a-b", "https://example.org/a/b", "https://example.org/a?b", "https://www.example.org/a-b#x"];
    const seq = tc.draw(gs.arrays(gs.sampledFrom(urls), { minSize: 1, maxSize: 12 }), "pins");
    seq.forEach((u, i) => {
      const r = pinPage(dir, u, u, `# web fetch status=ok url=${u} via=plain-html tried=- chars=1/1 truncated=no title=""\nv${i}`);
      if (!("pin" in r)) fail(`${u}: ${JSON.stringify(r)}`);
    });
    if (readFileSync(join(dir, "example-org-a-b.md"), "utf8") !== "reader's notes") fail("foreign file replaced");
    const names = readdirSync(dir);
    if (names.some((n) => !n.endsWith(".md"))) fail(`left behind: ${names}`);
    for (const n of names.filter((x) => x !== "example-org-a-b.md")) {
      const c = readFileSync(join(dir, n), "utf8");
      const h = parseCacheHeader(c.split("\n")[0]!);
      if (h === null) fail(`${n} is no copy`);
      // The copy is the latest pin of the URL its header names (these four URLs differ in urlKey).
      if (!seq.includes(h.url) || !c.endsWith(`\nv${seq.lastIndexOf(h.url)}`)) fail(`${n} holds ${c}`);
    }
    if (names.length !== new Set(seq).size + 1) fail(`${names.length - 1} copies for ${new Set(seq).size} URLs`);
  }, { testCases: 150 }));
