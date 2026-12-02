// End to end through the launcher skills/web/scripts/web and the committed bundle,
// against a local HTTP server. PATH holds only the JS runtime, so no browser, no bird.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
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
      return new Response(`<html><head><title>Local</title></head><body><pre>${body}</pre></body></html>`, { headers: { "content-type": "text/html" } });
    },
  });
});
afterAll(() => server.stop(true));

async function web(...args: string[]) {
  const p = Bun.spawn([LAUNCHER, ...args], { env: { PATH: binDir, WEB_CACHE_DIR: cacheDir, HOME: tmpdir() }, stdout: "pipe", stderr: "pipe" });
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
  expect(a.out.split("\n")[0]).toMatch(/^# web fetch status=ok via=plain-html tried=plain:403 chars=200\/\d+ truncated=yes title="Local" file=/);
  const b = await web("fetch", url);
  expect(b.out.split("\n")[0]).toContain("via=cache(plain-html)");
  expect(hits["/doc.md"]).toBe(2);
  const c = await web("fetch", url, "--max-chars", "200", "--grep", "needle");
  expect(c.code).toBe(0);
  expect(c.out.split("\n")[0]).toContain("matches=1");
  expect(c.out).toContain("here is the NEEDLE line");
  expect(c.out).toContain("line 148 of the local page");
});

test("an unknown option exits 2 and prints the accepted list", async () => {
  const r = await web("fetch", "http://127.0.0.1/", "--max");
  expect(r.code).toBe(2);
  expect(r.err).toContain("Accepted: --max-chars --grep --full --no-cache --json");
});
