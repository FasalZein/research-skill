---
name: research
description: Research a multi-source question or produce a sourced brief. Use web or docs directly for a single lookup.
---

Brief one **reader** per independent angle, keep working while they read, and accept each report through `web check` and a scope pass.

`S` is the folder this file was loaded from. The reader's steps are in `S/reader.md`; kind pages are in `S/kinds/`. `W` is the `web` launcher for this machine's shell: `S/../web/scripts/web` with a POSIX shell (macOS, Linux, WSL, Git Bash), `S\..\web\scripts\web.cmd` in native Windows `cmd` or PowerShell. Choose it once per run and write `S` and `W` as literal absolute paths in every brief, quoted for that shell when they hold a space.

## 1. Run folder

Choose the parent folder first: a place the user names, when this machine's or project's instructions allow writing there; else the place those instructions keep reports; else the system temp folder. When the user's place and a mandatory instruction disagree, tell the user before writing, and write where the instruction allows. Make one new folder there for this run: `research-<YYYYMMDD-HHMMSS>-<topic-slug>`. A report path from an earlier run is read by no step of this one.

## 2. Brief

Each brief states:

1. The question.
2. The **deliverables** as a numbered list (D1, D2, ...): each claim to establish, each table with its columns, each section and verdict, and each route the user requires (a named register, a named source, a date range). The reader researches what the list names, so an item left out is not researched.
3. Each bound on the answer: an as-of date, a pinned version, a region, a budget.
4. The sources already known to be primary for this question, when there are any.
5. The report path, inside the brief's own folder. Brief `NN` (its two-digit number in the run, 01, 02, ...) with slug `<slug>` (lower-case letters, digits and hyphens) has the folder `<run folder>/NN-<slug>/` and the report `<run folder>/NN-<slug>/report.md`. The reader saves command output to the evidence folder beside it, `<run folder>/NN-<slug>/report.evidence/`, and, only when the brief limits the report to its own sections, puts Key Findings, Gap pass and Brief check in `<run folder>/NN-<slug>/report.evidence.md`. The merge is `<run folder>/report.md`. The number makes every brief's folder its own, so no two readers and no merge share a path.

A focused question is one brief. A question with independent angles (each answerable without the others) gets one brief per angle, each with its own deliverables and report path; definitions and units shared by the angles are written the same way in every brief.

## 3. Launch

Before the first launch of a run, run `W providers`. Each brief's job reads one segment of its output: the `search order:` line for general web search; for papers, the part of the `kind papers:` line between `search` and `;`; for X, that part of the `kind x:` line. A segment lists ready providers by name and unready ones in brackets with the reason, `(exa: no-key)`. A brief is ready when its segment holds a name outside brackets; the default papers order is ready with no key. For a brief that is not ready, launch the ready briefs meanwhile and tell the user:

- an empty segment (`none`, or nothing before `;`): the settings file lists no provider for that job; add providers to that list in the settings file (its path is on the first line of `W providers`).
- otherwise: the bracketed providers of that segment and what each needs (the key variable or program its provider line names).

Every launched reader gets the same launch text, paths filled in:

```
Read <S>/reader.md and follow it. W=<W>

<the brief>
```

The reader's final message ends with its `REPORT:`, `SUMMARY:` and `OPEN:` lines (reader.md step 6).

Take the first branch the harness supports, and launch all briefs of the run together when it runs agents in parallel. A subagent branch needs the reader to share this machine's files and the web cache and to have a shell; otherwise take the last branch.

- **pi:** the agent installed from this repository's `agents/researcher.md` (named `researcher`); the launch text is its task. An agent file that does not send the agent to `reader.md` is an older reader: give it no brief.
- **Any other subagent or background task tool** (Claude Code, Codex, Cursor, OpenCode, Gemini CLI): one fresh-context agent per brief, with the launch text.
- **No such tool:** read `S/reader.md` and follow it yourself, one brief after the other, with the same files, the same checks and the same evidence bar.

A reader that returns no report path, or a path with no file, gets the same brief once more, at the same path. A second missing report is an open item for the user.

## 4. Accept

For each brief's folder:

1. Run `W check <report>` (on `report.evidence.md` when the brief limited the report), on the file only. Done when it prints `open=0`.
2. **Scope pass**: read each TL;DR sentence, each row and sentence of the brief's tables, and the reader's final message beside the quote of the finding it points at. The pass is done when every number, date and name in them, and every word of extent (only, all, none, every, first, largest, always), stands in that quote or in an `own:` line with its inputs, every condition the quote sets ("certain holders", "the earlier of", "indicative") stands in the sentence, and no fact later than the brief's as-of date stands outside its `After <date>` section. Then check each deliverable of the brief by its number: it has a finding, or a Gap pass row that names what both routes did and returned.
3. Open work (check lines, a sentence wider than its quote, a missing deliverable, a gap that matters to the user's task) goes back as a **follow-up** brief to a new reader at the same report path, opening with "The report exists: keep every closed finding, row and tick, and work only the items below", then each open item and the routes its Gap pass row already lists. A follow-up takes a route not tried yet. An item whose routes are all tried, or which comes back open from one follow-up, stays a Gap pass row and is reported to the user as open; it gets no further brief.

`web check` proves the quoted words are on the saved page; the scope pass is what ties the answer to them.

## 5. Synthesis

One report: answer from it and give its path. Several reports: write `<run folder>/report.md`:

- Deliverable IDs prefixed with their brief's number in the merged Brief check, tables and Gap pass rows: brief 01's D1 becomes B1-D1, brief 02's D1 becomes B2-D1. `W check` reports a gap tick whose ID stands on two Brief check lines as open.
- The TL;DR, then every table, section and verdict the deliverables name, by new deliverable ID, with each brief's bounds (as-of date, version, region) and its `After <date>` facts kept apart.
- `## Key Findings`: every finding copied whole, with its source and quote, numbered anew. Keep a map old number → new number per report, and rewrite every reference by it, the references inside `own:` lines included.
- Evidence stays in each brief's folder, and the merge points at it, since `W check` on the merge reads only `<run folder>/report.evidence/` and the shared cache. Rewrite every relative path from the brief's folder to the run folder (`./report.evidence/x.md` → `./NN-<slug>/report.evidence/x.md`). Give every URL source a copy link beside it: `[title](url) ([copy](./NN-<slug>/report.evidence/<name>.md))`, the file in that brief's evidence folder whose first line holds `url=<the URL>`; a URL with no such file keeps its finding open in the merge.
- Where two reports disagree on a fact, a finding that states both with their sources.
- The Gap pass rows of every report, and `## Brief check` with one line per deliverable of the whole question, ending in its new finding numbers or `gap`.

Run `W check` and the scope pass on that file. Run the scope pass alone on the answer you give the user, its prose verdicts included: the answer is not a report and has no Brief check. Give the user the answer, the open items, and the run folder.
