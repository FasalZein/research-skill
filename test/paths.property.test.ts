// Evidence handoff (closure review A): the path templates in skills/research/SKILL.md give every reader a
// report, an evidence folder and (when the brief limits the report) an evidence file that no other reader and no merge can share, by
// construction (a folder per brief, named by its unique two-digit number). The test reads the templates
// from the skill text itself, so a change to the text is what it checks.
import { expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SKILL = readFileSync(join(import.meta.dir, "..", "skills", "research", "SKILL.md"), "utf8");
const brief = [...new Set([...SKILL.matchAll(/`(<run folder>\/NN-<slug>\/[^`]*)`/g)].map((m) => m[1]!))];
const merge = [...SKILL.matchAll(/`(<run folder>\/report\.md)`/g)].map((m) => m[1]!);

test("SKILL.md names a folder, report, evidence folder and evidence file per brief, and the merge path", () => {
  expect(brief).toEqual(["<run folder>/NN-<slug>/", "<run folder>/NN-<slug>/report.md", "<run folder>/NN-<slug>/report.evidence/", "<run folder>/NN-<slug>/report.evidence.md"]);
  expect(merge.length).toBeGreaterThan(0);
});

const fill = (t: string, nn: string, slug: string) => t.replace("<run folder>", "/run").replace("NN", nn).replace("<slug>", slug);
const inside = (p: string, dir: string) => p.startsWith(dir.endsWith("/") ? dir : dir + "/");

test("paths of different briefs and the merge never coincide or nest, whatever the slugs", () =>
  hegel.test((tc) => {
    const n = tc.draw(gs.integers({ minValue: 1, maxValue: 12 }), "n");
    const slugs = tc.draw(gs.arrays(gs.sampledFrom(["fees", "fees-evidence", "report", "evidence", "a", "a-1", "01", "x"]), { minSize: n, maxSize: n }), "slugs");
    const briefs = slugs.map((s, k) => ({ nn: String(k + 1).padStart(2, "0"), slug: s }));
    const files = briefs.map((b) => brief.map((t) => fill(t, b.nn, b.slug)));
    const mergePath = merge[0]!.replace("<run folder>", "/run");
    for (let a = 0; a < files.length; a++) {
      const [dir] = files[a]!;
      if (mergePath === dir || inside(mergePath, dir!)) throw new Error("merge inside brief " + a);
      for (let b = 0; b < files.length; b++) {
        if (a === b) continue;
        for (const p of files[b]!) if (p === dir || inside(p, dir!)) throw new Error(p + " inside " + dir);
      }
      for (const p of files[a]!.slice(1)) if (!inside(p, dir!)) throw new Error(p + " outside its folder " + dir);
    }
  }, { testCases: 2000 }));
