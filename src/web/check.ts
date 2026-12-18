// web check: what a research report still leaves open (spec "check"). Pure: report text and a lookup of saved pages in, open items out.
import { checkQuotes, findingIds, type Lookup, QUOTE_NUDGE, type QuoteKind } from "./quotes.ts";
import { parseAnswer } from "./refs.ts";

/** Why a line of the report is open work. */
export type OpenKind =
  | "no-brief-check" // rule a: no "Brief check" heading
  | "brief-empty" // rule d: a Brief check section with no task-list line
  | "brief-unticked" // rule d: an unticked task-list line under Brief check
  | "brief-unlinked" // rule d2: a ticked Brief check line that names no finding number and no gap, or a number no finding has
  | "gap-no-row" // rule d3: a Brief check line ticked as gap that no Gap pass row names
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

function cutText(s: string): string {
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

/** A header cell as compared: its value in lower case, letters and spaces only. */
function headKey(c: string): string {
  return cellValue(c).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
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
/** What a ticked Brief check line names: single finding IDs, ranges (each ID inside one is named), gap. */
export interface TickRefs {
  numbers: number[];
  ranges: Array<[number, number]>;
  gap: boolean;
  /** The text the answer was read from, or null when the line holds no answer. */
  answer: string | null;
  /** The line's own words before its answer (what the brief asked for); notes after the answer are not part of it. */
  item: string;
}

// Where an answer may start inside a line: an opening parenthesis, "gap", a finding word or "#".
const ANSWER_START = /^(?:\(|gaps?(?![\p{L}])|(?:(?:key\s+)?(?:findings?|claims?)|KF)\s*#?\d|#\d)/iu;

/**
 * The answer of a ticked Brief check line. The answer region is the text after the last colon outside
 * parentheses that a space follows ("FY results (2025): (1)" names 1, "issue #292: gap" says gap), else
 * the whole line. The answer starts at the start of the region (after a colon), at "(", "gap", a finding
 * word or "#", or after a dash, and is parsed whole by parseAnswer. A region that opens with an ID-like
 * token must be an answer there ("6a, #1" names nothing). A candidate that starts as an answer and breaks
 * ("Key Findings 3-2", "KF 6a", "(2-1)") ends the search: the line names nothing, and no later "#1" is
 * salvaged from it (release review finding 17). Anything else names nothing: "TL;DR", "section 7".
 */
export function tickRefs(text: string): TickRefs {
  const after = text.replace(TASK, "").replace(/[*_`]/g, "").trim();
  let colon = -1;
  let depth = 0;
  for (let i = 0; i < after.length; i++) {
    const c = after[i]!;
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ":" && depth === 0 && (i + 1 === after.length || /\s/.test(after[i + 1]!))) colon = i;
  }
  const label = colon === -1 ? "" : after.slice(0, colon).trim();
  const lead = colon === -1 ? 0 : colon + 1;
  const region = after.slice(lead).replace(/^\s+/, "");
  const none: TickRefs = { numbers: [], ranges: [], gap: false, answer: null, item: colon === -1 ? after : label };
  for (let i = 0; i < region.length; i++) {
    if (i > 0 && !/[\s(]/.test(region[i - 1]!) && region[i] !== "(") continue;
    const before = region.slice(0, i);
    const dashed = /[—–→=-]\s*$/.test(before);
    const atStart = i === 0 && (colon !== -1 || ANSWER_START.test(region) || /^#?\d/.test(region));
    if (!atStart && !dashed && !ANSWER_START.test(region.slice(i))) continue;
    const r = parseAnswer(region.slice(i));
    if (r === "malformed") return none;
    if (r) {
      const words = [label, before.replace(/[—–→=-]\s*$/, "").trim()].filter((x) => x !== "").join(" ");
      return { numbers: [...r.refs.numbers].sort((x, y) => x - y), ranges: r.refs.ranges, gap: r.refs.gap, answer: region.slice(i, i + r.end).trim(), item: words };
    }
    // After a colon, a region that opens with an ID-like token is a malformed answer, not prose before one.
    if (i === 0 && colon !== -1 && /^#?\d/.test(region)) return none;
  }
  return none;
}

/** The IDs a tick names that no finding has, at most five. */
function unknownIds(refs: TickRefs, ids: Set<number>): number[] {
  const out = refs.numbers.filter((n) => !ids.has(n));
  for (const [lo, hi] of refs.ranges) {
    for (let n = lo; n <= hi && out.length < 5; n++) if (!ids.has(n) && !out.includes(n)) out.push(n);
  }
  return out.slice(0, 5);
}

const STOP = new Set(["the", "and", "for", "with", "from", "gap", "gaps", "not", "any", "are", "was", "its", "this", "that", "per", "all", "each", "what", "which", "how", "does", "did", "has", "have", "into", "over", "under"]);
/** Letter-only words of three or more letters, same normal form on both sides (underscores and digits split words). */
function words(s: string): Set<string> {
  return new Set((s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length >= 3 && !STOP.has(w)));
}
/** A label compared whole: lower case, letters and digits only. */
function labelKey(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
// A deliverable ID, with the brief it belongs to when a merge of several briefs qualifies it: "D3", "B2-D3",
// "2.D3". The whole ID is compared, so B1-D1 and B2-D1 are different deliverables (release review finding 10).
const DELIVERABLE = /(?<![\p{L}\p{N}._-])((?:[\p{L}\p{N}]+[-.])?)D(\d{1,4})(?![\p{L}\p{N}])/u;
/** The deliverable ID of a tick or row, compared whole (case of the brief prefix ignored), or null. */
function deliverableId(s: string): string | null {
  const m = DELIVERABLE.exec(s);
  return m ? m[1]!.toLowerCase().replace(/\.$/, "-") + "D" + Number(m[2]) : null;
}

/**
 * Rule d3: the Gap pass row a gap tick names. A deliverable ID ("D3", "B2-D3") on the tick binds it to the
 * rows with the same whole ID; else a row whose first cell equals the tick's item as a whole label ("net_income",
 * "EU"); else a row whose first cell shares a letter word of three or more letters with the item (a
 * heuristic: "Paris wages" also matches "Paris rent").
 */
function gapRowMatches(item: string, rows: string[]): boolean {
  const d = deliverableId(item);
  if (d !== null) return rows.some((r) => deliverableId(r) === d);
  const key = labelKey(item);
  if (key !== "" && rows.some((r) => labelKey(r) === key)) return true;
  const mine = words(item);
  return rows.some((r) => [...words(r)].some((w) => mine.has(w)));
}

/** today: the day of the check (YYYY-MM-DD); an "on <date>" of that day is an observation date (rule i). */
export function checkReport(report: string, lookup: Lookup = NO_PAGES, opts: { today?: string; mask?: (s: string) => string } = {}): CheckResult {
  // Diagnostics are masked before they are cut (output masking cannot recognise part of a key); evidence is compared unmasked.
  const mask = opts.mask ?? ((s: string) => s);
  const cut = (s: string) => cutText(mask(s));
  const lines = report.split(/\r?\n/);
  const fenced = fencedLines(lines);
  const hs = headings(lines, fenced);
  const open: OpenItem[] = [];
  let rows = 0;

  let ticked = 0;
  let total = 0;
  const briefIdx = hs.flatMap((h, k) => (BRIEF_CHECK.test(h.title) ? [k] : []));
  const headMap = new Map(hs.map((h) => [h.line, { level: h.level, title: h.title }]));
  // Numbers of the top-level numbered items under Key Findings (or Key Claims): what a tick may point at.
  const findingNumbers = findingIds(lines, fenced, headMap);
  // Gap pass rows (rule b) are read first: a gap tick (rule d3) must name one of them.
  const rowItems: string[] = [];
  const rowOpen: OpenItem[] = [];
  for (const k of hs.flatMap((h, k) => (GAP_PASS.test(h.title) ? [k] : []))) {
    // Each table on its own: its first row is the header (a separator row after it is skipped, and none is
    // needed), the rest are data rows. A route column is found by its header (an exact "First route" /
    // "Second route" first, then a header holding the phrase), else by position (second and third column).
    for (const table of tables(body(lines, fenced, hs, k))) {
      const header = splitRow(table[0]!.text).map(headKey);
      const pick = (p: string) => {
        const exact = header.indexOf(p);
        return exact !== -1 ? exact : header.findIndex((c) => c.includes(p));
      };
      const col = pick("second route");
      const firstCol = pick("first route");
      for (const x of table.slice(1)) {
        if (SEPARATOR.test(x.text)) continue;
        const cells = splitRow(x.text);
        // "| None | — | — | — |": the template's "or None" written as a row, not a gap.
        if (/^none$/i.test(cellValue(cells[0] ?? ""))) continue;
        rows++;
        rowItems.push(cellValue(cells[0] ?? ""));
        const cell = cellValue(cells[col === -1 ? 2 : col] ?? "");
        const first = cellValue(cells[firstCol === -1 ? 1 : firstCol] ?? "");
        // Both routes must have been taken: a first-route cell that says "not run", or a first-route column
        // named in the header and left empty, is as open as a second one.
        if (EMPTY_CELL.test(cell) || ROUTE_NOT_TAKEN.test(cell) || FIRST_ROUTE_NOT_TAKEN.test(first) || (firstCol !== -1 && EMPTY_CELL.test(first))) rowOpen.push({ kind: "row", line: x.i + 1, text: cut(x.text) });
      }
    }
  }

  if (briefIdx.length === 0) {
    open.push({ kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" });
  }
  const briefTasks = briefIdx.map((k) =>
    body(lines, fenced, hs, k).flatMap((x) => {
      const m = TASK.exec(x.text);
      return m ? [{ ...x, ticked: m[1] !== " " }] : [];
    }),
  );
  // A deliverable ID on two Brief check lines: a merge that kept each brief's numbering (B1's D1 and B2's
  // D1), so no Gap pass row can tell the two apart (rule d3).
  const idLines = new Map<string, number>();
  for (const t of briefTasks.flat()) {
    const d = deliverableId(t.text.replace(TASK, ""));
    if (d !== null) idLines.set(d, (idLines.get(d) ?? 0) + 1);
  }
  briefIdx.forEach((k, n) => {
    const tasks = briefTasks[n]!;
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
      if (refs.numbers.length === 0 && refs.ranges.length === 0 && !refs.gap) {
        open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + "  ← end the line with the finding that answers it, as : (3) or : (1-3, 5), or : gap") });
        continue;
      }
      const unknown = unknownIds(refs, findingNumbers);
      if (unknown.length > 0) open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + (findingNumbers.size === 0 ? "  ← the report has no numbered finding: number the Key Findings items 1., 2., ..." : "  ← no finding numbered " + unknown.join(", "))) });
      if (refs.gap) {
        const d = deliverableId(refs.item);
        if (d !== null && (idLines.get(d) ?? 0) > 1) open.push({ kind: "gap-no-row", line: t.i + 1, text: cut(t.text + "  ← " + d + " is on " + idLines.get(d) + " Brief check lines, so no Gap pass row can tell them apart: give each brief's deliverables their own IDs (B1-D1, B2-D1) in ticks and rows") });
        else if (!gapRowMatches(refs.item, rowItems)) open.push({ kind: "gap-no-row", line: t.i + 1, text: cut(t.text + "  ← ticked as gap, but no Gap pass row names it: add the row with both routes and what each returned") });
      }
    }
  });

  // A missing or empty Gap pass is not an item: a report with every brief line ticked and no gap needs no table.
  open.push(...rowOpen);
  hs.forEach((h, k) => {
    if (!GAPS.test(h.title)) return;
    for (const x of body(lines, fenced, hs, k)) {
      if (PAGE_NOT_READ.test(x.text)) open.push({ kind: "gaps-line", line: x.i + 1, text: cut(x.text) });
    }
  });
  const q = checkQuotes(lines, fenced, headMap, lookup, opts.today ?? null, mask);
  open.push(...q.items);
  open.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { open, brief: briefIdx.length === 0 ? null : { ticked, total }, rows, quotes: { found: q.found, total: q.total } };
}

export const CHECK_NUDGE =
  'Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.';

const QUOTE_KINDS: ReadonlySet<OpenKind> = new Set<OpenKind>(["finding-no-quote", "findings-no-quote", "quote-no-source", "quote-too-short", "quote-no-copy", "quote-not-found", "number-not-in-quote"]);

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
