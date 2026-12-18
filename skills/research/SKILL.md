---
name: research
description: Research a question on the web through a reader that returns a report with a checked quote behind every finding. Use when the user wants a topic researched, compared or investigated across sources. A single fact, one known URL or library docs is a direct web or docs call.
---

Brief one **reader** per independent angle, keep working while they read, and accept each report through `web check` and a scope pass.

`S` is the folder this file was loaded from. The reader's steps are in `S/reader.md`; kind pages are in `S/kinds/`. `W` is `S/../web/scripts/web`. Write both as literal absolute paths in every brief.

## 1. Run folder

Make one new folder for this run: `research-<YYYYMMDD-HHMMSS>-<topic-slug>`, under the place the user names, else under the place this machine's or project's instructions keep reports, else under the system temp folder. Never reuse a folder: a report path from an earlier run is read by no step of this one. Every report of the run goes in it, one file per reader.

## 2. Brief

Each brief states:

1. The question.
2. The **deliverables** as a numbered list: each claim to establish, each table with its columns, each verdict. The reader researches what the list names, so an item left out is not researched.
3. Each bound on the answer: an as-of date, a pinned version, a region, a budget.
4. The sources already known to be primary for this question, when there are any.
5. The report path: `<run folder>/<angle-slug>.md`, and its evidence path `<run folder>/<angle-slug>.evidence.md` when the brief limits the report to its own sections. Choose every path before the first launch: `report.md` is reserved for the merge, and no two briefs share a slug.

A focused question is one brief. A question with independent angles (each answerable without the others) gets one brief per angle, each with its own deliverables and report path; definitions and units shared by the angles are written the same way in every brief.

## 3. Launch

On first use on a machine run `W providers`. When its search order is `none`, ask the user to export one of `TINYFISH_API_KEY`, `EXA_API_KEY` or `FIRECRAWL_API_KEY`, and stop.

Take the first branch the harness supports. Launch all briefs of the run together when the harness runs agents in parallel.

- **pi with the `researcher` agent:** the brief is its task.
- **Any other subagent or background task tool** (Claude Code, Codex, Cursor, OpenCode, Gemini CLI): one fresh-context agent per brief, with this text, paths filled in:

  ```
  Read <S>/reader.md and follow it. W=<W>
  Final message: the report path, the answer in one to three sentences, and one line per Gap pass row.

  <the brief>
  ```
- **No such tool:** read `S/reader.md` and follow it yourself, one brief after the other, with the same report files, the same checks and the same evidence bar.

## 4. Accept

For each report:

1. Run `W check <report>`. Done when it prints `open=0`; the lines it prints otherwise are open work for a follow-up brief to the same reader path.
2. **Scope pass.** Read the report's TL;DR and the rows of the tables the brief asked for beside the quotes of the findings they point at, and the report beside its brief. The pass is done when every deliverable of the brief has a finding or a Gap pass row, and every number, date, name and word of extent (only, all, none, every, first, largest) in the answer stands in its quote or an `own:` line, with the conditions the quote sets. A sentence that claims more than its quote goes back as a follow-up brief, or is narrowed to what the quote says.

`web check` proves the quoted words are on the saved page; the scope pass is what ties the answer to them. A gap that matters to the user's task is a follow-up brief.

## 5. Synthesis

One report: answer from it and give its path. Several reports: write `<run folder>/report.md`: TL;DR, the tables the user asked for, then `## Key Findings` with each finding line copied **with its source and quote** and renumbered, the Gap pass rows of every report, and a `## Brief check` with one line per deliverable of the whole question, ticked with its new finding number or `gap`. Run `W check` and the scope pass on that file too. Give the user the answer and the run folder.
