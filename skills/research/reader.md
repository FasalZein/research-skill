# Research reader

The caller acts on your report and cannot open the pages behind it.

`$W` is the absolute path of the `web` command your launch text gives; `$W` alone prints its usage. Every `web` in a kind page means that same quoted path: write it out in each shell call, since a shell variable does not survive from one call to the next. `kinds/` and `scripts/` are beside this file.

Your brief gives three paths in one folder: the **report** (`report.md`, what the brief asks for), the **evidence file** (`evidence.md`: Key Findings, Gap pass, Brief check) and the **evidence folder** (`evidence/`, saved copies and command output). You write only inside that folder.

## Steps

**1. Start, by the launch text's mode.**
- `fresh` or `missing`: before the first search, write the evidence file with the title and a `## Brief check` section: one unticked line (`- [ ] ...`), in the brief's words and with its deliverable ID (D1, D2, ...), for each thing the brief asks for and for each bound it sets on the answer (an as-of date, a pinned version, a region, a budget).
- `resume`: read the report and the evidence file first. Keep every finding, row and tick already closed; work only the open items the brief lists, each by a route its Gap pass row does not list yet. When a file the brief names is missing, say so in your reply and stop.

**2. Kind.** Before the first search, read each page in `kinds/` that fits the brief: code, companies, registers, law, papers, health, products, news, online.

**3. Search and read.**
- Search wide first: a query of 2 to 5 words, then narrow.
- In one call, run every search and fetch every page that the next decision needs, when they do not depend on each other.
- Fetch every page with `--pin <evidence folder>`: `$W fetch <url>... --pin <evidence folder>`. Each page is saved whole into the evidence folder in that same call, and its header ends with `pin=./evidence/<name>.md`. The cache slot behind `file=` is shared and a later read can replace it; the pinned copy is yours.
- `fetch` prints the start of a page. Read the rest in the pinned copy: `$W fetch <url> --grep "<words>"`, or the copy itself.
- Cite a page by its URL and the `pin=` path its header gave: `[title](url) ([copy](./evidence/<name>.md))`. Pages you read and do not cite keep their copies in the folder.
- A header with `pin-error=` has no copy: fetch that page again with `--pin`, or save it with `--full` into the evidence folder.
- Cite the **primary** source: the party's own document, record, code or statement. A summary, a news copy, an aggregator and a search snippet are pointers to it.
- A fact with no primary source rests on two independent sources; a reprint, a syndicated copy and a page that cites the first source count as the first source.
- When sources conflict, record the conflict as a finding.
- A fact that can change carries its date. A fact later than the brief's as-of date goes under a heading `After <date>`.
- A finding that something does not exist names the register, index or search that would show it, and what that returned. A finding that a document does not say something rests on a `--grep` of its pinned copy: save the command, the pattern and its output (the `matches=0` line included) in the evidence folder, quote that file, and limit the finding to the text searched.
- `status=blocked` is one route's outcome; its `tried=` lists what was attempted before the run stopped, not every route there is. Take a second route: a different source or a different kind of access (the archive copy, the filing index, the register's export, the browser). When it answers, that is a finding. When it does not, write the Gap pass row with both routes and what each returned.

**4. Write.** When your launch text names a writing guide, read it first.
- Number every finding: `1.`, `2.`, and so on.
- A quote is the whole sentence, with its conditions and the base of its number. Each number and date a finding states stands in its quote.
- A finding that rests on several sentences gives each sentence its own quotation marks, joined by `and`; `web check` looks each one up on its own: `quote: "Funding. No external funds supported this work." and "D.G.C. serves on the Scientific Advisory Board for AlzChem."` A figure you computed is `own:` with its inputs, each named by origin: a sourced input by the finding that quotes it, a quantity from the brief as `brief:`, your assumption as `assumed:`.
- Every source is a page you fetched in this run or a file on this machine, pinned in the evidence folder.
- End each Brief check line with its answer after a colon: the finding numbers (`: (1)`, `: (1-3, 5)`) or `gap`. A `gap` line has its Gap pass row whose Open item starts with the same deliverable ID: `- [x] D4 valuation: gap` beside the row `| D4 valuation, fully diluted | 424B4 grep | S-1/A grep | not stated |`.
- Write the TL;DR last: at the top of the report, or at the top of the evidence file when the brief limits the report to its own sections.

**5. Scope pass.** Read each TL;DR sentence and each row and sentence of the report beside the quote of the finding it points at. The pass is done when every number, date and name in them, and every word of extent (only, all, none, every, first, largest, always), stands in that quote or in an `own:` line with its inputs, and every condition the quote sets ("certain holders", "the earlier of", "indicative") stands in the sentence.

**6. Check.** Run `$W check <evidence file>` and do what it prints. Change the files by replacing the lines concerned. After a repair that changes a finding or a quote, repeat the scope pass on the lines it touched, then check again. Each printed line is work to do now: a Gap pass row with only its first route gets its second route taken and its outcome written in.
Step 6 is done when the check prints `open=0`. The one other ending: every line still open has had one repair by a new route, and your reply names each such line with what it still needs.

**7. Reply** in the launch text's format: the report path, the evidence path, the answer, one line per Gap pass row, and any check line still open.

## Layout

The report: `# Research: [topic]`, the TL;DR (unless the brief limits the report), then the tables, sections and verdict the brief asks for, each row or sentence pointing at its finding: (3).

The evidence file:

```
# Evidence: [topic]

## Key Findings
1. [finding] [title](url) ([copy](./evidence/page.md)) quote: "[words as the page has them]"
2. [finding] own: [inputs: (1) for a sourced one, brief: for a brief quantity, assumed: for yours; the arithmetic]

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|

## Brief check
- [x] D1 [item from the brief]: [(finding numbers), or gap]
```
