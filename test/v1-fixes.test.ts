// v1 fixes (benchmark v1, 2026-12-18): joined quotes are several quotes, each looked up on its own; rule-i
// false opens from the 24-report replay (a count shown by listing, consolidated-text version dates, a year
// label after a lower-case word, "on <date>" observation dates on the day of the check, DD/MM/YYYY dates).
import { expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport } from "../src/web/check.ts";
import { extractQuotes } from "../src/web/quotes.ts";
import { extractNumbers, listCounts } from "../src/web/numbers.ts";

const PAGE =
  "Funding. No external funds supported this work. D.G.C. has conducted industry-sponsored research involving creatine supplementation. On average, LC surpasses RAG by 7.6% for Gemini-1.5-Pro, 13.1% for GPT-4O, and 3.6% for GPT-3.5-Turbo. The code was published on July 10, 2025.";
const lookup = (src: string) => (src === "./evidence/p.md" ? PAGE : null);

function report(findings: string[]): string {
  return ["# Evidence: t", "", "## Key Findings", ...findings.map((f, i) => `${i + 1}. ${f}`), "", "## Brief check", "- [x] D1 item: (1)", ""].join("\n");
}
const SRC = "[p](https://example.org/p) ([copy](./evidence/p.md))";
const kinds = (r: ReturnType<typeof checkReport>) => r.open.map((o) => o.kind + ":" + o.line + ":" + o.text);

test("joined quotes: two sentences joined by and are two quotes, each found on its own", () => {
  const r = checkReport(report([`Funding and a conflict. ${SRC} quote: "No external funds supported this work." and "D.G.C. has conducted industry-sponsored research involving creatine supplementation."`]), lookup);
  expect(kinds(r)).toEqual([]);
  expect(r.quotes).toEqual({ found: 2, total: 2 });
});

test("joined quotes: other joins (;, /, a label) split too; a piece not on the page stays open alone", () => {
  expect(extractQuotes('quote: "A b c." / "D e f."; abstract: "G h i." and “J k l.”').quotes).toEqual(["A b c.", "D e f.", "G h i.", "J k l."]);
  const r = checkReport(report([`Funding. ${SRC} quote: "No external funds supported this work." and "Funding was provided by a foundation."`]), lookup);
  expect(r.quotes).toEqual({ found: 1, total: 2 });
  expect(r.open.map((o) => o.kind)).toEqual(["quote-not-found"]);
  expect(r.open[0]!.text).toContain("Funding was provided by a foundation.");
});

test("joined quotes: several quote: markers stay one quote each", () => {
  expect(extractQuotes('quote: "A b c." quote: "D e f."').quotes).toEqual(["A b c.", "D e f."]);
});

test("joined quotes property: sentences of the page joined by any separator are each found", () =>
  hegel.test((tc) => {
    const S = ["Funding.", "No external funds supported this work.", "The code was published on July 10, 2025.", "D.G.C. has conducted industry-sponsored research involving creatine supplementation."];
    const picks = tc.draw(gs.arrays(gs.sampledFrom(S), { minSize: 1, maxSize: 4 }), "sentences");
    const seps = picks.map((_, i) => tc.draw(gs.sampledFrom(['" and "', '"; "', '", "', '" / "', '" + "', '"; abstract: "', '” and “']), "sep" + i));
    const body = picks.map((p, i) => (i === 0 ? '"' : seps[i]) + p).join("") + '"';
    const got = extractQuotes("quote: " + body).quotes;
    if (JSON.stringify(got) !== JSON.stringify(picks)) throw new Error("split " + JSON.stringify(body) + " into " + JSON.stringify(got));
  }));

test("rule i: a count the quote shows by listing items of one shape", () => {
  expect([...listCounts("On average, LC surpasses RAG by 7.6% for Gemini-1.5-Pro, 13.1% for GPT-4O, and 3.6% for GPT-3.5-Turbo.")]).toContain(3);
  expect(kinds(checkReport(report([`LC beat RAG on average for all three models. ${SRC} quote: "On average, LC surpasses RAG by 7.6% for Gemini-1.5-Pro, 13.1% for GPT-4O, and 3.6% for GPT-3.5-Turbo."`]), lookup))).toEqual([]);
  // Four is not what the list shows.
  expect(checkReport(report([`LC beat RAG for all four models. ${SRC} quote: "On average, LC surpasses RAG by 7.6% for Gemini-1.5-Pro, 13.1% for GPT-4O, and 3.6% for GPT-3.5-Turbo."`]), lookup).open.map((o) => o.text)).toEqual([expect.stringContaining("finding states four")]);
});

test("rule i: a consolidated text's version date and a year label after a lower-case word are labels", () => {
  const q = `${SRC} quote: "No external funds supported this work."`;
  expect(kinds(checkReport(report([`The consolidated text of 27.07.2026 agrees. ${q}`, `Consolidated 27.07.2026 text is the same. ${q}`, `Classical-Chinese test (2026): no funds. ${q}`]), lookup))).toEqual([]);
  // A figure's own date in parentheses after a number stays a figure.
  expect(checkReport(report([`Funds rose 5% (2026). ${q}`]), lookup).open.map((o) => o.kind)).toEqual(["number-not-in-quote"]);
});

test("rule i: on <date> is an observation date only on the day the report was written", () => {
  const q = `${SRC} quote: "No external funds supported this work."`;
  const f = report([`The issue was still open on 2026-12-18. ${q}`]);
  expect(kinds(checkReport(f, lookup, { today: "2026-12-18" }))).toEqual([]);
  expect(checkReport(f, lookup, { today: "2026-12-19" }).open.map((o) => o.kind)).toEqual(["number-not-in-quote"]);
  // An event date is a claim: "On 2026-12-04, Railway raised" is checked on another day.
  expect(checkReport(report([`On 2026-12-04, the funds stopped. ${q}`]), lookup, { today: "2026-12-18" }).open.map((o) => o.kind)).toEqual(["number-not-in-quote"]);
});

test("rule i: DD/MM/YYYY is one date, and a quote holding it in words supplies it", () => {
  expect(extractNumbers("published 24/07/2026").map((t) => t.key)).toEqual(["d:2026-07-24"]);
  expect(extractNumbers("on 07/24/2026").map((t) => t.key)).toEqual(["d:2026-07-24"]);
  expect(extractNumbers("Regulation 2024/1689").map((t) => t.kind)).not.toContain("date");
  expect(kinds(checkReport(report([`The code came out on 10/07/2025. ${SRC} quote: "The code was published on July 10, 2025."`]), lookup))).toEqual([]);
});
