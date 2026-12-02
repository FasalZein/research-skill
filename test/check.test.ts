// web check through main() and checkReport: the verdicts on real reports, the phrase rules,
// output shape, exit codes and the unreadable-file error (spec "check").
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHECK_NUDGE, checkReport, ROUTE_NOT_TAKEN } from "../src/web/check.ts";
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

const TABLE = "## Gap pass\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n";

describe("real reports (bench 2026-12-02)", () => {
  test("new4: rows whose second route is None are open", () => {
    const r = checkReport(fixtureText("reports/new4-ipo-primary.md"));
    expect(r.rows).toBe(7);
    expect(r.open.filter((o) => o.kind === "row").map((o) => o.line)).toEqual([74, 75, 76]);
  });
  test("new3: the rows that say 'not opened' and 'not searched' are quoted", () => {
    const r = checkReport(fixtureText("reports/new3-ipo-primary.md"));
    const rows = r.open.filter((o) => o.kind === "row").map((o) => o.text);
    expect(rows.some((t) => t.includes("Nasdaq notice not opened"))).toBe(true);
    expect(rows.some((t) => t.includes("Separate underwriter release not searched"))).toBe(true);
  });
  test("new2: every row has a second route; the one item is the Gaps line that says the pages were not read end to end (rule c)", () => {
    const r = checkReport(fixtureText("reports/new2-vendor-prompting.md"));
    expect(r.rows).toBe(7);
    expect(r.open.map((o) => [o.kind, o.line])).toEqual([["gaps-line", 80]]);
    expect(r.open[0]!.text).toContain("were not read end to end");
  });
  test("old: no gap pass section is one item by rule a", () => {
    const r = checkReport(fixtureText("reports/old-ipo-primary.md"));
    expect(r.rows).toBe(0);
    expect(r.open.filter((o) => o.kind === "no-gap-pass").length).toBe(1);
  });
  test("gate: written after the agent closed its items, open=0", () => {
    const r = checkReport(fixtureText("reports/gate-ipo-primary.md"));
    expect(r).toEqual({ open: [], rows: 10 });
  });
});

describe("rules", () => {
  test("rule a: the heading may be any level and any case; an empty table or 'none' is not an item", () => {
    expect(checkReport("### GAP PASS\n| Open item | First route | Second route | Outcome |\n|---|---|---|---|\n").open).toEqual([]);
    expect(checkReport("## Gap pass\nNone.\n").open).toEqual([]);
    expect(checkReport("## Gap pass\nI looked again.\n## Next\n").open.map((o) => o.kind)).toEqual(["gap-pass-empty"]);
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
    const r = checkReport("## Gap pass\nnone\n## Gaps / Uncertainty\n- The 8-K was not read.\n- The PDF was not readable.\n- The notice was not fetched.\n- Dates are undated.\n");
    expect(r.open.map((o) => o.line)).toEqual([4, 6]);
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
    const r = await check(join(REPORTS, "new3-ipo-primary.md"), join(REPORTS, "gate-ipo-primary.md"));
    expect(r.code).toBe(1);
    const all = r.all().split("\n");
    expect(all[0]).toBe("# web check file=" + join(REPORTS, "new3-ipo-primary.md") + " open=4 rows=6");
    expect(all[1]).toMatch(/^- line 74: \| Exact lock-up/);
    expect(all).toContain("# web check file=" + join(REPORTS, "gate-ipo-primary.md") + " open=0 rows=10");
    expect(all[all.length - 1]).toBe(CHECK_NUDGE);
    expect(all.filter((l) => l === CHECK_NUDGE).length).toBe(1);
  });
  test("open=0 everywhere: exit 0 and no nudge", async () => {
    const r = await check(join(REPORTS, "gate-ipo-primary.md"));
    expect(r.code).toBe(0);
    expect(r.out).toEqual(["# web check file=" + join(REPORTS, "gate-ipo-primary.md") + " open=0 rows=10"]);
  });
  test("an unreadable file names the file and the system's reason, exit 1, the other reports still print", async () => {
    const missing = join(tmpdir(), "web-check-no-such-file.md");
    const r = await check(missing, join(REPORTS, "gate-ipo-primary.md"));
    expect(r.code).toBe(1);
    expect(r.out[0]!.startsWith("# web check file=" + missing + ' error="')).toBe(true);
    expect(r.out[0]).toMatch(/ENOENT|no such file/i);
    expect(r.out[1]).toContain("open=0 rows=10");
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
    expect(j.reports).toEqual([{ file: f, open: 1, rows: 2, items: [{ kind: "row", line: 4, text: "| a | b | none | c |" }], error: null }]);
    expect(j.message).toBe(CHECK_NUDGE);
  });
});
