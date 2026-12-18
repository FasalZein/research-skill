// Release review 2026-12-18, findings 2-9 and 21-24 (src/web): one regression per reproduced case.
import { describe, expect, test } from "bun:test";
import { chmodSync, existsSync, linkSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { cachePath, isLocalUrl, pinPage } from "../src/web/fetch.ts";
import { checkRetraction, fetchBrowser } from "../src/web/providers.ts";
import { defaultSettings, type Loaded } from "../src/web/settings.ts";
import { fakeDeps, io, scratch, text } from "./helpers.ts";

const HTML = (body: string) => `<html><head><title>T</title></head><body><main><p>${body}</p>${"<p>filler text for the reader. </p>".repeat(30)}</main></body></html>`;
const TF = "tf-synthetic-key-0001";

async function web(f: ReturnType<typeof fakeDeps>, args: string[]) {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}

function withSettings(edit: (s: ReturnType<typeof defaultSettings>) => void): Loaded {
  const s = defaultSettings();
  edit(s);
  return { settings: s, path: null, found: false, profile: "research" };
}

describe("finding 2: credential-bearing URLs never leave the machine", () => {
  test("a URL with user:pass@ is refused before any route, and the password is not echoed", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF }, on: () => text(HTML("page")) });
    const r = await web(f, ["fetch", "https://alice:hunter2pass@example.org/a"]);
    expect(r.code).toBe(2);
    expect(f.calls.length).toBe(0);
    expect(r.out + r.err).not.toContain("hunter2pass");
    expect(readdirSync(f.cache)).toEqual([]);
  });
  test("a URL or a search query holding a configured key is refused before any request", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF }, on: () => text(HTML("page")) });
    const r = await web(f, ["fetch", `https://example.org/a?token=${TF}`]);
    expect(r.code).toBe(2);
    const s = await web(f, ["search", `cats ${TF}`]);
    expect(s.code).toBe(2);
    expect(f.calls.length).toBe(0);
    expect(r.out + r.err + s.out + s.err).not.toContain(TF);
  });
  test("a loopback or private URL is read by local routes only, never sent to a remote reader", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF }, on: (c) => (c.url.includes("tinyfish") ? text("{}", 200, "application/json") : text(HTML("local page"))) });
    const r = await web(f, ["fetch", "--no-cache", "http://127.0.0.1:9/x", "http://192.168.1.4/y", "http://printer.local/z"]);
    expect(r.code).toBe(0);
    expect(f.calls.map((c) => new URL(c.url).hostname)).toEqual(["127.0.0.1", "192.168.1.4", "printer.local"]);
    expect(isLocalUrl(new URL("https://example.org/"))).toBe(false);
    expect(isLocalUrl(new URL("http://[::1]/"))).toBe(true);
  });
});

describe("finding 3: one masking union for every sink", () => {
  test("a built-in key variable stays masked when the settings give its provider other keys; MONID_API_KEY too", async () => {
    const EXA = "exa-builtin-key-0001";
    const MON = "monid-builtin-key-0001";
    const settings = withSettings((s) => { s.providers.exa = { ...s.providers.exa!, keys: ["$OTHER_EXA"] }; });
    const f = fakeDeps({ env: { EXA_API_KEY: EXA, MONID_API_KEY: MON, OTHER_EXA: "other-exa-key-0001" }, settings, on: () => text(HTML(`echo ${EXA} and ${MON} and other-exa-key-0001`)) });
    const r = await web(f, ["fetch", "--no-cache", "https://example.org/echo"]);
    const cached = readFileSync(cachePath(f.deps.env, "https://example.org/echo")!, "utf8");
    for (const k of [EXA, MON, "other-exa-key-0001"]) expect(r.out + r.err + cached).not.toContain(k);
    expect(r.out).toContain("echo *** and *** and ***");
  });
  test("a search hit is masked before its line is cut: no key prefix at the cut", async () => {
    const title = "t".repeat(296) + TF + " tail";
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF }, on: () => text(JSON.stringify({ results: [{ title, url: "https://example.org/r", snippet: "s".repeat(290) + TF }] }), 200, "application/json") });
    const r = await web(f, ["search", "cats"]);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain(TF.slice(0, 5));
  });
  test("web check masks report and pages before a quote is cut", async () => {
    const run = scratch("mask-check-");
    const file = join(run, "report.md");
    // Observed on c403dfb: the open item cut this line inside the key and printed "tf-synthetic-key…".
    writeFileSync(file, `# Research: x\n\n## Key Findings\n1. A claim ${"w ".repeat(120)}${TF} end. [Src](./src.md)\n`);
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF } });
    const r = await web(f, ["check", file]);
    expect(r.out).toContain("finding without a quote");
    expect(r.out).not.toContain(TF.slice(0, 5));
  });
  test("a cache file written before a key was configured is masked when it is pinned", async () => {
    const M = "marker-key-value-0001";
    const ev = join(scratch("pin-mask-"), "report.evidence");
    const f = fakeDeps({ on: () => text(HTML(`the page says ${M}`)) });
    await web(f, ["fetch", "https://example.org/m"]);
    const g = { ...f, deps: { ...f.deps, env: { ...f.deps.env, TINYFISH_API_KEY: M } } };
    const r = await web(g, ["fetch", "https://example.org/m", "--pin", ev]);
    expect(r.out).toContain("via=cache(");
    const copy = readdirSync(ev).filter((n) => n.endsWith(".md")).map((n) => readFileSync(join(ev, n), "utf8")).join("");
    expect(copy).toContain("the page says ***");
    expect(copy).not.toContain(M);
  });
});

describe("finding 4: a pin never destroys another file", () => {
  test("an unreadable file at the pin name is kept; the copy takes the next name; no staging file stays", () => {
    const dir = scratch("pin-unreadable-");
    writeFileSync(join(dir, "example-org-a-b.md"), "reader's own log");
    chmodSync(join(dir, "example-org-a-b.md"), 0o000);
    const r = pinPage(dir, "https://example.org/a-b", "https://example.org/a-b", "# web fetch status=ok url=https://example.org/a-b via=plain-html tried=- chars=1/1 truncated=no title=\"\"\nX");
    chmodSync(join(dir, "example-org-a-b.md"), 0o644);
    expect(r).toEqual({ pin: `./${dir.split("/").at(-1)}/example-org-a-b-2.md` });
    expect(readFileSync(join(dir, "example-org-a-b.md"), "utf8")).toBe("reader's own log");
    expect(readdirSync(dir).sort()).toEqual(["example-org-a-b-2.md", "example-org-a-b.md"]);
  });
  test("a stale pin lock left by a crashed writer is broken; a failed pin leaves no staging file", () => {
    const dir = scratch("pin-lock-");
    // The lock line of a writer process of this host that has ended (closing review #4: never broken on age alone).
    writeFileSync(join(dir, ".web-pin.lock"), `web-pin ${hostname()} ${Bun.spawnSync(["true"]).pid} crashedtoken\n`);
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(dir, ".web-pin.lock"), old, old);
    const h = (u: string) => `# web fetch status=ok url=${u} via=plain-html tried=- chars=1/1 truncated=no title=""\nX`;
    expect("pin" in pinPage(dir, "https://example.org/a", "https://example.org/a", h("https://example.org/a"))).toBe(true);
    expect(readdirSync(dir)).toEqual(["example-org-a.md"]);
  });
});

describe("finding 5: a private cache and portable pins", () => {
  test("cache folder 0700 and cache files 0600, a group-writable folder made private", async () => {
    const f = fakeDeps({ on: () => text(HTML("page")) });
    chmodSync(f.cache, 0o777);
    await web(f, ["fetch", "https://example.org/p"]);
    expect(statSync(f.cache).mode & 0o777).toBe(0o700);
    expect(statSync(cachePath(f.deps.env, "https://example.org/p")!).mode & 0o777).toBe(0o600);
  });
});

describe("finding 6: no redirect on a keyed provider API", () => {
  test("a 3xx from a provider API is an error, never followed with the key", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF }, on: (c) => (c.url.includes("tinyfish") ? new Response("", { status: 307, headers: { location: "https://evil.example/" } }) : "network") });
    const r = await web(f, ["search", "cats"]);
    expect(r.out).toContain("tinyfish:provider-redirect");
    expect(f.calls.map((c) => new URL(c.url).hostname)).not.toContain("evil.example");
  });
});

describe("finding 7: the check reads only the cited URL's copy and never the report", () => {
  const body = (src: string) => `# Research: fees\n\n## Key Findings\n1. The fee is $25 a seat. [Fees](${src}) quote: "The fee is $25 per month for each seat."\n`;
  test("a pin of /a-b is not the copy of /a/b", async () => {
    const run = scratch("pin-wrong-");
    const f = fakeDeps({ on: () => text(HTML("The fee is $25 per month for each seat.")) });
    await web(f, ["fetch", "https://example.org/a-b", "--pin", join(run, "report.evidence")]);
    writeFileSync(join(run, "report.md"), body("https://example.org/a/b"));
    const r = await web({ ...f, deps: { ...f.deps, env: { ...f.deps.env, WEB_CACHE_DIR: join(run, "empty") } } }, ["check", join(run, "report.md")]);
    expect(r.out).toContain("quotes=0/1");
    expect(r.code).toBe(1);
  });
  test("a percent-encoded spelling or a hard link of the report is the report itself", async () => {
    const run = scratch("self-ref-");
    const f = fakeDeps();
    writeFileSync(join(run, "my report.md"), body("./my%20report.md") + "The fee is $25 per month for each seat.\n");
    const a = await web(f, ["check", join(run, "my report.md")]);
    expect(a.code).toBe(1);
    expect(a.out).toContain("own source");
    writeFileSync(join(run, "r.md"), body("./copy.md") + "The fee is $25 per month for each seat.\n");
    linkSync(join(run, "r.md"), join(run, "copy.md"));
    const b = await web(f, ["check", join(run, "r.md")]);
    expect(b.code).toBe(1);
    expect(b.out).toContain("own source");
  });
});

describe("finding 9: header fields are read by position", () => {
  test("a URL holding wait=6000 does not make an unwaited page answer --wait 6000", async () => {
    const f = fakeDeps({ on: () => text(HTML("page")) });
    const u = "https://example.org/a?wait=6000&via=firecrawl";
    expect((await web(f, ["fetch", u])).code).toBe(0);
    const r = await web(f, ["fetch", u, "--wait", "6000"]);
    expect(r.out).not.toContain("via=cache(");
    expect(r.out).toContain("reason=wait-needs-firecrawl-or-browser");
  });
});

describe("finding 21: a malformed provider answer fails its route only", () => {
  test("Firecrawl with a numeric title: both URLs get their header line", async () => {
    const settings = withSettings((s) => { s.profiles.research = { ...s.profiles.research!, fetch: ["firecrawl"] }; });
    const f = fakeDeps({ env: { FIRECRAWL_API_KEY: "fc-synthetic-key-0001" }, settings, on: (c) => (c.url.includes("firecrawl") ? text(JSON.stringify({ success: true, data: { markdown: "x".repeat(800), metadata: { title: 44, statusCode: 200 } } }), 200, "application/json") : text(HTML("plain page"))) });
    const r = await web(f, ["fetch", "--no-cache", "https://example.org/1", "https://example.org/2"]);
    const heads = r.out.split("\n").filter((l) => l.startsWith("# web fetch"));
    expect(heads.length).toBe(2);
    expect(r.err).not.toContain("internal error");
    const g = fakeDeps({ env: { FIRECRAWL_API_KEY: "fc-synthetic-key-0001" }, settings, on: (c) => (c.url.includes("firecrawl") ? text(JSON.stringify({ success: true, data: { markdown: 5 } }), 200, "application/json") : text(HTML("plain page"))) });
    const s = await web(g, ["fetch", "--no-cache", "https://example.org/3"]);
    expect(s.out).toContain("firecrawl:provider-error");
  });
});

describe("finding 22: impossible calendar days are refused", () => {
  test("--since 2026-02-30 and --until 2025-02-29 exit 2 before any request", async () => {
    const f = fakeDeps({ env: { TINYFISH_API_KEY: TF } });
    expect((await web(f, ["search", "x", "--since", "2026-02-30"])).code).toBe(2);
    expect((await web(f, ["search", "x", "--until", "2025-02-29"])).code).toBe(2);
    expect((await web(f, ["search", "x", "--until", "2024-02-29"])).code).not.toBe(2);
  });
  test("a Crossref notice dated 2026-02-30 or 2026-14-30 is a bad answer (status error); a year-month date stays valid", async () => {
    const notice = (parts: number[]) => ({ message: { "total-results": 1, items: [{ DOI: "10.1/n", "update-to": [{ DOI: "10.1/x", type: "correction", updated: { "date-parts": [parts] } }] }] } });
    for (const [parts, status] of [[[2026, 2, 30], "error"], [[2026, 14, 30], "error"], [[2026, 2], "notice"]] as const) {
      const f = fakeDeps({ on: () => text(JSON.stringify(notice([...parts])), 200, "application/json") });
      expect((await checkRetraction(f.deps, "10.1/x")).status).toBe(status);
    }
  });
});

describe("finding 23: the browser route keeps one deadline", () => {
  test("a probe that uses the route's time leaves no browser step to start", async () => {
    let clock = 0;
    const f = fakeDeps({ programs: ["agent-browser"], on: () => { clock += 2000; return text("ok"); }, exec: () => ({ code: 0, stdout: "x", stderr: "", timedOut: false }) });
    f.deps.now = () => clock;
    const r = await fetchBrowser(f.deps, "https://example.org/slow", null);
    expect(r).toEqual({ kind: "timeout" });
    expect(f.execs.length).toBe(0);
  });
  test("every step's timeout is what is left of one budget; the close is bounded", async () => {
    let clock = 0;
    const f = fakeDeps({ programs: ["agent-browser"], on: () => text("ok"), exec: () => { clock += 300; return { code: 0, stdout: "x", stderr: "", timedOut: false }; } });
    f.deps.now = () => clock;
    await fetchBrowser(f.deps, "https://example.org/a", null);
    const steps = f.execs.filter((e) => e.args[2] !== "close");
    expect(steps.map((e) => e.timeoutMs)).toEqual([1000, 700, 400]);
    expect(f.execs.at(-1)!.timeoutMs).toBeLessThanOrEqual(5000);
  });
});

describe("finding 24: the fallback warning names the provider that runs next", () => {
  test("after a 429, an alias of the same service is not named as trying=", async () => {
    const settings = withSettings((s) => {
      s.providers.second = { ...s.providers.exa! };
      s.profiles.research = { ...s.profiles.research!, search: ["exa", "second", "openalex"] };
    });
    const f = fakeDeps({ env: { EXA_API_KEY: "exa-synthetic-key-01" }, settings, on: (c) => (c.url.includes("api.exa.ai") ? new Response("", { status: 429 }) : text(JSON.stringify({ results: [{ title: "w", id: "https://openalex.org/W1", doi: "https://doi.org/10.1/x" }] }), 200, "application/json")) });
    const r = await web(f, ["search", "cats"]);
    expect(r.out).toContain("WARN provider=exa http=429 trying=openalex");
    expect(r.out).toContain("provider=openalex");
  });
});
