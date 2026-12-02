// Property tests over checkReport (spec "check", rule b and the section scope):
// second-route cells that are non-empty and outside the phrase list give no row items;
// one added row with an empty or not-taken second route adds exactly one item;
// text outside the Brief check, Gap pass and Gaps sections never changes the result (task-list lines included);
// ticking one Brief check line lowers open by exactly one; brief= shows ticked/total as counted from the section.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport, renderCheck } from "../src/web/check.ts";

// Words outside the phrase list; "not" next to "found", "readable", "read" or "opened" can form a phrase,
// so "not" appears only as "not found" and "not readable", which must stay clean.
const WORDS = ["CNBC", "filing", "index", "grep", "second", "search", "archive", "release", "2026-11-18", "not found", "not readable", "copy", "saved", "read", "opened"];
const OPEN_CELLS = ["", "-", "none", "N/A", "not opened", "Not searched", "didn't read", "did not fetch", "not checked"];
// Noise may hold every trigger: phrases, a table with an empty second route, a "none".
const NOISE_LINES = ["- [ ] a task elsewhere", "1. [x] done elsewhere", "- the 8-K was not read", "| a | b | none | c |", "|---|---|---|---|", "none", "plain prose", "- not opened", "| x | y |  | z |"];
const NOISE_TITLES = ["Evidence Trail", "Key Findings", "Table", "Recommendations"];

const BRIEF = "## Brief check\n- [x] item";
const HEAD = "| Open item | First route | Second route | Outcome |\n|---|---|---|---|";
const cellGen = gs.arrays(gs.sampledFrom(WORDS), { minSize: 1, maxSize: 4 }).map((ws) => ws.join(" "));

function fail(msg: string): never {
  throw new Error(msg);
}

function noiseGen() {
  return gs.arrays(
    gs.tuples(gs.sampledFrom(NOISE_TITLES), gs.arrays(gs.sampledFrom(NOISE_LINES), { maxSize: 5 })),
    { maxSize: 3 },
  ).map((secs) => secs.map(([t, ls]) => ["## " + t, ...ls].join("\n")).join("\n"));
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
    if (after.open.length !== 1 || after.open[0]!.line !== at + 6) fail("expected one item at line " + (at + 4) + ", got " + JSON.stringify(after.open));
  }));

test("check: text outside the Brief check, Gap pass and Gaps sections, task-list lines included, never changes the result", () =>
  hegel.test((tc) => {
    const rows = tc.draw(gs.arrays(gs.tuples(cellGen, gs.sampledFrom([...OPEN_CELLS, "CNBC copy", "saved archive"])), { maxSize: 5 }), "rows");
    const gaps = tc.draw(gs.arrays(gs.sampledFrom(["- the 8-K was not read.", "- undated pages", "- the notice was not fetched", "- not readable PDF"]), { maxSize: 4 }), "gaps");
    const hasPass = tc.draw(gs.booleans(), "hasPass");
    const ticks = tc.draw(gs.arrays(gs.booleans(), { maxSize: 5 }), "ticks");
    const hasBrief = tc.draw(gs.booleans(), "hasBrief");
    const core = [
      ...(hasBrief ? ["## Brief check", ...ticks.map((t, i) => "- [" + (t ? "x" : " ") + "] field " + i)] : []),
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
  return ["# Report", "## Brief check", ...lines.map(([m, t, w]) => m + " [" + t + "] " + w), rest].join("\n");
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
