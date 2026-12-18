// The Brief check forms reader.md teaches are forms web check accepts (reader port, 2026-12-18): a tick
// written as the reader text shows it, and a gap tick beside the Gap pass row it shows, raise no open
// item. The examples are read from reader.md itself, so a change to the text is what this checks.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkReport, tickRefs } from "../src/web/check.ts";

const READER = readFileSync(join(import.meta.dir, "..", "skills", "research", "reader.md"), "utf8");
const ticks = [...READER.matchAll(/`(- \[x\] [^`]*)`/g)].map((m) => m[1]!);
const rows = [...READER.matchAll(/`(\| [^`]*\|)`/g)].map((m) => m[1]!);

test("reader.md shows a numbered tick, a gap tick and the gap row beside it", () => {
  expect(ticks.length).toBe(2);
  expect(rows.length).toBe(1);
  expect(tickRefs(ticks[0]!).numbers.length).toBeGreaterThan(0);
  expect(tickRefs(ticks[1]!).gap).toBe(true);
});

test("a report written in reader.md's forms has no Brief check or gap-row open item", () => {
  const ids = tickRefs(ticks[0]!).numbers;
  const max = Math.max(...ids);
  const findings = Array.from({ length: max }, (_, i) => `${i + 1}. Finding ${i + 1}. own: from the brief.`);
  const row = rows[0]!.replace("... |", "price grep | S-1/A grep | not stated |");
  const report = ["# Research: t", "", "## TL;DR", "x (1)", "", "## Key Findings", ...findings, "", "## Gap pass", "| Open item | First route | Second route | Outcome |", "|---|---|---|---|", row, "", "## Brief check", ...ticks, ""].join("\n");
  const r = checkReport(report);
  expect(r.open.map((o) => o.kind + ":" + o.text)).toEqual([]);
  expect(r.brief).toEqual({ ticked: 2, total: 2 });
});
