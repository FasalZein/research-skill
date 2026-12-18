// web check, rules e to h: each finding carries a quote from its source, and the quote is in the saved copy
// of that source (spec "check"); rule i: its numbers and dates stand in that quote. Pure: report lines plus a lookup "source -> saved text or null" in, items out.

import { extractNumbers, numbersNotInQuotes } from "./numbers.ts";
import { allIn, parseAnswer, parseRefs, type Parsed } from "./refs.ts";

/**
 * Saved text of a source as written in the report (a URL or a local path); null when there is none;
 * { refused } when the file exists but may not serve as a source (the report itself), with the reason.
 */
export type Saved = string | null | { refused: string };
export type Lookup = (source: string) => Saved;

export type QuoteKind =
  | "finding-no-quote" // rule e: a list item
  | "findings-no-quote" // rule e: a findings section of tables or paragraphs with no quote at all
  | "quote-no-source" // rule f
  | "quote-too-short" // rule h: too short to prove anything
  | "quote-no-copy" // rule g
  | "quote-not-found" // rule h
  | "number-not-in-quote"; // rule i: a number or date of a finding that its quote does not hold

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
    .replace(/\\([!-/:-@[-`{-~])/g, "$1") // a Markdown backslash escape reads as its character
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

/** The parts of a quote between ellipses ("..." or "…"), normalised, empty parts dropped. */
function partsOf(quote: string): string[] {
  return quote.split(/\.\.\.|\u2026/).map(normalise).filter((p) => p !== "");
}

const WORD = /[\p{L}\p{N}]/u;
// Scripts written without spaces between words: a match may start or end next to their characters.
const NO_SPACE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const DIGIT = /\d/;

/**
 * True when a match of part p at index k of the page is not a piece of a longer word or number: where p
 * starts or ends with a letter or digit, the page character beyond it is no letter or digit (unless one
 * of the two is Han or kana, written without spaces), and a number does not run on with ",digit" or
 * ".digit" ("$100,000" is not found in "$100,000,000").
 */
function bounded(page: string, k: number, p: string): boolean {
  const first = p[0]!;
  const last = p[p.length - 1]!;
  const e = k + p.length;
  const before = page[k - 1] ?? " ";
  const after = page[e] ?? " ";
  const joins = (a: string, b: string) => WORD.test(a) && WORD.test(b) && !NO_SPACE.test(a) && !NO_SPACE.test(b);
  if (joins(before, first) || joins(last, after)) return false;
  if (DIGIT.test(first) && /[.,]/.test(before) && DIGIT.test(page[k - 2] ?? "")) return false;
  if (DIGIT.test(last) && /[.,]/.test(after) && DIGIT.test(page[e + 1] ?? "")) return false;
  return true;
}

/** True when every part of the quote between ellipses is in the normalised page as whole words, in order. */
export function quoteIn(normPage: string, quote: string): boolean {
  const parts = partsOf(quote);
  if (parts.length === 0) return false; // an empty quote quotes nothing
  let at = 0;
  for (const p of parts) {
    let k = normPage.indexOf(p, at);
    while (k !== -1 && !bounded(normPage, k, p)) k = normPage.indexOf(p, k + 1);
    if (k === -1) return false;
    at = k + p.length;
  }
  return true;
}

/**
 * True when the quote, or one of its ellipsis parts, is too short to prove anything: fewer than two words
 * and fewer than 8 characters that are not spaces ("yes", "5" and "d" are; "5 g/day" and "$0.09 per GB" are not).
 */
export function tooShort(quote: string): boolean {
  const parts = partsOf(quote);
  return parts.length === 0 || parts.some((p) => p.split(" ").filter((w) => WORD.test(w)).length < 2 && p.replace(/ /g, "").length < 8);
}

const QUOTE_MAX = 300;
function cutText(s: string, n = QUOTE_MAX): string {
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
// Where one quote body holds several quotes (v1 fixes): a closing mark, a join ("and", ";", ",", "/", "+",
// "&", "plus", "also"), a short label with a colon ("abstract:") or both, then an opening mark. Two quoted
// words with only a space between ("“ANT.” “ANT.”") stay one quote.
const JOIN = /["\u201d]\s*(?:(?:,|;|\/|\+|&|\band\b|\bplus\b|\balso\b)\s*(?:\p{L}[\p{L} ]{0,24}:\s*)?|\p{L}[\p{L} ]{0,24}:\s*)["\u201c]/giu;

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
    // Several quoted sentences after one quote: are several quotes, each looked up on its own. An empty
    // part of a joined quote ("valid" and "") stays a quote, so rule h reports it as too short.
    // A separately marked empty quote (quote: "") is a quote too (release review finding 18).
    quotes.push(...q.split(JOIN));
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

const isUrl = (s: string) => /^https?:\/\//i.test(s);

/**
 * A bare URL or path as matched, without what Markdown or prose puts after it: closing punctuation, a
 * table pipe, emphasis marks (an "_" only when one comes before it too) and an unbalanced ")".
 */
function trimBare(v: string, before: string): string {
  for (let prev = ""; prev !== v; ) {
    prev = v;
    v = v.replace(/[.,;:!?|*~]+$/, "");
    if (before === "_") v = v.replace(/_+$/, "");
    if (v.endsWith(")") && (v.match(/\(/g)?.length ?? 0) < (v.match(/\)/g)?.length ?? 0)) v = v.slice(0, -1);
  }
  return v;
}

/**
 * The sources a unit names, each exactly as written: Markdown link targets (a URL or a local path; a
 * target may hold balanced parentheses, or be written <...> to hold spaces, and may carry a "title"),
 * bare URLs and bare local paths (in backticks, bold or parentheses, or followed by punctuation).
 */
export function sourcesOf(rest: string): string[] {
  const out: string[] = [];
  const add = (v: string) => {
    if (v !== "" && !out.includes(v)) out.push(v);
  };
  // Link targets first; the text left over is searched for bare URLs and paths.
  let left = "";
  let i = 0;
  while (i < rest.length) {
    const j = rest.indexOf("](", i);
    if (j === -1) {
      left += rest.slice(i);
      break;
    }
    let k = j + 2;
    while (rest[k] === " ") k++;
    let target: string | null = null;
    let m = k;
    if (rest[k] === "<") {
      const e = rest.indexOf(">", k);
      if (e !== -1 && !rest.slice(k, e).includes("\n")) {
        target = rest.slice(k + 1, e);
        m = e + 1;
      }
    } else {
      let depth = 0;
      for (; m < rest.length; m++) {
        const c = rest[m]!;
        if (/\s/.test(c)) break;
        if (c === "(") depth++;
        else if (c === ")") {
          if (depth === 0) break;
          depth--;
        }
      }
      target = rest.slice(k, m);
    }
    if (target !== null) {
      while (rest[m] === " ") m++;
      if (rest[m] === '"') {
        const e = rest.indexOf('"', m + 1);
        if (e !== -1) m = e + 1;
        while (rest[m] === " ") m++;
      }
      if (rest[m] === ")") {
        if (isUrl(target) || isLocalPath(target)) add(target);
        left += rest.slice(i, j + 1) + " ";
        i = m + 1;
        continue;
      }
    }
    left += rest.slice(i, j + 2);
    i = j + 2;
  }
  const URL_RE = /https?:\/\/[^\s<>"'\]\[\x60]+/gi;
  for (const u of left.matchAll(URL_RE)) add(trimBare(u[0], left[u.index! - 1] ?? ""));
  const noUrls = left.replace(URL_RE, " ");
  for (const p of noUrls.matchAll(/(^|[\s(\x60*_])((?:~|\.{1,2})?\/[^\s\x60"'\]]+)/g)) {
    const v = trimBare(p[2]!, p[1]!);
    if (isLocalPath(v)) add(v);
  }
  return out;
}

const OWN = /(?:^|[\s(])own:/i;

/**
 * The numbers of the top-level numbered items under Key Findings or Key Claims: the same units the quote
 * rules read, so a nested numbered step belongs to its parent and names no finding of its own.
 */
export function findingIds(lines: string[], fenced: Set<number>, headings: Map<number, { level: number; title: string }>): Set<number> {
  const ids = new Set<number>();
  for (const u of units(lines, fenced, headings)) {
    const m = /^\s*(\d{1,9})[.)](?:\s|$)/.exec(u.text);
    if (u.finding && m) ids.add(Number(m[1]));
  }
  return ids;
}

// Words that make the number before them a quantity, not part of a name (Cost 3.4 kg, Price 2025 dollars).
const UNIT_AFTER = String.raw`%|percent\b|[kKmMbBtT]\b|thousand\b|million\b|billion\b|trillion\b|x\b|kg\b|g\b|mg\b|lb\b|GB\b|MB\b|TB\b|ms\b|s\b|h\b|hours?\b|days?\b|weeks?\b|months?\b|years?\b|USD\b|EUR\b|GBP\b|dollars?\b|euros?\b|pounds?\b|per\b|\/`;

const MONTH_WORDS = String.raw`(?:[Jj]an|[Ff]eb|[Mm]ar|[Aa]pr|[Mm]ay|[Jj]un|[Jj]ul|[Aa]ug|[Ss]ep|[Ss]ept|[Oo]ct|[Nn]ov|[Dd]ec)[a-z]*`;
// Capitalised words that are no name: function words, months, and words that lead a figure.
const NOT_NAMES = String.raw`(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An|All|Only|Over|Under|About|Around|Nearly|Almost|Approximately|Roughly|Some|Each|Every|Up|Top|Within|Between|With|Without|Total|Just|Than|Is|Are|Was|Were|Has|Have|Had|Findings?|Key|KF|USD|EUR|GBP|Q[1-4]|H[12]|FY|CY|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)`;

/**
 * Numbers that are part of a name, not figures (rule i): a version of three or more parts (Bun 1.4.4,
 * effect 4.2.1, v2.0.1), a two-part version right after a capitalised name (Gemini 1.5 Pro, Claude 3.5,
 * Python 3.12), a standard's number (ISO 27001, IEC 62304-1, RFC 9110, NIST SP 800-53, SOC 2, PCI DSS 4.0),
 * a legal instrument number (Regulation (EU) 2024/1689), and a reference to a part of a document
 * (Art. 53(1), Article 5(1)(b), § 12, Section 4.2, Recital 97, Annex III, Table 2, Figure 3, Item 1A).
 */
export const NAMED_NUMBERS = new RegExp(
  [
    String.raw`\b(?!\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}\b)v?\d+\.\d+\.\d+(?:[-.+][\w.]+)?\b`,
    String.raw`(?<=\b[A-Z][\p{L}]*[-\s])(?<!\b(?:USD|EUR|GBP)\s)v?\d+\.\d+\b(?!\.\d)(?!\s*(?:${UNIT_AFTER}))`,
    // final fixes: a model or product number of one to three digits right after a name (ChatQA 2, Llama 4,
    // Claude 3 Opus), not after a function word, a month or a sentence word that leads a figure (In 2, Over 300).
    // A plain capitalised word counts only inside a sentence (Reported 7 deaths. is a figure); a name with a
    // capital or digit inside, or in capitals (ChatQA, PMLR), counts anywhere.
    String.raw`(?<=(?:\b(?!${NOT_NAMES}\b)(?:[A-Z][\p{L}\p{N}]*[\p{Lu}\p{N}][\p{L}\p{N}]*)|(?<=[\p{L}\p{N},)]\s)(?!${NOT_NAMES}\b)[A-Z][\p{L}\p{N}]*)\s)\d{1,3}\b(?![.,/]\d|\s*[-–]\s*\d|\s+(?:${MONTH_WORDS})\b)(?!\s*(?:${UNIT_AFTER}))`,
    String.raw`\b(?:ISO(?:\/IEC)?|IEC|EN|RFC|NIST(?:\s+SP)?|SP|SOC|PCI(?:\s+DSS)?|IEEE|ECMA|ANSI|BS|FIPS|CWE|CVE)[\s-]+\d[\d.:-]*(?:\(\w+\))*`,
    String.raw`(?<=\b(?:Regulation|Directive|Decision|Reg\.|Dir\.|No\.?)\s*(?:\((?:EU|EC|EEC|Euratom)\)\s*)?)\d{2,4}\/\d{1,5}(?:\/(?:EU|EC|EEC))?\b`,
    String.raw`\b(?:19|20)\d{2}\/\d{1,5}(?:\/[A-Z]{2,4})?\b`,
    String.raw`\b\d{1,4}(?:\([0-9a-z]{1,4}\))+`,
    String.raw`(?:\b(?:[Aa]rts?|[Aa]rticles?|[Ss]ec|[Ss]ections?|[Pp]aras?|[Pp]aragraphs?|[Rr]ecitals?|[Aa]nnex(?:es)?|[Cc]hapters?|[Cc]lauses?|Rules?|[Tt]ables?|[Ff]ig|[Ff]igures?|[Aa]ppendix|Items?|Parts?|Schedules?|Titles?|Points?)\.?|§+)\s*\(?\d+[A-Za-z]?(?:\.\d+)*(?:\s*\([\w.]+\))*(?:\s*(?:,|and|to|-|–)\s*(?:\d+[A-Za-z]?(?:\.\d+)*(?:\s*\([\w.]+\))*|(?:\([\w.]+\))+))*`,
  ].join("|"),
  "gu",
);

const DATE_WORDS = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})`;
/**
 * Labels that name a source or a finding rather than state a figure (rule i, repair round part 2, from the
 * 40-item replay sample): an author-year or body-year label (Avgerinos 2018, Xu et al. 2024, EFSA 2024), a
 * document number (Amendment No. 2), and a page's
 * own date given as provenance (updated Nov 12, 2026; last updated 2026-12-14; dated ...; a date alone in
 * parentheses after a source).
 */
const SOURCE_LABELS = new RegExp(
  [
    String.raw`(?<=\b(?!(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An|Q[1-4]|H[12]|FY|CY|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)\b)[A-Z][\p{L}'’-]+(?:\s+et\s+al\.?)?(?:\s+and\s+[A-Z][\p{L}'’-]+)?\s)(?:19|20)\d{2}\b(?![\s-]*(?:%|-\d))(?!\s*(?:${UNIT_AFTER}))`,
    String.raw`\bNo\.\s*\d+`,
    String.raw`(?<=\b(?!(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An)\b)[A-Z][\p{L}\p{N}'’.-]*(?:\s+et\s+al\.?)?\s)\((?:19|20)\d{2}[a-z]?\)`,
    String.raw`\b(?:COM|SWD|C|JOIN)\s*\(\d{4}\)\s*\d+`,
    String.raw`(?<![\p{L}\p{N}])#\d+`,
    String.raw`\blines?\s+\d+(?:\s*(?:-|–|to|and)\s*\d+)?`,
    String.raw`\b[Aa]s\s+of\s+${DATE_WORDS}`,
    String.raw`\b(?:[Ll]ast\s+)?(?:[Uu]pdated|[Dd]ated|[Pp]ublished|[Mm]odified)(?:\s+on)?:?\s+${DATE_WORDS}`,
    String.raw`\(\s*${DATE_WORDS}\s*\)`,
    // v1 fixes: a consolidated text's version date ("the consolidated text of 27.07.2026", "Consolidated 27.07.2026 text").
    String.raw`\b[Cc]onsolidated(?:\s+(?:text|version))?(?:\s+(?:of|as\s+of|dated|at))?\s+${DATE_WORDS}`,
    // v1 fixes: a parenthesised year label after a lower-case word ("1M test (2026):"), not after a function word or a figure.
    String.raw`(?<=\b(?!(?:in|by|on|from|since|until|as|at|for|of|to|after|before|during|and|or|the|a|an)\b)\p{Ll}[\p{L}'’-]*\s)\((?:19|20)\d{2}[a-z]?\)`,
  ].join("|"),
  "gu",
);

/** A unit's own text with links and URLs taken out: where an authored own: marker is looked for. */
function authored(rest: string): string {
  return rest.replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, " ").replace(/https?:\/\/\S+/gi, " ");
}

// Where a reference to findings may start: a parenthesis not glued to a word ("(1 & 2)", not the "(1)" of
// "53(1)"), "see"/"cf." before an ID, or a finding word before an ID ("finding 7", "Key Findings 2 and 4", "KF 3").
const REF_START = /(?<![\p{L}\p{N}])(?:\(|(?:see|cf\.?)\s+(?=#?\d)|(?=(?:key\s+(?:findings?|claims?)|findings?|KF)\s*#?\d))/giu;

/** True when the references name at least one ID, no gap, and only findings the report has. */
function namesFindings(r: { refs: Parsed } | "malformed" | null, ids: Set<number>): r is { refs: Parsed; end: number } {
  return r !== null && r !== "malformed" && !r.refs.gap && (r.refs.numbers.size > 0 || r.refs.ranges.length > 0) && allIn(r.refs, ids);
}

/**
 * The text with its references to findings taken out (rule i). Each is read with the Brief check answer
 * grammar (refs.ts: "(1 & 2)", "(1; 2)", "(1—2)", "finding 2 and 4", "KF 3"), before names are taken out, and
 * removed only when every ID it names is a finding of the report: "(10000)" stays a figure when there is no
 * finding 10000, and so do a backwards range ("(5-3)") and "KF 99" when the report lacks finding 99.
 */
function withoutRefs(text: string, ids: Set<number>): string {
  let out = "";
  let from = 0;
  REF_START.lastIndex = 0;
  for (let m = REF_START.exec(text); m !== null; m = REF_START.exec(text)) {
    if (m.index < from) continue;
    let end = -1;
    if (m[0] === "(") {
      const close = text.indexOf(")", m.index);
      const inner = close === -1 ? "" : text.slice(m.index + 1, close).replace(/^\s*(?:see|cf\.?)\s+/i, "");
      const r = close === -1 ? null : parseAnswer(inner);
      if (namesFindings(r, ids) && inner.slice(r.end).trim() === "") end = close + 1;
    } else {
      const at = m.index + m[0].length;
      const r = parseRefs(text.slice(at), true);
      if (namesFindings(r, ids)) end = at + r.end;
    }
    if (end === -1) {
      if (m[0] === "") REF_START.lastIndex++;
      continue;
    }
    out += text.slice(from, m.index) + " ";
    from = end;
    REF_START.lastIndex = end;
  }
  return out + text.slice(from);
}

/** final fixes: a note on how a page prints something (renders the exponent as "1025"): the quoted string is what the page shows, not a figure. */
const RENDERED = /\b(?:renders?|rendered|rendering|prints?|printed|shows?|showed|shown|displays?|displayed|reads?|spells?|spelled|writes?|wrote|written)\b[^."“\n]{0,40}?["“][^"”\n]{1,40}["”]/gu;

/** "on <date>" where the date is the day the report was written: when the fact was read, not a claim. */
const ON_DATE = new RegExp(String.raw`\b[Oo]n\s+(${DATE_WORDS})`, "gu");

/** The claim text of a finding for rule i: no list marker, quotes, links, URLs, paths, finding references or read dates. */
function claimText(rest: string, ids: Set<number>, today: string | null): string {
  const plain = rest
    .replace(ON_DATE, (m, d: string) => (today !== null && extractNumbers(d).some((t) => t.key === "d:" + today) ? " " : m))
    .replace(/^\s*(?:[-*+]|\d{1,9}[.)])\s/, " ")
    .replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, " ")
    .replace(/https?:\/\/\S+/gi, " ");
  // Finding references before names: "KF 2" is a reference when finding 2 exists, a figure when not.
  return withoutRefs(plain, ids)
    .replace(NAMED_NUMBERS, " ")
    .replace(RENDERED, " ")
    .replace(/\barXiv:?\s*\d{4}\.\d{4,5}(?:v\d+)?\b|\b10\.\d{4,9}\/\S+/gi, " ") // arXiv IDs (named as such) and DOIs name a source
    .replace(SOURCE_LABELS, " ")
    .replace(/(^|[\s(`])(?:~|\.{1,2})?\/[^\s`)]+/g, "$1 ")
    .replace(/\b(?:read|accessed|retrieved|fetched|checked)(?: on)?:?\s+(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?\s*(?:UTC|Z)?)?/gi, " ");
}

export function checkQuotes(lines: string[], fenced: Set<number>, headings: Map<number, { level: number; title: string }>, lookup: Lookup, today: string | null = null, mask: (s: string) => string = (s) => s): QuoteResult {
  // Each diagnostic is masked before it is cut; the quotes themselves are compared as written.
  const cut = (s: string, n?: number) => cutText(mask(s), n);
  const items: QuoteItem[] = [];
  let found = 0;
  let total = 0;
  const pages = new Map<string, Saved>();
  const saved = (src: string): Saved => {
    if (!pages.has(src)) {
      const t = lookup(src);
      pages.set(src, typeof t === "string" ? normalise(t) : t);
    }
    return pages.get(src)!;
  };
  const page = (src: string): string | null => {
    const t = saved(src);
    return typeof t === "string" ? t : null;
  };
  const why = (src: string): string => {
    const t = saved(src);
    if (t !== null && typeof t === "object") return src + ": " + t.refused;
    return isUrl(src) ? "no saved copy of " + src + ": web fetch " + src : "file not found: " + src;
  };
  const all = units(lines, fenced, headings);
  const ids = findingIds(lines, fenced, headings);
  // Rule e, section case: a findings section that holds text but no list item and no quote anywhere (its
  // findings are tables or paragraphs) is one item. A section with list items is covered item by item.
  for (const s of new Set(all.flatMap((u) => (u.section === null ? [] : [u.section])))) {
    const inSec = all.filter((u) => u.section === s);
    // An own: marker counts only in the unit's authored text: not inside a quote, a link or a URL.
    if (!inSec.some((u) => u.finding) && !inSec.some((u) => { const x = extractQuotes(u.text); return x.quotes.length > 0 || OWN.test(authored(x.rest)); })) {
      items.push({ kind: "findings-no-quote", line: s + 1, text: "Key Findings carries no quote: give each finding its source and a quote, or mark it own:" });
    }
  }
  for (const u of all) {
    const { quotes, rest } = extractQuotes(u.text);
    const line = u.start + 1;
    const first = u.text.split("\n")[0]!;
    if (u.finding && quotes.length === 0 && !OWN.test(authored(rest))) {
      items.push({ kind: "finding-no-quote", line, text: cut("finding without a quote or own: " + first) });
    }
    if (quotes.length === 0) continue;
    if (u.finding && !OWN.test(authored(rest))) {
      const missing = numbersNotInQuotes(claimText(rest, ids, today), quotes, authored(rest));
      if (missing.length > 0) items.push({ kind: "number-not-in-quote", line, text: cut("finding states " + missing.join(", ") + " but its quote does not: quote the sentence that holds each, or mark the finding own: with its inputs") });
    }
    const sources = sourcesOf(rest);
    for (const q of quotes) {
      total++;
      const qs = '"' + cut(q, 80) + '"';
      if (sources.length === 0) {
        items.push({ kind: "quote-no-source", line, text: "quote without a source in its item: " + qs });
        continue;
      }
      if (tooShort(q)) {
        items.push({ kind: "quote-too-short", line, text: "quote too short to check: " + qs + "; copy the sentence from the page, at least two words" });
        continue;
      }
      const saved = sources.filter((s) => page(s) !== null);
      const missing = sources.filter((s) => page(s) === null);
      if (saved.some((s) => quoteIn(page(s)!, q))) {
        found++;
        continue;
      }
      const fix = missing.map(why).join("; ");
      if (saved.length === 0) items.push({ kind: "quote-no-copy", line, text: cut(fix + " (for the quote " + qs + ")") });
      else items.push({ kind: "quote-not-found", line, text: cut("quote not in the saved copy of " + saved.join(", ") + ": " + qs + (fix ? "; " + fix : "")) });
    }
  }
  return { items, found, total };
}

export const QUOTE_NUDGE =
  'For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted. A number or date a finding states stands in its quote; one computed or taken from elsewhere makes the finding own: with its inputs.';
