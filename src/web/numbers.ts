// web check, rule i (research-skill v1 repair): every number and date in a Key Findings item stands in that
// item's quote, or the item is marked own: with its inputs. Pure: text in, number and date tokens out.

import { isCalendarDay } from "./calendar.ts";

/** A number or a date as written, with the key two spellings of one value share. */
export interface NumToken {
  raw: string;
  kind: "number" | "date";
  /**
   * "d:YYYY-MM-DD" for a date; "x:<raw, lower case>" for a date written with a month and day in range that
   * no calendar has (2026-02-30, 31 April 2026): only the same spelling holds it; "n:<sign><digits>e<exponent><unit>" for a number: the exact signed decimal
   * value (multipliers applied, grouping commas dropped, no rounding) and "%" for a percentage, so 34% and
   * 34 are different values.
   */
  key: string;
  /** Offset of raw in the text it was read from. */
  at: number;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?`;
const ISO = /(?<![\p{L}\p{N}])(\d{4})-(\d{2})-(\d{2})(?=T\d|[^\p{L}\p{N}]|$)/gu;
const DMY = new RegExp(String.raw`(?<![\p{L}\p{N}])(\d{1,2})(?:st|nd|rd|th)?\s+${MON},?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
const MDY = new RegExp(String.raw`(?<![\p{L}\p{N}])${MON}\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
// Day.month.year as European documents write it: "19.11.2025".
const DOTTED = /(?<![\p{L}\p{N}.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\p{N}]|\.\d)/gu;
// Day/month/year ("24/07/2026"); month/day/year when the second part is over 12 ("07/24/2026").
const SLASHED = /(?<![\p{L}\p{N}/.])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\p{N}/]|\.\d)/gu;
const MULT_WORDS = "[Tt]housand|[Mm]illion|[Bb]illion|[Tt]rillion|bn|mn|BN|MN";
// A number: an optional unary minus (one not after a letter or digit, so 70-78 is a range), an optional
// currency sign, grouped (1,234) or plain digits or none before a decimal part ($.5 is 0.5), an optional decimal part, an optional multiplier or
// percent (any case), an optional unit written onto it (2GB). Not part of an identifier: no letter or
// letter-hyphen before the digits (S-1, GPT-4, Q3, v5), no letter after them other than a multiplier or
// unit (424B4), no digit-hyphen-capital (8-K).
const NUM = new RegExp(
  String.raw`(?:(?<![\p{L}\p{N}])([-−]))?[$€£]?(?<![\p{L}\p{N}_]|\p{L}-|\d[.,])(\d{1,3}(?:,\d{3})+|\d+|(?=\.\d))(\.\d+)?(?:\s?(%|[Pp]ercent\b|[Pp]er cent\b|(?:${MULT_WORDS})\b|[kKmMbBtT](?![\p{L}\p{N}])))?(?:(?:[KMGTP]i?B|kb|[kKMG]Hz|ms|vCPU|CPU|CU|px|kg|mg|ml|km|cm|mm|h|s|x)(?![\p{L}\p{N}]))?(?![\p{L}\p{N}]|[.,]\d|-\p{Lu})`,
  "gu",
);
const MULT = new Map<string, number>([["k", 3], ["thousand", 3], ["m", 6], ["mn", 6], ["million", 6], ["b", 9], ["bn", 9], ["billion", 9], ["t", 12], ["trillion", 12]]);
const UNITS = new Map<string, number>(Object.entries({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }));
const TENS = new Map<string, number>(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }));
const SCALES = new Map<string, number>([["thousand", 3], ["million", 6], ["mn", 6], ["billion", 9], ["bn", 9], ["trillion", 12]]);
const WORD_NAMES = [...UNITS.keys(), ...TENS.keys(), "hundred", ...SCALES.keys()].join("|");
// A run of number words joined by spaces, hyphens or "and" ("one hundred and five", "twenty-nine", "two
// thousand three hundred"), then an optional percent ("twenty-five percent"). The run is read into whole
// quantities by wordQuantities, so "one hundred and five" gives 105 only, not 100 and 5.
const WORD_RUN = new RegExp(
  String.raw`(?<![\p{L}\p{N}-])(?:${WORD_NAMES})(?:(?:-|\s+|\s+and\s+)(?:${WORD_NAMES}))*(?![\p{L}\p{N}]|-\p{L})(\s*%|\s+per\s?cent(?![\p{L}]))?`,
  "giu",
);

interface WordQuantity {
  /** Offsets of the quantity's first and last word in the run. */
  start: number;
  end: number;
  value: number;
  words: number;
}

/** The whole quantities of a run of number words, in order; words that start no quantity are skipped. */
function wordQuantities(run: string): WordQuantity[] {
  const toks = [...run.matchAll(/\p{L}+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index!, end: m.index! + m[0].length }));
  const unit = (i: number, max: number) => {
    const v = toks[i] === undefined ? undefined : UNITS.get(toks[i]!.w);
    return v !== undefined && v <= max ? v : undefined;
  };
  // Below 100: a unit or teen (1-19), or a tens word with an optional unit after it.
  const sub100 = (i: number): { v: number; next: number } | null => {
    const u = unit(i, 19);
    if (u !== undefined && u > 0) return { v: u, next: i + 1 };
    const t = toks[i] === undefined ? undefined : TENS.get(toks[i]!.w);
    if (t === undefined) return null;
    const after = unit(i + 1, 9);
    return after !== undefined && after > 0 ? { v: t + after, next: i + 2 } : { v: t, next: i + 1 };
  };
  // "and" may join only where a quantity goes on: after "hundred" or a scale word.
  const andThen = <T,>(i: number, f: (j: number) => T | null): T | null => f(i) ?? (toks[i]?.w === "and" ? f(i + 1) : null);
  // Below 1000: [unit] hundred [and] [below 100], or below 100 (zero included).
  const group = (i: number): { v: number; next: number } | null => {
    if (toks[i]?.w === "zero") return { v: 0, next: i + 1 };
    if (toks[i]?.w === "hundred") {
      const rest = andThen(i + 1, sub100);
      return rest ? { v: 100 + rest.v, next: rest.next } : { v: 100, next: i + 1 };
    }
    const u = unit(i, 9);
    if (u !== undefined && toks[i + 1]?.w === "hundred") {
      const rest = andThen(i + 2, sub100);
      return rest ? { v: u * 100 + rest.v, next: rest.next } : { v: u * 100, next: i + 2 };
    }
    return sub100(i);
  };
  const out: WordQuantity[] = [];
  let i = 0;
  while (i < toks.length) {
    let total = 0;
    let last = Infinity;
    let j = i;
    let end = -1;
    for (;;) {
      const g = j === i ? group(j) : andThen(j, group);
      if (g === null) break;
      const scale = SCALES.get(toks[g.next]?.w ?? "");
      if (scale !== undefined && scale < last) {
        total += g.v * 10 ** scale;
        last = scale;
        j = g.next + 1;
        end = j - 1;
        continue;
      }
      total += g.v;
      end = g.next - 1;
      break;
    }
    if (end === -1) {
      i++;
      continue;
    }
    out.push({ start: toks[i]!.at, end: toks[end]!.end, value: total, words: end - i + 1 });
    i = end + 1;
  }
  return out;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * The key of a date: "d:..." for a real day; "x" for a month and day in range that the calendar lacks
 * (2026-02-30), so its parts are not read as separate figures; null for no date at all (month 13).
 */
function dateKey(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (!isCalendarDay(y, m, d)) return "x";
  return "d:" + y + "-" + pad(m) + "-" + pad(d);
}

/** The exact key of sign × digits × 10^exp, digits without leading or trailing zeros. */
function exactKey(negative: boolean, digits: string, exp: number, unit: string): string {
  let d = digits.replace(/^0+/, "");
  if (d === "") return "n:0e0" + unit;
  while (d.endsWith("0")) {
    d = d.slice(0, -1);
    exp++;
  }
  return "n:" + (negative ? "-" : "") + d + "e" + exp + unit;
}

function intKey(n: number): string {
  return exactKey(false, String(n), 0, "");
}

/**
 * The numbers and dates of a text, dates first. Number words count when words is "all" (a quote) or
 * "counts" (a finding: every quantity word except a bare "one", which is mostly a pronoun).
 */
export function extractNumbers(text: string, words: "all" | "counts" | "none" = "none"): NumToken[] {
  const out: NumToken[] = [];
  let rest = text;
  const blank = (s: string, at: number, len: number) => s.slice(0, at) + " ".repeat(len) + s.slice(at + len);
  const take = (re: RegExp, f: (m: RegExpExecArray) => string | null) => {
    re.lastIndex = 0;
    for (const m of [...rest.matchAll(re)]) {
      const key = f(m as RegExpExecArray);
      if (key === null) continue;
      out.push({ raw: m[0], kind: "date", key: key === "x" ? "x:" + m[0].toLowerCase().replace(/\s+/g, " ") : key, at: m.index! });
      rest = blank(rest, m.index!, m[0].length);
    }
  };
  take(ISO, (m) => dateKey(Number(m[1]), Number(m[2]), Number(m[3])));
  take(DMY, (m) => dateKey(Number(m[3]), MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()) + 1, Number(m[1])));
  take(DOTTED, (m) => dateKey(Number(m[3]), Number(m[2]), Number(m[1])));
  take(SLASHED, (m) => (Number(m[2]) > 12 ? dateKey(Number(m[3]), Number(m[1]), Number(m[2])) : dateKey(Number(m[3]), Number(m[2]), Number(m[1]))));
  take(MDY, (m) => dateKey(Number(m[3]), MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1, Number(m[2])));
  NUM.lastIndex = 0;
  for (const m of rest.matchAll(NUM)) {
    const int = m[2]!.replace(/,/g, "");
    const frac = (m[3] ?? "").slice(1);
    const unit = (m[4] ?? "").toLowerCase();
    const percent = unit === "%" || unit.startsWith("per");
    const exp = (MULT.get(unit) ?? 0) - frac.length;
    out.push({ raw: m[0], kind: "number", key: exactKey(m[1] !== undefined, int + frac, exp, percent ? "%" : ""), at: m.index! });
  }
  if (words !== "none") {
    WORD_RUN.lastIndex = 0;
    for (const m of text.matchAll(WORD_RUN)) {
      const percent = m[1] !== undefined;
      const run = percent ? m[0].slice(0, m[0].length - m[1]!.length) : m[0];
      const qs = wordQuantities(run);
      qs.forEach((q, k) => {
        // The percent belongs to the last quantity of the run only.
        const pct = percent && k === qs.length - 1;
        if (words === "counts" && q.value === 1 && q.words === 1 && !pct) return;
        out.push({ raw: pct ? run.slice(q.start) + m[1] : run.slice(q.start, q.end), kind: "number", key: exactKey(false, String(q.value), 0, pct ? "%" : ""), at: m.index! + q.start });
      });
    }
  }
  return out;
}

/** The keys a quote supplies: its numbers (digits or words) and dates, and the year, month and day of each date. */
export function quoteKeys(quote: string): Set<string> {
  const keys = new Set<string>();
  for (const t of extractNumbers(quote, "all")) {
    keys.add(t.key);
    if (t.key.startsWith("d:")) for (const part of t.key.slice(2).split("-")) keys.add(intKey(Number(part)));
  }
  return keys;
}

const FUNCTION_WORDS = new Set(["for", "of", "in", "on", "to", "by", "with", "at", "from", "as", "per", "vs", "versus", "the", "a", "an"]);
/** A token's shape for list items: a number, a function word as itself, a name (a capital or a digit inside), or a word. */
function shape(tok: string): string {
  const t = tok.replace(/^[("'“‘]+|[)"'”’.:;!?]+$/g, "");
  if (/^[-−$€£]?\d[\d,.]*(?:%|[kKmMbB])?$/.test(t)) return "N";
  if (FUNCTION_WORDS.has(t.toLowerCase())) return t.toLowerCase();
  if (/\p{Lu}|\d/u.test(t)) return "C";
  return "w";
}

/**
 * The counts a quote shows by listing (rule i, v1 fixes): for each list that ends "..., X and Y" or "X or
 * Y", the number of items, counted back from the last one while each item ends with the last item's shape
 * ("7.6% for Gemini, 13.1% for GPT-4O, and 3.6% for GPT-3.5" lists three; "On average" before them is no item).
 */
export function listCounts(quote: string): Set<number> {
  const out = new Set<number>();
  for (const sentence of quote.split(/(?<=[.;:!?])\s+(?=\p{Lu})/u)) {
    const parts = sentence.split(/\s*,\s*(?:and|or)\s+|\s+(?:and|or)\s+|\s*,\s*/u).map((p) => p.trim().split(/\s+/).filter((w) => w !== "")).filter((p) => p.length > 0);
    // Only a sentence that joins its last item with "and" / "or" holds a list.
    if (parts.length < 2 || !/(?:^|[\s,])(?:and|or)\s+\S+(?:\s+\S+){0,8}[.;:!?"”]*\s*$/u.test(sentence)) continue;
    const last = parts[parts.length - 1]!.map(shape);
    let n = 1;
    for (let i = parts.length - 2; i >= 0; i--) {
      const p = parts[i]!.map(shape);
      if (p.length < last.length || p.slice(p.length - last.length).join(" ") !== last.join(" ")) break;
      n++;
    }
    if (n >= 2) out.add(n);
  }
  return out;
}

/**
 * The counts a finding shows itself (final fixes): a list it writes out ("three proposals: A, B and C") and a
 * reference to findings by number ("findings 7 and 9 cover two of these"). A count word equal to one of them
 * is derived from items the reader can see, not a figure from a page.
 */
export function ownCounts(text: string): Set<number> {
  const out = listCounts(text);
  for (const m of text.matchAll(/\b[Ff]indings?\s+#?\d{1,9}((?:\s*(?:,\s*(?:and\s+)?|and\s+)#?\d{1,9})+)/g)) out.add(1 + (m[1]!.match(/\d{1,9}/g) ?? []).length);
  return out;
}

// A unit right after a number or before it: what makes "3 dollars" or "USD 3" a quantity, not a count.
const UNIT_NEXT = /^\s*(?:%|per\s?cent(?![\p{L}])|(?:thousand|million|billion|trillion|bn|mn|k|m|b|t|x|times|kg|g|mg|lbs?|oz|tons?|tonnes?|km|cm|mm|mi|miles?|ft|feet|kb|mb|gb|tb|ms|s|h|min|secs?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|usd|eur|gbp|dollars?|euros?|pounds?|cents?|per)(?![\p{L}\p{N}])|\/)/iu;
const UNIT_BEFORE = /(?:(?<![\p{L}])(?:USD|EUR|GBP|US\$)|[$€£])\s*$/u;

/**
 * The numbers and dates of a finding that its quotes do not hold, each raw spelling once. own: the finding's
 * own text (links taken out), whose counts (ownCounts) supply a count word of the same value.
 */
export function numbersNotInQuotes(finding: string, quotes: string[], own = ""): string[] {
  const have = new Set<string>();
  const derived = new Set([...ownCounts(own)].map(intKey));
  for (const q of quotes) for (const k of quoteKeys(q)) have.add(k);
  // A plain count (no unit, no decimal) a quote shows by listing that many items.
  const listed = new Set<string>();
  for (const q of quotes) for (const n of listCounts(q)) listed.add(intKey(n));
  const missing: string[] = [];
  for (const t of extractNumbers(finding, "counts")) {
    if (have.has(t.key) || missing.includes(t.raw.trim())) continue;
    // A unit beside the token ("3 dollars", "three kg", "USD 3") makes it a quantity, not a count of items.
    const unit = UNIT_NEXT.test(finding.slice(t.at + t.raw.length)) || UNIT_BEFORE.test(finding.slice(0, t.at));
    // A list length is a count only: a plain number or count word, not a price, a decimal or a percentage.
    if (!unit && listed.has(t.key) && /^(?:\d{1,9}|\p{L}[\p{L}\s-]*)$/u.test(t.raw.trim())) continue;
    // A count in words (two, three) the finding's own list or finding references show.
    if (!unit && /^\p{L}/u.test(t.raw) && derived.has(t.key)) continue;
    missing.push(t.raw.trim());
  }
  return missing;
}
