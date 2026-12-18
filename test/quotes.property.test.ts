// Property tests over the quote check (spec "check", rules e to h): a substring of the page cut at word
// boundaries is found; a changed digit is not found unless the changed text is in the page too; adding a
// finding with a found quote never changes open=; the lookup is the only way to page text (no network).
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport } from "../src/web/check.ts";
import { main } from "../src/web/cli.ts";
import { extractQuotes, normalise, quoteIn, sourcesOf } from "../src/web/quotes.ts";
import { fakeDeps, io } from "./helpers.ts";
import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function fail(msg: string): never {
  throw new Error(msg);
}

// Words of the kind found in filings: numbers, money, curly marks, dashes, emphasis, pipes, non-breaking spaces.
const WORDS = ["more", "than", "11,900", "customers", "$100,000", "$1,000,000", "each", "Class", "A", "–", "—", "-", "it’s", "“ANT.”", "**bold**", "|", "180", "days", "2026", "Nasdaq", "\u00a0", "lock-up"];
const SEPS = [" ", "\n", "  ", "\n\n", "\t"];
const pageGen = gs.arrays(gs.tuples(gs.sampledFrom(WORDS), gs.sampledFrom(SEPS)), { minSize: 1, maxSize: 40 });
const join2 = (ws: Array<[string, string]>) => ws.map(([w, s]) => w + s).join("");

test("quote: any run of whole words of the page is found", () =>
  hegel.test((tc) => {
    const ws = tc.draw(pageGen, "page");
    const a = tc.draw(gs.integers({ minValue: 0, maxValue: ws.length - 1 }), "from");
    const b = tc.draw(gs.integers({ minValue: a, maxValue: ws.length - 1 }), "to");
    const quote = ws.slice(a, b + 1).map(([w]) => w).join(" ");
    // A run of separators and marks quotes nothing; a run shorter than the minimum is its own item.
    const words = normalise(quote).split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (words.length < 2 && normalise(quote).replace(/ /g, "").length < 8) return;
    if (!quoteIn(normalise(join2(ws)), quote)) fail("not found: " + JSON.stringify(quote) + " in " + JSON.stringify(join2(ws)));
  }));

// Review 2026-12-03: the expected result comes from how the input is built (whole tokens of the page),
// not from the matcher's own substring test. Tokens: no token is another with a word character cut off.
const TOKENS = ["more", "than", "11,900", "1,900", "customers", "100,000", "180", "18", "days", "2026", "each"];
const tokGen = gs.arrays(gs.sampledFrom(TOKENS), { minSize: 2, maxSize: 30 });
const runIn = (hay: string[], run: string[]) => hay.some((_, i) => run.every((t, k) => hay[i + k] === t));

test("quote: a changed digit is found exactly when the changed run of tokens is in the page", () =>
  hegel.test((tc) => {
    const page = tc.draw(tokGen, "page");
    const a = tc.draw(gs.integers({ minValue: 0, maxValue: page.length - 2 }), "from");
    const b = tc.draw(gs.integers({ minValue: a + 1, maxValue: page.length - 1 }), "to");
    const run = page.slice(a, b + 1);
    const withDigit = run.flatMap((t, i) => (/\d/.test(t) ? [i] : []));
    if (withDigit.length === 0) return;
    const k = withDigit[tc.draw(gs.integers({ minValue: 0, maxValue: withDigit.length - 1 }), "token")]!;
    const ds = [...run[k]!].flatMap((c, i) => (/\d/.test(c) ? [i] : []));
    const at = ds[tc.draw(gs.integers({ minValue: 0, maxValue: ds.length - 1 }), "digit")]!;
    const d = tc.draw(gs.integers({ minValue: 1, maxValue: 9 }), "delta");
    const tok = run[k]!;
    const changed = [...run];
    changed[k] = tok.slice(0, at) + String((Number(tok[at]) + d) % 10) + tok.slice(at + 1);
    const expected = runIn(page, changed);
    if (quoteIn(normalise(page.join(" ")), changed.join(" ")) !== expected) fail("changed " + JSON.stringify(changed.join(" ")) + " expected " + expected + " in " + page.join(" "));
  }));

// (a) Soundness: a quote whose first word lost its front, or whose last word lost its end, is not found.
const WORDTOK = ["uncontrolled", "trial", "drugs", "benefit", "showed", "weeks", "placebo"];
test("quote: a run of words cut inside its first or last word is not found", () =>
  hegel.test((tc) => {
    const page = tc.draw(gs.arrays(gs.sampledFrom(WORDTOK), { minSize: 2, maxSize: 30 }), "page");
    const a = tc.draw(gs.integers({ minValue: 0, maxValue: page.length - 2 }), "from");
    const b = tc.draw(gs.integers({ minValue: a + 1, maxValue: page.length - 1 }), "to");
    const run = [...page.slice(a, b + 1)];
    const front = tc.draw(gs.booleans(), "front");
    const i = front ? 0 : run.length - 1;
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: run[i]!.length - 1 }), "cut");
    run[i] = front ? run[i]!.slice(n) : run[i]!.slice(0, run[i]!.length - n);
    if (quoteIn(normalise(page.join(" ")), run.join(" "))) fail("found " + JSON.stringify(run.join(" ")) + " in " + page.join(" "));
  }));

// (b) A source written in any supported Markdown form comes back exactly as written.
const SOURCES = ["https://en.wikipedia.org/wiki/Foo_(bar)", "https://a.example/p?q=1&r=two#sec-2", "https://a.example/x", "/tmp/My Docs/p.txt", "./pages/a.csv", "../up/b.md", "~/notes/c.txt", "https://a.example/a_(b)_c"];
const FORMS = ["[t](S)", '[t](S "a title")', "[t](<S>)", "S", "\x60S\x60", "**S**", "S.", "S,", "(S)", "see S; then"];
test("sources: every supported form gives back the source as written", () =>
  hegel.test((tc) => {
    const s = tc.draw(gs.sampledFrom(SOURCES), "source");
    // A source with a space can only be written as a <...> link target.
    const forms = s.includes(" ") ? ["[t](<S>)"] : FORMS;
    const form = tc.draw(gs.sampledFrom(forms), "form");
    const text = "- a finding " + form.replace("S", s) + " and more";
    const got = sourcesOf(text);
    if (JSON.stringify(got) !== JSON.stringify([s])) fail(JSON.stringify(text) + " gave " + JSON.stringify(got));
  }));

// (c) Quote extraction round trip, with curly, straight and escaped marks inside.
const QPARTS = ["the", "symbol", "\u201cANT.\u201d", "'single'", '"straight"', '\\"escaped\\"', "\u2019s", "$83.00", "a|b"];
test("quotes: extracting a rendered quote gives it back", () =>
  hegel.test((tc) => {
    const q = tc.draw(gs.arrays(gs.sampledFrom(QPARTS), { minSize: 1, maxSize: 6 }), "q").join(" ");
    const open = tc.draw(gs.sampledFrom(['"', "\u201c"]), "open");
    const close = tc.draw(gs.sampledFrom(['"', "\u201d"]), "close");
    const got = extractQuotes("- claim [s](https://a.example/x) quote: " + open + q + close + " (p. 4)").quotes;
    if (JSON.stringify(got) !== JSON.stringify([q])) fail(JSON.stringify(q) + " gave " + JSON.stringify(got));
  }));

// (e) The three paths of the fragment lookup: the URL as written, without its fragment, and the newest
// cache file whose header names the page; any fetched form answers any cited form of the same page.
test("saved copy: any fragment form fetched answers any fragment form cited; the newest file wins", () => {
  const { savedCopy, cachePath: cp } = require("../src/web/fetch.ts") as typeof import("../src/web/fetch.ts");
  hegel.test((tc) => {
    const dir = mkdtempSync(join(tmpdir(), "web-frag-prop-"));
    const env = { WEB_CACHE_DIR: dir };
    const base = "https://example.org/doc" + tc.draw(gs.sampledFrom(["", "?a=1"]), "query");
    const frags = ["", "#a", "#b"];
    const fetched = tc.draw(gs.arrays(gs.sampledFrom(frags), { minSize: 1, maxSize: 3, unique: true }), "fetched");
    const cited = tc.draw(gs.sampledFrom(frags), "cited");
    fetched.forEach((fr, i) => {
      const f = cp(env, base + fr);
      writeFileSync(f, "# web fetch status=ok url=" + base + fr + " via=plain chars=1/1 truncated=no title=\"x\"\npage " + i + "\n");
      utimesSync(f, new Date(1e12 + i * 1000), new Date(1e12 + i * 1000));
    });
    const got = savedCopy(env, base + cited);
    // Expected: the exact file, else the file without fragment, else the newest one fetched.
    const exact = fetched.indexOf(cited);
    const bare = fetched.indexOf("");
    const want = "page " + (exact !== -1 ? exact : bare !== -1 ? bare : fetched.length - 1) + "\n";
    if (got !== want) fail("fetched " + JSON.stringify(fetched) + " cited " + JSON.stringify(cited) + " gave " + JSON.stringify(got));
  });
});

const SRC = "https://example.com/filing";
const PAGE_TEXT = "As of 2026 we had more than 11,900 customers that each contributed over $100,000.\nRevenue | $21.9 billion\n";
const FOUND = ["more than 11,900 customers", "over $100,000", "Revenue | $21.9 billion", "customers ... $100,000"];
const OTHER = ["- a claim with no quote", '- b [s](' + SRC + ') quote: "not in the page"', '- c quote: "no source"', "- d own: 2 times 3", '- e [s](https://example.com/unsaved) quote: "x"'];

test("check: adding a finding with a found quote never changes open=", () =>
  hegel.test((tc) => {
    const items = tc.draw(gs.arrays(gs.sampledFrom(OTHER), { maxSize: 5 }), "items");
    const q = tc.draw(gs.sampledFrom(FOUND), "quote");
    const at = tc.draw(gs.integers({ minValue: 0, maxValue: items.length }), "at");
    const heading = tc.draw(gs.sampledFrom(["## Key Findings", "### 3. Key Claims", "## Notes"]), "heading");
    const lookup = (s: string) => (s === SRC ? PAGE_TEXT : null);
    const doc = (xs: string[]) => "## Brief check\n- [x] a: (1)\n" + heading + "\n" + xs.join("\n") + "\n";
    const before = checkReport(doc(items), lookup);
    const after = checkReport(doc([...items.slice(0, at), "- added [s](" + SRC + ') quote: "' + q + '"', ...items.slice(at)]), lookup);
    if (after.open.length !== before.open.length) fail("open " + before.open.length + " -> " + after.open.length);
    if (after.quotes.found !== before.quotes.found + 1 || after.quotes.total !== before.quotes.total + 1) fail("quotes " + JSON.stringify(before.quotes) + " -> " + JSON.stringify(after.quotes));
  }));

test("check: the lookup is the only way to page text; it is asked only for sources the report names; the CLI makes no network call", async () => {
  const docs: string[] = [];
  hegel.test((tc) => {
    const items = tc.draw(gs.arrays(gs.sampledFrom([...OTHER, '- f [s](' + SRC + ') quote: "Revenue"']), { maxSize: 6 }), "items");
    const doc = "## Brief check\n- [x] a: (1)\n## Key Findings\n" + items.join("\n") + "\n";
    const asked: string[] = [];
    checkReport(doc, (s) => {
      asked.push(s);
      return s === SRC ? PAGE_TEXT : null;
    });
    for (const s of asked) if (!doc.includes(s)) fail("asked for a source the report does not name: " + s);
    docs.push(doc);
  });
  const dir = mkdtempSync(join(tmpdir(), "web-check-qprop-"));
  for (const [i, doc] of docs.slice(0, 20).entries()) {
    const f = fakeDeps();
    const file = join(dir, "r" + i + ".md");
    writeFileSync(file, doc);
    await main(f.deps, ["check", file], io().io);
    if (f.calls.length !== 0) fail("network call: " + JSON.stringify(f.calls));
  }
});
