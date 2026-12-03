// web check, rules e to h: each finding carries a quote from its source, and the quote is in the saved copy
// of that source (spec "check"). Pure: report lines plus a lookup "source -> saved text or null" in, items out.

/** Saved text of a source as written in the report (a URL or a local path), or null when there is none. */
export type Lookup = (source: string) => string | null;

export type QuoteKind =
  | "finding-no-quote" // rule e: a list item
  | "findings-no-quote" // rule e: a findings section of tables or paragraphs with no quote at all
  | "quote-no-source" // rule f
  | "quote-no-copy" // rule g
  | "quote-not-found"; // rule h

export interface QuoteItem {
  kind: QuoteKind;
  /** 1-based line of the list item or line that holds the finding or quote. */
  line: number;
  text: string;
}

export interface QuoteResult {
  items: QuoteItem[];
  found: number;
  total: number;
}

/**
 * The normal form both the quote and the page are compared in: link syntax read as its text, case,
 * non-breaking spaces, straight and curly quotation marks and apostrophes (all made '), hyphens and
 * dashes (all made -), Markdown emphasis marks (* and _) and table pipes dropped, whitespace runs made one space.
 */
export function normalise(s: string): string {
  return s
    .replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, "$1")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/["'\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f\u2032\u2033\u00ab\u00bb]/g, "'")
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/[*_]/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

/** True when every part of the quote between ellipses ("..." or "…") is in the normalised page, in order. */
export function quoteIn(normPage: string, quote: string): boolean {
  const parts = quote.split(/\.\.\.|\u2026/).map(normalise).filter((p) => p !== "");
  if (parts.length === 0) return false; // an empty quote quotes nothing
  let at = 0;
  for (const p of parts) {
    const k = normPage.indexOf(p, at);
    if (k === -1) return false;
    at = k + p.length;
  }
  return true;
}

const QUOTE_MAX = 300;
function cut(s: string, n = QUOTE_MAX): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1) + "\u2026" : one;
}

const LIST = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
const ATX = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const FINDINGS = /^key (?:findings|claims)/i;

/** A list item with its continuation and nested lines, or a single line outside any list item. */
interface Unit {
  /** 0-based index of the first line. */
  start: number;
  text: string;
  /** A top-level list item under a Key Findings or Key Claims heading. */
  finding: boolean;
  /** 0-based line of the Key Findings or Key Claims heading whose section holds this unit, or null. */
  section: number | null;
}

function indentOf(ws: string): number {
  return ws.replace(/\t/g, "    ").length;
}

/** Splits the report into units. headings maps the line index of each heading (outside fences) to its level and normalised title. */
function units(lines: string[], fenced: Set<number>, headings: Map<number, { level: number; title: string }>): Unit[] {
  const out: Unit[] = [];
  let cur: (Unit & { indent: number; parts: string[] }) | null = null;
  let findingsLevel: number | null = null; // level of the Key Findings heading whose section we are in
  let section: number | null = null;
  let prevBlank = false;
  const close = () => {
    if (cur) out.push({ start: cur.start, text: cur.parts.join("\n"), finding: cur.finding, section: cur.section });
    cur = null;
  };
  lines.forEach((l, i) => {
    if (fenced.has(i)) return;
    const h = headings.get(i);
    if (h || ATX.test(l)) {
      close();
      if (h) {
        if (findingsLevel !== null && h.level <= findingsLevel) findingsLevel = section = null;
        if (FINDINGS.test(h.title)) {
          findingsLevel = h.level;
          section = i;
        }
      }
      prevBlank = false;
      return;
    }
    const blank = l.trim() === "";
    const m = LIST.exec(l);
    if (m && (cur === null || indentOf(m[1]!) <= cur.indent)) {
      close();
      cur = { start: i, text: "", finding: findingsLevel !== null, section, indent: indentOf(m[1]!), parts: [l] };
    } else if (cur !== null && !blank && (m || /^\s/.test(l) || !prevBlank)) {
      cur.parts.push(l); // nested item, indented continuation, or a lazy continuation line
    } else if (!blank) {
      close();
      out.push({ start: i, text: l, finding: false, section });
    }
    prevBlank = blank;
  });
  close();
  return out;
}

const OPEN_MARK = /["\u201c]/;
const CLOSE_MARK = /["\u201d]/g;

/**
 * The quotes of a unit and the unit text with them taken out. A quote is "quote:" followed by a straight
 * or curly double quotation mark; it ends at the last straight or curly double quotation mark before the
 * next "quote:" or the end of the unit, so it may hold double quotation marks itself.
 */
export function extractQuotes(text: string): { quotes: string[]; rest: string } {
  const quotes: string[] = [];
  let rest = "";
  let pos = 0;
  const re = /\bquote:\s*/gi;
  const starts: Array<{ at: number; body: number }> = [];
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    if (OPEN_MARK.test(text[m.index + m[0].length] ?? "")) starts.push({ at: m.index, body: m.index + m[0].length + 1 });
  }
  starts.forEach((s, k) => {
    const limit = k + 1 < starts.length ? starts[k + 1]!.at : text.length;
    const seg = text.slice(s.body, limit);
    let end = -1;
    for (let m = CLOSE_MARK.exec(seg); m !== null; m = CLOSE_MARK.exec(seg)) end = m.index;
    CLOSE_MARK.lastIndex = 0;
    const q = end === -1 ? seg : seg.slice(0, end);
    quotes.push(q);
    rest += text.slice(pos, s.at) + " ";
    pos = s.body + (end === -1 ? seg.length : end + 1);
  });
  rest += text.slice(pos);
  return { quotes, rest };
}

/** A local path: starts with "/", "~/", "./" or "../" (bare, or as a link target). */
export function isLocalPath(s: string): boolean {
  return /^(?:~|\.{1,2})?\/[^\s/]/.test(s);
}

/** The sources a unit names: Markdown link targets (URL or local path), bare URLs and bare local paths. */
export function sourcesOf(rest: string): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    let v = s.replace(/[.,;:!?]+$/, "");
    while (v.endsWith(")") && (v.match(/\(/g)?.length ?? 0) < (v.match(/\)/g)?.length ?? 0)) v = v.slice(0, -1);
    if (v !== "" && !out.includes(v)) out.push(v);
  };
  const withoutLinks = rest.replace(/\[[^\]\n]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, target: string) => {
    if (/^https?:\/\//i.test(target) || isLocalPath(target)) add(target);
    return " ";
  });
  for (const m of withoutLinks.matchAll(/https?:\/\/[^\s<>"'\]\[]+/gi)) add(m[0]);
  const noUrls = withoutLinks.replace(/https?:\/\/[^\s<>"'\]\[]+/gi, " ");
  for (const m of noUrls.matchAll(/(?:^|[\s(\x60])((?:~|\.{1,2})?\/[^\s)\x60"'\]]+)/g)) if (isLocalPath(m[1]!)) add(m[1]!);
  return out;
}

const OWN = /(?:^|[\s(])own:/i;

export function checkQuotes(lines: string[], fenced: Set<number>, headings: Map<number, { level: number; title: string }>, lookup: Lookup): QuoteResult {
  const items: QuoteItem[] = [];
  let found = 0;
  let total = 0;
  const pages = new Map<string, string | null>();
  const page = (src: string): string | null => {
    if (!pages.has(src)) {
      const t = lookup(src);
      pages.set(src, t === null ? null : normalise(t));
    }
    return pages.get(src)!;
  };
  const all = units(lines, fenced, headings);
  // Rule e, section case: a findings section that holds text but no list item and no quote anywhere (its
  // findings are tables or paragraphs) is one item. A section with list items is covered item by item.
  for (const s of new Set(all.flatMap((u) => (u.section === null ? [] : [u.section])))) {
    const inSec = all.filter((u) => u.section === s);
    if (!inSec.some((u) => u.finding) && !inSec.some((u) => extractQuotes(u.text).quotes.length > 0 || OWN.test(u.text))) {
      items.push({ kind: "findings-no-quote", line: s + 1, text: "Key Findings carries no quote: give each finding its source and a quote, or mark it own:" });
    }
  }
  for (const u of all) {
    const { quotes, rest } = extractQuotes(u.text);
    const line = u.start + 1;
    const first = u.text.split("\n")[0]!;
    if (u.finding && quotes.length === 0 && !OWN.test(u.text)) {
      items.push({ kind: "finding-no-quote", line, text: cut("finding without a quote or own: " + first) });
    }
    if (quotes.length === 0) continue;
    const sources = sourcesOf(rest);
    for (const q of quotes) {
      total++;
      const qs = '"' + cut(q, 80) + '"';
      if (sources.length === 0) {
        items.push({ kind: "quote-no-source", line, text: "quote without a source in its item: " + qs });
        continue;
      }
      const saved = sources.filter((s) => page(s) !== null);
      const missing = sources.filter((s) => page(s) === null);
      if (saved.some((s) => quoteIn(page(s)!, q))) {
        found++;
        continue;
      }
      const fix = missing.map((s) => (/^https?:/i.test(s) ? "no saved copy of " + s + ": web fetch " + s : "file not found: " + s)).join("; ");
      if (saved.length === 0) items.push({ kind: "quote-no-copy", line, text: cut(fix + " (for the quote " + qs + ")") });
      else items.push({ kind: "quote-not-found", line, text: cut("quote not in the saved copy of " + saved.join(", ") + ": " + qs + (fix ? "; " + fix : "")) });
    }
  }
  return { items, found, total };
}

export const QUOTE_NUDGE =
  'For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted.';
