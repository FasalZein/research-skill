// web check: what a research report still leaves open (spec "check"). Pure: report text and a lookup of saved pages in, open items out.
import { checkQuotes, type Lookup, QUOTE_NUDGE, type QuoteKind } from "./quotes.ts";

/** Why a line of the report is open work. */
export type OpenKind =
  | "no-brief-check" // rule a: no "Brief check" heading
  | "brief-empty" // rule d: a Brief check section with no task-list line
  | "brief-unticked" // rule d: an unticked task-list line under Brief check
  | "brief-unlinked" // rule d2: a ticked Brief check line that names no finding number and no gap, or a number no finding has
  | "row" // rule b: a gap pass row whose second route is empty or was not taken
  | "gaps-line" // rule c: a line under a "Gaps" heading that says something was not read
  | QuoteKind; // rules e to h (quotes.ts)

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
  /** Quotes found in the saved copy of a source of their item, and all quotes in the report. */
  quotes: { found: number; total: number };
}

/** The lookup for a caller with no saved pages: every quote with a source is then a quote-no-copy item. */
export const NO_PAGES: Lookup = () => null;

/** Same cut as a search snippet (spec "search": at most 300 characters, one line). */
export const QUOTE_MAX = 300;

// Verbs that say the agent did not take a route. Participles follow "not" / "n't" ("not opened",
// "wasn't fetched", "hasn't been checked"); base forms follow do/does/did ("did not open", "didn't read").
// The \b after the verb keeps "not readable", "not openable", "not searchable" (words that describe the
// page, not the agent) out. Inability is not omission: "could not be read", "couldn't fetch", "can't be
// opened", "cannot open" say a route was tried and failed, so a "not"/"n't" right after can/could is not
// a phrase (the lookbehinds), and can/could/would are not among the auxiliaries.
const PARTICIPLE_B = "opened|read|fetched|searched|extracted|tried|taken|checked|attempted|run|done";
const BASE_B = "open|read|fetch|search|extract|try|take|check|attempt|run|do";
const PARTICIPLE_C = "opened|read|fetched|extracted|checked|searched";
const BASE_C = "open|read|fetch|extract|check|search";

function notTaken(participles: string, bases: string): RegExp {
  return new RegExp(
    String.raw`(?:(?<!\b(?:can|could)\s+)\bnot|(?<!\b(?:ca|could))n't)\s+(?:(?:yet|been|be)\s+){0,2}(?:${participles})\b|\b(?:did|do|does)(?:\s+not|n't)\s+(?:${bases})\b`,
    "i",
  );
}
/** Rule b: a route cell (first or second) that says the route was not taken. */
export const ROUTE_NOT_TAKEN = notTaken(PARTICIPLE_B, BASE_B);
/**
 * Rule b, first-route cell (research-skill v1): only the words that say no route ran at all ("not run",
 * "not tried", "did not try", "not attempted"). A first route that names what it did not get ("S-1/A not
 * opened", "Not extracted") describes a route's result in real reports, so it is not read as omission.
 */
export const FIRST_ROUTE_NOT_TAKEN = notTaken("run|tried|attempted|done|taken", "run|try|attempt|do|take");
/** Rule c: a Gaps line that says a page or item was not read. */
export const PAGE_NOT_READ = notTaken(PARTICIPLE_C, BASE_C);

const EMPTY_CELL = /^(?:|-+|—+|–+|none|n\/a)$/i;

function cut(s: string): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > QUOTE_MAX ? one.slice(0, QUOTE_MAX - 1) + "…" : one;
}

function cellValue(c: string): string {
  // Markdown emphasis and a trailing full stop do not change what a cell says, in either order ("*none*.", "**n/a.**").
  let v = c.trim();
  for (let prev = ""; prev !== v; ) {
    prev = v;
    v = v.replace(/^[*_`]+|[*_`]+$/g, "").replace(/\.$/, "").trim();
  }
  return v;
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
  /** The title with a leading number ("5.", "3)") and emphasis taken off, for matching. */
  title: string;
}

/**
 * Lines inside fenced code blocks, fence lines included (CommonMark: a closing fence uses the opening
 * character, at least as many of it, and nothing after but spaces; an unclosed fence runs to the end).
 */
function fencedLines(lines: string[]): Set<number> {
  const out = new Set<number>();
  let open: { ch: string; len: number } | null = null;
  lines.forEach((l, i) => {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(l);
    if (open === null) {
      if (f && !(f[1]![0] === "`" && f[2]!.includes("`"))) {
        open = { ch: f[1]![0]!, len: f[1]!.length };
        out.add(i);
      }
      return;
    }
    out.add(i);
    if (f && f[1]![0] === open.ch && f[1]!.length >= open.len && f[2]!.trim() === "") open = null;
  });
  return out;
}

/** The title of an ATX heading line, or null. Linear: no pattern backtracks over a run of spaces. */
function atx(l: string): { level: number; title: string } | null {
  const m = /^ {0,3}(#{1,6})(?:[ \t]|$)/.exec(l);
  if (!m) return null;
  let t = l.slice(m[0].length).trim();
  // A closing run of # is not part of the title when a space comes before it (or it is all there is).
  let j = t.length;
  while (j > 0 && t[j - 1] === "#") j--;
  if (j < t.length && (j === 0 || t[j - 1] === " " || t[j - 1] === "\t")) t = t.slice(0, j).trim();
  return { level: m[1]!.length, title: t };
}

function normTitle(t: string): string {
  return t.replace(/[*_]/g, "").trim().replace(/^\d{1,9}[.)]\s*/, "");
}

/** ATX headings outside code fences. */
function headings(lines: string[], fenced: Set<number>): Heading[] {
  const out: Heading[] = [];
  lines.forEach((l, i) => {
    if (fenced.has(i)) return;
    const h = atx(l);
    if (h) out.push({ line: i, level: h.level, title: normTitle(h.title) });
  });
  return out;
}

/** Body lines of heading k outside code fences: up to the next heading of the same or a higher level. */
function body(lines: string[], fenced: Set<number>, hs: Heading[], k: number): Array<{ i: number; text: string }> {
  const h = hs[k]!;
  const end = hs.slice(k + 1).find((n) => n.level <= h.level)?.line ?? lines.length;
  const out: Array<{ i: number; text: string }> = [];
  for (let i = h.line + 1; i < end; i++) if (!fenced.has(i)) out.push({ i, text: lines[i]! });
  return out;
}

/** Tables in a section: runs of adjacent lines that start with "|"; any other line ends a table. */
function tables(b: Array<{ i: number; text: string }>): Array<Array<{ i: number; text: string }>> {
  const out: Array<Array<{ i: number; text: string }>> = [];
  let cur: Array<{ i: number; text: string }> | null = null;
  let prev = -2;
  for (const x of b) {
    const isRow = x.text.trim().startsWith("|");
    if (isRow && cur !== null && x.i === prev + 1) cur.push(x);
    else if (isRow) out.push((cur = [x]));
    else cur = null;
    prev = x.i;
  }
  return out;
}

const GAP_PASS = /^gap pass\b/i;
const BRIEF_CHECK = /^brief check/i;
/** A GFM task-list item: a bullet (-, *, +) or an ordered marker (1. or 1)), then [ ], [x] or [X], then a space or the line end. */
const TASK = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\](?:\s|$)/;
const GAPS = /^gaps/i;
const KEY_FINDINGS = /^key (?:findings|claims)\b/i;
const NUM_LIST = String.raw`#?\d{1,4}(?:\s*(?:,|;|–|-|and|&)\s*#?\d{1,4})*`;
/** Where a ticked line names its findings: "(3)", "(1, 4)", "Key Findings 2", "finding 3", "KF 2", "#4", or numbers after the last colon. */
const FINDING_REFS = [
  new RegExp(String.raw`\((?:(?:key\s+)?findings?\s*|KF\s*)?(${NUM_LIST})\)`, "gi"),
  new RegExp(String.raw`\b(?:key\s+findings?|findings?|KF|claims?)\s*(${NUM_LIST})`, "gi"),
  new RegExp(String.raw`(?:^|\s)(#\d{1,4})\b`, "g"),
  new RegExp(String.raw`:\s*(${NUM_LIST})\s*\.?\s*$`, "g"),
];
const GAP_WORD = /\bgaps?\b/i;

/** The finding numbers a ticked Brief check line names (its text after the tick), and whether it says gap. */
export function tickRefs(text: string): { numbers: number[]; gap: boolean } {
  const after = text.replace(TASK, "");
  const numbers = new Set<number>();
  for (const re of FINDING_REFS) {
    re.lastIndex = 0;
    for (const m of after.matchAll(re)) {
      const list = m[1]!;
      const range = /^#?(\d+)\s*[–-]\s*#?(\d+)$/.exec(list.trim());
      if (range && Number(range[2]) >= Number(range[1]) && Number(range[2]) - Number(range[1]) < 200) {
        for (let n = Number(range[1]); n <= Number(range[2]); n++) numbers.add(n);
      } else for (const d of list.match(/\d+/g) ?? []) numbers.add(Number(d));
    }
  }
  return { numbers: [...numbers].sort((a, b) => a - b), gap: GAP_WORD.test(after) };
}

export function checkReport(report: string, lookup: Lookup = NO_PAGES): CheckResult {
  const lines = report.split(/\r?\n/);
  const fenced = fencedLines(lines);
  const hs = headings(lines, fenced);
  const open: OpenItem[] = [];
  let rows = 0;

  let ticked = 0;
  let total = 0;
  const briefIdx = hs.flatMap((h, k) => (BRIEF_CHECK.test(h.title) ? [k] : []));
  // Numbers of the top-level numbered items under Key Findings (or Key Claims): what a tick may point at.
  const findingNumbers = new Set<number>();
  hs.forEach((h, k) => {
    if (!KEY_FINDINGS.test(h.title)) return;
    for (const x of body(lines, fenced, hs, k)) {
      const m = /^ {0,3}(\d{1,9})[.)]\s/.exec(x.text);
      if (m) findingNumbers.add(Number(m[1]));
    }
  });
  if (briefIdx.length === 0) {
    open.push({ kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" });
  }
  for (const k of briefIdx) {
    const tasks = body(lines, fenced, hs, k).flatMap((x) => {
      const m = TASK.exec(x.text);
      return m ? [{ ...x, ticked: m[1] !== " " }] : [];
    });
    ticked += tasks.filter((t) => t.ticked).length;
    total += tasks.length;
    if (tasks.length === 0) {
      open.push({ kind: "brief-empty", line: hs[k]!.line + 1, text: cut(`${lines[hs[k]!.line]} lists nothing: add one unticked line for each thing the brief asks for`) });
    }
    for (const t of tasks) {
      if (!t.ticked) {
        open.push({ kind: "brief-unticked", line: t.i + 1, text: cut(t.text) });
        continue;
      }
      const refs = tickRefs(t.text);
      if (refs.numbers.length === 0 && !refs.gap) {
        open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + "  ← name the finding that answers it, as (3), or gap") });
      } else if (findingNumbers.size > 0) {
        const unknown = refs.numbers.filter((n) => !findingNumbers.has(n));
        if (unknown.length > 0) open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + "  ← no finding numbered " + unknown.join(", ")) });
      }
    }
  }

  // A missing or empty Gap pass is not an item: a report with every brief line ticked and no gap needs no table.
  for (const k of hs.flatMap((h, k) => (GAP_PASS.test(h.title) ? [k] : []))) {
    // Each table on its own: its first row is the header (a separator row after it is skipped, and none is
    // needed), the rest are data rows. The second-route column is found by its header, else the third column.
    for (const table of tables(body(lines, fenced, hs, k))) {
      const header = splitRow(table[0]!.text);
      const col = header.findIndex((c) => /second route/i.test(c));
      const firstCol = header.findIndex((c) => /first route/i.test(c));
      for (const x of table.slice(1)) {
        if (SEPARATOR.test(x.text)) continue;
        const cells = splitRow(x.text);
        // "| None | — | — | — |": the template's "or None" written as a row, not a gap.
        if (/^none$/i.test(cellValue(cells[0] ?? ""))) continue;
        rows++;
        const cell = cellValue(cells[col === -1 ? 2 : col] ?? "");
        const first = cellValue(cells[firstCol === -1 ? 1 : firstCol] ?? "");
        // Both routes must have been taken: a first-route cell that says "not run" is as open as a second one.
        if (EMPTY_CELL.test(cell) || ROUTE_NOT_TAKEN.test(cell) || FIRST_ROUTE_NOT_TAKEN.test(first)) open.push({ kind: "row", line: x.i + 1, text: cut(x.text) });
      }
    }
  }
  hs.forEach((h, k) => {
    if (!GAPS.test(h.title)) return;
    for (const x of body(lines, fenced, hs, k)) {
      if (PAGE_NOT_READ.test(x.text)) open.push({ kind: "gaps-line", line: x.i + 1, text: cut(x.text) });
    }
  });
  const q = checkQuotes(lines, fenced, new Map(hs.map((h) => [h.line, { level: h.level, title: h.title }])), lookup);
  open.push(...q.items);
  open.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { open, brief: briefIdx.length === 0 ? null : { ticked, total }, rows, quotes: { found: q.found, total: q.total } };
}

export const CHECK_NUDGE =
  'Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.';

const QUOTE_KINDS: ReadonlySet<OpenKind> = new Set<OpenKind>(["finding-no-quote", "findings-no-quote", "quote-no-source", "quote-too-short", "quote-no-copy", "quote-not-found"]);

/** The closing text for the items listed: the route block for items a to d, the quote block for items e to h, each only when present. */
export function closingText(items: OpenItem[]): string | null {
  const blocks: string[] = [];
  if (items.some((o) => !QUOTE_KINDS.has(o.kind))) blocks.push(CHECK_NUDGE);
  if (items.some((o) => QUOTE_KINDS.has(o.kind))) blocks.push(QUOTE_NUDGE);
  return blocks.length === 0 ? null : blocks.join("\n");
}

export function renderCheck(file: string, r: CheckResult): string {
  const lines = [`# web check file=${file} open=${r.open.length} brief=${r.brief === null ? "none" : `${r.brief.ticked}/${r.brief.total}`} quotes=${r.quotes.found}/${r.quotes.total} rows=${r.rows}`];
  for (const o of r.open) lines.push(o.line === null ? `- ${o.text}` : `- line ${o.line}: ${o.text}`);
  return lines.join("\n");
}
