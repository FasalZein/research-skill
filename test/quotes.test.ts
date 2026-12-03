// web check rules e to h: each finding carries a quote, the quote has a source, the source has a saved
// copy, and the quote is in it (spec "check", amendment 2026-12-03 after three blind reviews found wrong facts).
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkReport } from "../src/web/check.ts";
import { main } from "../src/web/cli.ts";
import { cachePath } from "../src/web/fetch.ts";
import { fakeDeps, fixtureText, io } from "./helpers.ts";

const PAGE = fixtureText("quotes/pages/424b4-excerpt.txt");
const CSV = fixtureText("quotes/pages/fca-export.csv");
const U424 = "https://www.sec.gov/Archives/edgar/data/2130357/000162828026075000/anthropicpbc-424b4.htm";
const UFCA = "https://register.fca.org.uk/s/firm?id=001b000000MfF1EAAV";
const FCA_PAGE = "Revolut Ltd\nFirm reference number 900562\nStatus\n\nAuthorised\n";
const pages: Record<string, string> = { [U424]: PAGE, [UFCA]: FCA_PAGE, "/tmp/fca-export.csv": CSV };
const lookup = (s: string) => pages[s] ?? null;
const BRIEF = "## Brief check\n- [x] all\n";
const run = (findings: string, l = lookup) => checkReport(BRIEF + "## Key Findings\n" + findings + "\n", l);
const kinds = (r: ReturnType<typeof checkReport>) => r.open.map((o) => o.kind);

describe("the three examples of the format", () => {
  test("a finding quoting its source is found; a wrong number ($1 million for $100,000) is listed under h", () => {
    const ok = run("- More than 11,900 customers each brought in over $100,000. [424B4](" + U424 + ') quote: "more than 11,900 customers that each contributed over $100,000"');
    expect([kinds(ok), ok.quotes]).toEqual([[], { found: 1, total: 1 }]);
    const wrong = run("- More than 11,900 customers each brought in over $1 million. [424B4](" + U424 + ') quote: "more than 11,900 customers that each contributed over $1 million"');
    expect(kinds(wrong)).toEqual(["quote-not-found"]);
    expect(wrong.open[0]!.text).toBe('quote not in the saved copy of ' + U424 + ': "more than 11,900 customers that each contributed over $1 million"');
    expect(wrong.quotes).toEqual({ found: 0, total: 1 });
  });
  test("own: passes with no quote", () => {
    expect(run("- Basic value is about $1.10 trillion. own: 13.22 billion shares (finding 4) times $83.00 (finding 1)").open).toEqual([]);
  });
  test("two sources, each with its quote, one a local file", () => {
    const r = run("- The register lists the firm as authorised. [FCA entry](" + UFCA + ') quote: "Authorised" and [saved export](/tmp/fca-export.csv) quote: "900562,Revolut Ltd,Authorised"');
    expect([kinds(r), r.quotes]).toEqual([[], { found: 2, total: 2 }]);
  });
});

describe("matching", () => {
  test("an ellipsis splits a quote into parts that must be in the page in that order", () => {
    expect(run("- x [s](" + U424 + ') quote: "more than 11,900 customers ... over the trailing twelve months"').open).toEqual([]);
    expect(run("- x [s](" + U424 + ') quote: "more than 11,900 customers … over the trailing twelve months"').open).toEqual([]);
    expect(kinds(run("- x [s](" + U424 + ') quote: "over the trailing twelve months ... more than 11,900 customers"'))).toEqual(["quote-not-found"]);
  });
  test("a quote from a table row: pipes read as spaces", () => {
    expect(run("- Revenue was $21.9 billion. [s](" + U424 + ') quote: "Revenue | $21.9 billion"').open).toEqual([]);
    expect(run("- Revenue was $21.9 billion. [s](" + U424 + ') quote: "Revenue $21.9 billion"').open).toEqual([]);
  });
  test("curly and straight quotation marks, case, dashes and emphasis match each other", () => {
    expect(run("- x [s](" + U424 + ") quote: \"under the symbol 'ANT.'\"").open).toEqual([]);
    expect(run("- x [s](" + U424 + ') quote: “The Initial Public **Offering** price is $83.00 per share”').open).toEqual([]);
    expect(run("- x [s](" + U424 + ') quote: "Net loss | $(104.0) billion"').open).toEqual([]);
  });
  test("hyphens, en and em dashes and non-breaking spaces match each other", () => {
    const l = (s: string) => (s === U424 ? "a 180-day lock‑up, then a 365 day period" : null);
    expect(run("- x [s](" + U424 + ') quote: "180–day lock—up, then a 365 day period"', l).open).toEqual([]);
  });
  test("a quote that holds double quotation marks ends at the last mark before the next quote: or the item end", () => {
    expect(run("- x [s](" + U424 + ') quote: "under the symbol "ANT.""').quotes).toEqual({ found: 1, total: 1 });
    // Ending at the first inner mark would check only "the symbol " and pass a wrong ticker.
    expect(kinds(run("- x [s](" + U424 + ') quote: "the symbol "ANT." and the ticker "XYZ""'))).toEqual(["quote-not-found"]);
  });
});

describe("rules e, f, g", () => {
  test("e: a finding with neither a quote nor own: is an item; nested lines and continuation lines belong to the item", () => {
    const r = run("- A claim with no quote.\n- A claim whose quote is on its next line\n  [s](" + U424 + ') quote: "Revenue"\n- A claim with a nested source\n  - [s](' + U424 + ') quote: "Net loss"');
    expect(r.open).toEqual([{ kind: "finding-no-quote", line: 4, text: "finding without a quote or own: - A claim with no quote." }]);
  });
  test("f: a quote with no source in its item is an item, also outside Key Findings", () => {
    expect(kinds(run('- Revenue was $21.9 billion. quote: "Revenue"'))).toEqual(["quote-no-source"]);
    expect(kinds(checkReport(BRIEF + '## Notes\nThe filing says quote: "Revenue" somewhere.\n', lookup))).toEqual(["quote-no-source"]);
  });
  test("g: a source never fetched is an item that gives the command; a missing local file says so", () => {
    const u = "https://example.com/never-fetched";
    const r = run("- x [s](" + u + ') quote: "anything"');
    expect(r.open).toEqual([{ kind: "quote-no-copy", line: 4, text: 'no saved copy of ' + u + ': web fetch ' + u + ' (for the quote "anything")' }]);
    expect(run('- x /tmp/none.txt quote: "anything"').open[0]!.text).toStartWith("file not found: /tmp/none.txt");
  });
  test("no Key Findings heading: rule e has nothing to apply to, quotes elsewhere are still checked", () => {
    expect(checkReport(BRIEF + "## Notes\n- a claim\n", lookup)).toEqual({ open: [], brief: { ticked: 1, total: 1 }, rows: 0, quotes: { found: 0, total: 0 } });
    expect(checkReport(BRIEF + "## Notes\n- x [s](" + U424 + ') quote: "zzz"\n', lookup).open.map((o) => o.kind)).toEqual(["quote-not-found"]);
  });
  test("Key Claims, numbered and bold headings open the findings section; it ends at the next heading of its level", () => {
    expect(kinds(checkReport(BRIEF + "## 2. **Key Claims**\n- bare\n### Sub\n- bare too\n## Recommendations\n- not a finding\n", lookup))).toEqual(["finding-no-quote", "finding-no-quote"]);
  });
  // Amendment 2026-12-03: a findings section of tables or paragraphs with no quote at all is one item.
  test("e: a register-style Key Findings (tables, no quotes) is one item; one quoted row clears it", () => {
    const reg = BRIEF + "## Key Findings\n### 1. Revolut Ltd\n| Field | Value |\n|---|---|\n| Status | Authorised |\n| FRN | 900562 |\nThe firm is listed as authorised.\n## Recommendations\n- not a finding\n";
    expect(checkReport(reg, lookup).open).toEqual([{ kind: "findings-no-quote", line: 3, text: "Key Findings carries no quote: give each finding its source and a quote, or mark it own:" }]);
    const quoted = reg.replace("| Status | Authorised |", "| Status | Authorised [FCA](" + UFCA + ') quote: "Authorised" |');
    expect(checkReport(quoted, lookup)).toMatchObject({ open: [], quotes: { found: 1, total: 1 } });
    // An empty findings section holds no text: nothing to quote.
    expect(checkReport(BRIEF + "## Key Findings\n\n## Next\n", lookup).open).toEqual([]);
  });
  test("a fenced example is not read", () => {
    expect(checkReport(BRIEF + "## Key Findings\n```\n- example quote: \"x\"\n```\n", lookup).open).toEqual([]);
  });
});

describe("CLI: saved copies from the cache and from files", () => {
  test("a cache file of any age answers, the #fragment does not matter, a local path is read from the report's folder", async () => {
    const f = fakeDeps();
    mkdirSync(f.cache, { recursive: true });
    // Fetched without a fragment, cited with one.
    writeFileSync(cachePath(f.deps.env, U424), "# web fetch status=ok url=" + U424 + " via=plain chars=1/1 truncated=no title=\"x\"\n" + PAGE);
    // Fetched with a fragment, cited without: found through the header of the cache file.
    const UF = "https://example.org/doc";
    writeFileSync(cachePath(f.deps.env, UF + "#part-2"), "# web fetch status=ok url=" + UF + "#part-2 via=plain chars=1/1 truncated=no title=\"x\"\nThe part two text.\n");
    const dir = mkdtempSync(join(tmpdir(), "web-check-q-"));
    writeFileSync(join(dir, "export.csv"), CSV);
    const report = join(dir, "r.md");
    writeFileSync(report, BRIEF + "## Key Findings\n- a [s](" + U424 + '#page=12) quote: "Revenue | $21.9 billion"\n- b [s](' + UF + ') quote: "part two text"\n- c ./export.csv quote: "Revolut Ltd"\n- d [never](https://example.com/x) quote: "y"\n');
    const o = io();
    const code = await main(f.deps, ["check", report], o.io);
    expect(code).toBe(1);
    const lines = o.all().split("\n");
    expect(lines[0]).toBe("# web check file=" + report + " open=1 brief=1/1 quotes=3/4 rows=0");
    expect(lines[1]).toBe('- line 7: no saved copy of https://example.com/x: web fetch https://example.com/x (for the quote "y")');
    // Only a quote item is listed, so only the quote block of the closing text prints.
    expect(lines.length).toBe(3);
    expect(lines[2]).toStartWith("For a quote the saved page does not hold:");
    expect(f.calls).toEqual([]); // no network
  });
});
