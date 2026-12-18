// End to end through the launcher skills/web/scripts/web and the committed bundle,
// against a local HTTP server. PATH holds only the JS runtime, so no browser, no bird.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { QUOTE_NUDGE } from "../src/web/quotes.ts";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scratch } from "./helpers.ts";

const LAUNCHER = join(import.meta.dir, "..", "skills", "web", "scripts", "web");
const binDir = scratch("web-e2e-bin-");
const cacheDir = scratch("web-e2e-cache-");
mkdirSync(binDir, { recursive: true });
for (const p of ["bun", "dirname", "sh"]) {
  const real = spawnSync("sh", ["-c", `command -v ${p}`]).stdout.toString().trim();
  if (real) symlinkSync(real, join(binDir, p));
}

let hits: Record<string, number> = {};
let server: ReturnType<typeof Bun.serve>;
const body = Array.from({ length: 300 }, (_, i) => (i === 150 ? "here is the NEEDLE line" : `line ${i} of the local page`)).join("\n");

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      hits[path] = (hits[path] ?? 0) + 1;
      // First request (route plain, text-like) is refused; the second route (plain-html) gets the page.
      if (path === "/doc.md" && hits[path] === 1) return new Response("no", { status: 403 });
      if (path === "/bad-entity") return new Response(`<html><body><p>${"filler text ".repeat(80)} &#x110000; end</p></body></html>`, { headers: { "content-type": "text/html" } });
      if (path === "/notfound") return new Response(`<html><title>404 Not Found</title><body>${"Page not found ".repeat(200)}</body></html>`, { status: 404, headers: { "content-type": "text/html" } });
      if (path === "/png") return new Response(new Uint8Array(800).fill(137), { headers: { "content-type": "image/png" } });
      return new Response(`<html><head><title>Local</title></head><body><pre>${body}</pre></body></html>`, { headers: { "content-type": "text/html" } });
    },
  });
});
afterAll(() => server.stop(true));

async function web(...args: string[]) {
  return webIn(binDir, {}, ...args);
}
async function webIn(bin: string, extra: Record<string, string>, ...args: string[]) {
  const p = Bun.spawn([LAUNCHER, ...args], { env: { PATH: bin, WEB_CACHE_DIR: cacheDir, HOME: tmpdir(), ...extra }, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { code, out, err };
}

test("web providers lists every provider and the orders", async () => {
  const r = await web("providers");
  expect(r.code).toBe(0);
  expect(r.out).toContain(`settings: ${join(tmpdir(), ".config", "research-skill", "settings.json")} (not found: defaults apply), profile research`);
  expect(r.out).toContain("exa              not set up  search, fetch   no key: $EXA_API_KEY not set");
  expect(r.out).toContain("browser          not set up  fetch           agent-browser not on PATH");
  expect(r.out).toContain("search order: (exa: no-key) > (monid: no-tool) > (tinyfish: no-key)");
  expect(r.out).toContain("fetch order: cache > (tinyfish: no-key) > (scrapling: no-tool) > (firecrawl: no-key) > (exa: no-key) > (monid: no-tool) > (browser: no-tool) > plain-html");
  expect(r.out).toContain("missing: exa, tinyfish, firecrawl, monid, monid-tinyfish, scrapling, browser, bird, browse-x");
});

test("fetch: a 403 on the first route, the page from the second; then a cache hit; then --grep on a cut page", async () => {
  const url = `http://127.0.0.1:${server.port}/doc.md`;
  const a = await web("fetch", url, "--max-chars", "200");
  expect(a.code).toBe(0);
  expect(a.out.split("\n")[0]).toMatch(/^# web fetch status=ok url=\S+ via=plain-html tried=plain:403 skipped=6 chars=200\/\d+ truncated=yes title="Local" file=/);
  const b = await web("fetch", url);
  expect(b.out.split("\n")[0]).toContain("via=cache(plain-html)");
  expect(hits["/doc.md"]).toBe(2);
  const c = await web("fetch", url, "--max-chars", "200", "--grep", "needle");
  expect(c.code).toBe(0);
  expect(c.out.split("\n")[0]).toContain("matches=1");
  expect(c.out).toContain("here is the NEEDLE line");
  expect(c.out).toContain("line 148 of the local page");
});

// web check through the bundle: unticked Brief check lines and the closing text, exit 1; all ticked, exit 0.
test("check: open items and the closing text, exit 1; a closed report, exit 0", async () => {
  // The gate report with its Key Findings quoted (fixtures/quotes): exactly the two unticked lines are open.
  const fx = join(import.meta.dir, "fixtures", "quotes");
  const a = await web("check", join(fx, "gate-brief-two-open.md"));
  expect(a.code).toBe(1);
  const al = a.out.trimEnd().split("\n");
  expect(al.slice(0, 3)).toEqual([`# web check file=${join(fx, "gate-brief-two-open.md")} open=2 brief=13/15 quotes=6/6 rows=10`, "- line 26: - [ ] lock-ups", "- line 29: - [ ] risk factors that stand out"]);
  expect(al.length).toBe(4);
  // The closing text the owner wrote for the Brief check amendment, word for word; no quote item, so no quote block.
  const quoteBlock = ('For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted.');
  expect(al).not.toContain(quoteBlock);
  expect(al[3]).toBe('Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.');
  // A numeric mismatch (rule i) through the launcher: exactly one item and the quote block alone, word for word.
  const mm = join(scratch("web-e2e-mismatch-"), "evidence.md");
  writeFileSync(mm, "## Key Findings\n1. The offer price is $84.00 per share. [424B4 excerpt](" + join(fx, "pages", "424b4-excerpt.txt") + ') quote: "The initial public offering price is $83.00 per share"\n## Brief check\n- [x] offer price: (1)\n');
  const m = await web("check", mm);
  expect(m.code).toBe(1);
  const ml = m.out.trimEnd().split("\n");
  expect(ml[0]).toBe(`# web check file=${mm} open=1 brief=1/1 quotes=1/1 rows=0`);
  expect(ml[1]).toContain("finding states $84.00 but its quote does not");
  expect(ml.slice(2)).toEqual([QUOTE_NUDGE]);
  // Missing ID, first-only omission and a gap tick without its row, through the launcher (closure review Q).
  const ev = join(scratch("web-e2e-cases-"), "evidence.md");
  writeFileSync(ev, ["## Key Findings", "1. Two times three own: 2 x 3 = 6", "## Brief check", "- [x] D1 product: (1, 2)", "- [x] D2 fee: gap", "- [x] D3 tax: gap", "## Gap pass", "| Open item | First route | Second route | Outcome |", "|---|---|---|---|", "| D2 fee | not tried | archive | none |", ""].join("\n"));
  const cs = await web("check", ev);
  expect(cs.code).toBe(1);
  const cl = cs.out.trimEnd().split("\n");
  expect(cl[0]).toBe(`# web check file=${ev} open=3 brief=3/3 quotes=0/0 rows=1`);
  expect(cl.slice(1, 4)).toEqual(["- line 4: - [x] D1 product: (1, 2) ← no finding numbered 2", "- line 6: - [x] D3 tax: gap ← ticked as gap, but no Gap pass row names it: add the row with both routes and what each returned", "- line 10: | D2 fee | not tried | archive | none |"]);
  // The closed case with gap rows, restored: Brief check all ticked, 10 gap rows, every finding quoted.
  const closed = join(fx, "gate-brief-closed.md");
  const b = await web("check", closed);
  expect(b.code).toBe(0);
  expect(b.out).toBe(`# web check file=${closed} open=0 brief=15/15 quotes=6/6 rows=10\n`);
  const c = await web("check", join(fx, "closed.md"));
  expect(c.out).toBe(`# web check file=${join(fx, "closed.md")} open=0 brief=2/2 quotes=3/3 rows=0\n`);
});

test("an unknown option exits 2 and prints the accepted list", async () => {
  const r = await web("fetch", "http://127.0.0.1/", "--max");
  expect(r.code).toBe(2);
  expect(r.err).toContain("Accepted: --max-chars --grep --full --no-cache --wait --pin --profile --json");
});

// Review of ddcf3df, items 1-4 and 7, through the launcher.
const stubBin = scratch("web-e2e-stub-");
for (const p of ["bun", "dirname", "sh"]) symlinkSync(join(binDir, p), join(stubBin, p));
const envOut = join(stubBin, "env.out");
writeFileSync(join(stubBin, "agent-browser"), `#!/bin/sh
case "$*" in
  *"get text body"*) echo "${"Page not found. ".repeat(200)}" ;;
  *"get title"*) echo "404 Not Found" ;;
esac
exit 0
`);
writeFileSync(join(stubBin, "bird"), `#!/bin/sh
export -p > "${envOut}"
echo "@someone (Someone):"
echo "a post"
`);
chmodSync(join(stubBin, "agent-browser"), 0o755);
chmodSync(join(stubBin, "bird"), 0o755);

test("1: a page with an entity above U+10FFFF does not stop the call; every URL gets its header", async () => {
  const base = `http://127.0.0.1:${server.port}`;
  const r = await web("fetch", "--no-cache", `${base}/one`, `${base}/bad-entity`, `${base}/three`);
  const heads = r.out.split("\n").filter((l) => l.startsWith("# web fetch"));
  expect(heads.map((h) => h.split(" ")[4])).toEqual([`url=${base}/one`, `url=${base}/bad-entity`, `url=${base}/three`]);
  expect(r.err).toBe("");
  expect(r.code).toBe(0);
});

test("2: with a browser on PATH, a 404 page ends as missing, not ok via=browser", async () => {
  const url = `http://127.0.0.1:${server.port}/notfound`;
  const r = await webIn(stubBin, {}, "fetch", "--no-cache", url);
  expect(r.out.trim()).toBe(`# web fetch status=missing url=${url} tried=browser:404 skipped=5`);
  expect(r.code).toBe(1);
});

test("3: a read-only cache file is replaced by rename, not written in place", async () => {
  const url = `http://127.0.0.1:${server.port}/cache-target`;
  const a = await web("fetch", url);
  const file = /file=(\S+)/.exec(a.out)![1]!;
  writeFileSync(file, "# web fetch status=ok via=old\nOLD");
  chmodSync(file, 0o444);
  const b = await web("fetch", "--no-cache", url);
  expect(b.out.split("\n")[0]).toContain(`file=${file}`);
  expect(readFileSync(file, "utf8")).not.toContain("OLD");
  expect(readdirSync(cacheDir).filter((n) => n.endsWith(".tmp"))).toEqual([]);
});

test("4: an image answer is failed with reason not-text", async () => {
  const url = `http://127.0.0.1:${server.port}/png`;
  const r = await web("fetch", "--no-cache", url);
  expect(r.out.trim()).toBe(`# web fetch status=failed url=${url} tried=plain-html:not-text skipped=6`);
  expect(r.code).toBe(1);
});

test("7: bird runs without the three provider key variables in its environment", async () => {
  const keys = { EXA_API_KEY: "exa-e2e-secret", TINYFISH_API_KEY: "tf-e2e-secret", FIRECRAWL_API_KEY: "fc-e2e-secret" };
  const r = await webIn(stubBin, keys, "fetch", "--no-cache", "https://x.com/someone/status/123");
  expect(r.out.split("\n")[0]).toContain("via=bird");
  const env = readFileSync(envOut, "utf8");
  expect(env).toContain("WEB_CACHE_DIR");
  for (const k of Object.keys(keys)) expect(env).not.toContain(k);
});
