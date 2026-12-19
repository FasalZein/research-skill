// Closing release review, docs set (#14, #24, #28, #32, N3, N4): each agent-facing statement is read from the
// file it ships in and held against what the command does, so a change to either side is what this checks.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/web/cli.ts";
import { defaultSettings, type Loaded } from "../src/web/settings.ts";
import { fakeDeps, io, scratch, text } from "./helpers.ts";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");

async function run(f: ReturnType<typeof fakeDeps>, args: string[]): Promise<{ code: number; out: string; err: string }> {
  const o = io();
  const code = await main(f.deps, args, o.io);
  return { code, out: o.out.join("\n"), err: o.err.join("\n") };
}

/** The segment of `web providers` output a brief's job reads, as skills/research/SKILL.md section 3 describes it. */
function segment(out: string, job: "search" | "papers" | "x"): string {
  const lines = out.split("\n");
  if (job === "search") return lines.find((l) => l.startsWith("search order: "))!.slice("search order: ".length);
  const line = lines.find((l) => l.startsWith(`kind ${job}: search`))!;
  return line.slice(`kind ${job}: search`.length, line.indexOf(";")).trim();
}
/** Ready: the segment holds a provider name outside brackets ("none" is no name). */
const ready = (seg: string) => seg.replace(/\([^)]*\)/g, "").split(">").map((s) => s.trim()).some((s) => s !== "" && s !== "none");

type Profile = ReturnType<typeof defaultSettings>["profiles"][string];
/** The default settings with a changed copy of the research profile (defaultSettings() shares its profile object). */
function settingsWith(edit: (p: Profile) => Profile): Loaded {
  const s = defaultSettings();
  s.profiles.research = edit(s.profiles.research!);
  return { settings: s, path: null, found: false, profile: "research" };
}

describe("14: preflight reads the job's own segment", () => {
  const skill = flat(read("skills/research/SKILL.md"));
  const preflight = skill.slice(skill.indexOf("Before the first launch"), skill.indexOf("Every launched reader"));

  test("SKILL.md names the segment per job, X included, and the repair for an empty order", () => {
    expect(preflight).toContain("between `search` and `;`");
    expect(preflight).toContain("`kind x:`");
    expect(preflight).toContain("add providers to that list in the settings file");
    // No unqualified "papers are ready": only the default papers order needs no key.
    expect(preflight).not.toContain("(ready with no key)");
    expect(preflight).toContain("default papers order");
  });

  test("an empty general and papers order with Exa ready: both segments not ready, and both searches make no call", async () => {
    const f = fakeDeps({ env: { EXA_API_KEY: "exa-secret-1" }, settings: settingsWith((p) => ({ ...p, search: [], kinds: { ...p.kinds, papers: { ...p.kinds.papers, search: [] } } })), on: () => text("{}", 200, "application/json") });
    const out = (await run(f, ["providers"])).out;
    // The whole papers line names exa outside brackets (its fetch part): reading the line, not the segment, says ready.
    expect(out.split("\n").find((l) => l.startsWith("kind papers:"))).toMatch(/[ >]exa( |$)/);
    expect(ready(segment(out, "search"))).toBe(false);
    expect(ready(segment(out, "papers"))).toBe(false);
    expect((await run(f, ["search", "llm agents"])).code).toBe(1);
    expect((await run(f, ["search", "llm agents", "--kind", "papers"])).code).toBe(1);
    expect(f.calls.length).toBe(0);
  });

  test("defaults with no key and no program: general and X not ready, papers ready", async () => {
    const out = (await run(fakeDeps(), ["providers"])).out;
    expect(ready(segment(out, "search"))).toBe(false);
    expect(ready(segment(out, "x"))).toBe(false);
    expect(ready(segment(out, "papers"))).toBe(true);
  });

  test("defaults with an Exa key: general ready", async () => {
    expect(ready(segment((await run(fakeDeps({ env: { EXA_API_KEY: "exa-secret-1" } }), ["providers"])).out, "search"))).toBe(true);
  });
});

describe("24: trying= names the next eligible provider", () => {
  test("docs say set up and not of an exhausted service, or none", () => {
    const docs = flat(read("docs/web-command.md"));
    const line = docs.slice(docs.indexOf("A provider that is not set up is not run and adds to"), docs.indexOf("With `--domain`"));
    expect(line).not.toContain("names the next provider that is set up");
    expect(line).toContain("not of a service already used up in this search");
    expect(line).toContain("`trying=none`");
  });

  test("Exa 429, an alias on the same key, then OpenAlex: trying=openalex, the alias same-service", async () => {
    const s = defaultSettings();
    s.providers = { ...s.providers, second: { type: "exa", keys: ["$EXA_API_KEY"] } } as never;
    s.profiles.research = { ...s.profiles.research!, search: ["exa", "second", "openalex"] };
    const f = fakeDeps({
      env: { EXA_API_KEY: "exa-secret-1" },
      settings: { settings: s, path: null, found: false, profile: "research" },
      on: (c) => (c.url.includes("exa.ai") ? new Response("", { status: 429 }) : text(JSON.stringify({ results: [] }), 200, "application/json")),
    });
    const r = await run(f, ["search", "llm agents"]);
    expect(r.out).toContain("WARN provider=exa http=429 trying=openalex");
    expect(r.out).toContain("second:same-service");
    expect(f.calls.filter((c) => c.url.includes("exa.ai")).length).toBe(1);
  });
});

describe("32: the pi agent takes its launcher default from reader.md", () => {
  test("researcher.md names no launcher path of its own; reader.md gives both and the quoting", () => {
    const agent = read("agents/researcher.md");
    const body = agent.slice(agent.indexOf("---", 3) + 3);
    expect(body).not.toContain("scripts/web");
    expect(flat(body)).toContain("else the launcher `reader.md` names");
    const reader = flat(read("skills/research/reader.md"));
    expect(reader).toContain("S/../web/scripts/web");
    expect(reader).toContain("web.cmd");
    expect(reader).toContain("quoted for that shell when they hold a space");
  });
});

describe("N3: an unsupported settings version is exit 2 except in web check", () => {
  test("web-command.md and configuration.md state check's exception", () => {
    const docs = flat(read("docs/web-command.md"));
    const version = docs.slice(docs.indexOf("- **Version.**"), docs.indexOf("- **One snapshot.**"));
    expect(version).toContain("except `web check`");
    const config = flat(read("docs/configuration.md"));
    expect(config).toContain("`web check` prints that message as a warning and runs with the defaults");
  });

  test("version 2: providers exits 2, check of a closed report warns and exits 0", async () => {
    const dir = scratch("version-");
    const file = join(dir, "settings.json");
    writeFileSync(file, JSON.stringify({ version: 2 }));
    writeFileSync(join(dir, "report.md"), ["# Research: x", "", "## Key Findings", "1. A note own: no inputs needed here", "", "## Brief check", "- [x] D1 note: Key Findings 1", ""].join("\n"));
    const env = { RESEARCH_SKILL_SETTINGS: file };
    const p = await run(fakeDeps({ env, settings: "file" }), ["providers"]);
    expect(p.code).toBe(2);
    expect(p.err).toContain("version 2 is not supported");
    const c = await run(fakeDeps({ env, settings: "file" }), ["check", join(dir, "report.md")]);
    expect(c.code).toBe(0);
    expect(c.out).toMatch(/ open=0 /);
    expect(c.err).toContain("settings ignored for this check");
  });
});

describe("28: the README and docs say how a release proof is recorded", () => {
  test("docs/release-proof.md names the commit, the fresh install and each result; README points at it", () => {
    const proof = flat(read("docs/release-proof.md"));
    for (const w of ["git rev-parse HEAD", "git status --porcelain", "fresh", "cp -R", "two briefs", "WEB_CACHE_DIR", "follow-up", "merged report", "scope pass", "E2E: commit="]) expect(proof).toContain(w);
    const readme = read("README.md");
    expect(readme).toContain("(docs/release-proof.md)");
  });
});

describe("N4: the AlphaXiv tests leave nothing in TMPDIR", () => {
  test("bun test test/alphaxiv.test.ts in an empty TMPDIR leaves it empty", () => {
    const tmp = scratch("alphaxiv-tmp-");
    const p = Bun.spawnSync([process.execPath, "test", "test/alphaxiv.test.ts"], { cwd: root, env: { ...process.env, TMPDIR: tmp }, timeout: 30_000 });
    expect(p.exitCode).toBe(0);
    expect(readdirSync(tmp)).toEqual([]);
  }, 40_000);
});
