# research-skill

Web research for any agent harness: a reader per independent angle returns a report in which every finding carries a quote from a page it saved, and `web check` confirms each quote is on that page. One command, `web`, searches and reads through the providers you set up ([Exa](https://exa.ai), [TinyFish](https://tinyfish.ai), [Firecrawl](https://firecrawl.dev), Monid, Scrapling, a browser, and keyless OpenAlex, arXiv and Crossref for papers), in an order a settings file can change; [AlphaXiv](https://alphaxiv.org) adds paper overviews.

Successor of deep-research-skill (frozen). What changed in v1: one shared reader file (`skills/research/reader.md`) for every harness, one reader per independent angle, one new folder per run, a scope pass before the check, a synthesis that keeps the quotes so it can be checked too, and a shorter default page print (4,000 characters; the whole page is saved and read with `--grep`).

## Layout

- `skills/research/SKILL.md`: what the calling agent does (run folder, briefs, launch, accept, synthesis).
- `skills/research/reader.md`: what the reader does (steps and report layout). Read by the pi `researcher` agent, by another harness's subagent, or inline by the caller.
- `skills/research/kinds/`: one page per kind of question; `skills/research/scripts/alphaxiv.sh`.
- `skills/web/`: the `web` command (`scripts/web`, built from `src/web/`); spec in `docs/web-command.md`.

## Install

Both folders must sit side by side, because the research skill finds `web` at `../web/scripts/web` from its own folder. `web` needs Node 22 or later, or Bun.

```bash
git clone <this repo> ~/src/research-skill   # local only for now: no public remote yet
R=~/src/research-skill/skills
```

Per harness: link both folders into a skills directory the harness reads. Directories were checked on 2026-12-18 against each harness's docs (source per row); whether each harness has a subagent tool that SKILL.md's second launch branch can use was not checked: where it has none, the caller follows reader.md itself.

| Harness | User-level install | Directory source |
|---|---|---|
| Claude Code | `ln -s $R/research $R/web ~/.claude/skills/` (project: `.claude/skills/`) | code.claude.com/docs/en/skills (search snippet of the official page; page not opened) |
| Codex | `ln -s $R/research $R/web ~/.agents/skills/` (project: `.agents/skills/`) | learn.chatgpt.com/docs/build-skills, "Where Codex loads local skills" (page read) |
| Cursor | `ln -s $R/research $R/web ~/.cursor/skills/` or `~/.agents/skills/` | cursor.com/cn/docs/context/skills (search snippet of the official page; page not opened) |
| OpenCode | `ln -s $R/research $R/web ~/.config/opencode/skills/` (also reads `~/.claude/skills`, `~/.agents/skills`) | opencode.ai/docs/skills (page read) |
| Gemini CLI | `ln -s $R/research $R/web ~/.gemini/skills/` or `~/.agents/skills/` | geminicli.com/docs/cli/using-agent-skills (search snippet of the official page; page not opened) |
| pi | `ln -s $R/research $R/web ~/.pi/agent/skills/`, plus an agent file named `researcher` whose body tells it to read reader.md (pattern: `~/.pi/agent/agents/researcher-v1.md` on the author's machine) | the author's machine, where `~/.pi/agent/skills/web` is such a link (not from pi docs) |

One link in `~/.agents/skills/` serves Codex, Cursor, OpenCode and Gemini CLI by those docs.

`npx skills add` may also work once the repo is public; not tested.

## Providers and settings

With no setup at all, `web fetch` works through plain HTTP and papers search works (OpenAlex, arXiv, Semantic Scholar); general search needs one search provider (TinyFish is free). Each provider below adds coverage; `web` uses whichever it finds and falls back across them by itself. `skills/web/scripts/web providers` (Windows: `skills\web\scripts\web.cmd providers`) prints the settings path, what is set up, what is missing and the order that results.

Default order (from the provider replay of 2026-12-18): search Exa, then Monid context.dev, then TinyFish (Firecrawl search only when your settings list it); fetch TinyFish, Scrapling, Firecrawl, Exa, Monid, browser; X posts bird first; papers OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing, and AlphaXiv overviews for `alphaxiv.org/overview/<id>` links. A provider that is not set up is skipped: the header says `skipped=N` and `web providers` names them.

| Provider | Setup | Cost |
|---|---|---|
| TinyFish | `TINYFISH_API_KEY` (https://agent.tinyfish.ai/api-keys) | search and fetch free |
| Exa | `EXA_API_KEY` (https://dashboard.exa.ai/api-keys) | about $0.007 a search, $0.001 a page |
| Firecrawl | `FIRECRAWL_API_KEY` (https://firecrawl.dev) | credits (1 a page, more for PDFs and X posts) |
| Monid | `npm i -g @monid-ai/cli`, then log in with `monid keys` (Monid bills the CLI's stored login; there is no key in the settings) | $0.002 a context.dev search or page, from your Monid balance |
| Scrapling | `pip install "scrapling[fetchers,rag]"` (`[rag]` is needed for markdown output), `scrapling` on PATH | free, local |
| browser | [agent-browser](https://github.com/vercel-labs/agent-browser) on PATH | free, local |
| bird | [bird](https://github.com/edxeth/bird) on PATH; X search runs only when `bird check` finds an X login in Safari, Chrome or Firefox (read commands only, one page per search) | free |
| browse-x | `bun` plus the browse-x script (`BROWSE_X_SCRIPT=/path/to/browse-x.ts`) | free, public X, no login |
| OpenAlex, arXiv, Semantic Scholar, Crossref, AlphaXiv (bash + the research skill's alphaxiv.sh) | nothing (optional: `SEMANTIC_SCHOLAR_API_KEY`, `RESEARCH_SKILL_MAILTO=you@example.org` for the polite pools) | free |

### Settings file

Optional. Without it the defaults apply. Location:

| OS | Path |
|---|---|
| macOS, Linux | `$XDG_CONFIG_HOME/research-skill/settings.json`, else `~/.config/research-skill/settings.json` |
| Windows | `%APPDATA%\research-skill\settings.json` |
| any | `RESEARCH_SKILL_SETTINGS=/path/to/settings.json` overrides |

Start from `schema/settings.example.json` (schema: `schema/settings.schema.json`). It holds job profiles (pick one with `--profile` or `RESEARCH_SKILL_PROFILE`), the search and fetch order per profile, per-kind orders (`papers`, `x`, `pdf`), and providers with their keys as `"$ENV_VAR"` references. A literal key in the file works but is discouraged: the file then holds a secret. Several keys for one provider take turns per call across runs; 401 and 402 move to the next key; a 429 waits what the service asks (at most 30 s) and goes to the next service. A command provider runs any scraper you have: `{"type": "command", "fetch": ["my-scraper", "{url}", "{out}"]}` (`{query}` and `{n}` for search, which prints JSON hits). Full contract: docs/web-command.md, "Settings file" and "Keys".

### Environment Variables

```bash
export TINYFISH_API_KEY="your-key"         # https://agent.tinyfish.ai/api-keys  (search and fetch are free)
export EXA_API_KEY="your-key"              # https://dashboard.exa.ai/api-keys   (tried first for search when set)
export FIRECRAWL_API_KEY="fc-your-key"     # https://firecrawl.dev               (also reads pages that block other routes)

# Each accepts several keys separated by commas; they take turns per call:
export EXA_API_KEY="key1,key2,key3"
```

Run `skills/web/scripts/web providers` to see what is configured and the order that results. With no key at all, page fetch still works through plain HTTP and, when installed, Scrapling and [agent-browser](https://github.com/vercel-labs/agent-browser); papers search works without a key; general search needs one search provider (a key, or the Monid CLI). AlphaXiv's paper overview needs no key.

Optional: [bird](https://github.com/edxeth/bird) on PATH lets `web fetch` read public X posts and a profile's recent posts without a login.

### Where reports go

Each run gets a new folder, `research-<date-time>-<topic>`: under the place you name when your machine's or project's instructions allow it (a conflict is reported before anything is written), else where those instructions keep reports, else under the system temp folder. One report per reader, plus `report.md` when several are merged. No folder is reused, so an earlier run's report is never read as evidence.

## Usage

```text
/research <topic>
```

## How it works

1. The caller makes the run folder and writes one numbered brief per independent angle (a focused question is one brief).
2. It launches one reader per brief with the same launch text: a pi agent whose file names `reader.md` and `web`, another harness's subagent given `reader.md`, or, with no subagent tool, itself following `reader.md`. Same report, same checks.
3. The reader writes a Brief check list before it searches, reads primary sources, writes numbered findings each with a quote from a page it saved, does a scope pass (every number, extent word and condition in its answer stands in a quote), and runs `web check` until `open=0`.
4. The caller runs `web check` and its own scope pass on each report and sends open items back once as a follow-up brief; several reports are merged into one file that keeps every finding's quote, renumbers findings and every reference to them (inside `own:` lines too), and that file is checked too.

### Tool Chain

Every search and page read goes through one command, `web`. The orders below are the defaults (measured in the provider replay of 2026-12-18); the settings file changes them per profile and per kind.

| Call | What it does |
|------|--------------|
| `web search` | Exa, then Monid context.dev, then TinyFish, each when set up (Firecrawl search only when the settings list it); a provider that fails or finds nothing hands over to the next. `--kind papers`: OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing. `--kind x`: bird (when `bird check` finds an X login), then browse-x. Prints title, URL, date and a short snippet for every result. |
| `web fetch` | Tries routes in order until one returns the page: cache, plain HTTP for text files, then TinyFish, Scrapling, Firecrawl (its stealth proxy after a block), Exa, Monid, a browser, and plain HTTP last. X posts: bird, browse-x first. PDFs: TinyFish, Exa, Firecrawl, Monid. `alphaxiv.org/overview/<id>` links: AlphaXiv's overview. Saves the whole page to a file and prints the first 4,000 characters. |
| `web retraction` | Crossref notices for each DOI: retracted, a correction or concern, none, or error when the check was incomplete. |
| `web providers` | Shows the settings file path, what is set up and what is missing, and the order that results. |
| `web check` | Reads a finished report and lists what it still leaves open: a missing Brief check section, unticked Brief check lines, ticked lines whose answer names no existing numbered finding and no gap, gap ticks with no Gap pass row, gap pass rows with no second route or a route cell that says not run or not tried, Gaps lines that say a page was not read, findings without a quote, quotes that are not in the saved copy of their source, and numbers or dates in a finding that its quote does not hold. No network; a broken settings file is a warning here. Exit 0 when it prints open=0. |

Each result starts with a line that names the provider that answered, the routes that failed before it, and `skipped=N` for providers not set up, so a blocked source is reported as blocked and not silently dropped. The contract is in [docs/web-command.md](docs/web-command.md).

Optional extras, used when installed: the Exa skill (similar-page trails, category search) and the Firecrawl skill (site map, batch scrape, structured extract).

## File Structure

```text
research-skill/
├── skills/
│   ├── research/
│   │   ├── SKILL.md              # What the caller does: run folder, briefs, launch, accept, synthesis
│   │   ├── reader.md             # What a reader does: steps and report layout
│   │   ├── kinds/                # One page per kind of research, read on demand
│   │   └── scripts/alphaxiv.sh   # AlphaXiv paper lookup (no API key needed)
│   └── web/
│       ├── SKILL.md              # How to call web and read its header line
│       └── scripts/
│           ├── web               # Launcher (Bun, else Node)
│           └── web.mjs           # The bundled command
├── src/web/                      # TypeScript source of web.mjs
├── test/                         # bun test test/
└── docs/web-command.md           # The command's contract
```

Build and test: `bun install && bun run build && bun test test/`.

## Release scope

v1: the research skill, `reader.md`, and the `web` command with the settings file, the providers above and the default order measured by the provider replay of 2026-12-18 (the owner's provider round).

## OS Compatibility

The research skill finds its files from its own folder, so any install location works as long as `research/` and `web/` are siblings. macOS and Linux. Windows: `skills\web\scripts\web.cmd` runs `web.mjs` with bun or node 22+, and settings, cache and key-turn files use `%APPDATA%` and the OS temp folder; not tested on a Windows machine yet. WSL works like Linux.

## Optional Skills

None is required. Each adds calls that `web` leaves out; the research skill uses them when it finds them. All three are by [@edxeth](https://github.com/edxeth).

| Skill | Install | Adds |
|-------|---------|------|
| [Exa](https://github.com/edxeth/superlight-exa-skill) | `npx skills add edxeth/superlight-exa-skill` | Similar-page trails, category and date-range search, AI answers |
| [Firecrawl](https://github.com/edxeth/superlight-firecrawl-skill) | `npx skills add edxeth/superlight-firecrawl-skill` | Site maps, batch scrape, recursive crawl, structured JSON extraction |
| [TinyFish](https://github.com/edxeth/superlight-tinyfish-skill) | `npx skills add edxeth/superlight-tinyfish-skill` | Direct TinyFish calls |

## License

MIT
