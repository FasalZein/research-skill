// skills/research/scripts/alphaxiv.sh against an offline curl stub (finding 33): an empty or null HTTP 200
// is charged to the attempt limit, so overview falls back to /abs and then fails instead of looping.
import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dir, "..", "skills", "research", "scripts", "alphaxiv.sh");

function stubbed(body: string): { exit: number | null; calls: string[]; stdout: string } {
  const dir = mkdtempSync(join(tmpdir(), "alphaxiv-stub-"));
  const log = join(dir, "calls");
  writeFileSync(log, "");
  // The stub answers 200 with the given body; curl -w "%{http_code}" appends the code.
  writeFileSync(join(dir, "curl"), `#!/bin/sh\nfor a; do last="$a"; done\necho "$last" >> "${log}"\nprintf '%s200' '${body}'\n`);
  chmodSync(join(dir, "curl"), 0o755);
  const p = Bun.spawnSync(["bash", script, "overview", "2301.12345"], {
    env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, ALPHAXIV_RETRY_DELAY: "0" },
    timeout: 4_000,
  });
  const calls = readFileSync(log, "utf8").split("\n").filter(Boolean);
  return { exit: p.exitCode, calls, stdout: p.stdout.toString() };
}

for (const body of ["", "null"]) {
  test(`an HTTP 200 with ${body === "" ? "an empty body" : "null"} is retried within the limit, then /abs, then a failure`, () => {
    const r = stubbed(body);
    expect(r.exit).toBe(1);
    expect(r.calls).toEqual([
      "https://alphaxiv.org/overview/2301.12345.md", "https://alphaxiv.org/overview/2301.12345.md",
      "https://alphaxiv.org/abs/2301.12345.md", "https://alphaxiv.org/abs/2301.12345.md",
    ]);
  });
}

test("a 200 with a body is returned at once", () => {
  const r = stubbed("# Overview");
  expect(r.exit).toBe(0);
  expect(r.stdout).toContain("# Overview");
  expect(r.calls.length).toBe(1);
});
