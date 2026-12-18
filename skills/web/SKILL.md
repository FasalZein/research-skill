---
name: web
description: Search the web and read pages through one command that picks the provider. Use for any web search or page fetch during research.
---

# web

`W` is the absolute path of `scripts/web` in this skill's folder (native Windows `cmd` or PowerShell: `scripts\web.cmd`): write it out in full in every shell call, quoted when it holds a space, from any working directory. Use `W` for every search and page read. It falls back across providers by itself, caches pages for 60 minutes and never prints more than you ask for.

- Search: `W search "xstate v5 setup" -n 5 --since 2026-01-01 --until 2026-06-30`
- Fetch (several URLs run in parallel): `W fetch https://stately.ai/docs/setup --grep "createMachine"`
- Current data (a latest release, a price, a status): `W fetch <url> --no-cache` asks every route for a live read, remote readers' own caches included; without it a page can be an hour old, or older where the site's own cache headers allow it. API URLs (`api.*` hosts, `/api/` paths) are read by plain HTTP first.
- Fetch and keep a copy for citing: `W fetch <url>... --pin <evidence folder>` saves each page whole into that folder and ends the header with `pin=./evidence/<name>.md`, the path to cite as `([copy](./evidence/<name>.md))`. The cache file behind `file=` is shared and a later read replaces it; the pinned copy stays until a later read of the same URL into the same folder, so pin a re-read (`--wait`, `--no-cache`) into another folder to keep both.
- Slow or script-heavy page (a regulator register): `W fetch "https://register.fca.org.uk/s/firm?id=001b000000MfF1EAAV" --wait 6000` (only Firecrawl and the browser can wait; the header shows `wait=6000`)
- What is set up, the settings file path and the order: `W providers`
- Papers: `W search "llm agents tool use" --kind papers --since 2023-01-01` (OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing; hits link the DOI or arXiv page when the source has one; an arXiv hit names its AlphaXiv overview link, a pointer to the paper, not the paper). Before you cite a paper: `W retraction <doi>...` (Crossref notices: `status=retracted` means do not use it as evidence without saying so).
- X search: `W search "from:handle topic" --kind x` (bird when `bird check` finds the owner's X login, read only, one page; else browse-x, public; `tried=bird:no-login` says which)
- X: a status link or a profile link (`https://x.com/<handle>`, recent posts) is read through bird without a login, then browse-x. A search with zero results from one provider tries the next (`tried=exa:0`).
- Before you call a report done: `W check report.md`. Each line it prints is open work with its own repair; it is done at `open=0`. The rules are in docs/web-command.md ("check").
- Each finding under `## Key Findings` names its source and copies words from it: `[424B4](<url>) quote: "words as the page has them"` (or `own:` with the inputs for your own arithmetic); `web check` confirms the quote is in the saved copy of that source as whole words (`quotes=found/total`); quote at least two words, a path with spaces as `[t](<path>)`.

Read the header line before the text:

`# web fetch status=ok url=https://example.com/a via=tinyfish tried=plain:403 chars=4000/48211 truncated=yes title="..." file=/tmp/web-cache-<uid>/<sha1>.md pin=./evidence/example-com-a.md`

- `status`: ok, blocked, missing (the page does not exist) or failed. Exit 1 when any URL is not ok. `url` is the URL as you gave it.
- `via` answered; `tried` lists the earlier routes and why each gave up ; `skipped=N` counts providers not set up here (`W providers` names them). `via=cache(x)` is a page read in the last hour.
- `chars=shown/total`: when `truncated=yes`, read the rest in `file` or use `--grep` (`matches=0` means the page exists and has no match; a phrase split by a line break is still found, under a line that says so; a pattern with no regex match, such as `between $70`, is retried as plain text, under a line that says so).
- `status=blocked`: the routes in `tried=` failed before the command stopped; it does not mean every route there is was tried. Take another route, or record the source as blocked with the tried list.
- `pin` (with `--pin`): the saved copy, relative to the folder that holds the evidence folder; `pin-error="..."` when it could not be written.
- Search ends with `# web search provider=exa results=5/5 tried=-`; `WARN` lines show a provider fallback.
