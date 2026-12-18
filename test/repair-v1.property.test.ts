// Repair round properties (review Astra 2026-12-18, "Hegel review — properties to add"; owner rule i).
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { extractNumbers } from "../src/web/numbers.ts";

// The review asked for thousands of cases on these classes (review Astra 2026-12-18, Notes P2).
const MANY = { testCases: 3000 };

function fail(msg: string): never {
  throw new Error(msg);
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

test("tickRefs: a sparse ID list in mixed ranges and singles names every and only its IDs, whatever the task says", () =>
  hegel.test((tc) => {
    const ids = [...new Set(tc.draw(gs.arrays(gs.integers({ minValue: 1, maxValue: 999_999_000 }), { minSize: 1, maxSize: 6 }), "ids"))].sort((a, b) => a - b);
    const span = tc.draw(gs.integers({ minValue: 0, maxValue: 300 }), "span");
    const parts = ids.map((n, i) => (i === 0 && span > 0 ? n + tc.draw(gs.sampledFrom(["-", "–", " to "]), "dash") + (n + span) : tc.draw(gs.sampledFrom(["", "#"]), "hash") + n));
    const answer = tc.draw(gs.sampledFrom(["(" + parts.join(", ") + ")", "Key Findings " + parts.join(", "), parts.join("; ")]), "form");
    const task = tc.draw(gs.sampledFrom(["FY results (2025)", "issue #292", "pay gap", "top 5 vendors", "Q3 2026 revenue"]), "task");
    const r = tickRefs("- [x] " + task + ": " + answer);
    const got = new Set(r.numbers);
    for (const [lo, hi] of r.ranges) for (let n = lo; n <= hi; n++) got.add(n);
    const want = new Set(ids);
    if (span > 0) for (let n = ids[0]!; n <= ids[0]! + span; n++) want.add(n);
    if (r.gap || got.size !== want.size || [...want].some((n) => !got.has(n))) fail(answer + " -> " + JSON.stringify(r));
  }, MANY));

test("check d2: removing one referenced finding opens exactly the ticks that name it", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 2, maxValue: 15 }), "n");
    const ticks = tc.draw(gs.arrays(gs.arrays(gs.integers({ minValue: 1, maxValue: n }), { minSize: 1, maxSize: 3 }), { minSize: 1, maxSize: 6 }), "ticks");
    const nested = tc.draw(gs.booleans(), "nested");
    const gone = tc.draw(gs.integers({ minValue: 1, maxValue: n }), "gone");
    const doc = (skip: number) =>
      ["## Key Findings", ...Array.from({ length: n }, (_, i) => i + 1).filter((k) => k !== skip).flatMap((k) => [k + ". fact own: given", ...(nested ? ["   " + (k + 1) + ". substep"] : [])]), "## Brief check", ...ticks.map((t, i) => "- [x] field " + i + ": (" + t.join(", ") + ")")].join("\n");
    if (checkReport(doc(0)).open.length !== 0) fail("full doc open: " + JSON.stringify(checkReport(doc(0)).open));
    const lines = checkReport(doc(gone)).open.map((o) => o.line);
    const want = ticks.flatMap((t, i) => (t.includes(gone) ? [n - 1 + (nested ? n - 1 : 0) + 3 + i] : []));
    if (JSON.stringify(lines) !== JSON.stringify(want)) fail("open " + JSON.stringify(lines) + " want " + JSON.stringify(want));
  }, MANY));

test("check b: column order and decoy columns do not change which rows are open", () =>
  hegel.test((tc) => {
    const order = tc.draw(gs.sampledFrom([[0, 1, 2, 3], [0, 3, 1, 2], [0, 2, 1, 3], [3, 1, 0, 2]]), "order");
    const first = tc.draw(gs.sampledFrom(["searched index", "not tried", "", "did not try", "grep of copy"]), "first");
    const second = tc.draw(gs.sampledFrom(["archive copy", "not run", "", "N/A", "registry search"]), "second");
    const head = ["Open item", "First route", "Second route", tc.draw(gs.sampledFrom(["First route result", "Second route notes", "Outcome"]), "decoy")];
    const row = ["item", first, second, "not tried"];
    const line = (cells: string[]) => "| " + order.map((k) => cells[k]).join(" | ") + " |";
    const r = checkReport(["## Brief check", "- [x] x: (1)", "## Gap pass", line(head), line(row), "## Key Findings", "1. fact own: given"].join("\n"));
    const open = first === "" || /not tried|did not try/.test(first) || second === "" || second === "N/A" || second === "not run";
    if ((r.open.length === 1) !== open || r.open.length > 1) fail(JSON.stringify({ head, row, open: r.open }));
  }, MANY));

test("numbers: every spelling of a number or date gives the key of its value", () =>
  hegel.test((tc) => {
    const kind = tc.draw(gs.sampledFrom(["grouped", "percent", "money", "iso", "dmy", "mdy", "range"]), "kind");
    const a = tc.draw(gs.integers({ minValue: 1000, maxValue: 999_999 }), "a");
    const frac = tc.draw(gs.integers({ minValue: 0, maxValue: 9 }), "frac");
    const y = tc.draw(gs.integers({ minValue: 1990, maxValue: 2099 }), "y");
    const m = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "m");
    const d = tc.draw(gs.integers({ minValue: 1, maxValue: 28 }), "d");
    const date = "d:" + y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    // Independent oracle: the exact value as an integer of significant digits times a power of ten.
    const exact = (digits: string, exp: number, unit = "") => {
      let s = digits.replace(/^0+/, "");
      if (s === "") return "n:0e0" + unit;
      let e = exp;
      while (s.endsWith("0")) [s, e] = [s.slice(0, -1), e + 1];
      return "n:" + s + "e" + e + unit;
    };
    const cases: Record<string, [string, string[]]> = {
      grouped: [a.toLocaleString("en-US") + "." + frac + " units", [exact(String(a) + frac, -1)]],
      percent: [(a % 100) + "% of users", [exact(String(a % 100), 0, "%")]],
      money: ["$" + (a % 100) + "." + frac + "B raised", [exact(String(a % 100) + frac, 8)]],
      iso: ["on " + date.slice(2), [date]],
      dmy: ["on " + d + " " + MONTHS[m - 1] + " " + y, [date]],
      mdy: ["on " + MONTHS[m - 1] + " " + d + ", " + y, [date]],
      range: ["between " + (a % 100) + "-" + ((a % 100) + 8), [exact(String(a % 100), 0), exact(String((a % 100) + 8), 0)]],
    };
    const [text, want] = cases[kind]!;
    const got = extractNumbers(text).map((t) => t.key);
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(text + " -> " + JSON.stringify(got) + " want " + JSON.stringify(want));
  }, MANY));

test("check i: a finding's number in its quote in another spelling closes; any other number opens", () =>
  hegel.test((tc) => {
    const a = tc.draw(gs.integers({ minValue: 1000, maxValue: 999_999 }), "a");
    const other = tc.draw(gs.integers({ minValue: 1, maxValue: 999 }), "other");
    const own = tc.draw(gs.booleans(), "own");
    const doc = (n: string) => "## Brief check\n- [x] a: (1)\n## Key Findings\n1. Count was " + n + (own ? " own: from the table" : "") + ' [p](https://x.com/a) quote: "the count was ' + a.toLocaleString("en-US") + ' in total"\n';
    const kinds = (s: string) => checkReport(s).open.filter((o) => o.kind === "number-not-in-quote").length;
    if (kinds(doc(String(a))) !== 0) fail("same value opened");
    if (kinds(doc(String(a + other))) !== (own ? 0 : 1)) fail("other value: own=" + own);
  }, MANY));
