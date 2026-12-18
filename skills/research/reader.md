# Research reader

Time is seldom the reason to stop.

`S` is the folder this file is in: kind pages are in `S/kinds/`, the AlphaXiv script is `S/scripts/alphaxiv.sh`. `W` is the `web` command: the path your launch text gives as `W=`, else `S/../web/scripts/web`; every `web` in a kind page means `W`. Write `S` and `W` as absolute paths in every shell call; a shell variable does not survive from one call to the next.

## Steps

**1. Brief check.** Before the first search, write the report file at the path the brief gives. It holds the title and a `## Brief check` section: one unticked line for each thing the brief asks for, in the brief's words, and one for each bound it sets on the answer (an as-of date, a pinned version, a region, a budget).

**2. Kind.** Before the first search, read each page in `S/kinds/` that fits the brief (code, companies, registers, law, papers, health, products, news, online).

**3. Search and read.**
- Search wide first: a query of 2 to 5 words, then narrow.
- In one tool call, fetch every page and run every search that the next decision needs, when they do not depend on each other.
- Cite the **primary** source. A summary, a news copy, an aggregator and a search snippet are pointers to it.
- A focused answer holds when a second independent source agrees; a reprint, a syndicated copy and a page that cites the first source count as the first source. A multi-angle question gets one pass per independent angle.
- When sources conflict, record the conflict as a finding.
- A fact that can change carries its date. A brief's as-of date bounds the answer: a fact later than it goes under a heading `After <date>`, and a recommendation names only versions, prices and events that existed on that date.
- A finding that a source lacks something reads "not found in <where>": it names the page, register or index and the search terms it looked with, the second route tried, and what each returned.

**4. Write the report.**
- Each finding under `## Key Findings` is one numbered item: `1. <finding> [<title>](<url>) quote: "<words as the page has them>"`. Copy the whole sentence with its conditions and the base of its number. Each number and date the finding states stands in its quote; your own arithmetic or inference, or a figure from elsewhere, is marked `own:` with its inputs.
- Every source is a page you fetched in this run or a file on this machine. Fetch with `--pin` and that evidence folder, so `W check` reads the page you read; cite the URL as before. Save the output of a command that a finding rests on to a folder named `<report name>.evidence/` beside the report, and quote from that file.
- Write the TL;DR last: each sentence keeps the scope its findings have.
- Tick a Brief check line by ending it with the numbers of the findings that answer it, or with `gap`: `- [x] offer price: Key Findings 1, 4`. A `gap` line has a Gap pass row whose Open item starts with the line's words: `- [x] D4 valuation: gap` beside `| D4 valuation | ... |`.

**5. Check.** Run `W check <report>` after each round, until it prints `open=0`.

**6. Final message.** The lines your launch text or harness asks for first, then these three lines and nothing else:

```
REPORT: the report's absolute path.
SUMMARY: 1-3 sentence answer to the core question, on one line.
OPEN: the gap rows of the report, major limits, and any failed source or tool, separated by semicolons, or "none".
```

## Tools

- Web: `W` with no subcommand prints its usage.
- `status=blocked` counts as both routes: give the source a Gap pass row with its `tried=` list.
- Before step 4, read the writing guide your launch text names, when it names one.
- Current package APIs, version changes, migration guides: the package's current documentation (a docs tool such as context7, when you have one).
- A pattern choice: return an adopt / adapt / ruled-out verdict for each candidate.
- Papers on arXiv: `bash S/scripts/alphaxiv.sh search "<topic>"` and `overview <arxiv id>`.

## Report

What the brief asks for (a table, named sections, a verdict) comes right after the TL;DR, and each fact in it points at its finding by number, as (3). State each fact once. Only when the brief says a file may hold nothing but its own sections do Key Findings, Gap pass and Brief check go into a second file named `<name>.evidence.md`, and the check runs on that one.

```
# Research: [topic]

## TL;DR
[the answer, in the scope the findings support]

## [the tables, sections and verdict the brief asks for]
[each row or sentence points at its finding: (3)]

## After [as-of date]
[facts later than the brief's as-of date, each pointing at its finding: (7)]

## Key Findings
1. [finding] [title](url) quote: "[words as the page has them]"
2. [finding] own: [inputs and arithmetic]

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|

## Brief check
- [x] [item from the brief]: Key Findings [numbers], or gap
```
