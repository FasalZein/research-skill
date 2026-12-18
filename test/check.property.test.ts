// Property tests over checkReport (spec "check", rule b and the section scope):
// second-route cells that are non-empty and outside the phrase list give no row items;
// one added row with an empty or not-taken second route adds exactly one item;
// text outside the Brief check, Gap pass and Gaps sections never changes the result (task-list lines included);
// ticking one Brief check line lowers open by exactly one; brief= shows ticked/total as counted from the section.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderCheck } from "../src/web/check.ts";
import { checkReport, FILL } from "./fill.ts";
import { main } from "../src/web/cli.ts";
import { fakeDeps, io } from "./helpers.ts";

// Words outside the phrase list; "not" next to "found", "readable", "read" or "opened" can form a phrase,
// so "not" appears only as "not found" and "not readable", which must stay clean.
const WORDS = ["CNBC", "filing", "index", "grep", "second", "search", "archive", "release", "2026-11-18", "not found", "not readable", "copy", "saved", "read", "opened"];
const OPEN_CELLS = ["", "-", "none", "N/A", "not opened", "Not searched", "didn't read", "did not fetch", "not checked"];
// Noise may hold every trigger: phrases, a table with an empty second route, a "none".
const NOISE_LINES = ["- [ ] a task elsewhere", "1. [x] done elsewhere: gap", "- the 8-K was not read", "| a | b | none | c |", "|---|---|---|---|", "none", "plain prose", "- not opened", "| x | y |  | z |"];
// "Key Findings" is read by rules e to h, so its noise lines carry own: (review 2026-12-03: keep the title
// in the generator, so rules a to d and e to h are generated together).
const NOISE_TITLES = ["Evidence Trail", "Background", "Table", "Recommendations", "Key Findings"];

const BRIEF = "## Brief check\n- [x] item: (1)";
const HEAD = "| Open item | First route | Second route | Outcome |\n|---|---|---|---|";
const cellGen = gs.arrays(gs.sampledFrom(WORDS), { minSize: 1, maxSize: 4 }).map((ws) => ws.join(" "));

function fail(msg: string): never {
  throw new Error(msg);
}

function noiseGen() {
  return gs.arrays(
    gs.tuples(gs.sampledFrom(NOISE_TITLES), gs.arrays(gs.sampledFrom(NOISE_LINES), { maxSize: 5 })),
    { maxSize: 3 },
  ).map((secs) => secs.map(([t, ls]) => ["## " + t, ...ls.map((l) => (t === "Key Findings" ? l + " own: noise" : l))].join("\n")).join("\n"));
}

test("check: non-empty second routes outside the phrase list give no row items; one open row adds exactly one", () =>
  hegel.test((tc) => {
    const rows = tc.draw(gs.arrays(gs.tuples(cellGen, cellGen, cellGen), { maxSize: 8 }), "rows");
    const body = rows.map(([a, b, c]) => "| item " + a + " | " + b + " | " + c + " | outcome |");
    const base = checkReport([BRIEF, "## Gap pass", HEAD, ...body].join("\n"));
    if (base.rows !== rows.length) fail("rows=" + base.rows + ", expected " + rows.length);
    if (base.open.length !== 0) fail("clean cells gave items: " + JSON.stringify(base.open));
    const at = tc.draw(gs.integers({ minValue: 0, maxValue: body.length }), "at");
    const cell = tc.draw(gs.sampledFrom(OPEN_CELLS), "openCell");
    const withOpen = [...body.slice(0, at), "| added | grep | " + cell + " | gap |", ...body.slice(at)];
    const after = checkReport([BRIEF, "## Gap pass", HEAD, ...withOpen].join("\n"));
    if (after.rows !== rows.length + 1) fail("rows after adding one: " + after.rows);
    if (after.open.length !== 1 || after.open[0]!.line !== at + 6) fail("expected one item at line " + (at + 6) + ", got " + JSON.stringify(after.open));
  }));

test("check: text outside the Brief check, Gap pass and Gaps sections, task-list lines included, never changes the result", () =>
  hegel.test((tc) => {
    const rows = tc.draw(gs.arrays(gs.tuples(cellGen, gs.sampledFrom([...OPEN_CELLS, "CNBC copy", "saved archive"])), { maxSize: 5 }), "rows");
    const gaps = tc.draw(gs.arrays(gs.sampledFrom(["- the 8-K was not read.", "- undated pages", "- the notice was not fetched", "- not readable PDF"]), { maxSize: 4 }), "gaps");
    const hasPass = tc.draw(gs.booleans(), "hasPass");
    const ticks = tc.draw(gs.arrays(gs.booleans(), { maxSize: 5 }), "ticks");
    const hasBrief = tc.draw(gs.booleans(), "hasBrief");
    const core = [
      ...(hasBrief ? ["## Brief check", ...ticks.map((t, i) => "- [" + (t ? "x" : " ") + "] field " + i + ": (1)")] : []),
      ...(hasPass ? ["## Gap pass", HEAD, ...rows.map(([c, s]) => "| " + c + " | grep | " + s + " | x |")] : []),
      "## Gaps / Uncertainty",
      ...gaps,
    ].join("\n");
    const pre = tc.draw(noiseGen(), "before");
    const post = tc.draw(noiseGen(), "after");
    const strip = (r: ReturnType<typeof checkReport>) => JSON.stringify({ rows: r.rows, open: r.open.map((o) => [o.kind, o.text]) });
    const alone = strip(checkReport(core));
    const noisy = strip(checkReport([pre, core, post].filter((s) => s !== "").join("\n")));
    if (alone !== noisy) fail("noise changed the result:\n" + alone + "\n" + noisy);
  }));

const MARKERS = ["-", "*", "+", "1.", "2)"];
function briefGen() {
  return gs.arrays(gs.tuples(gs.sampledFrom(MARKERS), gs.sampledFrom([" ", "x", "X"]), gs.sampledFrom(WORDS)), { minSize: 1, maxSize: 10 });
}
function briefText(lines: Array<[string, string, string]>, rest: string): string {
  return ["# Report", "## Brief check", ...lines.map(([m, t, w]) => m + " [" + t + "] " + w + ": (1)"), rest].join("\n");
}

test("check: ticking one Brief check line lowers open by exactly one", () =>
  hegel.test((tc) => {
    const lines = tc.draw(briefGen(), "lines");
    const unticked = lines.flatMap((l, i) => (l[1] === " " ? [i] : []));
    if (unticked.length === 0) return;
    const k = unticked[tc.draw(gs.integers({ minValue: 0, maxValue: unticked.length - 1 }), "which")]!;
    const rest = tc.draw(gs.sampledFrom(["", "## Gap pass\n" + HEAD + "\n| a | b | none | c |", "## Gaps\n- the 8-K was not read"]), "rest");
    const before = checkReport(briefText(lines, rest));
    const ticked = lines.map((l, i) => (i === k ? ([l[0], tc.draw(gs.sampledFrom(["x", "X"]), "tick"), l[2]] as [string, string, string]) : l));
    const after = checkReport(briefText(ticked, rest));
    if (after.open.length !== before.open.length - 1) fail("open " + before.open.length + " -> " + after.open.length);
    if (after.open.some((o) => o.line === k + 3)) fail("the ticked line is still an item");
  }));

test("check: brief= shows ticked and total as counted from the section", () =>
  hegel.test((tc) => {
    const lines = tc.draw(briefGen(), "lines");
    const plain = tc.draw(gs.arrays(gs.sampledFrom(["- plain bullet", "text", "- [] not a task", "-[ ] no space"]), { maxSize: 3 }), "plain");
    const report = briefText(lines, plain.join("\n"));
    const r = checkReport(report);
    const ticked = lines.filter((l) => l[1] !== " ").length;
    if (r.brief === null || r.brief.ticked !== ticked || r.brief.total !== lines.length) fail("brief " + JSON.stringify(r.brief) + ", expected " + ticked + "/" + lines.length);
    const header = renderCheck("r.md", r).split("\n")[0]!;
    if (!header.includes(" brief=" + ticked + "/" + lines.length + " ")) fail("header " + header);
    if (r.open.length !== lines.length - ticked) fail("open " + r.open.length + ", expected " + (lines.length - ticked));
  }));

// Properties from the review of 2026-12-02. The generator draws the input classes it named: heading
// levels, numbered or bold titles, CRLF, tabs and nested task lines, escaped pipes, tables with and
// without a separator, several tables, a "None" row, and cells from the spec's phrase list (taken and
// inability forms) as well as clean words.
const PHRASE_CELLS = ["not opened", "didn't read", "wasn't fetched", "could not be read", "couldn't fetch", "unable to open", "cannot open", "*none*.", "**n/a**"];
const CELL = gs.oneOf(cellGen, gs.sampledFrom([...OPEN_CELLS, ...PHRASE_CELLS, "a \\| b"]));
const GAPS_LINES = ["- the 8-K was not read.", "- undated pages", "- the S-1/A could not be read on either route", "- did not open the notice", "- not readable PDF"];

// Findings in every form rules e to h read: a bare item (e), own:, a quote with and without a source (g, f),
// a too-short quote, and a quoted table row; no saved page exists for these sources in the tests.
const FINDING_LINES = ["- a bare claim", "- a claim own: 2 times 3", '- a quoted claim [s](https://example.com/f) quote: "more than 11,900 customers"', '- a claim quote: "with no source given"', '- a claim [s](https://example.com/f) quote: "yes"', '| row | [s](https://example.com/f) quote: "Revenue | $21.9 billion" |', "plain paragraph of findings"];

interface Doc {
  findings: string[];
  brief: Array<[string, boolean]>;
  briefTitle: string;
  levels: [number, number, number];
  tables: Array<{ sep: boolean; rows: Array<[string, string, string]> }>;
  gaps: string[];
}
const docGen = gs.tuples(
  gs.arrays(gs.tuples(gs.sampledFrom(["- ", "* ", "+ ", "1. ", "2) ", "  - ", "-\t"]), gs.booleans()), { maxSize: 5 }),
  gs.sampledFrom(["Brief check", "**Brief check**", "7. Brief check", "BRIEF CHECKLIST"]),
  gs.tuples(gs.integers({ minValue: 2, maxValue: 4 }), gs.integers({ minValue: 2, maxValue: 4 }), gs.integers({ minValue: 2, maxValue: 4 })),
  gs.arrays(gs.tuples(gs.booleans(), gs.arrays(gs.tuples(gs.sampledFrom(["item", "None", "price"]), CELL, CELL), { minSize: 1, maxSize: 4 })), { maxSize: 3 }),
  gs.arrays(gs.sampledFrom(GAPS_LINES), { maxSize: 3 }),
  gs.arrays(gs.sampledFrom(FINDING_LINES), { maxSize: 4 }),
).map(([brief, briefTitle, levels, tables, gaps, findings]): Doc => ({ brief, briefTitle, levels, tables: tables.map(([sep, rows]) => ({ sep, rows })), gaps, findings }));

/** The report as lines; tables are separated by a non-table line, so they stay separate tables. */
function render(d: Doc, between = ""): string[] {
  const h = (n: number) => "#".repeat(n) + " ";
  const out = [h(d.levels[0]) + d.briefTitle, ...d.brief.map(([m, t], i) => m + "[" + (t ? "x" : " ") + "] field " + i + ": (1)")];
  out.push(h(d.levels[1]) + "Key Findings", ...d.findings);
  out.push(h(d.levels[1]) + "Gap pass");
  d.tables.forEach((tb, k) => {
    if (k > 0) out.push(between);
    out.push("| Open item | First route | Second route | Outcome |");
    if (tb.sep) out.push("|---|---|---|---|");
    for (const [a, b, c] of tb.rows) out.push("| " + a + " | " + b + " | " + c + " | x |");
  });
  out.push(h(d.levels[2]) + "Gaps / Uncertainty", ...d.gaps);
  return out;
}
const facts = (r: ReturnType<typeof checkReport>) => JSON.stringify({ rows: r.rows, brief: r.brief, open: r.open.map((o) => [o.kind, o.text]) });

test("check: CRLF and LF line endings give the same result", () =>
  hegel.test((tc) => {
    const lines = render(tc.draw(docGen, "doc"));
    // Sometimes a fenced block before the Gaps heading: a closing fence followed by "\r" must still close.
    if (tc.draw(gs.booleans(), "fenced")) lines.splice(lines.findIndex((l) => l.includes("Gaps / Uncertainty")), 0, "```", "## Gaps", "- the 8-K was not read", "```");
    const lf = lines.join("\n");
    const a = checkReport(lf);
    const b = checkReport(lf.replaceAll("\n", "\r\n"));
    if (JSON.stringify(a) !== JSON.stringify(b)) fail("CRLF changed the result:\n" + JSON.stringify(a) + "\n" + JSON.stringify(b));
  }));

test("check: splitting one gap pass table into two tables changes nothing", () =>
  hegel.test((tc) => {
    const d = tc.draw(docGen, "doc");
    const rows = d.tables.flatMap((t) => t.rows);
    if (rows.length < 2) return;
    const at = tc.draw(gs.integers({ minValue: 1, maxValue: rows.length - 1 }), "at");
    const sep = tc.draw(gs.booleans(), "sep");
    const between = tc.draw(gs.sampledFrom(["", "Round 2:", "#".repeat(d.levels[1] + 1) + " Round 2"]), "between");
    const one = checkReport(render({ ...d, tables: [{ sep, rows }] }, between).join("\n"));
    const two = checkReport(render({ ...d, tables: [{ sep, rows: rows.slice(0, at) }, { sep: tc.draw(gs.booleans(), "sep2"), rows: rows.slice(at) }] }, between).join("\n"));
    if (facts(one) !== facts(two)) fail("split changed the result:\n" + facts(one) + "\n" + facts(two));
  }));

test("check: a fenced block with headings, tasks, rows and Gaps lines changes nothing", () =>
  hegel.test((tc) => {
    const lines = render(tc.draw(docGen, "doc"));
    // Insert before a heading or at the end, so no table is cut in two.
    const spots = [...lines.flatMap((l, i) => (l.startsWith("#") ? [i] : [])), lines.length];
    const at = spots[tc.draw(gs.integers({ minValue: 0, maxValue: spots.length - 1 }), "spot")]!;
    const fence = tc.draw(gs.sampledFrom(["```", "~~~", "````"]), "fence");
    const block = [fence + (fence.startsWith("~") ? "md" : ""), "## Brief check", "- [ ] fenced task", "## Gap pass", "| Open item | First route | Second route |", "|---|---|---|", "| x | y |  |", "## Gaps", "- the 8-K was not read", fence];
    const a = checkReport(lines.join("\n"));
    const b = checkReport([...lines.slice(0, at), ...block, ...lines.slice(at)].join("\n"));
    if (facts(a) !== facts(b)) fail("fenced block changed the result:\n" + facts(a) + "\n" + facts(b));
  }));

test("check CLI: exit 0 exactly when every report prints open=0", async () => {
  const dir = mkdtempSync(join(tmpdir(), "web-check-prop-"));
  const cases: string[][] = [];
  // hegel.test is synchronous and the CLI is async, so the drawn cases run after it.
  hegel.test((tc) => {
    // Closed reports are rare in random drafts, so some cases close every drawn report.
    const closed = tc.draw(gs.booleans(), "closed");
    const docs = tc.draw(gs.arrays(docGen, { minSize: 1, maxSize: 3 }), "docs").map((d) => (closed ? { ...d, brief: [["- ", true] as [string, boolean]], tables: [], gaps: [], findings: ["- closed own: 2 times 3"] } : d));
    const eol = tc.draw(gs.sampledFrom(["\n", "\r\n"]), "eol");
    cases.push(docs.map((d) => render(d).join(eol)));
  });
  let n = 0;
  for (const texts of cases) {
    const files = texts.map((s) => {
      const f = join(dir, "r" + n++ + ".md");
      writeFileSync(f, s + FILL);
      return f;
    });
    const o = io();
    const code = await main(fakeDeps().deps, ["check", ...files], o.io);
    const allClosed = texts.every((s) => checkReport(s).open.length === 0);
    const printed = o.out.filter((l) => l.startsWith("# web check ")).every((l) => l.includes(" open=0 "));
    if ((code === 0) !== allClosed || (code === 0) !== printed) fail("exit " + code + " with open=0 everywhere: " + allClosed + "\n" + o.out.join("\n"));
  }
  if (!cases.some((c) => c.every((s) => checkReport(s).open.length === 0))) fail("no case with open=0 everywhere was drawn");
});


// Rule d2 (research-skill v1): a ticked Brief check line names the finding that answers it or says gap.
const TICK_TEXT = ["offer price", "top 5 vendors", "the 2026 budget", "lock-ups for certain holders", "Q3 2025 revenue"];
const REF_FORMS: Array<(ns: number[]) => string> = [
  (ns) => "(" + ns.join(", ") + ")",
  (ns) => "Key Findings " + ns.join(", "),
  (ns) => "finding " + ns.join(" and "),
  (ns) => "KF " + ns.join(", "),
  (ns) => ns.join(", "),
];

test("check d2: a tick that names existing finding numbers is closed; one with no number and no gap is one item; an unknown number is one item", () =>
  hegel.test((tc) => {
    const nFindings = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "nFindings");
    const findings = Array.from({ length: nFindings }, (_, i) => (i + 1) + ". fact " + (i + 1) + " own: given");
    const text = tc.draw(gs.sampledFrom(TICK_TEXT), "text");
    const form = tc.draw(gs.integers({ minValue: 0, maxValue: REF_FORMS.length - 1 }), "form");
    const ns = tc.draw(gs.arrays(gs.integers({ minValue: 1, maxValue: nFindings }), { minSize: 1, maxSize: 3 }), "ns");
    const doc = (tick: string) => ["# R", "## Key Findings", ...findings, "## Brief check", tick].join("\n");
    const linked = checkReport(doc("- [x] " + text + ": " + REF_FORMS[form]!(ns)));
    if (linked.open.length !== 0) fail("linked tick gave items: " + JSON.stringify(linked.open));
    const gap = checkReport(doc("- [x] " + text + ": gap") + "\n## Gap pass\n" + HEAD + "\n| " + text + " | vendor page | archive | not published |");
    if (gap.open.length !== 0) fail("gap tick gave items: " + JSON.stringify(gap.open));
    const bare = checkReport(doc("- [x] " + text + tc.draw(gs.sampledFrom(["", ": TL;DR", ": Key Findings", ": see the table"]), "bareTail")));
    if (bare.open.length !== 1 || bare.open[0]!.kind !== "brief-unlinked") fail("bare tick: " + JSON.stringify(bare.open));
    const unknown = checkReport(doc("- [x] " + text + ": (" + (nFindings + tc.draw(gs.integers({ minValue: 1, maxValue: 50 }), "past")) + ")"));
    if (unknown.open.length !== 1 || unknown.open[0]!.kind !== "brief-unlinked") fail("unknown number: " + JSON.stringify(unknown.open));
  }, { testCases: 2000 }));

test("check b2: a not-run or not-tried phrase in either route cell opens the row exactly once", () =>
  hegel.test((tc) => {
    const phrase = tc.draw(gs.sampledFrom(["not run", "Not run", "not yet run", "not tried", "did not run", "not done"]), "phrase");
    const which = tc.draw(gs.sampledFrom(["first", "second", "both"]), "which");
    const clean = tc.draw(cellGen, "clean");
    const first = which === "second" ? clean : phrase;
    const second = which === "first" ? clean : phrase;
    const r = checkReport([BRIEF, "## Gap pass", HEAD, "| item | " + first + " | " + second + " | gap |"].join("\n"));
    if (r.open.length !== 1 || r.open[0]!.kind !== "row") fail(which + ": " + JSON.stringify(r.open));
  }, { testCases: 2000 }));
