# Spec: the `web` command (search and fetch for research agents)

Status: approved by the owner on 2026-12-02. Target repository: `deep-research-skill`. No push, no GitHub issue: both need the owner's word.

Provider round (2026-12-18): the provider parts below follow the owner's provider decisions and the provider replay of that day: one JSON settings file, job profiles, keys taken in turn, Monid built in, Scrapling and command providers, papers and X providers, a Windows launcher, and the default order measured by the replay (search Exa, Monid context.dev, TinyFish; fetch TinyFish, Scrapling, Firecrawl, Exa, Monid, browser; X posts bird first).

## Why

Measured over 342 researcher runs in 31 days (unpublished author notes):

- 3,151 of 3,568 Exa searches showed the agent 1 result of about 4.4 returned, because the search script prints full page text and the agent cuts the output.
- 157 blocked sites were never read by another route; in 132 of 151 runs with a blocked page the agent never tried the browser, although its instructions say to.
- 903 fetches went to a URL already fetched in the same run.
- Tool output was cut by the harness, and an empty result could not be told apart from a search pattern that matched nothing.

The published research skill also stops when any one of three provider keys is missing. A person with one key, or none, must still get search and fetch.

## What it is

One command with five subcommands. It hides which provider answers. It ships as a second skill in the repository, `skills/web/`, with a launcher `skills/web/scripts/web` and one bundled file `skills/web/scripts/web.mjs` that runs on Node 22 or later and on Bun, with nothing to install. The source is TypeScript under `src/`; the bundle is committed.

```
web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--kind papers|x] [--provider NAME] [--profile P] [--json]
web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--pin DIR] [--profile P] [--json]
web retraction <doi>... [--json]
web providers [--profile P] [--json]
web check <report.md>... [--json]
```

An unknown subcommand, option or option value exits 2 and prints the accepted list. It never falls back to a default.

## Providers

A provider is **set up** when its condition holds. Detection makes no network call (bird search runs `bird check`, which reads local cookies only). A provider that is not set up is not run: the header counts it as `skipped=N` (after `tried=`), and `web providers` names it with the reason. `tried=` lists the routes that ran, plus, in search, an alias skipped as `same-service` (see 429 below).

A remote provider receives the whole URL or query as given. `web fetch` refuses a URL with a user name or password (`user:pass@host`) and `web fetch` and `web search` refuse any URL or query holding a configured key value, before any request; a loopback, private or `.local` URL is read by local routes only, never sent to a remote reader. Provider API calls never follow a redirect (`provider-redirect`). The cache is one folder per user (`web-cache-<uid>`, 0700, files 0600); a pinned copy carries no `file=` path.

| Provider (type) | Set up when | Search | Fetch |
|---|---|---|---|
| exa | a key (default `$EXA_API_KEY`) | POST `https://api.exa.ai/search` | POST `/contents` |
| tinyfish | a key (default `$TINYFISH_API_KEY`) | GET `https://api.search.tinyfish.ai?query=` | POST `https://api.fetch.tinyfish.ai` |
| firecrawl | a key (default `$FIRECRAWL_API_KEY`) | POST `/v2/search` (off by default: not in the default search order) | POST `/v2/scrape`, and again with `"proxy":"stealth"` |
| monid | `monid` CLI on PATH, with a Monid API key stored by `monid keys add --label <label> --key <key>` (the CLI's active key; Monid 0.1.7 reads no key variable, so the settings take no keys for Monid and `web providers` says "CLI present; active account not checked") | `monid run -p context.dev -e /web/search` ($0.002 a call in the replay) | `monid run -p context.dev -e /web/scrape/markdown` ($0.002) |
| monid-tinyfish | `monid` CLI on PATH | no | `monid run -p tinyfish -e /free/fetch` ($0; the replay found it adds nothing to TinyFish direct, so it is in no default order) |
| scrapling | the program of its fetch line on PATH (default `scrapling extract get {url} {out}`) | no | the command, page read from `{out}` |
| command (any name) | the program of its line on PATH | argv with `{query}` (`{n}`, `{out}` optional), prints JSON hits | argv with `{url}` (`{out}` optional; else stdout) |
| plain | always (built-in step) | no | HTTP GET |
| browser | `agent-browser` on PATH | no | a plain HTTP status probe first (404 or 410 there ends the URL as `missing`), then `agent-browser --session web-<pid> open <url>`, `get title` (own 10 s timeout), `get text body`, `close` |
| bird | `bird` on PATH | only when `bird check` finds the owner's X cookies (else `no-login` and browse-x is tried): `bird search --all --max-pages 1 --json -- <q>`, read only, exactly one page, cut to N | x.com and twitter.com status links (`bird read`) and profile links (`bird user-tweets <handle>`) only, always with `--backend fxtwitter` (no login) |
| browse-x | `bun` on PATH and the browse-x script (`$BROWSE_X_SCRIPT`, else `~/.pi/agent/skills/browse-x/scripts/browse-x.ts`) | `browse-x search <q> --json --limit N` (public, no login, through mdfromx.com) | X status and profile links, markdown |
| semanticscholar | always (a key in `$SEMANTIC_SCHOLAR_API_KEY` raises the rate limit; keyless it answered 429 on 9 of 10 calls on 2026-12-18) | `/graph/v1/paper/search`; the hit links the DOI; a year without a day is shown as `year N`, not a date; honours --since/--until | no |
| arxiv | always | arXiv API `export.arxiv.org/api/query` (all words ANDed, by relevance); each hit names `overview: https://alphaxiv.org/overview/<id>`; documented limit one request every 3 s | no |
| alphaxiv | `bash` and the research skill's `scripts/alphaxiv.sh` (`$ALPHAXIV_SCRIPT` overrides) | no | `alphaxiv.org/overview/<id>` and `alphaxiv.org/abs/<id>` links: AlphaXiv's overview of the paper (a pointer to the paper, not the paper) |
| openalex | always (`$RESEARCH_SKILL_MAILTO` puts calls in the polite pool) | `/works?search=`; honours --since/--until; a retracted work says RETRACTED | no |
| crossref | always | no (used by `web retraction`) | no |

Programs are started with their arguments passed straight to them, never through a shell, on every OS; on Windows only `.exe` and `.com` programs are started (a `.cmd` or `.bat` shim, such as an npm-installed CLI, would need cmd.exe, which re-splits arguments, so it is refused with a reason). Programs run without any variable that a key reference names (and without the five built-in key variables) in their environment; on Windows names compare case-insensitively.

Request shapes for exa, tinyfish and firecrawl: copy them from the working scripts `~/.agents/skills/exa/scripts/exa.sh`, `~/.agents/skills/tinyfish/scripts/tinyfish.sh` and `~/.agents/skills/firecrawl/scripts/firecrawl.sh`. Verified live on 2026-12-02: Exa `/search` bills the same $0.007 with or without contents, and `highlights.numSentences` does not bound a highlight (one came back with 6,627 characters). The search request sends `contents: { highlights: { maxCharacters: 300 } }` and no text; the snippet is built from the highlight and cut at 300 characters. Monid endpoints and inputs: `monid inspect -p context.dev -e /web/search` and the provider replay of 2026-12-18. Monid spend comes from the Monid workspace balance.

Never print a key, also not in an error, a cache header or `--json`. Masking works on values: a key is replaced as written, JSON-escaped and percent-encoded inside each string before `--json` is serialised, so field names and JSON syntax stay intact. Every key in use is at least 8 characters (shorter variable values are not used). Errors before the settings are read are masked with the built-in key variables, and a settings error never repeats a profile value. Programs the command runs get the environment without every variable the command's one settings snapshot names as a key, and without the five built-in key variables.

## Settings file

One JSON file, a public interface (schema: `schema/settings.schema.json`; starter: `schema/settings.example.json`). Where: `$RESEARCH_SKILL_SETTINGS`; else on Windows `%APPDATA%\research-skill\settings.json`; else `$XDG_CONFIG_HOME/research-skill/settings.json`; else `~/.config/research-skill/settings.json`. No file: the defaults below. `web providers` prints the path, whether it was found, the profile, the orders and what is missing.

```json
{
  "profile": "research",
  "profiles": {
    "research": {
      "search": ["exa", "monid", "tinyfish"],
      "fetch": ["tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"],
      "kinds": {
        "papers": { "search": ["openalex", "arxiv", "semanticscholar", "exa"], "fetch": ["alphaxiv", "tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"] },
        "x": { "search": ["bird", "browse-x"], "fetch": ["bird", "browse-x", "tinyfish", "scrapling", "monid"] },
        "pdf": { "fetch": ["tinyfish", "exa", "firecrawl", "monid"] }
      }
    }
  },
  "providers": {
    "exa": { "keys": ["$EXA_API_KEY"] },
    "my-scraper": { "type": "command", "fetch": ["my-scraper", "{url}", "{out}"] }
  }
}
```

- **Version.** An optional top-level `"version": 1`. A file without `version` is read as version 1; any other value is exit 2, `settings: version 2 is not supported; this web command reads version 1 (or a file without version)`, except `web check`, which prints that message as a warning and runs with the defaults (see One snapshot). A later format that changes the meaning of a field gets a new version.
- **One snapshot.** The file is read once per run, with `--profile` when given; `--profile` beats `RESEARCH_SKILL_PROFILE`, and an invalid environment value is an error only when no flag is given. `web check` reads no provider: with a broken file it prints a warning and runs.
- **Schema.** `schema/settings.schema.json` is generated from the parser's definitions (`bun run schema`); a test checks the file matches.
- **By type.** Behaviour follows a provider's type, not its name: a renamed Firecrawl gets its own stealth step (`<name>-stealth`), a renamed bird or browse-x keeps the short-post rule, and a command provider is ready for a job when that job's program is on PATH.
- **Profiles.** A job profile holds the search order, the fetch order and per-kind overrides. `--profile NAME` picks one, else `$RESEARCH_SKILL_PROFILE`, else the file's `profile`, else `research`. A profile the file defines starts from the default research profile and replaces only the lists it names.
- **Kinds.** `papers` and `x` are picked by `web search --kind`; in fetch, an X status or profile link takes `x` and a URL ending `.pdf` takes `pdf`. A kind without its own list uses the profile's.
- **Providers.** A built-in name changes that provider (its keys, `enabled`, `retryAfterDefault`) and keeps its type; a new name needs a `type` and may not be a built-in step (`plain`, `plain-html`, `firecrawl-stealth`, `cache`). `keys` only for exa, tinyfish, firecrawl and semanticscholar. A name may appear once per list. The file is read once; a file that exists but cannot be read (a folder, no permission) or is not valid JSON is exit 2 naming the path only.
- **Validation.** An unknown field, a wrong type, a name in an order that is no provider or cannot do that job, a command line without `{url}` / `{query}`: exit 2, one line naming the field (`settings: profiles.research.fetch[0]: "openalex" (type openalex) cannot fetch`).
- **Built-in steps** stay outside the lists: plain first for a text-like or API URL, firecrawl-stealth right after firecrawl (only after a block), plain-html last (not for a PDF).

## Keys

- One key: used as is. A key is at least 8 characters with no control character (a literal in the file, or each comma-separated part of a `$VAR`); a shorter value is not used. Only a variable's own string value counts.
- Several keys: they take turns per call. A turn is a number claimed by creating `<n>.turn` with O_EXCL in the provider's folder under `$WEB_STATE_DIR`, else `research-skill-state-<uid>` in the first non-empty absolute TMPDIR, TEMP or TMP, else the OS temp folder when it is absolute (no absolute folder: no turn file, keys picked at random). A number is never handed out twice: cleanup retires whole blocks of 1,000 (it first creates the marker `retired-<b>`, kept for good, then removes that block's claims), and a claimer whose create lands in a retired block lists again. A listing taken while others create files can miss the newest, so after 16 taken numbers the folder is listed again (at most 32 times).
- One place decides: the call machine (`src/web/call-machine.ts`, XState) takes the turn's key order, moves to the next key on 401/402, ends the call when its time budget is used up, and turns a 429 into the wait before the next service; the search loop, the fetch route runner and `web retraction` only carry out its wait.
- 401 or 402: the next key, until every key was tried; then the provider counts as failed for this call. One absolute deadline per call, set before the key turn is taken (30 s search, 60 s fetch): taking the turn, every retry and the answer itself must fit; an answer after it is a timeout.
- 429: no other key, and no other provider of the same service for this search or URL: the service is the provider type plus its keys (an alias of Exa with the same key is the same service; Monid types share one login), so after a 401/402, a 429 or a timeout an alias is skipped as `same-service` in search and not run in fetch (stealth steps included). The command waits what the service asks in `Retry-After` (seconds or an HTTP date), at most 30 s, then goes to the next service; without `Retry-After` it goes on at once, except arXiv: 3 s, its documented limit, or the provider's `retryAfterDefault`. Every adapter carries the wait under the name it was called by: HTTP providers, Monid, bird and browse-x (their 429s with the whole Retry-After line). A wait that uses up the URL's time ends the URL without sending the next route.

## search

- Order: the profile's search order (default exa, then monid context.dev, then tinyfish; firecrawl search is off unless the settings file lists it). `--kind papers` (default openalex, arxiv, semanticscholar, then exa, which runs only when the three found nothing or failed: the search stops at the first provider with results; on 10 AI-paper queries OpenAlex found the primary paper first on 9, see PROVIDERS.md) and `--kind x` (bird, browse-x) take the kind's order. `--provider NAME` forces one search provider and turns the fallback off. Evidence for the order: the provider replay of 2026-12-18 (unpublished author notes: Exa hit@10 52%, context.dev 37%, TinyFish 24%, Firecrawl 9%).
- A provider that is not set up is not run and adds to `skipped=N` on the last line, with no WARN line. A provider that answers 429 (after the wait in "Keys"), 402, 401 (after every key), 5xx, malformed rows (dropped; a list with none left counts as zero) or nothing within 30 s is skipped, with one line on stdout: `WARN provider=exa http=429 trying=tinyfish` (`trying=` names the next provider in the order that is set up and not of a service already used up in this search, see 429 under "Keys"; `trying=none` when no such provider is left). With `--domain`, providers that cannot filter by site themselves (papers, X, commands) keep only hits on the asked hosts.
- Default `-n 5`, at most 20.
- `--since` and `--until` (YYYY-MM-DD, both days included) go to Exa as `startPublishedDate` and `endPublishedDate`, to Semantic Scholar and OpenAlex as publication-date filters. The other providers ignore them, and the last line says `since=ignored` or `until=ignored`. `--until` earlier than `--since` is a usage error.
- Output, one block per result, and nothing else from the page:

```
1. <title>
   <url>
   <date as YYYY-MM-DD, or "no date">
   <snippet, at most 300 characters, one line>
```

- Last line: `# web search provider=exa results=5/5 tried=-` (`tried=exa:429` after a fallback).
- No search provider set up: exit 1 with one line that names EXA_API_KEY and TINYFISH_API_KEY, says that TinyFish search is free, and points to the settings file.
- A provider that answers with zero results is skipped too, unless `--provider` was given: `WARN provider=exa results=0 trying=tinyfish`, and `tried=exa:0` in the last line (one provider's index can miss a site another has: Exa answered 0 for `--domain reddit.com` where TinyFish found five threads). A provider with results ends the search; no other provider is called.
- Zero results from every provider is exit 0 with `results=0/5`: the last provider that answered names `provider=`, the others are in `tried=` (`provider=firecrawl results=0/5 tried=exa:0,tinyfish:0`). With `--provider`, zero results end the search there. With `--since` or `--until`, only Exa, Semantic Scholar and OpenAlex filter by date: when a later provider answers after Exa's zero, the last line still ends `since=ignored` / `until=ignored`.

## fetch

Each URL is handled alone; several URLs run in parallel, at most 5 at a time, and print in the order given.

### Route order for one URL

1. **Cache.** A page read less than 60 minutes ago is served from the cache file. `--no-cache` skips this step, and every later route asks for a live read (see "Freshness" below).
2. **plain**, first, when the URL looks like text already (path ends in `.md`, `.txt`, `.json`, `.xml`, `.csv`, `.yaml`, `.yml`, or the host is `raw.githubusercontent.com`) or is an API endpoint (a host named `api.*` such as `api.github.com`, `registry.npmjs.org`, a path under `/api/`, or PyPI's `/pypi/<name>[/<version>]/json`). The request sends `Accept: text/markdown, text/plain;q=0.9, */*;q=0.5`. When the answer's content type is markdown, plain text or JSON, it is the page and no other route runs. A JSON answer that parses is saved and printed with one field per line (2-space indent), so `--grep tag_name` shows that field and its neighbours rather than one minified line.
3. **The profile's fetch order** for the URL's kind. Default for a page: tinyfish, scrapling, firecrawl (then firecrawl with the stealth proxy, only when an earlier route was **blocked**), exa, monid, browser. An X status or profile link: bird, browse-x, tinyfish, scrapling, monid (bird and browse-x serve X links only; a profile link is `x.com/<handle>` or `twitter.com/<handle>`, one path segment of 1 to 15 letters, digits or `_`, except the page names bird lists — `home`, `explore`, `search`, `notifications`, `messages`, `settings`, `i`, `compose` — and `tos`, `privacy`, `login`, `logout`, `signup`, `about`, `jobs`, `download`, `bookmarks`, `lists`, `communities`, `premium`, `hashtag`, `intent`; bird failing on a profile is `failed`, so the other routes still run). A PDF: tinyfish, exa, firecrawl, monid. Why this order: in the replay TinyFish read 70% of 40 URLs, and Scrapling (free, 1 s) rescued 9 of the 12 TinyFish failures; bird and every non-browser route read X posts, Exa read none.
4. **plain** with the HTML reduced to text (drop script, style, nav, header and footer elements, then tags; keep link targets), last, so a person with no key and no browser still gets something. Not for a PDF.

A provider that is not set up is not run: `skipped=N` after `tried=` counts the providers of the plan left out, and `web providers` names them.

### Freshness

Remote readers keep caches of their own, and `via=tinyfish` (not `via=cache(...)`) does not mean the page was read just now. Each fetch request says how old a copy the reader may serve: at most 60 minutes, the age of the command's own cache, or none under `--no-cache`.

| Route | Field sent | Default | `--no-cache` | Source |
| --- | --- | --- | --- | --- |
| tinyfish, monid-tinyfish | `ttl` (seconds) | 3600 | 0 (live fetch, except for a short list of sites TinyFish never re-fetches) | docs.tinyfish.ai/tinyfetch/how-to/keep-content-fresh.md; `monid inspect -p tinyfish -e /free/fetch` |
| firecrawl, firecrawl-stealth | `maxAge` (ms) | 3600000 | 0 (always scrapes) | docs.firecrawl.dev/features/fast-scraping |
| exa | `maxAgeHours` | 1 | 0 (fetches fresh) | exa.ai/docs/reference/get-contents |
| monid (context.dev) | `maxAgeMs` query field | 3600000 | 0 (always fetches) | `monid inspect -p context.dev -e /web/scrape/markdown` |
| plain, plain-html | `Cache-Control: no-cache` header | not sent | sent | RFC 9111, 5.2.1.4 |

Without these fields TinyFish serves any cached copy, Firecrawl one up to 2 days old, context.dev one up to 1 day old and Exa its cached copy whenever it has one. With a `ttl` above 0 a site's `Cache-Control: max-age` can make TinyFish accept an older copy (TinyFish docs). Scrapling, browser, bird, browse-x and command providers read the site themselves and get no field.

Why: on 2026-12-18 `web fetch --no-cache https://api.github.com/repos/denoland/deno/releases/latest` gave `"tag_name": "v2.9.8"` via TinyFish in 35 ms (its cached copy), while GitHub and `gh api` gave `v2.9.9`; the same request with `ttl: 0` gave `v2.9.9` in 1.8 s. The command's own cache was not read (`--no-cache` skips it). Since then such an API URL goes to plain HTTP first, and TinyFish gets `ttl`.

### Route order with --wait MS

`--wait MS` (a whole number from 1 to 30000) says the page needs that long to render, so only routes that can wait may answer:

1. **Cache**, under the rule below.
2. **firecrawl** scrape with `waitFor: MS`.
3. **firecrawl** scrape with `waitFor: MS` and the stealth proxy, only when an earlier route was **blocked**.
4. **browser**: open, `agent-browser wait MS`, then read the text.

Every other route is left out; the order is the profile's general fetch order (not a kind's). When neither firecrawl nor browser is set up, the status is `failed` with `reason=wait-needs-firecrawl-or-browser` and no route is tried. The wait counts inside the route's 60 s; the 150 s per URL stay.

Cache with --wait: a saved page answers a `--wait MS` call only when it was read with a wait of at least MS. A page read with a wait answers a call without `--wait`. A page read with `--wait` replaces a saved copy that had a shorter wait or none.

### How a route's answer is judged

| Outcome | When | Next |
|---|---|---|
| ok | 2xx and at least 500 characters of text, or at least 1 character for a text-like URL from step 3 or for a bird- or browse-x-type provider (one post); never for plain (step 9) on x.com or twitter.com, which serves plain HTTP only a script shell: that answer is `blocked` with detail `x-shell` | stop, print |
| blocked | 401, 403, 429, a challenge page (the text holds "Just a moment", "cf-chl", "Enable JavaScript and cookies", "Access denied" or "captcha" and is under 3,000 characters; or, at any length, a title or first line that is the interstitial heading itself: "Just a moment...", "Attention required! \| Cloudflare", "Verify you are human"), or 2xx with under 500 characters of text | next route |
| missing | 404 or 410 | stop: the page does not exist. Print status `missing`. No other route runs |
| failed | 5xx, 402, a timeout, a network error, a provider error, an error thrown inside the route (`route-exception`), a 2xx answer whose content type is not text, markdown, JSON, XML or HTML (`not-text`; a PDF keeps its own route) | next route |

When every route is used up, or the overall deadline stops the run first, the status is `blocked` if any route was blocked, otherwise `failed`; `tried=` lists the routes actually attempted. A paid route (exa, firecrawl) that timed out is not tried again for the same URL.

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
- Status `blocked`, `missing` or `failed`: the header line alone, with `tried=` listing every route and its outcome. For `blocked` add one line: `Only the routes in tried= ran; providers counted in skipped= and routes after a deadline did not. Read the source by a second, independent route, or record it as blocked with the tried list.` A blocked URL is one route's outcome, not two: the reader still owes a second, independent route before it records a gap.
- The whole page is always written to `<cache dir>/<sha1 of the URL>.md`, with the header line as its first line. Cache dir: `$WEB_CACHE_DIR`, else `web-cache-<uid>` in `$TMPDIR` (or `%TEMP%`, `%TMP%`), else in the OS temp folder; `web fetch` makes it 0700 and each file 0600. A page that was not ok is not cached. The file is written to a temp file in the same folder and renamed over the target, so a reader never sees half a page. When the cache cannot be written the page is still printed, and the header has no `file=`.
- `--pin DIR` (DIR: the evidence folder, made when missing): each ok page of the call is also saved, whole and with its header line, as `DIR/<name>.md`, from the cache or from the network alike, and also when the cache cannot be written. The header ends with `pin=./<DIR's last folder>/<name>.md`: the path the evidence file beside DIR cites (`([copy](./evidence/<name>.md))`). `<name>`: host without `www.`, path and query, lower-case, every other run of characters made one `-`, at most 80 characters. A name already held by a copy of another URL (compared as written, `#fragment` included: two hash routes of one page are two copies), or by a file that is not a saved copy (a grep log), gets `-2`, `-3`, ...: a later read of the same URL replaces its own copy, and nothing else is replaced. A new DIR is made 0700 and each copy is 0600; folders that exist keep their modes. A copy is installed whole or not at all: in a folder without hard links the pin fails. Concurrent pins take the lock file `DIR/.web-pin.lock`; a lock is broken only when the process that wrote it on this host has ended, and a file of that name this tool did not write is never removed (the pin fails as busy). A copy that cannot be written gives `pin-error="<reason>"` in place of `pin=`; the page is still printed and the exit code is unchanged. `--json` has `pin` and `pinError` per result. Why: the cache slot behind `file=` is shared by every reader and is replaced by a later read of the URL, so a cited page needs its own copy; in the 2026-12-18 benchmark the reader made that copy with `cp` after reading the header, a separate step (research-skill v1 BUILD.md, "Pin on read"). Copies of pages never cited stay in the folder: they record what the reader read (a finding that a page does not say something rests on its copy), a follow-up run works from them, and `web check` reads files and never deletes them.

### Exit code

0 when every URL ended ok. 1 when any URL ended blocked, missing or failed; every header is still printed. 2 for bad usage.

## providers

`web providers [--profile P] [--json]` prints the settings path (and whether it was found), the profile, one line per provider (ready or not set up and why: the variable or the program that is missing; how many keys and whether they take turns; a warning for a literal key), the search order, the fetch order, the order per kind (names not set up in brackets with the reason), and a `missing:` line. Key values are never printed, only the count of keys.

## retraction

`web retraction <doi>... [--json]` asks Crossref for the notices that update each DOI (`/works?filter=updates:<doi>`, which covers the Retraction Watch data Crossref holds since 2023) and prints `# web retraction doi=<doi> status=retracted|notice|none|not-found|error <notice type, notice DOI, date; ...>`. `retracted` when a notice is a retraction, withdrawal or removal; `notice` for corrections and expressions of concern. A subcommand, not a search flag: its input is a DOI list, not a query, its answer is a status per DOI, and a reader runs it on the papers it cites, after the search. Every notice page is read to the end (cursor, 100 a page, at most 10 pages); a failed, throttled or malformed answer on any page or on the work lookup is `status=error`, never `none`, and exits 1. Conclusive only on positive evidence: the notices read must reach Crossref's `total-results` (a full page without a new cursor, or a short page below the total, is an error), every notice must name this DOI in `update-to` with a type and its own DOI (and a well-formed date when it has one), and `none` needs a work record whose DOI is this DOI. With crossref turned off in the settings the command sends nothing and exits 1.

## check

`web check <report.md>...` reads local Markdown reports and lists what each still leaves open. A research agent's report is done when it prints `open=0`.

What it reads: no network, and it requires no key. It does read, in this order: the settings document and the key variables, only to mask key values in its output (a settings document that does not parse is warned about on stderr and replaced by the built-in defaults, so check still runs); each report; and, for each quoted source, its saved copy as rule g gives it: for a URL, the pinned copy in the report's evidence folder, then the web cache; for a local path, the file. It writes nothing: it creates no folder and changes no mode, and it reads the cache only when the folder exists, is this user's and no other user can write it. Quotes are compared with the saved pages as written; masking applies to what it prints.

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
- **d2.** Each ticked task-list line in the Brief check section whose answer names neither a finding number nor "gap". The answer region is the text after the line's last colon outside parentheses that a space follows ("FY results (2025): (1)" names 1 only), else the line. The answer starts at the start of the region (after a colon), at "(", "gap", "finding"/"Key Findings"/"KF"/"claim" or "#", or after a dash, and is read in one left-to-right pass: items ("(3)", "(1-3, 5)", "Key Findings 2 and 4", "#4", "20 to 24", "gap", "gap pass row 2") joined by ",", ";", "&", "+", "and" or spaces, each range and each further item consumed before anything else; it ends at the line end, a full stop, or a note that starts with "(", with a word after ";" or ",", or with a spaced dash (" - ", " – "). A malformed answer names nothing: an ID with a letter ("6a"), a backwards range, or, after a colon, a region that opens with an ID-like token that does not parse ("6a, #1"). An answer that starts (a finding word, "#", a parenthesised ID group, or an ID after a dash) and breaks ends the reading: "Key Findings 3-2, #1", "KF 6a, #1" and "(2-1), #1" name nothing, and no later ID is taken from them. So do a group of IDs that never closes ("(2, #1") and a range left unfinished ("(2-), #1", "Key Findings 3-, #1"); a parenthesised note that holds a number ("(1) (2 sources)") names nothing beyond the answer before it. IDs up to nine digits; every interval names every ID inside it. A named ID that no numbered top-level item under Key Findings (or Key Claims) carries is an item too (the same items the quote rules read, so a nested numbered step is part of its finding). Every finding is numbered in the v1 format, so in a report with no numbered finding every named ID is open.
- **d3.** Each ticked line whose answer says gap and no Gap pass data row names. A row names the tick when: the tick's own words (before the answer; not a note after it) carry a deliverable ID ("D4", or one qualified by its brief: "B2-D4", "2.D4") and the row's first cell carries the same whole ID (B1-D4 is not B2-D4, D4 is neither); else the first cell equals the tick's words as a whole label (case, spaces and punctuation ignored: "net_income", "EU"); else the first cell and the tick's words share a letter-only word of three or more letters other than a few function words and "gap" (digits never match: "tax 2025" is not "payroll 2025"). The last test is a heuristic ("Paris wages" matches "Paris rent"); the deliverable ID is the reliable form. A gap tick whose deliverable ID stands on more than one Brief check line is open whatever the rows say: no row can tell those lines apart (a merge of several briefs that kept each brief's D1). Why: a gap tick with no row passed (owner decision 2026-12-18); one brief's D1 row closed another brief's D1 gap after a merge (release review 2026-12-18).
- **b, first route.** A first-route cell that is empty, a dash, none or n/a is open when the header names a First route column. Route columns are found by an exact header ("First route", "Second route", case and punctuation ignored) first, then a header holding the phrase, then position.
- **i.** Each top-level Key Findings item with a quote and no `own:` of its own (an `own:` inside a quote or a link does not count) whose numbers or dates the quote does not hold. Numbers are compared by exact signed value ("1,234.5", "$3.4B" = "$3,400 million" = "3.4 Billion", "-$83" differs from "$83", 1,000,000,000,002 from 1,000,000,000,003; ranges "70-78" as two numbers); a percentage is its own unit (34% is not "34 patients"). A number written with a leading decimal point is that decimal ("$.5" is 0.5, not 5). Numbers in words count as one whole quantity on both sides ("twenty-nine" is 29, not 20 or 9; "one hundred and five" is 105, not 100 and 5; "two thousand three hundred" is 2300; "one million" is 1M; a bare "one" in a finding is not read), and a percent after them makes a percentage ("twenty-five percent" is 25%, not 25). Dates by day ("2026-12-18" = "18 Dec 2026" = "December 18, 2026" = "18.12.2026"; a quote's date also supplies its year, month and day). Only a real Gregorian day is a date: "2026-02-30", "2025-02-29" and "31 April 2026" are each one figure held only by the same spelling, not a day and not separate numbers. Dates and quantities with a unit are read before names, so "19.11.2025", "3.4 kg" and "2025 dollars" stay figures. Not read: link text and targets, URLs, paths, arXiv IDs written with "arXiv", DOIs, finding references ("(3)", "(1 & 2)", "(1; 2)", "(1—2)", "see 3", "finding 3", "Key Findings 2 and 4", "KF 3"), read with the d2 answer grammar before names are taken out, when every ID they name is a finding of the report (a backwards range such as "(5-3)" or a reference to a finding the report lacks, such as "KF 99", stays a figure), a page's own date after "read", "accessed", "retrieved", "fetched", "checked", "updated", "dated", "published", "as of", or alone in parentheses, numbers inside identifiers (S-1, GPT-4, Q3, 424B4, 8-K), and numbers that are part of a name: versions of three or more parts (Bun 1.4.4), a two-part version after a capitalised name with no unit after it (Gemini 1.5 Pro), a number of one to three digits after a capitalised name that is no function word, month or figure-leading word (In, Over, About) and has no unit after it (ChatQA 2, Llama 4, PMLR 267), standards (ISO 27001, NIST SP 800-53, RFC 9110), instrument numbers after Regulation/Directive/Decision/No. (2024/1689), COM(2025) 836, document part references (Art. 53(1), 53(1)(d), Section 4.2, Recital 97, Table 2), author-year labels after a capitalised word (Avgerinos 2018), "No. 2", "#11888" and "line 242". A capitalised sentence-opening word before a two-part decimal with no unit ("Revenue 3.4") is read as a name. v1 fixes: DD/MM/YYYY is one date (MM/DD/YYYY when the second part is over 12); a plain count the quote shows by listing that many items of one shape counts as held ("all three models" beside "7.6% for A, 13.1% for B, and 3.6% for C"), and only a plain count: digits alone or a count word with no unit beside it, not "$3", "3.0", "3%", "3 dollars", "three kg" or "USD 3"; a consolidated text's version date ("the consolidated text of 27.07.2026"), a parenthesised year after a lower-case word other than a function word ("1M test (2026)"), and "on <date>" where the date is the day the report file was last written (an observation date) are labels.
- **e.** Each top-level list item under a heading that starts with "Key Findings" or "Key Claims" (same heading forms as above; the section runs to the next heading of its level, subheadings included) that holds neither a quote nor `own:` (an `own:` inside a quote, a link or a URL does not count: `[my own: data](url)` is no marker). A report with no such heading has no findings for rule e; its quotes elsewhere are still checked. A findings section that holds text but no list item (its findings are tables or paragraphs) and no quote or `own:` anywhere is one item, `Key Findings carries no quote: give each finding its source and a quote, or mark it own:`; one quote in a table row or paragraph clears it (rules f to h still check that quote). A section with list items gets the item-by-item rule instead.
- **f.** Each quote, anywhere in the report outside code fences, whose unit names no source.
- **g.** Each quote none of whose sources has a saved copy (read order under "Saved copy of a URL" below). The item names each source and the command that fixes it (`web fetch <url>`, or `file not found: <path>`).
- **h.** Each quote that is in none of the saved copies of the sources its unit names. The item shows the start of the quote (80 characters) and the sources searched. A quote, or an ellipsis part of it, with fewer than two words and fewer than 8 characters that are not spaces is too short to prove anything and is its own item, `quote too short to check: "<quote>"; copy the sentence from the page, at least two words` ("yes", "5" and "d" are too short; "16 Oct 2023", "$0.09 per GB" and "5 g/day" are not).

Quotes and sources. A quote is `quote:` followed by a straight or curly double quotation mark; it ends at the last straight or curly double quotation mark before the next `quote:` or the end of its unit, so it may hold double quotation marks (a quote with prose after it that holds double quotation marks is cut wrong: write inner marks as single ones, which match double ones). Several quoted sentences after one `quote:`, joined by `and`, `,`, `;`, `/`, `+`, `&`, `plus` or `also`, with or without a short label and colon (`"A." and "B."`, `"A."; abstract: "B."`), are several quotes, each checked on its own; two quoted words with only a space between stay one quote. An empty quote among joined ones (`"A." and ""`) is a quote of its own, too short (rule h). `quote:` without a quotation mark is no quote. `own:` marks the agent's own arithmetic or inference. A unit is a list item with its continuation lines and nested items, or a single line outside any list item (a paragraph line, a table row). A source is a Markdown link target or a bare URL (`http://`, `https://`) or a local path (starting with `/`, `~/`, `./` or `../`, bare or as a link target) in the quote's unit, outside the quote itself; a relative path is read from the report's folder. A quote passes when it is in the saved copy of any one of its unit's sources. Rule i also leaves out a string the finding says a page prints (`renders the exponent as "1025"`: a quoted string after renders, prints, shows, displays, reads, spells or writes) and a count word equal to a list the finding writes out (`three proposals: A, B and C`) or to the findings it names (`findings 7 and 9 cover two of these`).

Source forms, each read back exactly as written: a link `[text](target)` or `[text](target "title")`, where the target may hold balanced parentheses (`https://en.wikipedia.org/wiki/Foo_(bar)`); a link `[text](<target>)`, the form for a local path with spaces; a bare URL or path, also in backticks, in `**bold**`, in parentheses, or followed by `.`, `,`, `;`, `:`, `!`, `?` or a table pipe (none of these is part of the source; a closing `)` is part of it only when it closes a `(` inside it). A bare path ends at the first space. A local path with percent-escapes is decoded when the literal path does not exist. The report file itself is no saved copy of a source (`a report cannot be its own source`).

Saved copy of a URL, read in this order: first its copy pinned by `web fetch --pin` in `<report name>.evidence/` beside the report (`report.evidence/` for `report.md` and `report.evidence.md` alike; also `report.md.evidence/`); else the cache file of that URL, whatever its age (the 60 minutes are about a fresh fetch, not about what was read): the file named by the sha1 of the URL as written, else of the URL without its `#fragment`, else the newest cache file whose header line names the URL (one naming it with the same `#fragment` first, then without fragment). The page is the cache file without its header line. A local path's saved copy is the file itself. No copy is the report itself: a pinned, cached or local file that opens the report's file (same device and inode: a hard link, symlink or other spelling) is skipped, and when only the report answers, the quote fails with `a report cannot be its own source`.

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

Crawl, map, structured extract, Exa similar and answer, key health stored between calls, PDF text extraction of our own (a `.pdf` URL goes to the profile's pdf order, default tinyfish, exa, firecrawl, monid; when none of them is set up the status is `failed` with `reason=pdf-needs-firecrawl-or-tinyfish`). X search beyond one page per call.

## Known limits

- A cookie wall or soft-404 page of 500 characters or more that holds none of the challenge markers is judged `ok`.
- Stealth runs only after a route was `blocked` by the site's status. When a provider reports a site block only through its own error code (401, 403, 429 from the provider), that counts as `failed`, so stealth does not run.
- check's phrase rule is a word list, not a reading. It misses a route not taken in other words ("skipped", "never opened", "no time to read", "could only see the abstract"), and it flags a phrase that describes something other than the agent's route ("the fee was not taken", "the PDF could not be read" by anyone). It leaves out words that describe the page ("not readable", "not searchable") through the word end after the verb.
- Inability is not omission: "could not be read", "couldn't fetch", "can't be opened", "cannot open" and "unable to open" say a route was tried and failed, so neither rule b nor rule c counts them; "did not open", "wasn't fetched" and a bare "not read" still count.
- check rule b reads the first-route cell for "not run / not tried" words and, when the header names a First route column, for an empty cell; it never reads the outcome cell: "S-1/A not opened" in the first-route cell or "not extracted" in the outcome cell is not an item.
- check rule d counts ticks, not answers, and rule d2 checks only that a tick names an existing finding or "gap" (and d3 that a gap tick names a Gap pass row by deliverable ID, whole label or a shared word, as rule d3 gives): a ticked line whose named finding does not answer it passes, and a brief item the agent never wrote into the Brief check is not seen. The check holds only as far as the list was written in full before the first search.
- A quote of Han or kana text is matched without word boundaries, so it can start or end inside a longer word of such text, and a quote of fewer than 8 such characters is too short. A hyphen counts as a word boundary: "lock" is found in "lock-up".
- The quote check (rules e to h) proves that the quoted words are in a page the agent saved, not that the finding follows from them: a wrong conclusion from a right quote passes. A finding written as a paragraph or a table row instead of a list item is not checked one by one: one quote anywhere in the section clears rule e for all of them (their quotes are still checked by f to h). A quote from a page read by another tool than `web fetch` has no saved copy until the page is fetched or saved to a local file and cited by its path. A page that changed since it was saved, or that a provider rendered differently (a table flattened, a footnote moved), can hold the words in another order: copy them from the saved copy.
- check rule c treats "not read end to end" as open work; a report that read a page in part by grep must say what it read, not that it did not read the page.
- The cross-line --grep pass runs on 3 adjacent non-empty lines at a time, so `^` and `$` mean the start and end of that stretch, a match must start in its first line and end within it (a phrase longer than about two lines is not found), and a pattern that needs a line break (`\n`) never matches. A page whose single lines are huge (minified text) still costs as much as the line pass does on those lines.
- A page that formats dates in the browser can show a date one day early through Firecrawl (`--wait`, stealth): the renderer runs in another time zone. Seen 2026-12-02 on the ADGM register entry of eToro (ME) Ltd: five "Effective Date" cells read 15 Oct 2023 through Firecrawl and 16 Oct 2023 through TinyFish and in the page's own HTML. Take a date from a read without `--wait` when that read shows the field.
- bird search needs an X login in a browser on this machine (it reads the cookies); without one it answers `no-login` and browse-x is tried. browse-x search depends on mdfromx.com, which answered 503 (search unavailable upstream) on 2026-12-18.
- After a 429 without Retry-After there is no built-in wait except arXiv's documented 3 s; `retryAfterDefault` in the settings sets one.
- Windows: `web.cmd` and the paths (OS temp and config folders, `path.join`) are built for it; no test ran on Windows.
- Exa's `highlights.maxCharacters` is not a hard bound either (a 403-character highlight came back with `maxCharacters: 300`); the snippet is cut at 300 characters locally.

## Proof

- No test calls a real provider. Each provider sits behind one `fetch` function that tests replace with recorded answers. Record one real answer per provider and per subcommand as a fixture; strip keys and account data from it.
- One test per row of the outcome table, per step of the route order, and per failure listed under "Why".
- A property test over the machine: for any list of configured routes and any outcome for each route, the machine ends, tries no route twice, stops at the first ok or missing, never runs stealth before a blocked outcome, and ends `blocked` exactly when no route was ok or missing and at least one was blocked.
- End to end through the launcher: `web providers`, a fetch of a local HTTP server that answers 403 then a second route that answers a page, a cache hit on the second call, a cut page with `--grep`, an unknown option.
- check: tests on real reports (copied into `test/fixtures/reports/`) with their verdicts, two copies of one of them with a Brief check (all ticked: open=0; two unticked: open=2), and property tests over the rules: clean second-route cells give no row item, one added open row adds exactly one item, text outside the Brief check, Gap pass and Gaps sections (task-list lines included) never changes the result, ticking one Brief check line lowers open by exactly one, brief= shows the ticked and total lines of the section, CRLF and LF give the same result, splitting one gap pass table into two changes nothing, a fenced block changes nothing, and the exit code is 0 exactly when every report prints open=0. The cross-line --grep pass: a timed test on a 1.7 M-character wrapped page with patterns that match nothing. The wrapped --grep fallback: a fixture of the hard-wrapped SEC passage.
- A live smoke script, not part of the test suite, that runs one search and three fetches (a docs page, a `raw.githubusercontent.com` file, an X status link) and prints the header lines.

