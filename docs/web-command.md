# Spec: the `web` command (search and fetch for research agents)

Status: approved by the owner on 2026-12-02. Target repository: `deep-research-skill`. No push, no GitHub issue: both need the owner's word.

Release scope (research-skill v1, 2026-12-18): this contract describes the v1 baseline as built. The owner's later provider release (research-skill-v1-decisions.md, the revised per-command decision at line 19, which supersedes line 12) replaces the provider parts below, "Never call `monid`" included, when it lands; spec, code and tests change together then. This contract states no order for that release.

## Why

Measured over 342 researcher runs in 31 days (unpublished author notes: research/researcher-bottleneck-2026-12-02.md):

- 3,151 of 3,568 Exa searches showed the agent 1 result of about 4.4 returned, because the search script prints full page text and the agent cuts the output.
- 157 blocked sites were never read by another route; in 132 of 151 runs with a blocked page the agent never tried the browser, although its instructions say to.
- 903 fetches went to a URL already fetched in the same run.
- Tool output was cut by the harness, and an empty result could not be told apart from a search pattern that matched nothing.

The published research skill also stops when any one of three provider keys is missing. A person with one key, or none, must still get search and fetch.

## What it is

One command with four subcommands. It hides which provider answers. It ships as a second skill in the repository, `skills/web/`, with a launcher `skills/web/scripts/web` and one bundled file `skills/web/scripts/web.mjs` that runs on Node 22 or later and on Bun, with nothing to install. The source is TypeScript under `src/`; the bundle is committed.

```
web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--provider NAME] [--json]
web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--json]
web providers [--json]
web check <report.md>... [--json]
```

An unknown subcommand, option or option value exits 2 and prints the accepted list. It never falls back to a default.

## Providers

A provider is **configured** when its condition holds. Detection makes no network call.

| Provider | Configured when | Search | Fetch |
|---|---|---|---|
| exa | `EXA_API_KEY` set | POST `https://api.exa.ai/search` | POST `/contents` |
| tinyfish | `TINYFISH_API_KEY` set | GET `https://api.search.tinyfish.ai?query=` | POST `https://api.fetch.tinyfish.ai` |
| firecrawl | `FIRECRAWL_API_KEY` set | POST `https://api.firecrawl.dev/v2/search` | POST `/v2/scrape`, and again with `"proxy":"stealth"` |
| plain | always | no | HTTP GET |
| browser | `agent-browser` on PATH | no | a plain HTTP status probe first (404 or 410 there ends the URL as `missing`), then `agent-browser --session web-<pid> open <url>`, `get title` (own 10 s timeout), `get text body`, `close` |
| bird | `bird` on PATH | no | x.com and twitter.com status links (`bird read`) and profile links (`bird user-tweets <handle>`, the recent posts) only (a t.co link takes the normal routes), always with `--backend fxtwitter` |

bird and agent-browser run without `EXA_API_KEY`, `TINYFISH_API_KEY` and `FIRECRAWL_API_KEY` in their environment.

Request shapes, headers and answer shapes: copy them from the working scripts `~/.agents/skills/exa/scripts/exa.sh`, `~/.agents/skills/tinyfish/scripts/tinyfish.sh` and `~/.agents/skills/firecrawl/scripts/firecrawl.sh`. Verified live on 2026-12-02: Exa `/search` bills the same $0.007 with or without contents, and `highlights.numSentences` does not bound a highlight (one came back with 6,627 characters). The search request sends `contents: { highlights: { maxCharacters: 300 } }` and no text; the snippet is built from the highlight and cut at 300 characters.

A key variable may hold several keys separated by commas. Pick one at random for each call; no state file and no lock. On 401 or 402, try one other key, then treat the provider as failed for this call.

Never call `monid`. Never run bird without `--backend fxtwitter`: its default uses the owner's X login. Never print a key, also not in an error or in `--json`.

## search

- Order: exa, then tinyfish, then firecrawl, each only when configured. `--provider` forces one and turns the fallback off. Evidence for the order: in a replay of 15 real queries Exa found more first-party sources on 8, equal on 7 (unpublished author notes: research/search-replay-2026-12-02/README.md).
- A provider that answers 429, 402, 401 (after the second key), 5xx or nothing within 30 s is skipped, with one line on stdout: `WARN provider=exa http=429 trying=tinyfish`.
- Default `-n 5`, at most 20.
- `--since` and `--until` (YYYY-MM-DD, both days included) go to Exa as `startPublishedDate` and `endPublishedDate`. TinyFish and Firecrawl ignore them, and the last line says `since=ignored` or `until=ignored`. `--until` earlier than `--since` is a usage error.
- Output, one block per result, and nothing else from the page:

```
1. <title>
   <url>
   <date as YYYY-MM-DD, or "no date">
   <snippet, at most 300 characters, one line>
```

- Last line: `# web search provider=exa results=5/5 tried=-` (`tried=exa:429` after a fallback).
- No provider configured: exit 1 with one line that names the three key variables and says that TinyFish search is free.
- A provider that answers with zero results is skipped too, unless `--provider` was given: `WARN provider=exa results=0 trying=tinyfish`, and `tried=exa:0` in the last line (one provider's index can miss a site another has: Exa answered 0 for `--domain reddit.com` where TinyFish found five threads). A provider with results ends the search; no other provider is called.
- Zero results from every provider is exit 0 with `results=0/5`: the last provider that answered names `provider=`, the others are in `tried=` (`provider=firecrawl results=0/5 tried=exa:0,tinyfish:0`). With `--provider`, zero results end the search there. With `--since` or `--until`, only Exa filters by date: when a later provider answers after Exa's zero, the last line still ends `since=ignored` / `until=ignored`.

## fetch

Each URL is handled alone; several URLs run in parallel, at most 5 at a time, and print in the order given.

### Route order for one URL

1. **Cache.** A page read less than 60 minutes ago is served from the cache file. `--no-cache` skips this step.
2. **bird**, only for an X status link or an X profile link, when configured. A profile link is `x.com/<handle>` or `twitter.com/<handle>` (one path segment of 1 to 15 letters, digits or `_`, any query), except first segments that are pages, not profiles: bird's own list (`home`, `explore`, `search`, `notifications`, `messages`, `settings`, `i`, `compose`) and `tos`, `privacy`, `login`, `logout`, `signup`, `about`, `jobs`, `download`, `bookmarks`, `lists`, `communities`, `premium`, `hashtag`, `intent`. bird failing on a profile is `failed` (FxTwitter sometimes says 'no profile' for an account that exists), so the other routes still run.
3. **plain**, first, when the URL looks like text already (path ends in `.md`, `.txt`, `.json`, `.xml`, `.csv`, `.yaml`, `.yml`, or the host is `raw.githubusercontent.com`). The request sends `Accept: text/markdown, text/plain;q=0.9, */*;q=0.5`. When the answer's content type is markdown, plain text or JSON, it is the page and no other route runs.
4. **tinyfish** fetch.
5. **exa** contents.
6. **firecrawl** scrape as markdown.
7. **firecrawl** scrape with the stealth proxy, only when an earlier route was **blocked**.
8. **browser**.
9. **plain** with the HTML reduced to text (drop script, style, nav, header and footer elements, then tags; keep link targets), last, so a person with no key and no browser still gets something.

A route that is not configured is left out of the list.

### Route order with --wait MS

`--wait MS` (a whole number from 1 to 30000) says the page needs that long to render, so only routes that can wait may answer:

1. **Cache**, under the rule below.
2. **firecrawl** scrape with `waitFor: MS`.
3. **firecrawl** scrape with `waitFor: MS` and the stealth proxy, only when an earlier route was **blocked**.
4. **browser**: open, `agent-browser wait MS`, then read the text.

bird, plain, tinyfish, exa and plain-html are left out. When neither firecrawl nor browser is configured, the status is `failed` with `reason=wait-needs-firecrawl-or-browser` and no route is tried. The wait counts inside the route's 60 s; the 150 s per URL stay.

Cache with --wait: a saved page answers a `--wait MS` call only when it was read with a wait of at least MS. A page read with a wait answers a call without `--wait`. A page read with `--wait` replaces a saved copy that had a shorter wait or none.

### How a route's answer is judged

| Outcome | When | Next |
|---|---|---|
| ok | 2xx and at least 500 characters of text, or at least 1 character for a text-like URL from step 3 or for bird; never for plain (step 9) on x.com or twitter.com, which serves plain HTTP only a script shell: that answer is `blocked` with detail `x-shell` | stop, print |
| blocked | 401, 403, 429, a challenge page (the text holds "Just a moment", "cf-chl", "Enable JavaScript and cookies", "Access denied" or "captcha" and is under 3,000 characters), or 2xx with under 500 characters of text | next route |
| missing | 404 or 410 | stop: the page does not exist. Print status `missing`. No other route runs |
| failed | 5xx, 402, a timeout, a network error, a provider error, an error thrown inside the route (`route-exception`), a 2xx answer whose content type is not text, markdown, JSON, XML or HTML (`not-text`; a PDF keeps its own route) | next route |

When every route is used up, or the overall deadline stops the run first, the status is `blocked` if any route was blocked, otherwise `failed`; `tried=` lists the routes actually attempted. (The printed line "Every route was tried." below predates this note and overstates a deadline stop; it lives in the fetch code, which the provider release changes.) A paid route (exa, firecrawl) that timed out is not tried again for the same URL.

Time: each route has 60 s; all routes of one URL together have 150 s. When the 150 s are reached, the route that runs is cut, `tried=` says `timeout` for it, and the URL ends with the outcomes so far (`blocked` if any route was blocked, otherwise `failed`). One URL's failure never stops another URL's header line.

This is the one lifecycle of the command. Write it as an XState 5 machine: one type for its states, one place for its steps. The route runner sends it outcomes and does what it says. No other code decides the next route.

### Output for one URL

```
# web fetch status=ok url=<the URL as given> via=tinyfish tried=plain:403 chars=4000/48211 truncated=yes title="<title>" file=<cache path>
<text, cut at --max-chars>
[cut at 4000 of 48211 characters. The whole page is in the file above; read it there or use --grep.]
```

- With `--wait MS` the header gains `wait=MS` after `via=` (after `url=` when the status is not ok), and so does the cache file's first line. A cache hit shows the wait the page was read with.
- `url=<the URL as given>` is the second field of every fetch header line (ok, blocked, missing, failed).
- `--max-chars` default 4,000. `--full` prints the whole page. Why 4,000: in the 24 runs of the 2026-12-18 benchmark, half of 900 quoted passages ended within the first 4,000 characters of their page (68% within 12,000, the earlier default). The replay shows only where each quoted passage sits in its page, not how the reader first reached it. The 44% figure in research-skill v1 BUILD.md is a model, not an observation: `sum(min(total, limit))` over 731 logged headers of plain capped previews, counting grep output and explicit caps as if they were previews; it says nothing about the characters readers actually read or how they reached a quote (review 2026-12-18, Astra).
- `--grep PATTERN` (a JavaScript regular expression, case-insensitive) prints only matching lines with 2 lines of context, and the header gains `matches=<k>`. When no line matches, the pattern is tried once more across line breaks: on each run of 3 adjacent non-empty lines (blank lines skipped) with every run of whitespace made one space, a match starting in the first of them, so a phrase split by a hard wrap (SEC filings are saved that way) is found. Each such match prints with 100 characters of context on both sides (about 2 non-empty lines: the median non-empty line in 194 cached pages is 51 characters), groups split by `--` as for lines, after the line `[no line matched; these matches cross line breaks (whitespace joined to one space)]`; `matches=` counts the matches shown. When any line matches, the output is the line form alone. When the pattern as a regular expression matches nothing in either form, or is not a valid regular expression (not a usage error), it is read once more as plain text, case-insensitive, by line and then across line breaks, and the output starts with `[no regular-expression match; the pattern was read as plain text]`, so `--grep 'between $70'` finds "between $70.00"; `matches=0` means the plain text is not in the page either. Output past `--max-chars` is cut with a line that gives the match count and says to narrow the pattern. Zero matches is exit 0 with `matches=0` and the page's size in the header, so "no match" and "no page" look different.
- A cache hit prints `via=cache(<provider that first read it>)`.
- Status `blocked`, `missing` or `failed`: the header line alone, with `tried=` listing every route and its outcome. For `blocked` add one line: `Every route was tried. Record this source as blocked, with the tried list.`
- The whole page is always written to `<cache dir>/<sha1 of the URL>.md`, with the header line as its first line. Cache dir: `$WEB_CACHE_DIR`, else `$TMPDIR/web-cache`, else `/tmp/web-cache`. A page that was not ok is not cached. The file is written to a temp file in the same folder and renamed over the target, so a reader never sees half a page. When the cache cannot be written the page is still printed, and the header has no `file=`.

### Exit code

0 when every URL ended ok. 1 when any URL ended blocked, missing or failed; every header is still printed. 2 for bad usage.

## providers

Prints one line per provider: name, configured or not and why not (the variable or the program that is missing), and what it serves. Then the search order and the fetch order that result. Key values are never printed, only the count of keys.

## check

`web check <report.md>...` reads local Markdown reports and lists what each still leaves open. No network, no keys, no cache. A research agent's report is done when it prints `open=0`.

The parts of a report it reads. The agent writes the Brief check before its first search, one unticked line per thing the brief asks for, and ticks each line as the report answers it (with where, or "gap"):

```
## Brief check
- [ ] offer price
- [x] ticker and exchange: Key Findings 2
- [x] net proceeds: gap

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|

## Gaps / Uncertainty
- ...
```

Open items, per report:

- **a.** No heading that starts with "Brief check" (any level, any case; a leading number such as "7." or "3)" and emphasis such as `**` are ignored in every heading title): one item, `no Brief check section: add one unticked line for each thing the brief asks for`. A missing or empty "Gap pass" section is not an item: a report with every brief line ticked and no gap needs no table.
- **b.** Each data row of a gap pass table (each table read on its own: a table is a run of adjacent lines that start with `|`; its first row is the header, a separator row is skipped and not required; a row whose first cell says "none" is not a row) whose second-route cell (the column headed "Second route", else the third column) is empty, a dash, "none" or "n/a" (emphasis and a final full stop ignored, in either order), or says a route was not taken: "not" or "n't" before opened, read, fetched, searched, extracted, tried, taken, checked, attempted, run or done (optionally with "yet" or "been" between: "not yet read", "hasn't been checked"), or did, do or does with "not"/"n't" before the base form ("did not open", "didn't read", "did not run"). Any case. The first-route cell (the column headed "First route", else the second column) opens the row too when it says no route ran at all: "not run", "not tried", "not attempted", "not done", "not taken", "did not try" and the like. A first-route cell that names what the route did not get ("S-1/A not opened", "Not extracted") is a result, not an omission. Why: in the 2026-12-18 benchmark run r02 wrote "not run" in both route cells and passed.
- **c.** Each line in a section whose heading starts with "Gaps" that says something was not read, opened, fetched, extracted, checked or searched, by the same phrase rule.
- **d.** Each unticked task-list line in the Brief check section. A task-list line is a GitHub Flavored Markdown task item: a list marker (`-`, `*`, `+`, or a number with `.` or `)`), then `[ ]` (unticked) or `[x]`/`[X]` (ticked), then a space or the line end. A Brief check section with no task-list line is one item. Task-list lines under other headings are not read.
- **d2.** Each ticked task-list line in the Brief check section whose answer names neither a finding number nor "gap". The answer region is the text after the line's last colon outside parentheses that a space follows ("FY results (2025): (1)" names 1 only), else the line. The answer starts at the start of the region (after a colon), at "(", "gap", "finding"/"Key Findings"/"KF"/"claim" or "#", or after a dash, and is read in one left-to-right pass: items ("(3)", "(1-3, 5)", "Key Findings 2 and 4", "#4", "20 to 24", "gap", "gap pass row 2") joined by ",", ";", "&", "+", "and" or spaces, each range and each further item consumed before anything else; it ends at the line end, a full stop, or a note that starts with "(", with a word after ";" or ",", or with a spaced dash (" - ", " – "). A malformed answer names nothing: an ID with a letter ("6a"), a backwards range, or, after a colon, a region that opens with an ID-like token that does not parse ("6a, #1"). IDs up to nine digits; every interval names every ID inside it. A named ID that no numbered top-level item under Key Findings (or Key Claims) carries is an item too (the same items the quote rules read, so a nested numbered step is part of its finding). Every finding is numbered in the v1 format, so in a report with no numbered finding every named ID is open.
- **d3.** Each ticked line whose answer says gap and no Gap pass data row names. A row names the tick when: the tick's own words (before the answer; not a note after it) carry a deliverable ID ("D4") and the row's first cell carries the same one; else the first cell equals the tick's words as a whole label (case, spaces and punctuation ignored: "net_income", "EU"); else the first cell and the tick's words share a letter-only word of three or more letters other than a few function words and "gap" (digits never match: "tax 2025" is not "payroll 2025"). The last test is a heuristic ("Paris wages" matches "Paris rent"); the deliverable ID is the reliable form. Why: a gap tick with no row passed (owner decision 2026-12-18).
- **b, first route.** A first-route cell that is empty, a dash, none or n/a is open when the header names a First route column. Route columns are found by an exact header ("First route", "Second route", case and punctuation ignored) first, then a header holding the phrase, then position.
- **i.** Each top-level Key Findings item with a quote and no `own:` of its own (an `own:` inside a quote or a link does not count) whose numbers or dates the quote does not hold. Numbers are compared by exact signed value ("1,234.5", "$3.4B" = "$3,400 million" = "3.4 Billion", "-$83" differs from "$83", 1,000,000,000,002 from 1,000,000,000,003; ranges "70-78" as two numbers); a percentage is its own unit (34% is not "34 patients"). Numbers in words count as one whole quantity on both sides ("twenty-nine" is 29, not 20 or 9; "one million" is 1M; a bare "one" in a finding is not read). Dates by day ("2026-12-18" = "18 Dec 2026" = "December 18, 2026" = "18.12.2026"; a quote's date also supplies its year, month and day). Dates and quantities with a unit are read before names, so "19.11.2025", "3.4 kg" and "2025 dollars" stay figures. Not read: link text and targets, URLs, paths, arXiv IDs written with "arXiv", DOIs, finding references ("(3)", "see 3", "finding 3") when every ID they name is a finding of the report, a page's own date after "read", "accessed", "retrieved", "fetched", "checked", "updated", "dated", "published", "as of", or alone in parentheses, numbers inside identifiers (S-1, GPT-4, Q3, 424B4, 8-K), and numbers that are part of a name: versions of three or more parts (Bun 1.4.4), a two-part version after a capitalised name with no unit after it (Gemini 1.5 Pro), standards (ISO 27001, NIST SP 800-53, RFC 9110), instrument numbers after Regulation/Directive/Decision/No. (2024/1689), COM(2025) 836, document part references (Art. 53(1), 53(1)(d), Section 4.2, Recital 97, Table 2), author-year labels after a capitalised word (Avgerinos 2018), "No. 2", "#11888" and "line 242". A capitalised sentence-opening word before a two-part decimal with no unit ("Revenue 3.4") is read as a name.
- **e.** Each top-level list item under a heading that starts with "Key Findings" or "Key Claims" (same heading forms as above; the section runs to the next heading of its level, subheadings included) that holds neither a quote nor `own:`. A report with no such heading has no findings for rule e; its quotes elsewhere are still checked. A findings section that holds text but no list item (its findings are tables or paragraphs) and no quote or `own:` anywhere is one item, `Key Findings carries no quote: give each finding its source and a quote, or mark it own:`; one quote in a table row or paragraph clears it (rules f to h still check that quote). A section with list items gets the item-by-item rule instead.
- **f.** Each quote, anywhere in the report outside code fences, whose unit names no source.
- **g.** Each quote none of whose sources has a saved copy. The item names each source and the command that fixes it (`web fetch <url>`, or `file not found: <path>`).
- **h.** Each quote that is in none of the saved copies of the sources its unit names. The item shows the start of the quote (80 characters) and the sources searched. A quote, or an ellipsis part of it, with fewer than two words and fewer than 8 characters that are not spaces is too short to prove anything and is its own item, `quote too short to check: "<quote>"; copy the sentence from the page, at least two words` ("yes", "5" and "d" are too short; "16 Oct 2023", "$0.09 per GB" and "5 g/day" are not).

Quotes and sources. A quote is `quote:` followed by a straight or curly double quotation mark; it ends at the last straight or curly double quotation mark before the next `quote:` or the end of its unit, so it may hold double quotation marks (a quote with prose after it that holds double quotation marks is cut wrong: write inner marks as single ones, which match double ones). `quote:` without a quotation mark is no quote. `own:` marks the agent's own arithmetic or inference. A unit is a list item with its continuation lines and nested items, or a single line outside any list item (a paragraph line, a table row). A source is a Markdown link target or a bare URL (`http://`, `https://`) or a local path (starting with `/`, `~/`, `./` or `../`, bare or as a link target) in the quote's unit, outside the quote itself; a relative path is read from the report's folder. A quote passes when it is in the saved copy of any one of its unit's sources.

Source forms, each read back exactly as written: a link `[text](target)` or `[text](target "title")`, where the target may hold balanced parentheses (`https://en.wikipedia.org/wiki/Foo_(bar)`); a link `[text](<target>)`, the form for a local path with spaces; a bare URL or path, also in backticks, in `**bold**`, in parentheses, or followed by `.`, `,`, `;`, `:`, `!`, `?` or a table pipe (none of these is part of the source; a closing `)` is part of it only when it closes a `(` inside it). A bare path ends at the first space. A local path with percent-escapes is decoded when the literal path does not exist. The report file itself is no saved copy of a source (`a report cannot be its own source`).

Saved copy of a URL: the cache file of that URL, whatever its age (the 60 minutes are about a fresh fetch, not about what was read): the file named by the sha1 of the URL as written, else of the URL without its `#fragment`, else the newest cache file whose header line names the URL without fragment. The page is the cache file without its header line. A local path's saved copy is the file itself.

Matching: the quote and the page are put in the same normal form, then the page must contain the quote as whole words: where the quote starts or ends with a letter or digit, the page character beyond it is no letter or digit ("controlled trial" is not in "uncontrolled trial"), and a number does not run on with ",digit" or ".digit" ("$100,000" is not in "$100,000,000"). Han, hiragana and katakana are written without spaces, so no word boundary is asked for next to those characters. The normal form reads a Markdown backslash escape (`\"`, `\_`, `\[`, `\*`) as its character, reads `[text](url)` as its text; makes case, non-breaking spaces and whitespace runs one form; makes straight and curly quotation marks and apostrophes one character, and hyphens and dashes one character; and drops Markdown emphasis marks (`*`, `_`) and table pipes. An ellipsis (`...` or `…`) in a quote splits it into parts that must all be in the page, in that order. An empty quote is never found.

A section runs to the next heading of the same or a higher level, so a subheading inside Brief check is still part of it; lines inside fenced code blocks (headings, task lines, table rows, Gaps lines) are read by no rule. Several Brief check sections are counted together.

Output, per report: `# web check file=<path> open=<n> brief=<ticked>/<lines> quotes=<found>/<total> rows=<gap pass rows>` (`brief=none` when there is no Brief check heading), then one line per item, `- line <n>: <the row or line>` (the rule a item has no line number), cut at 300 characters like a search snippet. When any report has an open item, this text follows once, after all reports:

```
Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.
```

When any item of rules e to i is listed, this block follows (the block above prints only when an item of rules a to d is listed):

```
For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted. A number or date a finding states stands in its quote; one computed or taken from elsewhere makes the finding own: with its inputs.
```

A report that cannot be read is a failed input, as a failed URL is for fetch: its line is `# web check file=<path> error="<the system's reason>"`, the other reports still print, and the exit code is 1.

Exit code: 0 when every report was read and has `open=0`; 1 when any report has an open item or could not be read; 2 for bad usage (no file, an unknown option).

## --json

One JSON document on stdout with the same facts as the text form (for search: provider, tried, results; for fetch: one object per URL with status, via, tried, chars, total, truncated, title, file, matches, text; for check: one object per report with file, open, brief ({ticked, total}, or null with no Brief check), quotes ({found, total}), rows, items (kind, line, text) and error, and the closing text as message, or null at open=0).

## Out of scope

Crawl, map, structured extract, Exa similar and answer, key health stored between calls, PDF text extraction (send a `.pdf` URL to firecrawl first, then tinyfish; when neither is configured the status is `failed` with `reason=pdf-needs-firecrawl-or-tinyfish`).

## Known limits

- A cookie wall or soft-404 page of 500 characters or more that holds none of the challenge markers is judged `ok`.
- Stealth runs only after a route was `blocked` by the site's status. When a provider reports a site block only through its own error code (401, 403, 429 from the provider), that counts as `failed`, so stealth does not run.
- check's phrase rule is a word list, not a reading. It misses a route not taken in other words ("skipped", "never opened", "no time to read", "could only see the abstract"), and it flags a phrase that describes something other than the agent's route ("the fee was not taken", "the PDF could not be read" by anyone). It leaves out words that describe the page ("not readable", "not searchable") through the word end after the verb.
- Inability is not omission: "could not be read", "couldn't fetch", "can't be opened", "cannot open" and "unable to open" say a route was tried and failed, so neither rule b nor rule c counts them; "did not open", "wasn't fetched" and a bare "not read" still count.
- check rule b reads the first-route cell for "not run / not tried" words and, when the header names a First route column, for an empty cell; it never reads the outcome cell: "S-1/A not opened" in the first-route cell or "not extracted" in the outcome cell is not an item.
- check rule d counts ticks, not answers, and rule d2 checks only that a tick names an existing finding or "gap" (and d3 that a gap tick shares a word with a Gap pass row): a ticked line whose named finding does not answer it passes, and a brief item the agent never wrote into the Brief check is not seen. The check holds only as far as the list was written in full before the first search.
- A quote of Han or kana text is matched without word boundaries, so it can start or end inside a longer word of such text, and a quote of fewer than 8 such characters is too short. A hyphen counts as a word boundary: "lock" is found in "lock-up".
- The quote check (rules e to h) proves that the quoted words are in a page the agent saved, not that the finding follows from them: a wrong conclusion from a right quote passes. A finding written as a paragraph or a table row instead of a list item is not checked one by one: one quote anywhere in the section clears rule e for all of them (their quotes are still checked by f to h). A quote from a page read by another tool than `web fetch` has no saved copy until the page is fetched or saved to a local file and cited by its path. A page that changed since it was saved, or that a provider rendered differently (a table flattened, a footnote moved), can hold the words in another order: copy them from the saved copy.
- check rule c treats "not read end to end" as open work; a report that read a page in part by grep must say what it read, not that it did not read the page.
- The cross-line --grep pass runs on 3 adjacent non-empty lines at a time, so `^` and `$` mean the start and end of that stretch, a match must start in its first line and end within it (a phrase longer than about two lines is not found), and a pattern that needs a line break (`\n`) never matches. A page whose single lines are huge (minified text) still costs as much as the line pass does on those lines.
- A page that formats dates in the browser can show a date one day early through Firecrawl (`--wait`, stealth): the renderer runs in another time zone. Seen 2026-12-02 on the ADGM register entry of eToro (ME) Ltd: five "Effective Date" cells read 15 Oct 2023 through Firecrawl and 16 Oct 2023 through TinyFish and in the page's own HTML. Take a date from a read without `--wait` when that read shows the field.
- Exa's `highlights.maxCharacters` is not a hard bound either (a 403-character highlight came back with `maxCharacters: 300`); the snippet is cut at 300 characters locally.

## Proof

- No test calls a real provider. Each provider sits behind one `fetch` function that tests replace with recorded answers. Record one real answer per provider and per subcommand as a fixture; strip keys and account data from it.
- One test per row of the outcome table, per step of the route order, and per failure listed under "Why".
- A property test over the machine: for any list of configured routes and any outcome for each route, the machine ends, tries no route twice, stops at the first ok or missing, never runs stealth before a blocked outcome, and ends `blocked` exactly when no route was ok or missing and at least one was blocked.
- End to end through the launcher: `web providers`, a fetch of a local HTTP server that answers 403 then a second route that answers a page, a cache hit on the second call, a cut page with `--grep`, an unknown option.
- check: tests on real reports (copied into `test/fixtures/reports/`) with their verdicts, two copies of one of them with a Brief check (all ticked: open=0; two unticked: open=2), and property tests over the rules: clean second-route cells give no row item, one added open row adds exactly one item, text outside the Brief check, Gap pass and Gaps sections (task-list lines included) never changes the result, ticking one Brief check line lowers open by exactly one, brief= shows the ticked and total lines of the section, CRLF and LF give the same result, splitting one gap pass table into two changes nothing, a fenced block changes nothing, and the exit code is 0 exactly when every report prints open=0. The cross-line --grep pass: a timed test on a 1.7 M-character wrapped page with patterns that match nothing. The wrapped --grep fallback: a fixture of the hard-wrapped SEC passage.
- A live smoke script, not part of the test suite, that runs one search and three fetches (a docs page, a `raw.githubusercontent.com` file, an X status link) and prints the header lines.

