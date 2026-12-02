# Spec: the `web` command (search and fetch for research agents)

Status: approved by the owner on 2026-12-02. Target repository: `deep-research-skill`. No push, no GitHub issue: both need the owner's word.

## Why

Measured over 342 researcher runs in 31 days (unpublished author notes: research/researcher-bottleneck-2026-12-02.md):

- 3,151 of 3,568 Exa searches showed the agent 1 result of about 4.4 returned, because the search script prints full page text and the agent cuts the output.
- 157 blocked sites were never read by another route; in 132 of 151 runs with a blocked page the agent never tried the browser, although its instructions say to.
- 903 fetches went to a URL already fetched in the same run.
- Tool output was cut by the harness, and an empty result could not be told apart from a search pattern that matched nothing.

The published research skill also stops when any one of three provider keys is missing. A person with one key, or none, must still get search and fetch.

## What it is

One command with three subcommands. It hides which provider answers. It ships as a second skill in the repository, `skills/web/`, with a launcher `skills/web/scripts/web` and one bundled file `skills/web/scripts/web.mjs` that runs on Node 22 or later and on Bun, with nothing to install. The source is TypeScript under `src/`; the bundle is committed.

```
web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--provider NAME] [--json]
web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--json]
web providers [--json]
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
| bird | `bird` on PATH | no | x.com and twitter.com status links only (a t.co link takes the normal routes), always with `--backend fxtwitter` |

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
- Zero results is exit 0 with `results=0/5`.

## fetch

Each URL is handled alone; several URLs run in parallel, at most 5 at a time, and print in the order given.

### Route order for one URL

1. **Cache.** A page read less than 60 minutes ago is served from the cache file. `--no-cache` skips this step.
2. **bird**, only for an X status link, when configured.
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
| ok | 2xx and at least 500 characters of text, or at least 1 character for a text-like URL from step 3 | stop, print |
| blocked | 401, 403, 429, a challenge page (the text holds "Just a moment", "cf-chl", "Enable JavaScript and cookies", "Access denied" or "captcha" and is under 3,000 characters), or 2xx with under 500 characters of text | next route |
| missing | 404 or 410 | stop: the page does not exist. Print status `missing`. No other route runs |
| failed | 5xx, 402, a timeout, a network error, a provider error, an error thrown inside the route (`route-exception`), a 2xx answer whose content type is not text, markdown, JSON, XML or HTML (`not-text`; a PDF keeps its own route) | next route |

When every route is used up, the status is `blocked` if any route was blocked, otherwise `failed`. A paid route (exa, firecrawl) that timed out is not tried again for the same URL.

Time: each route has 60 s; all routes of one URL together have 150 s. When the 150 s are reached, the route that runs is cut, `tried=` says `timeout` for it, and the URL ends with the outcomes so far (`blocked` if any route was blocked, otherwise `failed`). One URL's failure never stops another URL's header line.

This is the one lifecycle of the command. Write it as an XState 5 machine: one type for its states, one place for its steps. The route runner sends it outcomes and does what it says. No other code decides the next route.

### Output for one URL

```
# web fetch status=ok url=<the URL as given> via=tinyfish tried=plain:403 chars=12000/48211 truncated=yes title="<title>" file=<cache path>
<text, cut at --max-chars>
[cut at 12000 of 48211 characters. The whole page is in the file above; read it there or use --grep.]
```

- With `--wait MS` the header gains `wait=MS` after `via=` (after `url=` when the status is not ok), and so does the cache file's first line. A cache hit shows the wait the page was read with.
- `url=<the URL as given>` is the second field of every fetch header line (ok, blocked, missing, failed).
- `--max-chars` default 12,000. `--full` prints the whole page.
- `--grep PATTERN` (a JavaScript regular expression, case-insensitive) prints only matching lines with 2 lines of context, and the header gains `matches=<k>`. Output past `--max-chars` is cut with a line that gives the match count and says to narrow the pattern. Zero matches is exit 0 with `matches=0` and the page's size in the header, so "no match" and "no page" look different.
- A cache hit prints `via=cache(<provider that first read it>)`.
- Status `blocked`, `missing` or `failed`: the header line alone, with `tried=` listing every route and its outcome. For `blocked` add one line: `Every route was tried. Record this source as blocked, with the tried list.`
- The whole page is always written to `<cache dir>/<sha1 of the URL>.md`, with the header line as its first line. Cache dir: `$WEB_CACHE_DIR`, else `$TMPDIR/web-cache`, else `/tmp/web-cache`. A page that was not ok is not cached. The file is written to a temp file in the same folder and renamed over the target, so a reader never sees half a page. When the cache cannot be written the page is still printed, and the header has no `file=`.

### Exit code

0 when every URL ended ok. 1 when any URL ended blocked, missing or failed; every header is still printed. 2 for bad usage.

## providers

Prints one line per provider: name, configured or not and why not (the variable or the program that is missing), and what it serves. Then the search order and the fetch order that result. Key values are never printed, only the count of keys.

## --json

One JSON document on stdout with the same facts as the text form (for search: provider, tried, results; for fetch: one object per URL with status, via, tried, chars, total, truncated, title, file, matches, text).

## Out of scope

Crawl, map, structured extract, Exa similar and answer, key health stored between calls, PDF text extraction (send a `.pdf` URL to firecrawl first, then tinyfish; when neither is configured the status is `failed` with `reason=pdf-needs-firecrawl-or-tinyfish`).

## Known limits

- A cookie wall or soft-404 page of 500 characters or more that holds none of the challenge markers is judged `ok`.
- Stealth runs only after a route was `blocked` by the site's status. When a provider reports a site block only through its own error code (401, 403, 429 from the provider), that counts as `failed`, so stealth does not run.
- Exa's `highlights.maxCharacters` is not a hard bound either (a 403-character highlight came back with `maxCharacters: 300`); the snippet is cut at 300 characters locally.

## Proof

- No test calls a real provider. Each provider sits behind one `fetch` function that tests replace with recorded answers. Record one real answer per provider and per subcommand as a fixture; strip keys and account data from it.
- One test per row of the outcome table, per step of the route order, and per failure listed under "Why".
- A property test over the machine: for any list of configured routes and any outcome for each route, the machine ends, tries no route twice, stops at the first ok or missing, never runs stealth before a blocked outcome, and ends `blocked` exactly when no route was ok or missing and at least one was blocked.
- End to end through the launcher: `web providers`, a fetch of a local HTTP server that answers 403 then a second route that answers a page, a cache hit on the second call, a cut page with `--grep`, an unknown option.
- A live smoke script, not part of the test suite, that runs one search and three fetches (a docs page, a `raw.githubusercontent.com` file, an X status link) and prints the header lines.

