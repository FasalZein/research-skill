// Final repair round (closure review, Astra 2026-12-18): one example per finding that failed before the fix.
// Example-based because each pins the reduced input the review gave; final-round.property.test.ts covers the classes.
import { expect, test } from "bun:test";
import { checkReport, tickRefs } from "../src/web/check.ts";

const PAGE = "The initial public offering price is $83.00 per share. The constructor is public. They made the decision on their own: no intervention was allowed. twenty-nine patients. one million tokens.";
const look = (s: string) => (s === "https://x.com/a" ? PAGE : null);
const P = "The initial public offering price is $83.00 per share.";
/** The open kinds of a report with finding 1 (the claim, quoting q from the saved page) and finding 2. */
const i = (claim: string, q = P) =>
  checkReport("## Key Findings\n1. " + claim + ' [p](https://x.com/a) quote: "' + q + '"\n2. other own: given\n## Brief check\n- [x] a: (1)\n', look).open.map((o) => o.kind);
const KF1 = "## Key Findings\n1. fact own: given\n## Brief check\n";
const d = (tick: string, extra = "") => checkReport(KF1 + "- [x] " + tick + "\n" + extra).open.map((o) => o.kind);
const GP = (cell: string) => "## Gap pass\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n| " + cell + " | a | b | c |\n";

test("B: a quote made of words that are Object.prototype names checks normally", () => {
  expect(i("The constructor is public.", "The constructor is public.")).toEqual([]);
  expect(() => checkReport('## Key Findings\n1. x [p](https://x.com/a) quote: "toString valueOf hasOwnProperty __proto__"\n')).not.toThrow();
});

test("C: an answer is consumed whole: ranges, later references and gaps before any note", () => {
  expect(d("price: 1 – 3 (note)")).toEqual(["brief-unlinked"]);
  expect(d("price: (1), finding 9 (note)")).toEqual(["brief-unlinked"]);
  expect(d("price: (1), gap (note)")).toEqual(["gap-no-row"]);
  expect(d("price: 6a, #1")).toEqual(["brief-unlinked"]);
  expect(d("price: 1 - note")).toEqual(d("price: 1 – note"));
  expect(tickRefs("- [x] 20 to 24").ranges).toEqual([[20, 24]]);
  expect(tickRefs("- [x] q: Key Findings 1, 3, 5, 8; Avgerinos is a gap").numbers).toEqual([1, 3, 5, 8]);
});

test("D: a long consecutive list with a note parses in linear time", () => {
  const ids = Array.from({ length: 60 }, (_, k) => k + 1);
  const t0 = performance.now();
  expect(tickRefs("- [x] fees: " + ids.join(", ") + " (source)").numbers.length).toBe(60);
  expect(performance.now() - t0).toBeLessThan(200);
});

test("E: a gap tick binds to its own row: letters only, same normal form, deliverable IDs, exact labels", () => {
  expect(d("tax 2025: gap", GP("payroll 2025"))).toEqual(["gap-no-row"]);
  expect(d("net_income: gap", GP("net_income"))).toEqual([]);
  expect(d("monthly_cost_2: gap", GP("monthly_cost_2"))).toEqual([]);
  expect(d("EU: gap", GP("EU"))).toEqual([]);
  expect(d("D3 valuation: gap", GP("D3 basic and diluted"))).toEqual([]);
  expect(d("D3 valuation: gap", GP("D4 valuation"))).toEqual(["gap-no-row"]);
});

test("F: a numbered decoy header does not win over the real route column", () => {
  const head = KF1 + "- [x] fee: (1)\n## Gap pass\n| Item | First route 2 | First route | Second route |\n";
  expect(checkReport(head + "| fee | read | not tried | archive |\n").open.map((o) => o.kind)).toEqual(["row"]);
  expect(checkReport(head + "| fee | not tried | read | archive |\n").open.map((o) => o.kind)).toEqual([]);
});

test("G: signed and exact values; a percentage is its own unit", () => {
  expect(i("Price was -$83.")).toEqual(["number-not-in-quote"]);
  expect(i("Count was 1000000000002.", "Count was 1000000000003.")).toContain("number-not-in-quote");
  expect(i("Share was 34%.", "There were 34 patients in all.")).toContain("number-not-in-quote");
});

test("H: a number in words is one quantity, on both sides", () => {
  expect(i("9 patients.", "twenty-nine patients")).toEqual(["number-not-in-quote"]);
  expect(i("29 patients.", "twenty-nine patients")).toEqual([]);
  expect(i("Seven patients.", "twenty-nine patients")).toEqual(["number-not-in-quote"]);
  expect(i("1M tokens.", "one million tokens")).toEqual([]);
});

test("I: claim spans are read by role: dates and units before names, references only to findings that exist", () => {
  for (const c of ["Listed 19.11.2025.", "Cost 3.4 kg.", "Take-up was 17/25.", "Rate was 1234.5678.", "Price 2025 dollars.", "Price was $83 (10000).", "Price $83, see 12000."]) expect([c, i(c)]).toEqual([c, ["number-not-in-quote"]]);
  for (const c of ["Price $83 (see 2).", "Art. 53(1)(c) and 53(1)(d) apply at $83.", "Price $83 under Regulation (EU) 2024/1689."]) expect([c, i(c)]).toEqual([c, []]);
});

test("J: only an own: the finding itself writes exempts it, not one inside its quote", () => {
  expect(i("Reported 7 deaths.", "They made the decision on their own: no intervention was allowed.")).toEqual(["number-not-in-quote"]);
  expect(i("Reported 7 deaths. own: 3 + 4 from the table", "They made the decision on their own: no intervention was allowed.")).toEqual([]);
});

test("I, replay follow-up: labels the stricter reading must still skip", () => {
  for (const c of ["Pre-Route (2026) routes first at $83.", "Gollapudi et al. (2026) report $83.", "Regulation 2026/1744 sets $83.", "The record 2025/0359/COD at $83.", "Art. 52(1)-(6) and 52(5) apply at $83.", "Page updated 7.12.2026 shows $83.", "Guidelines para. (111) at $83."]) expect([c, i(c)]).toEqual([c, []]);
  expect(i("In (2026) the price was $83.")).toEqual(["number-not-in-quote"]);
});
