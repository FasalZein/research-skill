// web check through main() and checkReport: the verdicts on real reports, the phrase rules,
// output shape, exit codes and the unreadable-file error (spec "check").
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkReport, FILL } from "./fill.ts";
import { CHECK_NUDGE, type OpenItem, renderCheck, ROUTE_NOT_TAKEN } from "../src/web/check.ts";
import { main } from "../src/web/cli.ts";
import { QUOTE_NUDGE } from "../src/web/quotes.ts";
import { fakeDeps, fixtureText, io } from "./helpers.ts";

const REPORTS = join(import.meta.dir, "fixtures", "reports");
/** A report whose quotes all come from local files next to it (fixtures/quotes/pages): every rule is met. */
const CLOSED = join(import.meta.dir, "fixtures", "quotes", "closed.md");

async function check(...args: string[]) {
  const o = io();
  const code = await main(fakeDeps().deps, ["check", ...args], o.io);
  return { code, ...o };
}

function tmpReport(body: string): string {
  const f = join(mkdtempSync(join(tmpdir(), "web-check-")), "report.md");
  writeFileSync(f, body + FILL);
  return f;
}

const BRIEF = "## Brief check\n- [x] item: (1)\n";
const TABLE = BRIEF + "## Gap pass\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n";

// Amendment 2026-12-03: rule a now asks for a "Brief check" section, not a "Gap pass" one. None of the five
// real reports has a Brief check section, so each now carries the rule a item on top of its row and Gaps items.
// Amendment 2026-12-03 (quote check): the real reports were written before rules e to h, so their Key
// Findings items are "finding without a quote" items; the tests of rules a to d look at items a to d only.
const QUOTE_KINDS = new Set(["finding-no-quote", "findings-no-quote", "quote-no-source", "quote-no-copy", "quote-not-found"]);
const ad = (r: ReturnType<typeof checkReport>) => ({ ...r, open: r.open.filter((o) => !QUOTE_KINDS.has(o.kind)) });
const NO_QUOTES = { found: 0, total: 0 };
const NO_BRIEF: OpenItem = { kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" };

describe("real reports (bench 2026-12-02)", () => {
  test("new4: rows whose second route is None are open, plus rule a (no Brief check)", () => {
    const r = ad(checkReport(fixtureText("reports/new4-ipo-primary.md")));
    expect(r.rows).toBe(7);
    expect(r.brief).toBeNull();
    expect(r.open[0]).toEqual(NO_BRIEF);
    expect(r.open.filter((o) => o.kind === "row").map((o) => o.line)).toEqual([74, 75, 76]);
    expect(r.open.filter((o) => o.kind === "gaps-line").map((o) => o.line)).toEqual([80, 82]);
  });
  test("new3: the rows that say 'not opened' and 'not searched' are quoted, plus rule a (no Brief check)", () => {
    const r = ad(checkReport(fixtureText("reports/new3-ipo-primary.md")));
    expect(r.open.map((o) => o.kind)).toEqual(["no-brief-check", "row", "row", "row", "gaps-line"]);
    const rows = r.open.filter((o) => o.kind === "row").map((o) => o.text);
    expect(rows.some((t) => t.includes("Nasdaq notice not opened"))).toBe(true);
    expect(rows.some((t) => t.includes("Separate underwriter release not searched"))).toBe(true);
  });
  test("new2: every row has a second route; the items are rule a and the Gaps line that says the pages were not read end to end (rule c)", () => {
    const r = ad(checkReport(fixtureText("reports/new2-vendor-prompting.md")));
    expect(r.rows).toBe(7);
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["no-brief-check", null], ["gaps-line", 80]]);
    expect(r.open[1]!.text).toContain("were not read end to end");
  });
  test("old: no Gap pass section is no longer an item; rule a (no Brief check) and its Gaps line are", () => {
    const r = ad(checkReport(fixtureText("reports/old-ipo-primary.md")));
    expect(r.rows).toBe(0);
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["no-brief-check", null], ["gaps-line", 92]]);
  });
  test("gate: its rows and Gaps lines are closed; the one item is rule a (no Brief check)", () => {
    const r = ad(checkReport(fixtureText("reports/gate-ipo-primary.md")));
    expect(r).toEqual({ open: [NO_BRIEF], brief: null, rows: 10, quotes: NO_QUOTES });
  });
  test("gate with a Brief check whose lines are all ticked: the 13 ticks that name no finding number (TL;DR, Key Findings) are open under rule d2; the 2 that say gap or a row are not", () => {
    const r = ad(checkReport(fixtureText("reports/gate-brief-ticked.md")));
    expect(r.brief).toEqual({ ticked: 15, total: 15 });
    expect(r.rows).toBe(10);
    expect(r.open.map((o) => o.line)).toEqual([15, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
    expect(r.open.every((o) => o.kind === "brief-unlinked")).toBe(true);
    // Rule e on the same report: each top-level Key Findings item has no quote.
    expect(checkReport(fixtureText("reports/gate-brief-ticked.md")).open.every((o) => o.kind === "finding-no-quote" || o.kind === "brief-unlinked")).toBe(true);
  });
  test("gate with two unticked Brief check lines: open=2, quoting those lines (rule d)", () => {
    const r = ad(checkReport(fixtureText("reports/gate-brief-two-open.md")));
    expect(r.brief).toEqual({ ticked: 13, total: 15 });
    expect(r.open.filter((o) => o.kind === "brief-unlinked").length).toBe(11);
    expect(r.open.filter((o) => o.kind === "brief-unticked")).toEqual([
      { kind: "brief-unticked", line: 25, text: "- [ ] lock-ups" },
      { kind: "brief-unticked", line: 28, text: "- [ ] risk factors that stand out" },
    ]);
  });
});

describe("rules", () => {
  test("rule a: a Brief check heading of any level and case is enough; Gap pass may be missing, empty or prose", () => {
    expect(checkReport("### BRIEF CHECKLIST\n- [x] a: (1)\n").open).toEqual([]);
    expect(checkReport(BRIEF + "## Gap pass\nI looked again.\n## Next\n").open).toEqual([]);
    expect(checkReport(BRIEF + "### GAP PASS\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n").open).toEqual([]);
    expect(checkReport("## Gap pass\nnone\n").open).toEqual([NO_BRIEF]);
  });
  test("rule d: each unticked task-list line under Brief check is an item; the header counts ticked/total", () => {
    const r = checkReport("## Brief check\n- [ ] offer price\n* [x] ticker: KF 1\n+ [X] proceeds: (1)\n1. [ ] lock-ups\n2) [ ]\n- plain bullet\n- [] not a task\n");
    expect(r.brief).toEqual({ ticked: 2, total: 5 });
    expect(r.open.map((o) => o.line)).toEqual([2, 5, 6]);
    expect(renderCheck("r.md", r).split("\n")[0]).toBe("# web check file=r.md open=3 brief=2/5 quotes=0/0 rows=0");
  });
  test("rule d: a Brief check section with no task-list line is one item", () => {
    const r = checkReport("## Brief check\n- offer price\n## Findings\n- [ ] elsewhere\n");
    expect(r.brief).toEqual({ ticked: 0, total: 0 });
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["brief-empty", 1]]);
  });
  test("rule d: task-list lines under other headings are not looked at; no Brief check gives brief=none", () => {
    const r = checkReport("## Findings\n- [ ] x\n");
    expect(r.brief).toBeNull();
    expect(r.open).toEqual([NO_BRIEF]);
    expect(renderCheck("r.md", r).split("\n")[0]).toBe("# web check file=r.md open=1 brief=none quotes=0/0 rows=0");
  });
  test("rule b: empty, dash, none, n/a and route-not-taken phrases in the second route are open; other cells are not", () => {
    const cells = ["", "-", "—", "None", "N/A", "**none**", "not opened", "Not Searched", "did not open", "didn't read", "not yet checked", "not taken", "not attempted", "not tried"];
    for (const c of cells) expect([c, checkReport(TABLE + "| x | y | " + c + " | z |\n").open.length]).toEqual([c, 1]);
    // Review 2026-12-02 finding 8: "couldn't fetch" names a route that was tried and failed, so it is not open.
    const fine = ["couldn't fetch", "CNBC 2026-11-18", "page not readable, so the archive copy", "read the saved copy", "none found after a second search", "not found in the filing index"];
    for (const c of fine) expect([c, checkReport(TABLE + "| x | y | " + c + " | z |\n").open.length]).toEqual([c, 0]);
  });
  test("rule b reads the First route and Second route cells, not the outcome (research-skill v1)", () => {
    expect(checkReport(TABLE + "| x | S-1/A not opened | CNBC | not read |\n").open).toEqual([]);
    expect(checkReport(TABLE + "| x | not tried | CNBC | not read |\n").open.map((o) => o.kind)).toEqual(["row"]);
    expect(checkReport(TABLE + "| x | S-1/A | CNBC | not read |\n").open).toEqual([]);
    // Review 2026-12-18 (Astra): r02 passed with "not run" in both route cells.
    expect(checkReport(TABLE + "| issues, docs | not run | not run | unknown |\n").open.map((o) => o.kind)).toEqual(["row"]);
  });
  test("rule d2: a ticked line names a finding number or gap (research-skill v1)", () => {
    const kf = "## Key Findings\n1. a own: x\n2. b own: y\n";
    expect(checkReport(kf + "## Brief check\n- [x] price: gap\n- [x] plan: (2)\n- [x] tier: Key Findings 1\n## Gap pass\n| Open item | First route | Second route | Outcome |\n| Price | vendor page | archive | not published |\n").open).toEqual([]);
    expect(checkReport(kf + "## Brief check\n- [x] price: TL;DR\n").open.map((o) => o.kind)).toEqual(["brief-unlinked"]);
    expect(checkReport(kf + "## Brief check\n- [x] price: (7)\n").open.map((o) => o.text)).toEqual(["- [x] price: (7) ← no finding numbered 7"]);
  });
  test("rule c: a Gaps line that says not read/opened/fetched/extracted/checked/searched is open; a line about the page is not", () => {
    const r = checkReport(BRIEF + "## Gaps / Uncertainty\n- The 8-K was not read.\n- The PDF was not readable.\n- The notice was not fetched.\n- Dates are undated.\n");
    expect(r.open.map((o) => o.line)).toEqual([4, 6]); // lines 1-2 are the Brief check
  });
  test("the phrase rule does not match words that describe the page", () => {
    for (const s of ["not readable", "not openable", "not searchable", "not checkable", "not tryable"]) expect([s, ROUTE_NOT_TAKEN.test(s)]).toEqual([s, false]);
  });
  test("a quoted row is cut at 300 characters", () => {
    const r = checkReport(TABLE + "| " + "x".repeat(400) + " | y | none | z |\n");
    expect(r.open[0]!.text.length).toBe(300);
  });
});

describe("CLI", () => {
  test("header per report, one line per item, the nudge once at the end, exit 1", async () => {
    const r = await check(join(REPORTS, "new3-ipo-primary.md"), CLOSED);
    expect(r.code).toBe(1);
    const all = r.all().split("\n");
    // open= is the 5 items of rules a to d plus one rule e item per top-level Key Findings item of new3.
    const e = checkReport(fixtureText("reports/new3-ipo-primary.md")).open.filter((o) => o.kind === "finding-no-quote").length;
    expect(e).toBeGreaterThan(0);
    expect(all[0]).toBe("# web check file=" + join(REPORTS, "new3-ipo-primary.md") + " open=" + (5 + e) + " brief=none quotes=0/0 rows=6");
    expect(all[1]).toBe("- " + NO_BRIEF.text);
    expect(all).toContainEqual(expect.stringMatching(/^- line 74: \| Exact lock-up/));
    expect(all).toContain("# web check file=" + CLOSED + " open=0 brief=2/2 quotes=3/3 rows=0");
    // Both kinds of item are listed, so both closing blocks print, once each, the quote block last.
    expect(all.slice(-2)).toEqual([CHECK_NUDGE, QUOTE_NUDGE]);
    expect(all.filter((l) => l === CHECK_NUDGE).length).toBe(1);
  });
  test("open=0 everywhere: exit 0 and no nudge", async () => {
    const r = await check(CLOSED);
    expect(r.code).toBe(0);
    expect(r.out).toEqual(["# web check file=" + CLOSED + " open=0 brief=2/2 quotes=3/3 rows=0"]);
  });
  test("an unreadable file names the file and the system's reason, exit 1, the other reports still print", async () => {
    const missing = join(tmpdir(), "web-check-no-such-file.md");
    const r = await check(missing, CLOSED);
    expect(r.code).toBe(1);
    expect(r.out[0]!.startsWith("# web check file=" + missing + ' error="')).toBe(true);
    expect(r.out[0]).toMatch(/ENOENT|no such file/i);
    expect(r.out[1]).toContain("open=0 brief=2/2 quotes=3/3 rows=0");
  });
  test("usage: no file or an unknown option exits 2", async () => {
    expect((await check()).code).toBe(2);
    const u = await check("--grep", "x", "a.md");
    expect(u.code).toBe(2);
    expect(u.err[0]).toContain("Accepted: --json");
  });
  test("--json: one document with the same facts", async () => {
    const f = tmpReport(TABLE + "| a | b | none | c |\n| d | e | CNBC | f |\n");
    const r = await check(f, "--json");
    expect(r.code).toBe(1);
    const j = JSON.parse(r.out[0]!);
    expect(j.reports).toEqual([{ file: f, open: 1, brief: { ticked: 1, total: 1 }, rows: 2, quotes: NO_QUOTES, items: [{ kind: "row", line: 6, text: "| a | b | none | c |" }], error: null }]);
    expect(j.message).toBe(CHECK_NUDGE);
  });
});

// Repairs after the independent review of 2026-12-02 (findings numbered as in the repair brief).
describe("review repairs", () => {
  const H = "| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n";
  const kinds = (r: ReturnType<typeof checkReport>) => r.open.map((o) => [o.kind, o.line]);
  test("2: two complete tables under one Gap pass heading: open=0, rows counts data rows only", () => {
    const r = checkReport(BRIEF + "## Gap pass\n### Round 1\n" + H + "| a | search | fetched S-1/A | found |\n\n### Round 2\n" + H + "| b | fetch 403 | browser read, blocked | gap |\n");
    expect(r).toEqual({ open: [], brief: { ticked: 1, total: 1 }, rows: 2, quotes: NO_QUOTES });
  });
  test("2: a second table with an empty second-route row lists exactly that row", () => {
    const r = checkReport(BRIEF + "## Gap pass\n" + H + "| a | s | CNBC | x |\n\nRound 2:\n" + H + "| b | fetch |  | gap |\n");
    expect(kinds(r)).toEqual([["row", 11]]);
    expect(r.rows).toBe(2);
  });
  test("2: a second table with another column order is read by its own header", () => {
    const r = checkReport(BRIEF + "## Gap pass\n| Open item | Second route | First route |\n|---|---|---|\n| a | browser | fetch |\n\n| Open item | First route | Second route |\n|---|---|---|\n| b | fetch | |\n");
    expect(kinds(r)).toEqual([["row", 10]]);
  });
  test("3: '*none*.', '**n/a**' and '_None_.' count as empty", () => {
    for (const c of ["*none*.", "**n/a**", "_None_.", "**N/A**."]) expect([c, checkReport(TABLE + "| x | y | " + c + " | z |\n").open.length]).toEqual([c, 1]);
  });
  test("4: a table with no separator row is read; its first row is the header", () => {
    const r = checkReport(BRIEF + "## Gap pass\n| Open item | First route | Second route | Outcome |\n| a | b |  | c |\n| d | e | CNBC | f |\n");
    expect(kinds(r)).toEqual([["row", 5]]);
    expect(r.rows).toBe(2);
  });
  test("5: headings with a number or emphasis are recognised", () => {
    expect(checkReport("## **Brief check**\n- [x] a: (1)\n").brief).toEqual({ ticked: 1, total: 1 });
    expect(checkReport("## 7. Brief check\n- [ ] a\n").open.map((o) => o.kind)).toEqual(["brief-unticked"]);
    expect(kinds(checkReport(BRIEF + "## 5. Gap pass\n" + H + "| a | b | none | c |\n"))).toEqual([["row", 6]]);
    expect(kinds(checkReport(BRIEF + "### 3) Gaps / Uncertainty\n- the 8-K was not read\n"))).toEqual([["gaps-line", 4]]);
  });
  test("6: lines inside a fenced code block are read by no rule", () => {
    const r = checkReport("## Brief check\n```\n- [ ] example\n```\n- [x] a: (1)\n## Gap pass\n~~~\n| a | b |  | c |\n~~~\n## Gaps\n````\n- the 8-K was not read\n```\nstill fenced: not read\n````\n");
    expect(r).toEqual({ open: [], brief: { ticked: 1, total: 1 }, rows: 0, quotes: NO_QUOTES });
    // A fenced task cannot stand in for a real one: the section still lists nothing.
    expect(checkReport("## Brief check\n```\n- [x] example: gap\n```\n").open.map((o) => o.kind)).toEqual(["brief-empty"]);
  });
  test("7: a row whose first cell says none is not a row", () => {
    for (const first of ["None", "none", "**None**", "_none_."]) {
      expect([first, checkReport(TABLE + "| " + first + " | — | — | — |\n")]).toEqual([first, { open: [], brief: { ticked: 1, total: 1 }, rows: 0, quotes: NO_QUOTES }]);
    }
  });
  test("8: inability is not omission: can/could forms are not items in rule b or c; did/was/has forms and bare 'not read' are", () => {
    const failed = ["The S-1/A could not be read on either route (403, then a browser block).", "couldn't fetch it", "cannot open the PDF", "unable to open the notice", "it can't be read", "could not open"];
    for (const s of failed) {
      expect([s, checkReport(BRIEF + "## Gaps\n- " + s + "\n").open.length]).toEqual([s, 0]);
      expect([s, checkReport(TABLE + "| x | y | " + s + " | z |\n").open.length]).toEqual([s, 0]);
    }
    for (const s of ["did not open", "wasn't fetched", "have not read it", "were not read", "not opened", "hasn't been checked"]) {
      expect([s, checkReport(BRIEF + "## Gaps\n- " + s + "\n").open.length]).toEqual([s, 1]);
    }
  });
  test("9: a heading with a long run of spaces is parsed in linear time", () => {
    const t0 = performance.now();
    const r = checkReport("## Brief" + " ".repeat(8000) + "x\n## Brief check" + " ".repeat(8000) + "\n- [x] a: (1)\n");
    expect(performance.now() - t0).toBeLessThan(500); // the old pattern took 62 s for 8,000 spaces
    expect(r.brief).toEqual({ ticked: 1, total: 1 });
  });
});
