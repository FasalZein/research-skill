// web check, rule i (research-skill v1 repair): every number and date in a Key Findings item stands in that
// item's quote, or the item is marked own: with its inputs. Pure: text in, number and date tokens out.

/** A number or a date as written, with the key two spellings of one value share. */
export interface NumToken {
  raw: string;
  kind: "number" | "date";
  /**
   * "d:YYYY-MM-DD" for a date; "n:<sign><digits>e<exponent><unit>" for a number: the exact signed decimal
   * value (multipliers applied, grouping commas dropped, no rounding) and "%" for a percentage, so 34% and
   * 34 are different values.
   */
  key: string;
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
// currency sign, grouped (1,234) or plain digits, an optional decimal part, an optional multiplier or
// percent (any case), an optional unit written onto it (2GB). Not part of an identifier: no letter or
// letter-hyphen before the digits (S-1, GPT-4, Q3, v5), no letter after them other than a multiplier or
// unit (424B4), no digit-hyphen-capital (8-K).
const NUM = new RegExp(
  String.raw`(?:(?<![\p{L}\p{N}])([-−]))?[$€£]?(?<![\p{L}\p{N}_]|\p{L}-|\d[.,])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%|[Pp]ercent\b|[Pp]er cent\b|(?:${MULT_WORDS})\b|[kKmMbBtT](?![\p{L}\p{N}])))?(?:(?:[KMGTP]i?B|kb|[kKMG]Hz|ms|vCPU|CPU|CU|px|kg|mg|ml|km|cm|mm|h|s|x)(?![\p{L}\p{N}]))?(?![\p{L}\p{N}]|[.,]\d|-\p{Lu})`,
  "gu",
);
const MULT = new Map<string, number>([["k", 3], ["thousand", 3], ["m", 6], ["mn", 6], ["million", 6], ["b", 9], ["bn", 9], ["billion", 9], ["t", 12], ["trillion", 12]]);
const UNITS = new Map<string, number>(Object.entries({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }));
const TENS = new Map<string, number>(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }));
const WORD_NAMES = [...UNITS.keys(), ...TENS.keys(), "hundred"].join("|");
// One quantity in words: "six", "twenty-nine", "one million", "two hundred"; consumed whole, so
// "twenty-nine" gives 29 only.
const WORD_NUM = new RegExp(String.raw`(?<![\p{L}\p{N}-])(${WORD_NAMES})(?:-(${WORD_NAMES}))?(?:\s+(hundred|${MULT_WORDS}))?(?![\p{L}\p{N}]|-\p{L})`, "giu");

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dateKey(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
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

function wordValue(a: string, b: string | undefined, mult: string | undefined): { value: number; exp: number } | null {
  const lo = (s: string) => s.toLowerCase();
  let v: number;
  if (b === undefined) v = UNITS.get(lo(a)) ?? TENS.get(lo(a)) ?? (lo(a) === "hundred" ? 100 : NaN);
  else if (TENS.has(lo(a)) && UNITS.has(lo(b)) && UNITS.get(lo(b))! < 10 && UNITS.get(lo(b))! > 0) v = TENS.get(lo(a))! + UNITS.get(lo(b))!;
  else return null;
  if (Number.isNaN(v)) return null;
  const m = mult === undefined ? undefined : lo(mult);
  if (m === "hundred") return { value: v * 100, exp: 0 };
  return { value: v, exp: m === undefined ? 0 : MULT.get(m)! };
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
      out.push({ raw: m[0], kind: "date", key });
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
    out.push({ raw: m[0], kind: "number", key: exactKey(m[1] !== undefined, int + frac, exp, percent ? "%" : "") });
  }
  if (words !== "none") {
    WORD_NUM.lastIndex = 0;
    for (const m of text.matchAll(WORD_NUM)) {
      const w = wordValue(m[1]!, m[2], m[3]);
      if (w === null) continue;
      if (words === "counts" && w.value === 1 && m[3] === undefined) continue;
      out.push({ raw: m[0], kind: "number", key: exactKey(false, String(w.value), w.exp, "") });
    }
  }
  return out;
}

/** The keys a quote supplies: its numbers (digits or words) and dates, and the year, month and day of each date. */
export function quoteKeys(quote: string): Set<string> {
  const keys = new Set<string>();
  for (const t of extractNumbers(quote, "all")) {
    keys.add(t.key);
    if (t.kind === "date") for (const part of t.key.slice(2).split("-")) keys.add(intKey(Number(part)));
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

/**
 * The numbers and dates of a finding that its quotes do not hold, each raw spelling once. own: the finding's
 * own text (links taken out), whose counts (ownCounts) supply a count word of the same value.
 */
export function numbersNotInQuotes(finding: string, quotes: string[], own = ""): string[] {
  const have = new Set<string>();
  const derived = new Set([...ownCounts(own)].map(intKey));
  for (const q of quotes) for (const k of quoteKeys(q)) have.add(k);
  // A plain count (no unit, no decimal) a quote shows by listing that many items.
  for (const q of quotes) for (const n of listCounts(q)) have.add(intKey(n));
  const missing: string[] = [];
  for (const t of extractNumbers(finding, "counts")) {
    if (have.has(t.key) || missing.includes(t.raw.trim())) continue;
    // A count in words (two, three) the finding's own list or finding references show.
    if (/^\p{L}/u.test(t.raw) && derived.has(t.key)) continue;
    missing.push(t.raw.trim());
  }
  return missing;
}
