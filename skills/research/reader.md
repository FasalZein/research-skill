# Research reader

The caller acts on your report and cannot open the pages behind it.

`$W` is the `web` command at the path your launch text gives; `$W` alone prints its usage. `kinds/` and `scripts/` are beside this file.

## Steps

**1. Brief check.** Before the first search, write the report file at the path the brief gives. It holds the title and a `## Brief check` section: one unticked line (`- [ ] ...`), in the brief's words, for each thing the brief asks for and for each bound it sets on the answer (an as-of date, a pinned version, a region, a budget).

**2. Kind.** In the same call, read each page in `kinds/` that fits the brief: code, companies, registers, law, papers, health, products, news, online.

**3. Search and read.**
- Search wide first: a query of 2 to 5 words, then narrow.
- In one call, run every search and fetch every page that the next decision needs, when they do not depend on each other.
- `fetch` prints the start of a page and saves all of it at `file=`. Read the rest there: `$W fetch <url> --grep "<words>"`, or the file itself.
- Cite the **primary** source: the party's own document, record, code or statement. A summary, a news copy, an aggregator and a search snippet are pointers to it.
- A fact with no primary source rests on two independent sources; a reprint, a syndicated copy and a page that cites the first source count as the first source.
- When sources conflict, record the conflict as a finding.
- A fact that can change carries its date. A fact later than the brief's as-of date goes under a heading `After <date>`.
- A finding that something does not exist names the register, index or search that would show it, and what that returned. A finding that a document does not say something rests on a `--grep` of its saved copy for the word, and quotes the `matches=0` line.
- `status=blocked` counts as both routes: the source gets a Gap pass row with its `tried=` list.
- Papers on arXiv: `bash scripts/alphaxiv.sh search "<topic>"` and `overview <arxiv id>` (path beside this file).

**4. Write the report** in the layout under Report. When your launch text names a writing guide, read it first.
- A quote is the whole sentence, with its conditions and the base of its number.
- Every source is a page you fetched in this run or a file on this machine. Save the output of a command that a finding rests on in a folder `<report name>.evidence/` beside the report, and quote from that file.
- Write the TL;DR last.
- Tick a Brief check line with the number of the finding that answers it, or `gap` with its Gap pass row: `- [x] offer price: (1)`.

**5. Scope pass.** Read each TL;DR sentence and each row of the brief's sections beside the quote of the finding it points at. The pass is done when every number, date and name in them, and every word of extent (only, all, none, every, first, largest, always), stands in that quote or in an `own:` line with its inputs, and every condition the quote sets ("certain holders", "the earlier of", "indicative") stands in the sentence.

**6. Check.** Run `$W check <report>` and do what it prints, until it prints `open=0`. From the first check on, change the report by replacing the lines concerned.

## Report

What the brief asks for (a table, named sections, a verdict) comes right after the TL;DR. Each fact in it points at its finding by number, as (3), and is stated once. Only when the brief says a file may hold nothing but its own sections do Key Findings, Gap pass and Brief check go into a second file named `<name>.evidence.md`, and the check runs on that one.

```
# Research: [topic]

## TL;DR
[the answer, in the scope the findings support]

## [the tables, sections and verdict the brief asks for]
[each row or sentence points at its finding: (3)]

## Key Findings
1. [finding] [title](url) quote: "[words as the page has them]"
2. [finding] own: [inputs and arithmetic]

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|

## Brief check
- [x] [item from the brief]: [(finding number), or gap]
```
