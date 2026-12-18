// web fetch --pin DIR: the read that fetches a page also saves its copy into the evidence folder and
// names the copy in its header, so the reader cites it with no copy step of its own.
import { describe, expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { checkReport } from "../src/web/check.ts";
import { cachePath, parseCacheHeader, PIN_NAME_MAX, pinName, pinPage } from "../src/web/fetch.ts";
import { fakeDeps, io, LONG_HTML, scratch, text } from "./helpers.ts";

const HTML = (body: string) => `<html><head><title>T</title></head><body><main><p>${body}</p>${"<p>filler text for the reader. </p>".repeat(30)}</main></body></html>`;

async function fetchPin(f: ReturnType<typeof fakeDeps>, args: string[]) {
  const o = io();
  const code = await main(f.deps, ["fetch", ...args], o.io);
  return { code, out: o.out.join("\n"), headers: o.out.map((s) => s.split("\n")[0]!) };
}

describe("fetch --pin", () => {
  test("the header names the copy, and the copy is the cache file without its machine path (file=)", async () => {
    const ev = join(scratch("pin-run-"), "evidence");
    const f = fakeDeps({ on: () => text(HTML("The fee is $25 per month for each seat.")) });
    const r = await fetchPin(f, ["https://www.example.org/pricing", "--pin", ev, "--max-chars", "50"]);
    expect(r.code).toBe(0);
    expect(r.headers[0]).toContain(" pin=./evidence/example-org-pricing.md");
    const copy = readFileSync(join(ev, "example-org-pricing.md"), "utf8");
    const cached = readFileSync(cachePath(f.deps.env, "https://www.example.org/pricing")!, "utf8");
    expect(cached.split("\n")[0]).toContain(" file=");
    expect(copy).toBe(cached.replace(/ file=[^\n]*/, ""));
  });

  test("a cache hit pins too, into the same name; without --pin the header has no pin field", async () => {
    const ev = join(scratch("pin-run-"), "evidence");
    const f = fakeDeps({ on: () => text(HTML("alpha beta gamma delta")) });
    const plain = await fetchPin(f, ["https://example.org/a"]);
    expect(plain.headers[0]).not.toContain("pin");
    const hit = await fetchPin(f, ["https://example.org/a", "--pin", ev]);
    expect(hit.headers[0]).toContain("via=cache(");
    expect(hit.headers[0]).toContain(" pin=./evidence/example-org-a.md");
    const again = await fetchPin(f, ["https://example.org/a", "--pin", ev]);
    expect(again.headers[0]).toContain(" pin=./evidence/example-org-a.md");
    expect(readdirSync(ev)).toEqual(["example-org-a.md"]);
  });

  test("a name held by another URL's copy or by the reader's own file is never replaced", async () => {
    const ev = join(scratch("pin-run-"), "evidence");
    const f = fakeDeps({ on: () => text(HTML("one two three four")) });
    await fetchPin(f, ["https://example.org/guide", "--pin", ev]);
    const second = await fetchPin(f, ["https://example.org/guide/", "--pin", ev]);
    expect(second.headers[0]).toContain(" pin=./evidence/example-org-guide-2.md");
    writeFileSync(join(ev, "example-org-notes.md"), "my grep log\n");
    const third = await fetchPin(f, ["https://example.org/notes", "--pin", ev]);
    expect(third.headers[0]).toContain(" pin=./evidence/example-org-notes-2.md");
    expect(readFileSync(join(ev, "example-org-notes.md"), "utf8")).toBe("my grep log\n");
  });

  test("a page whose cache cannot be written is still pinned whole", async () => {
    const dir = scratch("pin-nocache-");
    const blocker = join(dir, "file");
    writeFileSync(blocker, "not a folder");
    const ev = join(dir, "evidence");
    const f = fakeDeps({ on: () => text(LONG_HTML) });
    f.deps.env.WEB_CACHE_DIR = join(blocker, "cache");
    const r = await fetchPin(f, ["https://example.org/page", "--max-chars", "100", "--pin", ev]);
    expect(r.headers[0]).toContain(" pin=./evidence/example-org-page.md");
    const copy = readFileSync(join(ev, "example-org-page.md"), "utf8");
    expect(copy.length).toBeGreaterThan(1000);
  });

  test("a pin folder that cannot be made gives pin-error and the read still succeeds", async () => {
    const dir = scratch("pin-bad-");
    writeFileSync(join(dir, "evidence"), "a file, not a folder");
    const f = fakeDeps({ on: () => text(HTML("x y z w")) });
    const r = await fetchPin(f, ["https://example.org/p", "--pin", join(dir, "evidence")]);
    expect(r.code).toBe(0);
    expect(r.headers[0]).toMatch(/ pin-error="[^"]+"$/);
  });

  test("--json carries pin", async () => {
    const ev = join(scratch("pin-run-"), "evidence");
    const f = fakeDeps({ on: () => text(HTML("one two three four")) });
    const o = io();
    await main(f.deps, ["fetch", "https://example.org/j", "--pin", ev, "--json"], o.io);
    const doc = JSON.parse(o.out.join("\n"));
    expect(doc.results[0].pin).toBe("./evidence/example-org-j.md");
    expect(doc.results[0].pinError).toBeNull();
  });

  test("web check finds a quote in the pinned copy the header named", async () => {
    const run = scratch("pin-run-");
    const ev = join(run, "evidence");
    const f = fakeDeps({ on: () => text(HTML("The fee is $25 per month for each seat.")) });
    const r = await fetchPin(f, ["https://example.org/fees", "--pin", ev]);
    const pin = /pin=(\S+)/.exec(r.headers[0]!)![1]!;
    const file = join(run, "evidence.md");
    writeFileSync(file, `# Evidence: fees\n\n## Key Findings\n1. The fee is $25 a seat. [Fees](https://example.org/fees) ([copy](${pin})) quote: "The fee is $25 per month for each seat."\n`);
    const o = io();
    await main({ ...f.deps, env: { ...f.deps.env, WEB_CACHE_DIR: join(run, "empty-cache") } }, ["check", file], o.io);
    expect(o.out.join("\n")).toContain("quotes=1/1");
  });

  test("bug (final fixes): a URL citation is checked against the copy pinned in <report>.evidence/, not the cache slot a later read replaced", async () => {
    const run = scratch("pin-run-");
    let page = "The fee is $25 per month for each seat.";
    const f = fakeDeps({ on: () => text(HTML(page)) });
    await fetchPin(f, ["https://example.org/fees", "--pin", join(run, "report.evidence")]);
    page = "Prices changed: see the new plans.";
    await fetchPin(f, ["https://example.org/fees", "--no-cache"]); // another reader's later read replaces the cache slot
    const body = `# Research: fees\n\n## Key Findings\n1. The fee is $25 a seat. [Fees](https://example.org/fees) quote: "The fee is $25 per month for each seat."\n`;
    for (const name of ["report.md", "report.evidence.md"]) {
      const file = join(run, name);
      writeFileSync(file, body);
      const o = io();
      await main(f.deps, ["check", file], o.io);
      expect(o.out.join("\n")).toContain("quotes=1/1");
    }
  });
});

describe("pin names (property)", () => {
  const PIECES = ["a", "Z", "9", "-", "/", ".", "?", "=", "&", "%20", "é", "www.", "_", "--", " "];
  test("a pin name is lower-case words joined by single hyphens, at most PIN_NAME_MAX characters", () =>
    hegel.test((tc) => {
      const parts = tc.draw(gs.arrays(gs.sampledFrom(PIECES), { maxSize: 60 }), "parts");
      const path = parts.join("");
      for (const u of ["https://www.example.org/" + path, path]) {
        const n = pinName(u);
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n)) throw new Error("bad name " + JSON.stringify(n) + " for " + u);
        if (n.length > PIN_NAME_MAX) throw new Error("too long " + n.length);
      }
    }, { testCases: 500 }));

  test("pinning any sequence of URLs: one file per URL, the same file each time, each file holding its own URL", () =>
    hegel.test((tc) => {
      const pool = ["https://example.org/guide", "https://example.org/guide/", "https://example.org/Guide", "https://example.org/guide?x", "https://example.org/guide-x", "https://www.example.org/guide", "https://example.org/guide#/one", "https://example.org/guide#/two"];
      const seq = tc.draw(gs.arrays(gs.sampledFrom(pool), { minSize: 1, maxSize: 12 }), "seq");
      const ev = join(scratch("pin-prop-"), "evidence");
      const seen = new Map<string, string>();
      for (const u of seq) {
        const r = pinPage(ev, u, u, `# web fetch status=ok url=${u} via=plain title="t"\nbody of ${u}\n`);
        if (!("pin" in r)) throw new Error("pin failed: " + r.error);
        const had = seen.get(u);
        if (had !== undefined && had !== r.pin) throw new Error(u + " moved from " + had + " to " + r.pin);
        seen.set(u, r.pin);
      }
      const pins = [...seen.values()];
      if (new Set(pins).size !== pins.length) throw new Error("two URLs share a copy: " + JSON.stringify([...seen]));
      for (const [u, pin] of seen) {
        const raw = readFileSync(join(ev, pin.replace("./evidence/", "")), "utf8");
        if (parseCacheHeader(raw.split("\n")[0]!)?.url !== u || !raw.includes("body of " + u + "\n")) throw new Error("copy of " + u + " holds another page");
      }
      if (!existsSync(ev)) throw new Error("no folder");
    }, { testCases: 300 }));
});
