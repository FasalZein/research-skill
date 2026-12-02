// web check: what a research report still leaves open (spec "check"). Pure: report text in, open items out.

/** Why a line of the report is open work. */
export type OpenKind =
  | "no-gap-pass" // rule a: no "Gap pass" heading
  | "gap-pass-empty" // a "Gap pass" heading with no table and no "none"
  | "row" // rule b: a gap pass row whose second route is empty or was not taken
  | "gaps-line"; // rule c: a line under a "Gaps" heading that says something was not read

export interface OpenItem {
  kind: OpenKind;
  /** 1-based line number in the report; null for the missing-section item. */
  line: number | null;
  /** The row or line quoted, cut at QUOTE_MAX characters; for no-gap-pass a fixed sentence. */
  text: string;
}

export interface CheckResult {
  open: OpenItem[];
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
const GAPS = /^gaps/i;

export function checkReport(report: string): CheckResult {
  const lines = report.split(/\r?\n/);
  const hs = headings(lines);
  const open: OpenItem[] = [];
  let rows = 0;

  const passIdx = hs.flatMap((h, k) => (GAP_PASS.test(h.title) ? [k] : []));
  if (passIdx.length === 0) {
    open.push({ kind: "no-gap-pass", line: null, text: 'no "## Gap pass" section: give each open item a row with a first and a second route' });
  }
  for (const k of passIdx) {
    const b = body(lines, hs, k);
    const tableLines = b.filter((x) => x.text.trim().startsWith("|"));
    if (tableLines.length === 0) {
      if (!/\bnone\b/i.test(b.map((x) => x.text).join("\n"))) {
        open.push({ kind: "gap-pass-empty", line: hs[k]!.line + 1, text: cut(`${lines[hs[k]!.line]} has no table and does not say "none"`) });
      }
      continue;
    }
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
  return { open, rows };
}

export const CHECK_NUDGE =
  'Each line above is work this run can still do. Take each by a route not used yet: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). Put what you find in the report. Where the second route also fails, write that route and what it returned in the row. Then run web check again: the report is done when it prints open=0.';

export function renderCheck(file: string, r: CheckResult): string {
  const lines = [`# web check file=${file} open=${r.open.length} rows=${r.rows}`];
  for (const o of r.open) lines.push(o.line === null ? `- ${o.text}` : `- line ${o.line}: ${o.text}`);
  return lines.join("\n");
}
