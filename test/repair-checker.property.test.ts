// Closing release review (research-skill v1), findings 17, 19, 20 and 22: properties over the reference grammar and rule i.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { extractNumbers } from "../src/web/numbers.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

const PAGE = "https://example.org/p";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Oracle: the JavaScript calendar, with no rollover allowed. */
function realDay(y: number, m: number, d: number): boolean {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

test("property (finding 22): a written date is a day exactly when the calendar has it, and never falls apart into figures", () =>
  hegel.test((tc) => {
    const y = tc.draw(gs.integers({ minValue: 1000, maxValue: 9999 }), "year");
    const m = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "month");
    // Half the draws from the month ends, where the calendar and a plain 1-31 check differ.
    const d = tc.draw(gs.booleans(), "month end") ? tc.draw(gs.integers({ minValue: 28, maxValue: 31 }), "late day") : tc.draw(gs.integers({ minValue: 1, maxValue: 31 }), "day");
    const form = tc.draw(gs.integers({ minValue: 0, maxValue: 2 }), "spelling");
    const s = [`${y}-${pad(m)}-${pad(d)}`, `${d} ${MONTHS[m - 1]} ${y}`, `${MONTHS[m - 1]} ${d}, ${y}`][form]!;
    const got = extractNumbers("closed on " + s + " here").map((t) => t.key);
    const want = realDay(y, m, d) ? [`d:${y}-${pad(m)}-${pad(d)}`] : ["x:" + s.toLowerCase()];
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`"${s}" read as ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }, { testCases: 1000 }));

const SEPS = [", ", "; ", " & ", " + ", " and ", " "];

test("property (finding 17): an answer group left open, or a range left unfinished, names nothing; closed, it names its IDs", () =>
  hegel.test((tc) => {
    const ids = tc.draw(gs.arrays(gs.integers({ minValue: 1, maxValue: 99 }), { minSize: 1, maxSize: 4 }), "ids");
    const sep = SEPS[tc.draw(gs.integers({ minValue: 0, maxValue: SEPS.length - 1 }), "separator")]!;
    const later = tc.draw(gs.integers({ minValue: 1, maxValue: 99 }), "later id");
    const group = ids.join(sep);
    const closed = tickRefs(`- [x] costs: (${group}), #${later}`).numbers;
    const want = [...new Set([...ids, later])].sort((a, b) => a - b);
    if (JSON.stringify(closed) !== JSON.stringify(want)) fail(`closed group (${group}) named ${JSON.stringify(closed)}`);
    for (const broken of [`costs: (${group}, #${later}`, `costs: (${group}-), #${later}`, `costs: (${group}-, #${later})`, `Key Findings ${group}-, #${later}`]) {
      const r = tickRefs("- [x] " + broken);
      if (r.numbers.length > 0 || r.ranges.length > 0) fail(`"${broken}" named ${JSON.stringify(r)}`);
    }
  }));

const UNITS = ["dollars", "euros", "kg", "percent", "%", "years", "hours", "GB", "million"];
const COUNT_WORDS = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

test("property (finding 20): a list length holds a plain count of the listed items, never a quantity with a unit", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 2, maxValue: 9 }), "items");
    const words = tc.draw(gs.booleans(), "count in words");
    const unit = UNITS[tc.draw(gs.integers({ minValue: 0, maxValue: UNITS.length - 1 }), "unit")]!;
    const items = Array.from({ length: n }, (_, i) => "plan" + String.fromCharCode(97 + i));
    const quote = "Plans include " + items.slice(0, -1).join(", ") + " and " + items[n - 1] + ".";
    const count = words ? COUNT_WORDS[n]! : String(n);
    const kinds = (claim: string) => checkReport(["## Key Findings", "1. " + claim + " [p](" + PAGE + ') quote: "' + quote + '"', "## Brief check", "- [x] plans: (1)"].join("\n"), (s) => (s === PAGE ? quote : null)).open.map((o) => o.kind);
    const withUnit = kinds("It comes to " + count + (unit === "%" ? "" : " ") + unit + " in all.");
    if (!withUnit.includes("number-not-in-quote")) fail(`"${count} ${unit}" was held by a list of ${n}`);
    const plain = kinds("It offers " + count + " plans.");
    if (plain.length > 0) fail(`plain count ${count} open: ${JSON.stringify(plain)}`);
  }));

const REF_SEPS = [", ", "; ", " & ", " + ", " and ", " ", "-", "\u2013", "\u2014", " to "];

test("property (finding 19): a reference to findings in any d2 form is no figure when the report has them, a figure when not", () =>
  hegel.test((tc) => {
    const a = tc.draw(gs.integers({ minValue: 1, maxValue: 3 }), "first");
    const b = tc.draw(gs.integers({ minValue: a + 1, maxValue: 4 }), "second");
    const sep = REF_SEPS[tc.draw(gs.integers({ minValue: 0, maxValue: REF_SEPS.length - 1 }), "separator")]!;
    const findings = tc.draw(gs.integers({ minValue: 1, maxValue: 4 }), "findings in the report");
    const page = "In 2026 the market grew by a wide margin.";
    const lines = ["## Key Findings", "1. In 2026, the market grew (" + a + sep + b + ")." + " [p](" + PAGE + ') quote: "In 2026 the market grew"'];
    for (let k = 2; k <= findings; k++) lines.push(k + ". Own work. own: 2 + 2 = 4");
    lines.push("## Brief check", "- [x] market: (1)");
    const open = checkReport(lines.join("\n"), (s) => (s === PAGE ? page : null)).open.some((o) => o.kind === "number-not-in-quote");
    const allPresent = b <= findings;
    if (open === allPresent) fail(`(${a}${sep}${b}) with ${findings} findings: number-not-in-quote=${open}`);
  }));
