// Release review (research-skill v1), findings 10 (check part), 17, 18, 19 and 20: each case as the review reached it.
import { expect, test } from "bun:test";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { extractNumbers, numbersNotInQuotes } from "../src/web/numbers.ts";

const PAGE = "https://example.org/p";
const look = (text: string) => (src: string) => (src === PAGE ? text : null);
const kinds = (doc: string, page = "") => checkReport(doc, look(page)).open.map((o) => o.kind);

test("finding 17: a malformed answer names nothing; no later #1 is salvaged from it", () => {
  for (const s of ["Key Findings 3-2, #1", "KF 6a, #1", "(2-1), #1", "Costs: Key Findings 3-2, #1", "Costs: (2-1), #1", "Costs — KF 6a, #1", "Costs (2-1), #1", "Costs - 6a, #1"]) {
    const r = tickRefs("- [x] " + s);
    expect([s, r.numbers, r.ranges, r.gap]).toEqual([s, [], [], false]);
  }
  const doc = ["## Key Findings", '1. Own work. own: 2 + 2 = 4', "## Brief check", "- [x] Costs: KF 6a, #1"].join("\n");
  expect(kinds(doc)).toEqual(["brief-unlinked"]);
  // Controls: a well-formed answer, and a parenthesised note before an answer, still name their findings.
  expect(tickRefs("- [x] Costs: Key Findings 2-3, #1").numbers).toEqual([1]);
  expect(tickRefs("- [x] Costs in (2025) dollars - (3)").numbers).toEqual([3]);
  expect(tickRefs("- [x] FY results (2025): (1)").numbers).toEqual([1]);
});

test("finding 18: an own: inside a link title is no own: marker (item and section case)", () => {
  const item = ["## Key Findings", "1. Revenue rose sharply. [my own: data](" + PAGE + ")", "## Brief check", "- [x] revenue: (1)"].join("\n");
  expect(kinds(item)).toContain("finding-no-quote");
  const section = ["## Key Findings", "Revenue rose sharply, see [my own: data](" + PAGE + ").", "## Brief check", "- [x] revenue: gap", "## Gap pass", "| Open item | First route | Second route |", "|---|---|---|", "| revenue | search | archive |"].join("\n");
  expect(kinds(section)).toContain("findings-no-quote");
  // Control: an authored own: still marks the finding.
  const own = ["## Key Findings", "1. Revenue doubled. own: from [p](" + PAGE + ") two years", "## Brief check", "- [x] revenue: (1)"].join("\n");
  expect(kinds(own)).not.toContain("finding-no-quote");
});

test('finding 18: an empty quote joined to a valid one is too short, not dropped', () => {
  const page = "Revenue rose sharply in the year under review.";
  const doc = (q: string) => ["## Key Findings", "1. Revenue rose sharply. [p](" + PAGE + ") quote: " + q, "## Brief check", "- [x] revenue: (1)"].join("\n");
  expect(kinds(doc('"Revenue rose sharply in the year" and ""'), page)).toEqual(["quote-too-short"]);
  expect(kinds(doc('"Revenue rose sharply in the year"'), page)).toEqual([]);
});

test("finding 19: a finding reference counts only when every ID it names is a finding", () => {
  const doc = (claim: string, quote: string) => ["## Key Findings", "1. " + claim + " [p](" + PAGE + ') quote: "' + quote + '"', "2. Other. own: 1 + 1 = 2", "## Brief check", "- [x] a: (1, 2)"].join("\n");
  const page = "In 2026 the market grew and the market cooled later.";
  expect(kinds(doc("In 2026, see findings 99 and 100.", "In 2026 the market grew"), page)).toEqual(["number-not-in-quote"]);
  expect(kinds(doc("In 2026 the market grew (5-3).", "In 2026 the market grew"), page)).toEqual(["number-not-in-quote"]);
  // Controls: references to findings that exist are no figures.
  expect(kinds(doc("In 2026, see findings 1 and 2.", "In 2026 the market grew"), page)).toEqual([]);
  expect(kinds(doc("In 2026 the market grew (1-2).", "In 2026 the market grew"), page)).toEqual([]);
  // A wide range is checked against the IDs, not materialised by its endpoints.
  const t = performance.now();
  expect(kinds(doc("In 2026 the market grew (1-999999999).", "In 2026 the market grew"), page)).toEqual(["number-not-in-quote"]);
  expect(performance.now() - t).toBeLessThan(2000);
});

test("finding 20: leading decimals, percent words and compound number words are whole quantities", () => {
  const key = (s: string, w: "all" | "counts" | "none" = "all") => extractNumbers(s, w).map((t) => t.key);
  expect(key("$.5")).toEqual(key("$0.5"));
  expect(numbersNotInQuotes("The fee is $.5 per call.", ["the fee is 5 per call"])).toEqual(["$.5"]);
  expect(numbersNotInQuotes("The fee is $0.50 per call.", ["the fee is $.5 per call"])).toEqual([]);
  expect(numbersNotInQuotes("34 people agreed.", ["thirty-four percent of people agreed"])).toEqual(["34"]);
  expect(numbersNotInQuotes("25% agreed.", ["twenty-five percent agreed"])).toEqual([]);
  expect(numbersNotInQuotes("105 people came.", ["one hundred and five people came"])).toEqual([]);
  expect(numbersNotInQuotes("5 people came.", ["one hundred and five people came"])).toEqual(["5"]);
  expect(numbersNotInQuotes("100 people came.", ["one hundred and five people came"])).toEqual(["100"]);
  expect(key("two thousand three hundred and forty-five")).toEqual(key("2345"));
  expect(key("three million")).toEqual(key("3000000"));
});

test("finding 20: a list length supplies only a plain count", () => {
  expect(numbersNotInQuotes("It costs $3.", ["Plans include red, blue and green."])).toEqual(["$3"]);
  expect(numbersNotInQuotes("There are 3 plans.", ["Plans include red, blue and green."])).toEqual([]);
  expect(numbersNotInQuotes("There are three plans.", ["Plans include red, blue and green."])).toEqual([]);
});

test("finding 10 (check): a gap tick binds only to a Gap pass row of the same brief's deliverable", () => {
  const doc = (tick: string, row: string) => ["## Key Findings", "1. Own. own: 1 + 1 = 2", "## Brief check", "- [x] " + tick, "## Gap pass", "| Open item | First route | Second route |", "|---|---|---|", "| " + row + " | search | archive |"].join("\n");
  expect(kinds(doc("B2-D1 rent: gap", "B1-D1 wages"))).toEqual(["gap-no-row"]);
  expect(kinds(doc("B2-D1 rent: gap", "B2-D1 rent"))).toEqual([]);
  expect(kinds(doc("D1 rent: gap", "B1-D1 wages"))).toEqual(["gap-no-row"]);
  // Two Brief check lines with one deliverable ID: a merge that kept each brief's D1; the gap tick cannot be bound.
  const merged = ["## Key Findings", "1. Own. own: 1 + 1 = 2", "## Brief check", "- [x] D1 wages: (1)", "- [x] D1 rent: gap", "## Gap pass", "| Open item | First route | Second route |", "|---|---|---|", "| D1 wages | search | archive |"].join("\n");
  expect(kinds(merged)).toEqual(["gap-no-row"]);
  // Control: one brief, distinct IDs.
  expect(kinds(doc("D1 rent: gap", "D1 rent"))).toEqual([]);
});
