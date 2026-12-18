// Release review (research-skill v1), findings 17, 19 and 20: properties over the reference grammar and rule i.
import { test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { checkReport, tickRefs } from "../src/web/check.ts";
import { extractNumbers, numbersNotInQuotes } from "../src/web/numbers.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** n (0-999) in English words, with the joiners chosen. */
function below1000(n: number, and: boolean, hyphen: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const sub = r < 20 ? UNITS[r]! : TENS[Math.floor(r / 10)]! + (r % 10 === 0 ? "" : (hyphen ? "-" : " ") + UNITS[r % 10]!);
  if (h === 0) return sub;
  return UNITS[h]! + " hundred" + (r === 0 ? "" : (and ? " and " : " ") + sub);
}

/** n (0 to 999,999,999,999) in English words. */
function inWords(n: number, and: boolean, hyphen: boolean): string {
  if (n === 0) return "zero";
  const parts: string[] = [];
  for (const [scale, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"], [1, ""]] as const) {
    const g = Math.floor(n / scale) % 1000;
    if (g !== 0) parts.push(below1000(g, and, hyphen) + (name ? " " + name : ""));
  }
  return parts.join(" ");
}

const keys = (s: string) => extractNumbers(s, "all").map((t) => t.key);

test("property (finding 20): a number in words is one whole quantity, equal to its digits; a percent after it makes a percentage", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 0, maxValue: 999_999_999_999 }), "n");
    const and = tc.draw(gs.booleans(), "and after hundred");
    const hyphen = tc.draw(gs.booleans(), "hyphen in tens");
    const pct = tc.draw(gs.booleans(), "percent");
    const w = inWords(n, and, hyphen);
    const got = keys("about " + w + (pct ? " percent" : "") + " of them");
    const want = keys(String(n) + (pct ? "%" : ""));
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`"${w}" read as ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }));

test("property (finding 20): a leading decimal point is a decimal, with its currency, sign and percent", () =>
  hegel.test((tc) => {
    const d = tc.draw(gs.integers({ minValue: 1, maxValue: 99999 }), "decimals");
    const cur = tc.draw(gs.sampledFrom(["", "$", "€"]), "currency");
    const neg = tc.draw(gs.booleans(), "negative");
    const pct = tc.draw(gs.booleans(), "percent");
    const s = (lead: string) => `rose by ${neg ? "-" : ""}${cur}${lead}.${d}${pct ? "%" : ""} today`;
    if (JSON.stringify(keys(s(""))) !== JSON.stringify(keys(s("0")))) fail(`${s("")} read as ${JSON.stringify(keys(s("")))}`);
    if (keys(s("")).includes(keys(String(d))[0]!)) fail(`${s("")} read as ${d}`);
  }));

test("property (finding 20): a list length supplies a plain count, never a price, decimal or percentage", () =>
  hegel.test((tc) => {
    const k = tc.draw(gs.integers({ minValue: 2, maxValue: 9 }), "items");
    const items = Array.from({ length: k }, (_, i) => "colour" + String.fromCharCode(97 + i));
    const quote = "Plans include " + items.slice(0, -1).join(", ") + " and " + items.at(-1) + ".";
    const form = tc.draw(gs.sampledFrom(["$", "", "%", ".0"]), "form");
    const said = form === "$" ? "$" + k : form === "%" ? k + "%" : form === ".0" ? k + ".0" : String(k);
    const missing = numbersNotInQuotes(`It has ${said} plans.`, [quote]);
    if ((form === "") !== (missing.length === 0)) fail(`"${said}" against a list of ${k}: ${JSON.stringify(missing)}`);
  }));

test("property (finding 19): a range reference is no figure exactly when it runs forwards over findings the report has", () =>
  hegel.test((tc) => {
    const k = tc.draw(gs.integers({ minValue: 1, maxValue: 6 }), "findings");
    const lo = tc.draw(gs.integers({ minValue: 1, maxValue: 9 }), "lo");
    const hi = tc.draw(gs.integers({ minValue: 1, maxValue: 999_999_999 }), "hi");
    const form = tc.draw(gs.sampledFrom(["(%a-%b)", "see %a to %b", "findings %a-%b", "(Key Findings %a to %b)"]), "form");
    const ref = form.replace("%a", String(lo)).replace("%b", String(hi));
    const page = "In 2026 the market grew across the region.";
    const lines = ["## Key Findings", `1. In 2026 the market grew ${ref}. [p](https://example.org/p) quote: "In 2026 the market grew"`];
    for (let i = 2; i <= k; i++) lines.push(`${i}. Other. own: ${i} + 1`);
    lines.push("## Brief check", "- [x] a: (1)");
    const open = checkReport(lines.join("\n"), (s) => (s === "https://example.org/p" ? page : null)).open.filter((o) => o.kind === "number-not-in-quote").length;
    const ok = lo <= hi && hi <= k;
    if (ok === (open !== 0)) fail(`"${ref}" with ${k} findings: open=${open}`);
  }));

test("property (finding 17): an answer that starts and breaks names nothing, whatever valid ID follows it", () =>
  hegel.test((tc) => {
    const a = tc.draw(gs.integers({ minValue: 2, maxValue: 999 }), "a");
    const b = tc.draw(gs.integers({ minValue: 1, maxValue: a - 1 }), "b < a");
    const bad = tc.draw(gs.sampledFrom([`Key Findings ${a}-${b}`, `KF ${a}x`, `(${a}-${b})`, `finding ${a}b`, `(${a}, ${b}q)`]), "broken start");
    const lead = tc.draw(gs.sampledFrom(["", "Costs: ", "Costs — ", "Costs "]), "lead");
    const tail = tc.draw(gs.sampledFrom([", #1", ", (1)", " and finding 1", "; #1"]), "tail");
    const r = tickRefs("- [x] " + lead + bad + tail);
    if (r.numbers.length + r.ranges.length > 0 || r.gap) fail(`"${lead}${bad}${tail}" named ${JSON.stringify(r)}`);
  }));
