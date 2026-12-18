// Repair round (review Astra 2026-12-18): the reduced counterexamples of the review, each a check that
// failed before the repair. Example-based because each pins one reduced input the review named; the
// property file beside it covers the classes.
import { expect, test } from "bun:test";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { fixtureText } from "./helpers.ts";

const kinds = (s: string) => checkReport(s).open.map((o) => o.kind);
const KF = (n: number) => "## Key Findings\n" + Array.from({ length: n }, (_, i) => i + 1 + ". fact own: given").join("\n") + "\n";

test("d2: r04 with finding 2 removed opens the ticks that name 2 (was open=0)", () => {
  const text = fixtureText("reports/bench-r04.md");
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /^2\. /.test(l));
  const cut = [...lines.slice(0, at), ...lines.slice(at + 1)].join("\n");
  const before = checkReport(text).open.filter((o) => o.kind === "brief-unlinked");
  const after = checkReport(cut).open.filter((o) => o.kind === "brief-unlinked");
  expect(before).toEqual([]);
  expect(after.length).toBeGreaterThan(0);
  expect(after.every((o) => o.text.includes("no finding numbered 2"))).toBe(true);
});

test("d2: each interval of a list is read on its own; a large span checks every ID inside it", () => {
  expect(kinds(KF(5).replace("2. fact own: given\n", "") + "## Brief check\n- [x] a: (1-3, 5)\n")).toEqual(["brief-unlinked"]);
  expect(kinds(KF(300).replace("\n2. fact own: given", "") + "## Brief check\n- [x] a: (1-201)\n")).toEqual(["brief-unlinked"]);
  expect(tickRefs("- [x] a: 20 to 24")).toMatchObject({ ranges: [[20, 24]] });
});

test("d2: the answer after the last colon wins over numbers and words in the task", () => {
  expect(kinds(KF(1) + "## Brief check\n- [x] FY results (2025): (1)\n")).toEqual([]);
  expect(tickRefs("- [x] issue #292: gap")).toMatchObject({ numbers: [], gap: true });
  expect(kinds(KF(1) + "## Brief check\n- [x] pay gap: TL;DR\n")).toEqual(["brief-unlinked"]);
  expect(tickRefs("- [x] q: Key Findings 5, 6a, 7a, 12, 14")).toMatchObject({ numbers: [], answer: null });
  expect(tickRefs("- [x] finding 10000").numbers).toEqual([10000]);
  expect(tickRefs("- [x] a: (10000)").numbers).toEqual([10000]);
});

test("d2: a nested numbered step is part of its finding and names no finding", () => {
  const r = checkReport("## Key Findings\n1. cost own: 1+2\n   2. component only\n## Brief check\n- [x] price: (2)\n");
  expect(r.open.map((o) => o.kind)).toEqual(["brief-unlinked"]);
});

test("b: route columns are found by exact heading first; an empty named first route is open", () => {
  const head = KF(1) + "## Brief check\n- [x] x: (1)\n## Gap pass\n| Item | First route result | First route | Second route |\n|---|---|---|---|\n";
  expect(kinds(head + "| x | pending | not tried | searched |\n")).toEqual(["row"]);
  expect(kinds(head + "| x | not done | database | searched |\n")).toEqual([]);
  const std = KF(1) + "## Brief check\n- [x] x: (1)\n## Gap pass\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n";
  for (const c of ["", "—", "none", "N/A"]) expect(kinds(std + "| x | " + c + " | searched | gap |\n")).toEqual(["row"]);
});

test("d3: a gap tick needs a Gap pass row that names it", () => {
  const brief = "## Brief check\n- [x] valuation: gap\n";
  expect(kinds(brief)).toEqual(["gap-no-row"]);
  expect(kinds(brief + "## Gap pass\n| Open item | First route | Second route | Outcome |\n| lock-ups | 424B4 grep | S-1 grep | none |\n")).toEqual(["gap-no-row"]);
  expect(kinds(brief + "## Gap pass\n| Open item | First route | Second route | Outcome |\n| Valuation (diluted) | 424B4 grep | S-1 grep | not stated |\n")).toEqual([]);
});

test("i: a number or date in a finding that its quote does not hold is open; own: is exempt", () => {
  const f = (s: string) => kinds("## Brief check\n- [x] a: (1)\n## Key Findings\n" + s + "\n").filter((k) => k === "number-not-in-quote");
  expect(f('1. Revenue was $3.4B in 2025. [10-K](https://x.com/a) quote: "revenue of $3,400 million in fiscal 2025"')).toEqual([]);
  expect(f('1. Revenue was $3.5B. [10-K](https://x.com/a) quote: "revenue of $3,400 million in fiscal 2025"')).toEqual(["number-not-in-quote"]);
  expect(f('1. Filed 18 Dec 2026. [index](https://x.com/a) quote: "Filing Date 2026-12-18"')).toEqual([]);
  expect(f('1. Filed 17 Dec 2026. [index](https://x.com/a) quote: "Filing Date 2026-12-18"')).toEqual(["number-not-in-quote"]);
  expect(f("1. Bill is 2 x 3 = 6 own: 2 and 3 from (2), (3)")).toEqual([]);
  expect(f('1. Price range $70-78 (arXiv 2407.16833, read 2026-12-18). [p](https://x.com/a) quote: "between $70 and $78 per share"')).toEqual([]);
});

test("i: version numbers that are part of a name and references to parts of a document are names, not figures (part 2)", () => {
  const f = (s: string) => kinds("## Brief check\n- [x] a: (1)\n## Key Findings\n1. " + s + ' [p](https://x.com/a) quote: "words with no figure at all"\n').filter((k) => k === "number-not-in-quote");
  for (const s of ["Gemini 1.5 Pro leads.", "Bun 1.4.4 runs it.", "effect 4.2.1 ships it.", "ISO 27001 certified.", "Art. 53(1) requires it.", "Article 5(1)(b) and Recital 97 apply.", "Regulation (EU) 2024/1689 applies.", "Section 4.2 says so.", "NIST SP 800-53 controls."]) expect([s, f(s)]).toEqual([s, []]);
  for (const s of ["Revenue grew 3.4%.", "It costs $3 with Claude 3.5 Sonnet.", "Bun ran 12 tests."]) expect([s, f(s)]).toEqual([s, ["number-not-in-quote"]]);
});

test("d2: a tick that names a finding number in a report with no numbered finding is open (part 2)", () => {
  expect(kinds("## Key Findings\n- fact own: given\n## Brief check\n- [x] price: (1)\n")).toEqual(["brief-unlinked"]);
  expect(checkReport("## Brief check\n- [x] price: (1)\n").open[0]!.text).toContain("no numbered finding");
  expect(tickRefs("- [x] range: Gap pass row 2")).toMatchObject({ numbers: [], gap: true });
});

test("i: source labels, finding names, number words and dotted dates from the replay sample are not false opens (part 2)", () => {
  const f = (s: string, q = "words with no figure at all") => kinds("## Brief check\n- [x] a: (1)\n## Key Findings\n1. " + s + ' [p](https://x.com/a) quote: "' + q + '"\n').filter((k) => k === "number-not-in-quote");
  expect(f("Avgerinos 2018 review.")).toEqual([]);
  expect(f("Xu et al. 2024 pooled effects.")).toEqual([]);
  // A finding named in words is a reference only when that finding exists (release review finding 19).
  expect(f("Further wording of finding 1.")).toEqual([]);
  expect(f("Further wording of finding 7.")).toEqual(["number-not-in-quote"]);
  expect(f("Amendment No. 2 set the range.")).toEqual([]);
  expect(f("Supabase backups doc, updated Nov 12, 2026.")).toEqual([]);
  expect(f("Requests for information (9 Oct 2026).")).toEqual([]);
  expect(f("The 8-K reports it.")).toEqual([]);
  expect(f("Avgerinos included 6 RCTs.", "Six studies met our criteria")).toEqual([]);
  expect(f("Dated 19 Nov 2025.", "Brussels, 19.11.2025")).toEqual([]);
  expect(f("COM(2025) 836 proposed it.")).toEqual([]);
  expect(f("Effect 4.2.1 came out on 2026-12-06.", '"4.2.1": "2026-12-06T19:50:15.679Z"')).toEqual([]);
  expect(f("Open issue #11888 says so.")).toEqual([]);
  expect(f("The test is at line 242.")).toEqual([]);
  expect(f("Versions as of 2026-12-18.")).toEqual([]);
  expect(f("Supabase backups doc (Updated Nov 12, 2026).")).toEqual([]);
  expect(f("As of 2026-12-18 the issue is open.")).toEqual([]);
  expect(f("Paper dated 23 Jul 2024.")).toEqual([]);
  expect(f("A trial of 24 weeks.", "This is a 24-week trial")).toEqual([]);
  expect(f("Render 1 CPU with 2 GB.", "| 1 CPU | 2GB RAM |")).toEqual([]);
  expect(f("n = 29 subjects.", "Twenty-nine healthy subjects")).toEqual([]);
  // "see 5 to 7" is a reference only when findings 5 to 7 exist (final round, review I): here only finding 1 does.
  expect(f("Shaky for other reasons, see 5 to 7.")).toEqual(["number-not-in-quote"]);
  // still open: a figure or a claimed event date the quote does not hold
  expect(f("Released 23 Jul 2024.")).toEqual(["number-not-in-quote"]);
  expect(f("In 2025 revenue grew.")).toEqual(["number-not-in-quote"]);
  expect(f("Enforcement started on 2 August 2026.")).toEqual(["number-not-in-quote"]);
  expect(f("Avgerinos included 7 RCTs.", "Six studies met our criteria")).toEqual(["number-not-in-quote"]);
});
