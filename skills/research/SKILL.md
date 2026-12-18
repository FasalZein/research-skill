---
name: research
description: Research a multi-source question or produce a sourced brief. Use web or docs directly for a single lookup.
---

Brief one **reader** per independent angle, keep working while they read, and accept each report through `web check` and a scope pass.

`S` is the folder this file was loaded from. The reader's steps are in `S/reader.md`; kind pages are in `S/kinds/`. `W` is `S/../web/scripts/web`. Write both as literal absolute paths in every brief.

## 1. Run folder

Choose the parent folder first: a place the user names, when this machine's or project's instructions allow writing there; else the place those instructions keep reports; else the system temp folder. When the user's place and a mandatory instruction disagree, tell the user before writing, and write where the instruction allows. Make one new folder there for this run: `research-<YYYYMMDD-HHMMSS>-<topic-slug>`. A report path from an earlier run is read by no step of this one.

## 2. Brief

Each brief states:

1. The question.
2. The **deliverables** as a numbered list (D1, D2, ...): each claim to establish, each table with its columns, each section and verdict, and each route the user requires (a named register, a named source, a date range). The reader researches what the list names, so an item left out is not researched.
3. Each bound on the answer: an as-of date, a pinned version, a region, a budget.
4. The sources already known to be primary for this question, when there are any.
5. The paths, all inside the brief's own folder. Brief `NN` (its two-digit number in the run, 01, 02, ...) with slug `<slug>` (lower-case letters, digits and hyphens) has the folder `<run folder>/NN-<slug>/`, the report `<run folder>/NN-<slug>/report.md`, the evidence file `<run folder>/NN-<slug>/evidence.md` and the evidence folder `<run folder>/NN-<slug>/evidence/`. The merge is `<run folder>/report.md`. The number makes every brief's folder its own, so no two readers and no merge share a path.

A focused question is one brief. A question with independent angles (each answerable without the others) gets one brief per angle, each with its own deliverables and report path; definitions and units shared by the angles are written the same way in every brief.

## 3. Launch

On first use on a machine run `W providers`. When its search order is `none`, ask the user to export one of `TINYFISH_API_KEY`, `EXA_API_KEY` or `FIRECRAWL_API_KEY`, and stop.

Every launched reader gets the same launch text, paths filled in:

```
Read <S>/reader.md and follow it. W=<W>
Mode: fresh | missing | resume
Final message: the report path, the evidence path, the answer in one to three sentences, and one line per Gap pass row.

<the brief>
```

The mode is `fresh` for a first launch, `missing` when an earlier launch of this brief left no file at its paths (the reader starts fresh at the same paths), and `resume` for a follow-up on files that exist.

Take the first branch the harness supports, and launch all briefs of the run together when it runs agents in parallel. A subagent branch needs the reader to share this machine's files and the web cache and to have a shell; otherwise take the last branch.

- **pi:** the agent whose file names `<S>/reader.md` and `<W>` (on the author's machine `researcher-v1`); the launch text is its task. An agent file that names neither is an older reader: give it no brief.
- **Any other subagent or background task tool** (Claude Code, Codex, Cursor, OpenCode, Gemini CLI): one fresh-context agent per brief, with the launch text.
- **No such tool:** read `S/reader.md` and follow it yourself, one brief after the other, with the same files, the same checks and the same evidence bar.

A reader that returns no report path, or a path with no file, gets the same brief once more with `Mode: missing`. A second missing report is an open item for the user.

## 4. Accept

For each brief's folder:

1. Run `W check <evidence file>`, on the file only. Done when it prints `open=0`.
2. **Scope pass**: step 5 of reader.md, on the TL;DR, the brief's tables and the reader's final message. Then check each deliverable of the brief by its number: it has a finding, or a Gap pass row that names what both routes did and returned.
3. Open work (check lines, a sentence wider than its quote, a missing deliverable, a gap that matters to the user's task) goes back as a **follow-up** brief with `Mode: resume`: both paths, each open item, and the routes its Gap pass row already lists. A follow-up takes a route not tried yet. An item whose routes are all tried, or which comes back open from one follow-up, stays a Gap pass row and is reported to the user as open; it gets no further brief.

`web check` proves the quoted words are on the saved page; the scope pass is what ties the answer to them.

## 5. Synthesis

One report: answer from it and give its path. Several reports: write `<run folder>/report.md`:

- The TL;DR, then every table, section and verdict the deliverables name, by deliverable number, with each brief's bounds (as-of date, version, region) and its `After <date>` facts kept apart.
- `## Key Findings`: every finding copied whole, with its source and quote, numbered anew. Keep a map old number → new number per report, and rewrite every reference by it, the references inside `own:` lines included.
- Where two reports disagree on a fact, a finding that states both with their sources.
- The Gap pass rows of every report, and `## Brief check` with one line per deliverable of the whole question, ending in its new finding numbers or `gap`.

Run `W check` and the scope pass on that file. Run the scope pass alone on the answer you give the user, its prose verdicts included: the answer is not a report and has no Brief check. Give the user the answer, the open items, and the run folder.
