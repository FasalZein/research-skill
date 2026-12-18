// Closing release review (research-skill v1), findings 17, 18, 19, 20 and 22 as the closure review reproduced them.
import { expect, test } from "bun:test";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { extractNumbers } from "../src/web/numbers.ts";

const PAGE = "https://example.org/p";
const look = (text: string) => (src: string) => (src === PAGE ? text : null);
const run = (doc: string, page = "") => checkReport(doc, look(page));
const kinds = (doc: string, page = "") => run(doc, page).open.map((o) => o.kind);

test("finding 17: an unfinished numeric group or range names nothing; no later #1 is salvaged", () => {
  for (const s of ["costs: (2, #1", "costs: (2-), #1", "Key Findings 3-, #1", "costs: (2 -, #1)", "costs: Key Findings 3 to, #1", "costs: (1, 2"]) {
    const r = tickRefs("- [x] " + s);
    expect([s, r.numbers, r.ranges, r.gap]).toEqual([s, [], [], false]);
  }
  for (const tick of ["costs: (2, #1", "costs: (2-), #1", "Key Findings 3-, #1"]) {
    const doc = ["## Key Findings", "1. Own work. own: 2 + 2 = 4", "## Brief check", "- [x] " + tick].join("\n");
    expect([tick, kinds(doc)]).toEqual([tick, ["brief-unlinked"]]);
  }
  // Controls: prose notes in parentheses and after a spaced dash stay notes; finished answers still name their findings.
  expect(tickRefs("- [x] costs: (1) (2 sources)").numbers).toEqual([1]);
  expect(tickRefs("- [x] costs: (1) (see the appendix)").numbers).toEqual([1]);
  expect(tickRefs("- [x] Costs in (2025) dollars - (3)").numbers).toEqual([3]);
  expect(tickRefs("- [x] costs: Key Findings 3 - see the table").numbers).toEqual([3]);
  expect(tickRefs("- [x] costs: (2-3), #1").numbers).toEqual([1]);
  expect(tickRefs("- [x] costs: (2-3), #1").ranges).toEqual([[2, 3]]);
});

test("finding 18: a separately marked empty quote is a quote, and too short", () => {
  const page = "Revenue rose sharply in the year under review.";
  const doc = (q: string) => ["## Key Findings", "1. Revenue rose sharply. [p](" + PAGE + ") quote: " + q, "## Brief check", "- [x] revenue: (1)"].join("\n");
  for (const q of ['"Revenue rose sharply in the year"; quote: ""', '"Revenue rose sharply in the year" quote: ""', 'quote: "" ; quote: "Revenue rose sharply in the year"'.replace(/^quote: /, "")]) {
    const r = run(doc(q), page);
    expect([q, r.open.map((o) => o.kind), r.quotes.found, r.quotes.total]).toEqual([q, ["quote-too-short"], 1, 2]);
  }
  // Control: the valid quote alone passes.
  expect(kinds(doc('"Revenue rose sharply in the year"'), page)).toEqual([]);
});

test("finding 19: a finding reference is read with the whole d2 grammar, before names are taken out", () => {
  const page = "In 2026 the market grew by a wide margin.";
  const doc = (claim: string) => ["## Key Findings", "1. " + claim + " [p](" + PAGE + ') quote: "In 2026 the market grew"', '2. Own work. own: 2 + 2 = 4', "## Brief check", "- [x] market: (1)"].join("\n");
  for (const ref of ["(1 & 2)", "(1; 2)", "(1 + 2)", "(1 2)", "(1\u20142)", "(1-2)", "(1 and 2)", "(see 1 & 2)", "(KF 2)", "(findings 1; 2)"]) {
    expect([ref, kinds(doc("In 2026, the market grew " + ref + "."), page)]).toEqual([ref, []]);
  }
  // A word reference to a finding the report has is no figure; to one it lacks, it is.
  expect(kinds(doc("In 2026, the market grew, as KF 2 shows."), page)).toEqual([]);
  expect(kinds(doc("In 2026, the market grew, as KF 99 shows."), page)).toEqual(["number-not-in-quote"]);
  expect(kinds(doc("In 2026, the market grew, as claim 99 shows."), page)).toEqual(["number-not-in-quote"]);
  // Controls: names and legal references next to a parenthesis stay names; a reference to a missing finding stays a figure.
  expect(kinds(doc("In 2026, the market grew under Art. 53(1)."), page)).toEqual([]);
  expect(kinds(doc("In 2026, the market grew (1 & 99)."), page)).toEqual(["number-not-in-quote"]);
  expect(kinds(doc("In 2026, the market grew (5-3)."), page)).toEqual(["number-not-in-quote"]);
});

test("finding 20: a list length does not supply a count that carries a unit", () => {
  const page = "Plans include red, blue and green.";
  const doc = (claim: string) => ["## Key Findings", "1. " + claim + " [p](" + PAGE + ') quote: "Plans include red, blue and green."', "## Brief check", "- [x] plans: (1)"].join("\n");
  for (const claim of ["It costs 3 dollars.", "It costs three dollars.", "It weighs 3 kg.", "It weighs 3kg.", "It costs USD 3.", "It costs USD 3.4.", "It runs three years.", "It is 3 percent."]) {
    expect([claim, kinds(doc(claim), page)]).toEqual([claim, ["number-not-in-quote"]]);
  }
  // Controls: a plain count of the listed items is still held.
  for (const claim of ["It offers 3 plans.", "It offers three plans.", "There are three."]) expect([claim, kinds(doc(claim), page)]).toEqual([claim, []]);
});

test("finding 22: dates are real Gregorian days; an impossible date does not fall back to unrelated figures", () => {
  const keys = (s: string) => extractNumbers(s).map((t) => t.key);
  for (const s of ["2026-02-30", "2025-02-29", "31 April 2026", "April 31, 2026", "30.02.2026", "30/02/2026", "1900-02-29"]) {
    expect([s, keys(s).filter((k) => k.startsWith("d:"))]).toEqual([s, []]);
  }
  for (const [s, k] of [["2024-02-29", "d:2024-02-29"], ["2000-02-29", "d:2000-02-29"], ["30 April 2026", "d:2026-04-30"], ["31.12.2026", "d:2026-12-31"]] as const) expect(keys(s)).toEqual([k]);
  const doc = (claim: string, quote: string) => ["## Key Findings", "1. " + claim + " [p](" + PAGE + ') quote: "' + quote + '"', "## Brief check", "- [x] sales: (1)"].join("\n");
  // Different spellings of an impossible day are no shared real day.
  expect(kinds(doc("Sales closed on 30 February 2026.", "Sales closed 2026-02-30 at noon"), "Sales closed 2026-02-30 at noon")).toEqual(["number-not-in-quote"]);
  // Its parts are not read as separate figures that a quote with a 30 and a 2026 would hold.
  const q = "Sales were 30 units in February 2026";
  expect(kinds(doc("Sales closed on 30 February 2026.", q), q)).toEqual(["number-not-in-quote"]);
  // Controls: the same spelling quoted verbatim is held; a real day still matches across spellings.
  expect(kinds(doc("Sales closed 2026-02-30.", "Sales closed 2026-02-30 at noon"), "Sales closed 2026-02-30 at noon")).toEqual([]);
  expect(kinds(doc("Sales closed on 28 February 2026.", "Sales closed 2026-02-28 at noon"), "Sales closed 2026-02-28 at noon")).toEqual([]);
});
