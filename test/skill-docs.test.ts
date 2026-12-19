// Release-review fixes of the settings schema (finding 25): the schema refuses what the parser refuses where
// JSON Schema can say it, names the parser-only checks, and both count key length in code points.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { KEY_PATTERN, parseSettings, SettingsError, wellFormed } from "../src/web/settings.ts";
import { settingsSchema } from "../src/web/settings-schema.ts";
import { renderText } from "../src/web/fetch.ts";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { main } from "../src/web/cli.ts";
import { fakeDeps, io, scratch, text } from "./helpers.ts";

const page = (body: string) => `<html><head><title>T</title></head><body><main><p>${body}</p>${"<p>filler text for the reader. </p>".repeat(30)}</main></body></html>`;

async function run(f: ReturnType<typeof fakeDeps>, args: string[]): Promise<string> {
  const o = io();
  await main(f.deps, args, o.io);
  return o.out.join("\n");
}

// The merge and re-read rules of skills/research/SKILL.md section 5 and reader.md step 3, run with the real
// fetch --pin and check, and an empty cache at check time (another machine, or the cache cleared).
describe("10/11: evidence stays with each brief and the merge points at it", () => {
  test("a merged report checks open=0 only with copy links into each brief's evidence folder", async () => {
    const runDir = scratch("merge-run-");
    const pages: Record<string, string> = {
      "https://example.org/pricing": "The fee is $25 per month for each seat.",
      "https://example.com/seats": "Each plan includes up to 40 seats per team.",
    };
    const f = fakeDeps({ on: (c) => text(page(pages[c.url.replace(/\/$/, "")] ?? "nothing here at all")) });
    for (const [nn, url] of [["01-fee", "https://example.org/pricing"], ["02-seats", "https://example.com/seats"]] as const) {
      mkdirSync(join(runDir, nn), { recursive: true });
      const out = await run(f, ["fetch", url, "--pin", join(runDir, nn, "report.evidence")]);
      expect(out).toContain(" pin=./report.evidence/");
    }
    // Each brief had its own D1 (answered) and D2 (a gap); the merge prefixes them with the brief number.
    const merged = (links: boolean, prefix = true) => [
      "# Research: plan", "", "## Key Findings",
      `1. The fee is $25 a seat a month [Pricing](https://example.org/pricing)${links ? " ([copy](./01-fee/report.evidence/example-org-pricing.md))" : ""} quote: "The fee is $25 per month for each seat."`,
      `2. A plan holds up to 40 seats [Seats](https://example.com/seats)${links ? " ([copy](./02-seats/report.evidence/example-com-seats.md))" : ""} quote: "Each plan includes up to 40 seats per team."`,
      "", "## Gap pass", "| Open item | First route | Second route | Outcome |", "|---|---|---|---|",
      `| ${prefix ? "B1-" : ""}D2 refund terms | pricing page searched for refund | help centre searched for refund | not published |`,
      `| ${prefix ? "B2-" : ""}D2 seat limit per plan tier | seats page read | plan comparison page read | tiers not named |`,
      "", "## Brief check",
      `- [x] ${prefix ? "B1-" : ""}D1 fee: Key Findings 1`, `- [x] ${prefix ? "B1-" : ""}D2 refund terms: gap`,
      `- [x] ${prefix ? "B2-" : ""}D1 seats: Key Findings 2`, `- [x] ${prefix ? "B2-" : ""}D2 seat limit per plan tier: gap`, "",
    ].join("\n");
    const emptyCache = fakeDeps();
    writeFileSync(join(runDir, "report.md"), merged(false));
    expect(await run(emptyCache, ["check", join(runDir, "report.md")])).not.toMatch(/ open=0 /);
    writeFileSync(join(runDir, "report.md"), merged(true));
    expect(await run(emptyCache, ["check", join(runDir, "report.md")])).toMatch(/ open=0 /);
    // Without the brief prefixes each D2 gap tick shares its ID with the other brief's: open.
    writeFileSync(join(runDir, "report.md"), merged(true, false));
    const unprefixed = await run(emptyCache, ["check", join(runDir, "report.md")]);
    expect(unprefixed).not.toMatch(/ open=0 /);
    expect(unprefixed).toContain("give each brief's deliverables their own IDs (B1-D1, B2-D1)");
  });

  test("settings version: absent or 1 is read; any other version fails naming the supported one", () => {
    expect(parses({})).toBe(true);
    expect(parses({ version: 1 })).toBe(true);
    for (const v of [2, 0, "1", null, 1.5]) {
      expect(parses({ version: v })).toBe(false);
      expect(() => parseSettings({ version: v })).toThrow("reads version 1");
    }
    expect(pythonVerdicts([{}, { version: 1 }, { version: 2 }, { version: "1" }])).toEqual([true, true, false, false]);
  });

  test("a re-read pinned into read-2/ keeps the first copy, and each copy is citable", async () => {
    const dir = scratch("reread-");
    const url = "https://example.org/register";
    let body = "Status on the first read: authorised since 2019 by the regulator.";
    const f = fakeDeps({ on: () => text(page(body)) });
    const ev = join(dir, "report.evidence");
    await run(f, ["fetch", url, "--pin", ev]);
    body = "Status on the second read: authorisation cancelled in 2026 by the regulator.";
    const second = await run(f, ["fetch", url, "--no-cache", "--pin", join(ev, "read-2")]);
    expect(second).toContain(" pin=./read-2/example-org-register.md");
    expect(existsSync(join(ev, "example-org-register.md"))).toBe(true);
    writeFileSync(join(dir, "report.md"), [
      "# Research: status", "", "## Key Findings",
      `1. The register changed between reads [Register](${url}) ([copy](./report.evidence/example-org-register.md)) quote: "authorised since 2019 by the regulator" and ([copy](./report.evidence/read-2/example-org-register.md)) quote: "authorisation cancelled in 2026 by the regulator"`,
      "", "## Brief check", "- [x] D1 status: Key Findings 1", "",
    ].join("\n"));
    expect(await run(fakeDeps(), ["check", join(dir, "report.md")])).toMatch(/ open=0 /);
  });
});

describe("27: the bundled dependency's notice ships inside skills/web", () => {
  test("THIRD-PARTY-NOTICES.md holds xstate's whole LICENSE and the locked version", () => {
    const root = join(import.meta.dir, "..");
    const notices = readFileSync(join(root, "skills", "web", "THIRD-PARTY-NOTICES.md"), "utf8");
    const license = readFileSync(join(root, "node_modules", "xstate", "LICENSE"), "utf8").trimEnd();
    const version = JSON.parse(readFileSync(join(root, "node_modules", "xstate", "package.json"), "utf8")).version;
    expect(notices).toContain(license);
    expect(notices).toContain(`xstate ${version}`);
    expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).dependencies).toEqual({ xstate: version });
  });
});

describe("12: a blocked fetch claims only the routes it ran", () => {
  test("one plain-html 403 with six skipped providers does not say every route was tried", () => {
    const out = renderText({
      url: "https://example.org/a", status: "blocked", via: null, tried: [{ route: "plain-html", outcome: "403" }] as never,
      skipped: ["tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"], chars: 0, total: 0, truncated: false,
      title: "", file: null, wait: null, matches: null, text: "", reason: null,
    });
    expect(out).not.toContain("Every route was tried");
    expect(out).toContain("second, independent route");
  });
});

const schemaFile = join(import.meta.dir, "..", "schema", "settings.schema.json");

/** Python jsonschema's Draft 2020-12 verdict for each document (needs python3 with jsonschema 4.x; see docs/development.md). */
function pythonVerdicts(docs: unknown[]): boolean[] {
  const py = "import json,sys,jsonschema\ns=json.load(open(sys.argv[1]))\nv=jsonschema.Draft202012Validator(s)\nprint(json.dumps([v.is_valid(d) for d in json.loads(sys.stdin.read())]))";
  const p = Bun.spawnSync(["python3", "-c", py, schemaFile], { stdin: new TextEncoder().encode(JSON.stringify(docs)) });
  expect(p.exitCode).toBe(0);
  return JSON.parse(p.stdout.toString());
}

function parses(d: unknown): boolean {
  try {
    parseSettings(d);
    return true;
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    return false;
  }
}

describe("25: schema and parser agree", () => {
  const sevenCodePoints = "abcdef\u{1F600}"; // 8 UTF-16 units, 7 code points
  const eightCodePoints = "abcdefg\u{1F600}";
  const bothRefuse: unknown[] = [
    { profiles: { research: { search: ["bad name"] } } },
    { profiles: { research: { fetch: ["openalex"] } } },
    { profiles: { research: { search: ["scrapling"] } } },
    { profiles: { research: { kinds: { pdf: { fetch: ["crossref"] } } } } },
    { profiles: { research: { fetch: ["plain"] } } },
    { profiles: { research: { fetch: ["x-stealth"] } } },
    { providers: { exa: { keys: [sevenCodePoints] } } },
  ];
  const bothAccept: unknown[] = [
    {},
    { providers: { exa: { keys: [eightCodePoints] } } },
    { profiles: { research: { fetch: ["tinyfish", "browser"], kinds: { papers: { search: ["openalex", "exa"] } } } } },
  ];
  // Rules that refer to other parts of the document: the parser's alone, named in the schema's description.
  const parserOnly: unknown[] = [
    { profile: "missing" },
    { providers: { mine: { type: "command", search: ["s", "{query}"] } }, profiles: { research: { fetch: ["mine"] } } },
    { profiles: { research: { search: ["undefined-name"] } } },
  ];

  test("the parser refuses and accepts as listed", () => {
    for (const d of [...bothRefuse, ...parserOnly]) expect(parses(d)).toBe(false);
    for (const d of bothAccept) expect(parses(d)).toBe(true);
  });

  test("Draft 2020-12 (python jsonschema) gives the parser's verdict wherever the schema can express the rule", () => {
    expect(pythonVerdicts(bothRefuse)).toEqual(bothRefuse.map(() => false));
    expect(pythonVerdicts(bothAccept)).toEqual(bothAccept.map(() => true));
    expect(pythonVerdicts(parserOnly)).toEqual(parserOnly.map(() => true));
  });

  test("the schema names each parser-only rule", () => {
    const d = String(settingsSchema().description);
    expect(d).toContain("not by this schema");
    for (const w of ["built in or defined under providers", "has that command line", "profile names a defined profile"]) expect(d).toContain(w);
  });

  test("a literal key passes the parser exactly when it matches the schema's key pattern (code points)", () =>
    hegel.test((tc) => {
      const chars = tc.draw(gs.arrays(gs.sampledFrom(["a", "Z", "9", "_", "$", " ", "\u00e9", "\u0001", "\u007f", "\u{1F600}", "\uD800", "\uDC00"]), { minSize: 0, maxSize: 12 }), "chars");
      const key = chars.join("");
      if (key.startsWith("$")) return; // a reference, not a literal
      const parser = parses({ providers: { exa: { keys: [key] } } });
      const schema = wellFormed(key) && new RegExp(KEY_PATTERN, "u").test(key);
      if (parser !== schema) throw new Error(`key ${JSON.stringify(key)}: parser ${parser}, schema ${schema}`);
    }));
});
