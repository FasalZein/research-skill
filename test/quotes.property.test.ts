// Property tests over the quote check (spec "check", rules e to h): a substring of the page cut at word
// boundaries is found; a changed digit is not found unless the changed text is in the page too; adding a
// finding with a found quote never changes open=; the lookup is the only way to page text (no network).
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport } from "../src/web/check.ts";
import { main } from "../src/web/cli.ts";
import { normalise, quoteIn } from "../src/web/quotes.ts";
import { fakeDeps, io } from "./helpers.ts";
import { mkdtempSync, writeFileSync } from "node:fs";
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
    if (normalise(quote) === "") return; // a run of separators and marks only quotes nothing
    if (!quoteIn(normalise(join2(ws)), quote)) fail("not found: " + JSON.stringify(quote) + " in " + JSON.stringify(join2(ws)));
  }));

test("quote: a changed digit is not found unless the changed text is in the page", () =>
  hegel.test((tc) => {
    const ws = tc.draw(pageGen, "page");
    const page = normalise(join2(ws));
    const quote = ws.map(([w]) => w).join(" ");
    const digits = [...quote].flatMap((c, i) => (/\d/.test(c) ? [i] : []));
    if (digits.length === 0) return;
    const at = digits[tc.draw(gs.integers({ minValue: 0, maxValue: digits.length - 1 }), "digit")]!;
    const d = tc.draw(gs.integers({ minValue: 1, maxValue: 9 }), "delta");
    const changed = quote.slice(0, at) + String((Number(quote[at]) + d) % 10) + quote.slice(at + 1);
    if (quoteIn(page, changed) !== page.includes(normalise(changed))) fail("changed " + JSON.stringify(changed));
    if (!page.includes(normalise(changed)) && quoteIn(page, changed)) fail("found a changed number");
  }));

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
    const doc = (xs: string[]) => "## Brief check\n- [x] a\n" + heading + "\n" + xs.join("\n") + "\n";
    const before = checkReport(doc(items), lookup);
    const after = checkReport(doc([...items.slice(0, at), "- added [s](" + SRC + ') quote: "' + q + '"', ...items.slice(at)]), lookup);
    if (after.open.length !== before.open.length) fail("open " + before.open.length + " -> " + after.open.length);
    if (after.quotes.found !== before.quotes.found + 1 || after.quotes.total !== before.quotes.total + 1) fail("quotes " + JSON.stringify(before.quotes) + " -> " + JSON.stringify(after.quotes));
  }));

test("check: the lookup is the only way to page text; it is asked only for sources the report names; the CLI makes no network call", async () => {
  const docs: string[] = [];
  hegel.test((tc) => {
    const items = tc.draw(gs.arrays(gs.sampledFrom([...OTHER, '- f [s](' + SRC + ') quote: "Revenue"']), { maxSize: 6 }), "items");
    const doc = "## Brief check\n- [x] a\n## Key Findings\n" + items.join("\n") + "\n";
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
