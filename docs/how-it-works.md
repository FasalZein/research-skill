# How it works

## Run

1. The caller makes the run folder and writes one numbered brief per independent angle. A focused question is one brief.
2. It launches one reader per brief with the same launch text: the pi agent from [`agents/researcher.md`](../agents/researcher.md), another harness's subagent given [`reader.md`](../skills/research/reader.md), or, with no subagent tool, itself following `reader.md`. Same report, same checks.
3. The reader writes a Brief check list before it searches (each deliverable and each bound, such as an as-of date), reads primary sources, writes numbered findings each with a quote from a page it read and each number in its quote, keeps facts later than the as-of date under `After <date>`, and runs `web check` until `open=0`.
4. The caller runs `web check` and a scope pass (every number, extent word and condition in the answer stands in a quote) on each report and sends open items back once as a follow-up brief.
5. Several reports are merged into one file that keeps every finding's quote, renumbers findings and every reference to them (inside `own:` lines too), and that file is checked too.

The caller's steps are in [`skills/research/SKILL.md`](../skills/research/SKILL.md); the reader's steps and report layout are in [`skills/research/reader.md`](../skills/research/reader.md).

## Where reports go

Each run gets a new folder, `research-<date-time>-<topic>`: under the place you name when your machine's or project's instructions allow it (a conflict is reported before anything is written), else where those instructions keep reports, else under the system temp folder. Brief `NN` writes `NN-<slug>/report.md`, with the pages it read and the command output it used saved in `NN-<slug>/report.evidence/` beside it. One report per reader, plus `report.md` in the run folder when several are merged. No folder is reused, so an earlier run's report is never read as evidence.

## Tool chain

Every search and page read goes through one command, `web`. The orders below are the defaults (measured in the provider replay of 2026-12-18); the settings file changes them per profile and per kind ([configuration.md](configuration.md)).

| Call | What it does |
|------|--------------|
| `web search` | Exa, then Monid context.dev, then TinyFish, each when set up (Firecrawl search only when the settings list it); a provider that fails or finds nothing hands over to the next. `--kind papers`: OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing. `--kind x`: bird (when `bird check` finds an X login), then browse-x. Prints title, URL, date and a short snippet for every result. |
| `web fetch` | Tries routes in order until one returns the page: cache, plain HTTP for text files, then TinyFish, Scrapling, Firecrawl (its stealth proxy after a block), Exa, Monid, a browser, and plain HTTP last. X posts: bird, browse-x first. PDFs: TinyFish, Exa, Firecrawl, Monid. `alphaxiv.org/overview/<id>` links: AlphaXiv's overview. Saves the whole page to a file and prints the first 4,000 characters; read the rest with `--grep`. `--pin <folder>` also keeps a copy in the report's evidence folder. |
| `web retraction` | Crossref notices for each DOI: retracted, a correction or concern, none, or error when the check was incomplete. |
| `web providers` | Shows the settings file path, what is set up and what is missing, and the order that results. |
| `web check` | Reads a finished report and lists what it still leaves open: a missing Brief check section, unticked Brief check lines, ticked lines whose answer names no existing numbered finding and no gap, gap ticks with no Gap pass row, gap pass rows with no second route or a route cell that says not run or not tried, Gaps lines that say a page was not read, findings without a quote, quotes that are not in the saved copy of their source, and numbers or dates in a finding that its quote does not hold. No network and no key required; it reads the settings and key variables only to mask key values in its output (a broken settings file is a warning, and the defaults apply), then each report, then each quoted source's saved copy: for a URL, the pinned copy in the report's evidence folder, then the web cache; for a local path, the file. It writes nothing. Exit 0 when it prints open=0. |

Each result starts with a line that names the provider that answered, the routes that failed before it, and `skipped=N` for providers not set up, so a blocked source is reported as blocked and not silently dropped. The contract is in [web-command.md](web-command.md).

Optional extras, used when installed: the Exa skill (similar-page trails, category search) and the Firecrawl skill (site map, batch scrape, structured extract). See [install.md](install.md#optional-skills).
