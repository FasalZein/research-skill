// End to end through the launcher skills/web/scripts/web and the committed bundle,
// against a local HTTP server. PATH holds only the JS runtime, so no browser, no bird.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LAUNCHER = join(import.meta.dir, "..", "skills", "web", "scripts", "web");
const binDir = mkdtempSync(join(tmpdir(), "web-e2e-bin-"));
const cacheDir = mkdtempSync(join(tmpdir(), "web-e2e-cache-"));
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
  expect(r.out).toContain("exa        not configured  EXA_API_KEY not set");
  expect(r.out).toContain("browser    not configured  agent-browser not on PATH");
  expect(r.out).toContain("search order: none");
  expect(r.out).toContain("fetch order: cache > plain(text-like URL) > plain-html");
});

test("fetch: a 403 on the first route, the page from the second; then a cache hit; then --grep on a cut page", async () => {
  const url = `http://127.0.0.1:${server.port}/doc.md`;
  const a = await web("fetch", url, "--max-chars", "200");
  expect(a.code).toBe(0);
  expect(a.out.split("\n")[0]).toMatch(/^# web fetch status=ok url=\S+ via=plain-html tried=plain:403 chars=200\/\d+ truncated=yes title="Local" file=/);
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
  expect(al.slice(0, 3)).toEqual([`# web check file=${join(fx, "gate-brief-two-open.md")} open=2 brief=13/15 quotes=5/5 rows=10`, "- line 26: - [ ] lock-ups", "- line 29: - [ ] risk factors that stand out"]);
  expect(al.length).toBe(4);
  // The closing text the owner wrote for the Brief check amendment, word for word; no quote item, so no quote block.
  const quoteBlock = ('For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted.');
  expect(al).not.toContain(quoteBlock);
  expect(al[3]).toBe('Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.');
  // The closed case with gap rows, restored: Brief check all ticked, 10 gap rows, every finding quoted.
  const closed = join(fx, "gate-brief-closed.md");
  const b = await web("check", closed);
  expect(b.code).toBe(0);
  expect(b.out).toBe(`# web check file=${closed} open=0 brief=15/15 quotes=5/5 rows=10\n`);
  const c = await web("check", join(fx, "closed.md"));
  expect(c.out).toBe(`# web check file=${join(fx, "closed.md")} open=0 brief=2/2 quotes=3/3 rows=0\n`);
});

test("an unknown option exits 2 and prints the accepted list", async () => {
  const r = await web("fetch", "http://127.0.0.1/", "--max");
  expect(r.code).toBe(2);
  expect(r.err).toContain("Accepted: --max-chars --grep --full --no-cache --wait --json");
});

// Review of ddcf3df, items 1-4 and 7, through the launcher.
const stubBin = mkdtempSync(join(tmpdir(), "web-e2e-stub-"));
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
  expect(r.out.trim()).toBe(`# web fetch status=missing url=${url} tried=browser:404`);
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
  expect(r.out.trim()).toBe(`# web fetch status=failed url=${url} tried=plain-html:not-text`);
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
