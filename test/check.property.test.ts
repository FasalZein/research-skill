// Property tests over checkReport (spec "check", rule b and the section scope):
// second-route cells that are non-empty and outside the phrase list give no row items;
// one added row with an empty or not-taken second route adds exactly one item;
// text outside the Gap pass and Gaps sections never changes the result.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport } from "../src/web/check.ts";

// Words outside the phrase list; "not" next to "found", "readable", "read" or "opened" can form a phrase,
// so "not" appears only as "not found" and "not readable", which must stay clean.
const WORDS = ["CNBC", "filing", "index", "grep", "second", "search", "archive", "release", "2026-11-18", "not found", "not readable", "copy", "saved", "read", "opened"];
const OPEN_CELLS = ["", "-", "none", "N/A", "not opened", "Not searched", "didn't read", "did not fetch", "not checked"];
// Noise may hold every trigger: phrases, a table with an empty second route, a "none".
const NOISE_LINES = ["- the 8-K was not read", "| a | b | none | c |", "|---|---|---|---|", "none", "plain prose", "- not opened", "| x | y |  | z |"];
const NOISE_TITLES = ["Evidence Trail", "Key Findings", "Table", "Recommendations"];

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
    const base = checkReport(["## Gap pass", HEAD, ...body].join("\n"));
    if (base.rows !== rows.length) fail("rows=" + base.rows + ", expected " + rows.length);
    if (base.open.length !== 0) fail("clean cells gave items: " + JSON.stringify(base.open));
    const at = tc.draw(gs.integers({ minValue: 0, maxValue: body.length }), "at");
    const cell = tc.draw(gs.sampledFrom(OPEN_CELLS), "openCell");
    const withOpen = [...body.slice(0, at), "| added | grep | " + cell + " | gap |", ...body.slice(at)];
    const after = checkReport(["## Gap pass", HEAD, ...withOpen].join("\n"));
    if (after.rows !== rows.length + 1) fail("rows after adding one: " + after.rows);
    if (after.open.length !== 1 || after.open[0]!.line !== at + 4) fail("expected one item at line " + (at + 4) + ", got " + JSON.stringify(after.open));
  }));

test("check: text outside the Gap pass and Gaps sections never changes the result", () =>
  hegel.test((tc) => {
    const rows = tc.draw(gs.arrays(gs.tuples(cellGen, gs.sampledFrom([...OPEN_CELLS, "CNBC copy", "saved archive"])), { maxSize: 5 }), "rows");
    const gaps = tc.draw(gs.arrays(gs.sampledFrom(["- the 8-K was not read.", "- undated pages", "- the notice was not fetched", "- not readable PDF"]), { maxSize: 4 }), "gaps");
    const hasPass = tc.draw(gs.booleans(), "hasPass");
    const core = [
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
