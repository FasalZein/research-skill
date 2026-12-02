// web check: what a research report still leaves open (spec "check"). Pure: report text in, open items out.

/** Why a line of the report is open work. */
export type OpenKind =
  | "no-brief-check" // rule a: no "Brief check" heading
  | "brief-empty" // rule d: a Brief check section with no task-list line
  | "brief-unticked" // rule d: an unticked task-list line under Brief check
  | "row" // rule b: a gap pass row whose second route is empty or was not taken
  | "gaps-line"; // rule c: a line under a "Gaps" heading that says something was not read

export interface OpenItem {
  kind: OpenKind;
  /** 1-based line number in the report; null for the no-brief-check item. */
  line: number | null;
  /** The row or line quoted, cut at QUOTE_MAX characters; for no-brief-check a fixed sentence. */
  text: string;
}

export interface CheckResult {
  open: OpenItem[];
  /** Task-list lines under Brief check: ticked and total; null when the report has no Brief check heading. */
  brief: { ticked: number; total: number } | null;
  /** Data rows in the gap pass table(s). */
  rows: number;
}

/** Same cut as a search snippet (spec "search": at most 300 characters, one line). */
export const QUOTE_MAX = 300;

// Verbs that say the agent did not take a route. Participles follow "not" / "n't" ("not opened",
// "wasn't fetched", "hasn't been checked"); base forms follow a do/can auxiliary ("did not open",
// "couldn't fetch"). The \b after the verb keeps "not readable", "not openable", "not searchable"
// (words that describe the page, not the agent) out.
const PARTICIPLE_B = "opened|read|fetched|searched|extracted|tried|taken|checked|attempted";
const BASE_B = "open|read|fetch|search|extract|try|take|check|attempt";
const PARTICIPLE_C = "opened|read|fetched|extracted|checked|searched";
const BASE_C = "open|read|fetch|extract|check|search";

function notTaken(participles: string, bases: string): RegExp {
  return new RegExp(
    String.raw`(?:\bnot|n't)\s+(?:(?:yet|been|be)\s+){0,2}(?:${participles})\b|\b(?:did|do|does|could|can|would)(?:\s+not|n't)\s+(?:${bases})\b`,
    "i",
  );
}
/** Rule b: a second-route cell that says the route was not taken. */
export const ROUTE_NOT_TAKEN = notTaken(PARTICIPLE_B, BASE_B);
/** Rule c: a Gaps line that says a page or item was not read. */
export const PAGE_NOT_READ = notTaken(PARTICIPLE_C, BASE_C);

const EMPTY_CELL = /^(?:|-+|—+|–+|none|n\/a)$/i;

function cut(s: string): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > QUOTE_MAX ? one.slice(0, QUOTE_MAX - 1) + "…" : one;
}

function cellValue(c: string): string {
  // Markdown emphasis and a trailing full stop do not change what a cell says.
  return c.trim().replace(/^[*_`]+|[*_`]+$/g, "").replace(/\.$/, "").trim();
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim());
}

const SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

interface Heading {
  /** 0-based line index. */
  line: number;
  level: number;
  title: string;
}

/** ATX headings outside code fences. */
function headings(lines: string[]): Heading[] {
  const out: Heading[] = [];
  let fence: string | null = null;
  lines.forEach((l, i) => {
    const f = /^\s{0,3}(```+|~~~+)/.exec(l);
    if (f) {
      if (fence === null) fence = f[1]![0]!;
      else if (f[1]![0] === fence) fence = null;
      return;
    }
    if (fence !== null) return;
    const h = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (h) out.push({ line: i, level: h[1]!.length, title: h[2]! });
  });
  return out;
}

/** Body lines of heading k: up to the next heading of the same or a higher level. */
function body(lines: string[], hs: Heading[], k: number): Array<{ i: number; text: string }> {
  const h = hs[k]!;
  const end = hs.slice(k + 1).find((n) => n.level <= h.level)?.line ?? lines.length;
  const out: Array<{ i: number; text: string }> = [];
  for (let i = h.line + 1; i < end; i++) out.push({ i, text: lines[i]! });
  return out;
}

const GAP_PASS = /^gap pass\b/i;
const BRIEF_CHECK = /^brief check/i;
/** A GFM task-list item: a bullet (-, *, +) or an ordered marker (1. or 1)), then [ ], [x] or [X], then a space or the line end. */
const TASK = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\](?:\s|$)/;
const GAPS = /^gaps/i;

export function checkReport(report: string): CheckResult {
  const lines = report.split(/\r?\n/);
  const hs = headings(lines);
  const open: OpenItem[] = [];
  let rows = 0;

  let ticked = 0;
  let total = 0;
  const briefIdx = hs.flatMap((h, k) => (BRIEF_CHECK.test(h.title) ? [k] : []));
  if (briefIdx.length === 0) {
    open.push({ kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" });
  }
  for (const k of briefIdx) {
    const tasks = body(lines, hs, k).flatMap((x) => {
      const m = TASK.exec(x.text);
      return m ? [{ ...x, ticked: m[1] !== " " }] : [];
    });
    ticked += tasks.filter((t) => t.ticked).length;
    total += tasks.length;
    if (tasks.length === 0) {
      open.push({ kind: "brief-empty", line: hs[k]!.line + 1, text: cut(`${lines[hs[k]!.line]} lists nothing: add one unticked line for each thing the brief asks for`) });
    }
    for (const t of tasks) if (!t.ticked) open.push({ kind: "brief-unticked", line: t.i + 1, text: cut(t.text) });
  }

  // A missing or empty Gap pass is not an item: a report with every brief line ticked and no gap needs no table.
  for (const k of hs.flatMap((h, k) => (GAP_PASS.test(h.title) ? [k] : []))) {
    const tableLines = body(lines, hs, k).filter((x) => x.text.trim().startsWith("|"));
    // Header row, separator, data rows. The second-route column is found by its header, else the third column.
    let col = 2;
    let seenSep = false;
    for (const x of tableLines) {
      if (!seenSep) {
        if (SEPARATOR.test(x.text)) seenSep = true;
        else {
          const h = splitRow(x.text).findIndex((c) => /second route/i.test(c));
          if (h !== -1) col = h;
        }
        continue;
      }
      rows++;
      const cell = cellValue(splitRow(x.text)[col] ?? "");
      if (EMPTY_CELL.test(cell) || ROUTE_NOT_TAKEN.test(cell)) open.push({ kind: "row", line: x.i + 1, text: cut(x.text) });
    }
  }
  hs.forEach((h, k) => {
    if (!GAPS.test(h.title)) return;
    for (const x of body(lines, hs, k)) {
      if (PAGE_NOT_READ.test(x.text)) open.push({ kind: "gaps-line", line: x.i + 1, text: cut(x.text) });
    }
  });
  open.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { open, brief: briefIdx.length === 0 ? null : { ticked, total }, rows };
}

export const CHECK_NUDGE =
  'Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.';

export function renderCheck(file: string, r: CheckResult): string {
  const lines = [`# web check file=${file} open=${r.open.length} brief=${r.brief === null ? "none" : `${r.brief.ticked}/${r.brief.total}`} rows=${r.rows}`];
  for (const o of r.open) lines.push(o.line === null ? `- ${o.text}` : `- line ${o.line}: ${o.text}`);
  return lines.join("\n");
}
