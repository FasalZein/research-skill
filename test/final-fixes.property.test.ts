// Final fixes (research-skill v1, before release): rule i false opens the reader cannot avoid, and the parts of
// the call machine, key turns and settings parsing no property covered (call-machine.property.test.ts and
// keys.property.test.ts compare against the model withKeys; these add invariants of their own).
import { test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { createActor } from "xstate";
import { callMachine, currentKey } from "../src/web/call-machine.ts";
import { checkReport } from "../src/web/check.ts";
import { keyOrder, takeTurn } from "../src/web/keys.ts";
import { resolveKeys, settingsPath, usableKey } from "../src/web/settings.ts";

function fail(msg: string): never {
  throw new Error(msg);
}

/** The rule i items of a one-finding report whose quote is the page text given. */
function ruleI(finding: string, quote: string): string[] {
  const doc = ["## Key Findings", `1. ${finding} [Page](https://example.org/p) quote: "${quote}"`, "## Brief check", "- [x] item: (1)"].join("\n");
  return checkReport(doc).open.filter((o) => o.kind === "number-not-in-quote").map((o) => o.text);
}

const NAMES = ["ChatQA", "Llama", "Gemini", "Effect", "PMLR", "Claude", "Qwen", "Phase", "Windows"];
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

test("property (rule i, name number): a number of one to three digits right after a name is part of the name; the figure after it still needs its quote", () =>
  hegel.test((tc) => {
    const name = tc.draw(gs.sampledFrom(NAMES), "name");
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 999 }), "number in the name");
    const score = tc.draw(gs.integers({ minValue: 1000, maxValue: 99999 }), "figure");
    const quoted = tc.draw(gs.booleans(), "figure quoted");
    const open = ruleI(`In the test, ${name} ${n} scores ${score} on the benchmark.`, quoted ? `the model scores ${score} on the benchmark` : "the model scores well on the benchmark");
    if (open.some((t) => new RegExp(`states [^b]*\\b${n}\\b(?!\\d)`).test(t.replace(String(score), "")))) fail(`name number ${n} opened: ${open}`);
    const atStart = ruleI(`${name.toUpperCase()} ${n} scores ${score} on the benchmark.`, `the model scores ${score} on the benchmark`);
    if (atStart.length !== 0) fail(`a capitals name at the start opened: ${atStart}`);
    if (quoted !== (open.length === 0)) fail(`figure ${score} quoted=${quoted} open=${JSON.stringify(open)}`);
  }));

test("property (rule i, name number): after a function word or a month the number stays a figure", () =>
  hegel.test((tc) => {
    const lead = tc.draw(gs.sampledFrom(["In", "Over", "About", "Only", "Nearly", "December", "Q3 grew to", "The", "Reported", "Filed on"]), "lead");
    const n = tc.draw(gs.integers({ minValue: 2, maxValue: 999 }), "n");
    const open = ruleI(`${lead} ${n} firms joined.`, "firms joined the scheme");
    if (open.length !== 1) fail(`"${lead} ${n}" not opened: ${JSON.stringify(open)}`);
  }));

test("property (rule i, derived count): a count word equal to a list the finding writes out is derived; any other count word stays open", () =>
  hegel.test((tc) => {
    const k = tc.draw(gs.integers({ minValue: 2, maxValue: 9 }), "items listed");
    const said = tc.draw(gs.integers({ minValue: 2, maxValue: 9 }), "count word");
    const items = Array.from({ length: k }, (_, i) => `52025PC${1000 + i}`);
    const list = items.slice(0, -1).join(", ") + " and " + items.at(-1);
    const open = ruleI(`The record lists ${WORDS[said]} proposals: ${list}.`, "Amendment proposals listed on the record");
    if ((said === k) !== (open.length === 0)) fail(`listed ${k}, said ${WORDS[said]}: ${JSON.stringify(open)}`);
  }));

test("property (rule i, derived count): \"findings a and b cover two of these\" counts the findings it names", () =>
  hegel.test((tc) => {
    const ids = [...new Set(tc.draw(gs.arrays(gs.integers({ minValue: 1, maxValue: 9 }), { minSize: 2, maxSize: 5 }), "ids"))];
    if (ids.length < 2) return;
    const ref = ids.slice(0, -1).join(", ") + " and " + ids.at(-1);
    const doc = ["## Key Findings", ...Array.from({ length: 9 }, (_, i) => `${i + 1}. fact own: given`), `10. Findings ${ref} cover ${WORDS[ids.length]} of these. [Page](https://example.org/p) quote: "Untested: waits, clocks, workflows"`, "## Brief check", "- [x] item: (10)"].join("\n");
    const open = checkReport(doc).open.filter((o) => o.kind === "number-not-in-quote");
    if (open.length !== 0) fail(`${ref}: ${JSON.stringify(open)}`);
  }));

test("property (rule i, rendering note): a string a page prints, quoted after renders/prints/shows, is no figure; the same number as a claim is", () =>
  hegel.test((tc) => {
    const verb = tc.draw(gs.sampledFrom(["renders the exponent as", "prints", "shows", "displays the value as"]), "verb");
    const n = tc.draw(gs.integers({ minValue: 100, maxValue: 99999 }), "printed");
    const note = ruleI(`The web text ${verb} "${n}".`, "greater than");
    const claim = ruleI(`The threshold is ${n} FLOP.`, "greater than");
    if (note.length !== 0 || claim.length !== 1) fail(`note ${JSON.stringify(note)} claim ${JSON.stringify(claim)}`);
  }));

test("property (call machine): whatever answers and time-outs arrive, no key is tried twice, the tried keys follow keyOrder, and the machine stops within keyCount answers", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 8 }), "keys");
    const start = tc.draw(gs.integers({ minValue: -20, maxValue: 50 }), "turn");
    const events = tc.draw(gs.arrays(gs.sampledFrom([200, 401, 402, 429, 500, 0, -1]), { minSize: 1, maxSize: 20 }), "events (-1: out of time)");
    const actor = createActor(callMachine, { input: { keyCount: n, start, retryDefaultS: 0 } });
    actor.start();
    let results = 0;
    for (const e of events) {
      if (actor.getSnapshot().status === "done") break;
      if (e === -1) actor.send({ type: "OUT_OF_TIME" });
      else {
        results++;
        actor.send({ type: "RESULT", status: e === 0 ? null : e, retryAfter: null, now: 0 });
      }
      if (results > n && actor.getSnapshot().status !== "done") fail(`still attempting after ${results} answers for ${n} keys`);
    }
    const ctx = actor.getSnapshot().context;
    if (new Set(ctx.tried).size !== ctx.tried.length) fail(`a key tried twice: ${ctx.tried}`);
    const order = keyOrder(start, n);
    if (ctx.tried.some((k, i) => k !== order[i])) fail(`tried ${ctx.tried} not a prefix of ${order}`);
    if (actor.getSnapshot().status !== "done" && currentKey(ctx) !== order[ctx.tried.length]) fail("current key out of order");
  }));

test("property (key turns): successive turns of one provider are distinct and rising, also for a claimer whose listing is stale", () => {
  const root = mkdtempSync(join(tmpdir(), "turns-"));
  try {
    hegel.test((tc) => {
      const dir = mkdtempSync(join(root, "case-"));
      const provider = tc.draw(gs.sampledFrom(["exa", "tinyfish", "fire crawl", "semanticscholar"]), "provider") + "-" + tc.draw(gs.integers({ minValue: 0, maxValue: 1_000_000 }), "case");
      const k = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "turns");
      const stale = tc.draw(gs.integers({ minValue: -1, maxValue: k }), "stale listing top");
      const got: number[] = [];
      for (let i = 0; i < k; i++) {
        const t = i === k - 1 ? takeTurn(dir, provider, { listTop: () => stale - 1 }) : takeTurn(dir, provider);
        if (t === null) fail("no turn");
        got.push(t);
      }
      if (new Set(got).size !== got.length) fail(`a turn handed out twice: ${got}`);
      if (got.slice(0, -1).some((t, i) => t !== i)) fail(`fresh turns not 0..: ${got}`);
    }, { testCases: 60 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("property (settings): resolveKeys gives each $VAR's comma parts and each literal, trimmed, in order, and only usable keys", () =>
  hegel.test((tc) => {
    const refs = tc.draw(gs.arrays(gs.sampledFrom(["$A", "$B", "$MISSING", "literal-key-1", "short"]), { minSize: 0, maxSize: 5 }), "refs");
    const part = gs.sampledFrom(["key-aaaaaaaa", " key-bbbbbbbb ", "tiny", "", "key-cccccccc\u0001"]);
    const a = tc.draw(gs.arrays(part, { minSize: 1, maxSize: 3 }), "A parts");
    const b = tc.draw(gs.arrays(part, { minSize: 1, maxSize: 3 }), "B parts");
    const env = { A: a.join(","), B: b.join(",") };
    const want = refs.flatMap((r) => (r.startsWith("$") ? (r === "$A" ? a : r === "$B" ? b : []).map((x) => x.trim()) : [r]).filter(usableKey));
    const got = resolveKeys(refs, env);
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${JSON.stringify(got)} want ${JSON.stringify(want)}`);
    if (got.some((k) => !usableKey(k))) fail("unusable key returned");
  }));

test("property (settings): the settings path follows the override, then APPDATA on Windows, then XDG_CONFIG_HOME, then HOME", () =>
  hegel.test((tc) => {
    const set = (label: string) => (tc.draw(gs.booleans(), label) ? "/x/" + label : undefined);
    const env = { RESEARCH_SKILL_SETTINGS: set("override"), APPDATA: set("appdata"), XDG_CONFIG_HOME: set("xdg"), HOME: set("home") };
    const platform = tc.draw(gs.sampledFrom(["darwin", "linux", "win32"]), "platform");
    const want = env.RESEARCH_SKILL_SETTINGS ?? (platform === "win32" && env.APPDATA ? join(env.APPDATA, "research-skill", "settings.json") : env.XDG_CONFIG_HOME ? join(env.XDG_CONFIG_HOME, "research-skill", "settings.json") : env.HOME ? join(env.HOME, ".config", "research-skill", "settings.json") : null);
    if (settingsPath(env, platform) !== want) fail(`${JSON.stringify(env)} ${platform}: ${settingsPath(env, platform)}`);
  }));
