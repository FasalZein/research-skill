// web check through main() and checkReport: the verdicts on real reports, the phrase rules,
// output shape, exit codes and the unreadable-file error (spec "check").
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHECK_NUDGE, checkReport, type OpenItem, renderCheck, ROUTE_NOT_TAKEN } from "../src/web/check.ts";
import { main } from "../src/web/cli.ts";
import { fakeDeps, fixtureText, io } from "./helpers.ts";

const REPORTS = join(import.meta.dir, "fixtures", "reports");

async function check(...args: string[]) {
  const o = io();
  const code = await main(fakeDeps().deps, ["check", ...args], o.io);
  return { code, ...o };
}

function tmpReport(body: string): string {
  const f = join(mkdtempSync(join(tmpdir(), "web-check-")), "report.md");
  writeFileSync(f, body);
  return f;
}

const BRIEF = "## Brief check\n- [x] item\n";
const TABLE = BRIEF + "## Gap pass\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n";

// Amendment 2026-12-03: rule a now asks for a "Brief check" section, not a "Gap pass" one. None of the five
// real reports has a Brief check section, so each now carries the rule a item on top of its row and Gaps items.
const NO_BRIEF: OpenItem = { kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" };

describe("real reports (bench 2026-12-02)", () => {
  test("new4: rows whose second route is None are open, plus rule a (no Brief check)", () => {
    const r = checkReport(fixtureText("reports/new4-ipo-primary.md"));
    expect(r.rows).toBe(7);
    expect(r.brief).toBeNull();
    expect(r.open[0]).toEqual(NO_BRIEF);
    expect(r.open.filter((o) => o.kind === "row").map((o) => o.line)).toEqual([74, 75, 76]);
    expect(r.open.filter((o) => o.kind === "gaps-line").map((o) => o.line)).toEqual([80, 82]);
  });
  test("new3: the rows that say 'not opened' and 'not searched' are quoted, plus rule a (no Brief check)", () => {
    const r = checkReport(fixtureText("reports/new3-ipo-primary.md"));
    expect(r.open.map((o) => o.kind)).toEqual(["no-brief-check", "row", "row", "row", "gaps-line"]);
    const rows = r.open.filter((o) => o.kind === "row").map((o) => o.text);
    expect(rows.some((t) => t.includes("Nasdaq notice not opened"))).toBe(true);
    expect(rows.some((t) => t.includes("Separate underwriter release not searched"))).toBe(true);
  });
  test("new2: every row has a second route; the items are rule a and the Gaps line that says the pages were not read end to end (rule c)", () => {
    const r = checkReport(fixtureText("reports/new2-vendor-prompting.md"));
    expect(r.rows).toBe(7);
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["no-brief-check", null], ["gaps-line", 80]]);
    expect(r.open[1]!.text).toContain("were not read end to end");
  });
  test("old: no Gap pass section is no longer an item; rule a (no Brief check) and its Gaps line are", () => {
    const r = checkReport(fixtureText("reports/old-ipo-primary.md"));
    expect(r.rows).toBe(0);
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["no-brief-check", null], ["gaps-line", 92]]);
  });
  test("gate: its rows and Gaps lines are closed; the one item is rule a (no Brief check)", () => {
    const r = checkReport(fixtureText("reports/gate-ipo-primary.md"));
    expect(r).toEqual({ open: [NO_BRIEF], brief: null, rows: 10 });
  });
  test("gate with a Brief check whose lines are all ticked: open=0", () => {
    const r = checkReport(fixtureText("reports/gate-brief-ticked.md"));
    expect(r).toEqual({ open: [], brief: { ticked: 15, total: 15 }, rows: 10 });
  });
  test("gate with two unticked Brief check lines: open=2, quoting those lines (rule d)", () => {
    const r = checkReport(fixtureText("reports/gate-brief-two-open.md"));
    expect(r.brief).toEqual({ ticked: 13, total: 15 });
    expect(r.open).toEqual([
      { kind: "brief-unticked", line: 25, text: "- [ ] lock-ups" },
      { kind: "brief-unticked", line: 28, text: "- [ ] risk factors that stand out" },
    ]);
  });
});

describe("rules", () => {
  test("rule a: a Brief check heading of any level and case is enough; Gap pass may be missing, empty or prose", () => {
    expect(checkReport("### BRIEF CHECKLIST\n- [x] a\n").open).toEqual([]);
    expect(checkReport(BRIEF + "## Gap pass\nI looked again.\n## Next\n").open).toEqual([]);
    expect(checkReport(BRIEF + "### GAP PASS\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n").open).toEqual([]);
    expect(checkReport("## Gap pass\nnone\n").open).toEqual([NO_BRIEF]);
  });
  test("rule d: each unticked task-list line under Brief check is an item; the header counts ticked/total", () => {
    const r = checkReport("## Brief check\n- [ ] offer price\n* [x] ticker: KF 2\n+ [X] proceeds: gap\n1. [ ] lock-ups\n2) [ ]\n- plain bullet\n- [] not a task\n");
    expect(r.brief).toEqual({ ticked: 2, total: 5 });
    expect(r.open.map((o) => o.line)).toEqual([2, 5, 6]);
    expect(renderCheck("r.md", r).split("\n")[0]).toBe("# web check file=r.md open=3 brief=2/5 rows=0");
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
    expect(renderCheck("r.md", r).split("\n")[0]).toBe("# web check file=r.md open=1 brief=none rows=0");
  });
  test("rule b: empty, dash, none, n/a and route-not-taken phrases in the second route are open; other cells are not", () => {
    const cells = ["", "-", "—", "None", "N/A", "**none**", "not opened", "Not Searched", "did not open", "didn't read", "couldn't fetch", "not yet checked", "not taken", "not attempted", "not tried"];
    for (const c of cells) expect([c, checkReport(TABLE + "| x | y | " + c + " | z |\n").open.length]).toEqual([c, 1]);
    const fine = ["CNBC 2026-11-18", "page not readable, so the archive copy", "read the saved copy", "none found after a second search", "not found in the filing index"];
    for (const c of fine) expect([c, checkReport(TABLE + "| x | y | " + c + " | z |\n").open.length]).toEqual([c, 0]);
  });
  test("rule b looks at the Second route column only", () => {
    expect(checkReport(TABLE + "| x | S-1/A not opened | CNBC | not read |\n").open).toEqual([]);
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
    const r = await check(join(REPORTS, "new3-ipo-primary.md"), join(REPORTS, "gate-brief-ticked.md"));
    expect(r.code).toBe(1);
    const all = r.all().split("\n");
    expect(all[0]).toBe("# web check file=" + join(REPORTS, "new3-ipo-primary.md") + " open=5 brief=none rows=6");
    expect(all[1]).toBe("- " + NO_BRIEF.text);
    expect(all[2]).toMatch(/^- line 74: \| Exact lock-up/);
    expect(all).toContain("# web check file=" + join(REPORTS, "gate-brief-ticked.md") + " open=0 brief=15/15 rows=10");
    expect(all[all.length - 1]).toBe(CHECK_NUDGE);
    expect(all.filter((l) => l === CHECK_NUDGE).length).toBe(1);
  });
  test("open=0 everywhere: exit 0 and no nudge", async () => {
    const r = await check(join(REPORTS, "gate-brief-ticked.md"));
    expect(r.code).toBe(0);
    expect(r.out).toEqual(["# web check file=" + join(REPORTS, "gate-brief-ticked.md") + " open=0 brief=15/15 rows=10"]);
  });
  test("an unreadable file names the file and the system's reason, exit 1, the other reports still print", async () => {
    const missing = join(tmpdir(), "web-check-no-such-file.md");
    const r = await check(missing, join(REPORTS, "gate-brief-ticked.md"));
    expect(r.code).toBe(1);
    expect(r.out[0]!.startsWith("# web check file=" + missing + ' error="')).toBe(true);
    expect(r.out[0]).toMatch(/ENOENT|no such file/i);
    expect(r.out[1]).toContain("open=0 brief=15/15 rows=10");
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
    expect(j.reports).toEqual([{ file: f, open: 1, brief: { ticked: 1, total: 1 }, rows: 2, items: [{ kind: "row", line: 6, text: "| a | b | none | c |" }], error: null }]);
    expect(j.message).toBe(CHECK_NUDGE);
  });
});
