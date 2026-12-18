// The six counterexample classes of the closure review's Hegel probes (Astra 2026-12-18), as properties
// with independent oracles: prototype words, notes that drop a finding, gap rows sharing only a year,
// identical labels with digits and underscores, signed values, and large exact counts.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport } from "../src/web/check.ts";

const MANY = { testCases: 3000 };
function fail(msg: string): never {
  throw new Error(msg);
}
const look = (page: string) => (s: string) => (s === "https://x.com/a" ? page : null);
const finding = (claim: string, quote: string) => "## Key Findings\n1. " + claim + ' [p](https://x.com/a) quote: "' + quote + '"\n## Brief check\n- [x] a: (1)\n';
const numberOpens = (claim: string, quote: string) => checkReport(finding(claim, quote), look(quote)).open.filter((o) => o.kind === "number-not-in-quote").length;

test("class 1: any ordinary or prototype word in a quote checks without throwing and closes a word-only finding", () =>
  hegel.test((tc) => {
    const ws = tc.draw(gs.arrays(gs.sampledFrom(["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "the", "public", "one", "hundred", "million"]), { minSize: 2, maxSize: 6 }), "words");
    const quote = ws.join(" ") + " is described here";
    if (numberOpens("A word-only claim.", quote) !== 0) fail(quote);
  }, MANY));

test("class 2: a note after an answer never hides an ID of the answer", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 2, maxValue: 12 }), "n");
    const ids = [...new Set(tc.draw(gs.arrays(gs.integers({ minValue: 1, maxValue: n }), { minSize: 1, maxSize: 5 }), "ids"))].sort((a, b) => a - b);
    const form = tc.draw(gs.sampledFrom(["(" + ids.join(", ") + ")", "Key Findings " + ids.join(", "), ids.join(", ")]), "form");
    const note = tc.draw(gs.sampledFrom(["", " (source)", "; see the table", ", per the 424B4", " - from the filing", " – from the filing", " (Railway limit: gap)"]), "note");
    const gone = tc.draw(gs.sampledFrom(ids), "gone");
    const doc = (skip: number) => ["## Key Findings", ...Array.from({ length: n }, (_, k) => k + 1).filter((k) => k !== skip).map((k) => k + ". fact own: given"), "## Brief check", "- [x] price: " + form + note].join("\n");
    if (checkReport(doc(0)).open.length !== 0) fail("full: " + JSON.stringify(checkReport(doc(0)).open));
    const after = checkReport(doc(gone)).open;
    if (after.length !== 1 || after[0]!.kind !== "brief-unlinked") fail(form + note + " without " + gone + ": " + JSON.stringify(after));
  }, MANY));

const LETTERS = ["tax", "fee", "payroll", "rent", "wages", "valuation", "lockup", "proceeds", "listing", "customers"];
test("class 3: a gap row that shares only a year or a number with the tick does not answer it", () =>
  hegel.test((tc) => {
    const [a, b] = tc.draw(gs.sampledFrom(LETTERS.flatMap((x) => LETTERS.filter((y) => y !== x).map((y) => [x, y]))), "pair");
    const year = tc.draw(gs.integers({ minValue: 1900, maxValue: 2099 }), "year");
    const r = checkReport("## Brief check\n- [x] " + a + " " + year + ": gap\n## Gap pass\n| Open item | First route | Second route | Outcome |\n| " + b + " " + year + " | x | y | z |\n");
    if (r.open.map((o) => o.kind).join() !== "gap-no-row") fail(a + " vs " + b + " " + year + ": " + JSON.stringify(r.open));
  }, MANY));

test("class 4: a gap row whose first cell is the tick's own label closes it, digits and underscores included", () =>
  hegel.test((tc) => {
    const parts = tc.draw(gs.arrays(gs.sampledFrom(["monthly", "cost", "2", "EU", "net", "income", "q3", "x"]), { minSize: 1, maxSize: 4 }), "parts");
    const label = parts.join(tc.draw(gs.sampledFrom(["_", " ", "-"]), "joiner"));
    const r = checkReport("## Brief check\n- [x] " + label + ": gap\n## Gap pass\n| Open item | First route | Second route | Outcome |\n| " + label + " | x | y | z |\n");
    if (r.open.length !== 0) fail(label + ": " + JSON.stringify(r.open));
  }, MANY));

test("class 5: a value and its negation are different values", () =>
  hegel.test((tc) => {
    const v = tc.draw(gs.integers({ minValue: 1, maxValue: 99_999 }), "v");
    const cur = tc.draw(gs.sampledFrom(["", "$"]), "cur");
    if (numberOpens("Value was -" + cur + v + ".", "The value was " + cur + v + " in total") !== 1) fail("-" + v);
    if (numberOpens("Value was " + cur + v + ".", "The value was " + cur + v + " in total") !== 0) fail(String(v));
  }, MANY));

test("class 6: two different exact counts never match, however many digits", () =>
  hegel.test((tc) => {
    const hi = tc.draw(gs.integers({ minValue: 1, maxValue: 999_999 }), "hi");
    const lo = tc.draw(gs.integers({ minValue: 0, maxValue: 999_999_999 }), "lo");
    const delta = tc.draw(gs.integers({ minValue: 1, maxValue: 9 }), "delta");
    const a = BigInt(hi) * 1_000_000_000n + BigInt(lo);
    const b = a + BigInt(delta);
    if (numberOpens("Count was " + a + ".", "The count was " + b + " in total") !== 1) fail(a + " vs " + b);
    if (numberOpens("Count was " + a + ".", "The count was " + a + " in total") !== 0) fail(a + " vs itself");
  }, MANY));
