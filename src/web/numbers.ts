// web check, rule i (research-skill v1 repair): every number and date in a Key Findings item stands in that
// item's quote, or the item is marked own: with its inputs. Pure: text in, number and date tokens out.

/** A number or a date as written, with the key two spellings of one value share. */
export interface NumToken {
  raw: string;
  kind: "number" | "date";
  /** "d:YYYY-MM-DD" for a date, "n:<value>" for a number (multipliers applied, grouping commas dropped). */
  key: string;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?`;
const ISO = /(?<![\p{L}\p{N}])(\d{4})-(\d{2})-(\d{2})(?=T\d|[^\p{L}\p{N}]|$)/gu;
const DMY = new RegExp(String.raw`(?<![\p{L}\p{N}])(\d{1,2})(?:st|nd|rd|th)?\s+${MON},?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
const MDY = new RegExp(String.raw`(?<![\p{L}\p{N}])${MON}\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
// A number: grouped (1,234) or plain digits, an optional decimal part, an optional multiplier or percent.
// Not part of an identifier: no letter or letter-hyphen before it (S-1, GPT-4, Q3, v5), no letter after it
// other than a multiplier (424B4, 10x is kept as 10).
const NUM = /(?<![\p{L}\p{N}_]|\p{L}-|\d[.,])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%|percent\b|per cent\b|thousand\b|million\b|billion\b|trillion\b|bn\b|mn\b|[kKmMbBtT](?![\p{L}\p{N}])))?(?:(?:[KMGTP]i?B|kb|[kKMG]Hz|ms|GB|MB|KB|TB|vCPU|CPU|CU|px|kg|mg|ml|km|cm|mm|h|s|x)(?![\p{L}\p{N}]))?(?![\p{L}\p{N}]|[.,]\d|-\p{Lu})/gu;
// Day.month.year as European documents write it: "19.11.2025".
const DOTTED = /(?<![\p{L}\p{N}.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\p{N}]|\.\d)/gu;
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const MULT: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 };

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dateKey(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return "d:" + y + "-" + pad(m) + "-" + pad(d);
}

function numKey(v: number): string {
  return "n:" + Number(v.toPrecision(12));
}

/** The numbers and dates of a text, in order of their kind (dates first), each once per spelling. */
export function extractNumbers(text: string): NumToken[] {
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
  take(MDY, (m) => dateKey(Number(m[3]), MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1, Number(m[2])));
  NUM.lastIndex = 0;
  for (const m of rest.matchAll(NUM)) {
    const mant = Number(m[1]!.replace(/,/g, "") + (m[2] ?? ""));
    const unit = (m[3] ?? "").toLowerCase();
    const v = unit in MULT ? mant * MULT[unit]! : mant;
    out.push({ raw: m[0], kind: "number", key: numKey(v) });
  }
  return out;
}

/** The keys a quote supplies: its numbers and dates, the year, month and day of each date, and numbers written as words ("six studies"). */
export function quoteKeys(quote: string): Set<string> {
  const keys = new Set<string>();
  for (const w of quote.toLowerCase().match(/\p{L}+(?:-\p{L}+)?/gu) ?? []) {
    const [a, b] = w.split("-");
    if (a! in WORDS && b !== undefined && b in WORDS && WORDS[a!]! >= 20 && WORDS[b]! < 10) keys.add(numKey(WORDS[a!]! + WORDS[b]!));
    for (const p of [a, b]) if (p !== undefined && p in WORDS) keys.add(numKey(WORDS[p]!));
  }
  for (const t of extractNumbers(quote)) {
    keys.add(t.key);
    if (t.kind === "date") for (const part of t.key.slice(2).split("-")) keys.add(numKey(Number(part)));
  }
  return keys;
}

/** The numbers and dates of a finding that its quotes do not hold, each raw spelling once. */
export function numbersNotInQuotes(finding: string, quotes: string[]): string[] {
  const have = new Set<string>();
  for (const q of quotes) for (const k of quoteKeys(q)) have.add(k);
  const missing: string[] = [];
  for (const t of extractNumbers(finding)) if (!have.has(t.key) && !missing.includes(t.raw.trim())) missing.push(t.raw.trim());
  return missing;
}
