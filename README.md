# research-skill

research-skill is an agent skill for web research: you give your coding agent a topic, and it splits the topic into independent angles and sends one reader per angle. Each reader searches, reads pages through `web` (which saves each page it reads), and writes a report in which every finding carries a quote from a saved page. A bundled command, `web`, does the searching and reading through whichever providers you set up, and `web check` confirms each quote is on its page before a report counts as done.

Successor of deep-research-skill (frozen). What changed in v1: one shared reader file (`skills/research/reader.md`) for every harness, one reader per independent angle, one new folder per run, a scope pass when the caller accepts a report, a synthesis that keeps the quotes so it can be checked too, and a shorter default page print (4,000 characters; the whole page is saved and read with `--grep`).

## Tested on

Run only in [pi](https://github.com/earendil-works/pi) on macOS: two blind-judged benchmark rounds (2026-12-18 and 2026-12-19) of six briefs each (papers, a durable-workflow runtime choice, health evidence, product pricing, EU law, an IPO filing), plus the automated tests. Claude Code, Codex, Linux and Windows are unverified: the install steps below follow each tool's documentation, and the automated tests (`bun test`) run on macOS only so far.

## Layout

- `skills/research/SKILL.md`: what the calling agent does (run folder, briefs, launch, accept, synthesis).
- `skills/research/reader.md`: what a reader does (steps and report layout: `report.md`, with command output saved in `report.evidence/` beside it). Read by a subagent, or inline by the caller when the harness has no subagent tool.
- `agents/researcher.md`: a pi agent file whose body sends the agent to `reader.md`.
- `skills/research/kinds/`: one page per kind of question; `skills/research/scripts/alphaxiv.sh`.
- `skills/web/`: the `web` command (`scripts/web`, built from `src/web/`); spec in `docs/web-command.md`.

## Install

The repository holds two skill folders, `skills/research` and `skills/web`. Put both in the same skills directory, side by side: the research skill finds `web` at `../web/scripts/web` from its own folder. `web` needs Node 22 or later, or Bun.

```bash
git clone https://github.com/FasalZein/research-skill research-skill
R="$PWD/research-skill/skills"
```

Then copy (`cp -R`) or link (`ln -s`) both folders into your tool's skills directory. All three tools document that a skill folder may be a symlink, so a link keeps the install current with `git pull`.

| Tool | User-level (all projects) | Project-level | Source |
|---|---|---|---|
| pi | `ln -s "$R/research" "$R/web" ~/.pi/agent/skills/` | `.pi/skills/` | pi docs: [configuration.md](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/configuration.md) (`<agent-dir>/skills/`, agent dir `~/.pi/agent`) and [skills.md](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/skills.md) (also reads `~/.agents/skills/`) |
| Claude Code | `ln -s "$R/research" "$R/web" ~/.claude/skills/` | `.claude/skills/` | [code.claude.com/docs/en/skills](https://code.claude.com/docs/en/skills) |
| Codex | `ln -s "$R/research" "$R/web" ~/.agents/skills/` | `.agents/skills/` | [developers.openai.com/codex/skills](https://developers.openai.com/codex/skills), "Where Codex loads local skills" |

Create the skills directory first if it does not exist (`mkdir -p ~/.claude/skills`). Start a new session, then invoke the skill as in [Usage](#usage).

Subagents: the research skill launches one fresh-context agent per angle when the tool has a subagent tool, and otherwise follows `reader.md` itself in the same session (same report, same checks). pi has no built-in subagent tool; with a subagent extension, copy `agents/researcher.md` into the agents folder that extension reads (see its documentation). The file names only pi's standard tools (read, write, grep, find, ls, bash) and no model or extension, so the agent runs on your default model; add a `model:` line or extensions in your copy if you want them. Its body reads `reader.md` and `web` from the paths in the launch text, else `reader.md` from `~/.pi/agent/skills/research/` and `web` from the launcher `reader.md` names for the shell. Without a subagent extension the skill follows `reader.md` in the session itself.

## Keys

Every key is optional. With none, `web fetch` reads pages over plain HTTP, and paper search works (OpenAlex, arXiv, Semantic Scholar). General web search needs at least one search provider: TinyFish (free), Exa, or Monid.

| Service | What it adds | How to set it | Required |
|---|---|---|---|
| [Exa](https://exa.ai) | first search provider by default; page and PDF reads | `EXA_API_KEY` (https://dashboard.exa.ai/api-keys) | optional |
| [TinyFish](https://tinyfish.ai) | free search and page reads; first page reader by default | `TINYFISH_API_KEY` (https://agent.tinyfish.ai/api-keys) | optional (the free way to get web search) |
| [Firecrawl](https://firecrawl.dev) | reads pages that block other routes; search only when your settings list it | `FIRECRAWL_API_KEY` | optional |
| Monid | context.dev search and page reads, billed to your Monid balance | no key in the web settings: install the CLI (`npm i -g @monid-ai/cli`) and store a Monid API key in the CLI with `monid keys add --label <label> --key <key>` (see `monid keys --help`; clear the key from your shell history afterwards); `web` runs the CLI, which uses its active key | optional |
| [Semantic Scholar](https://www.semanticscholar.org/product/api) | paper search works without a key; a key raises the rate limit (keyless calls often get 429) | `SEMANTIC_SCHOLAR_API_KEY` | optional |

Set keys in the settings file as references to environment variables, so the file itself holds no secret. `keys` is accepted for `exa`, `tinyfish`, `firecrawl` and `semanticscholar`; several keys for one provider take turns per call:

```json
{
  "$schema": "./settings.schema.json",
  "providers": {
    "exa": { "keys": ["$EXA_API_KEY"] },
    "tinyfish": { "keys": ["$TINYFISH_API_KEY", "$TINYFISH_API_KEY_2"] },
    "firecrawl": { "keys": ["$FIRECRAWL_API_KEY"] },
    "semanticscholar": { "keys": ["$SEMANTIC_SCHOLAR_API_KEY"] }
  }
}
```

(the `$schema` line points at `settings.schema.json` beside the settings file: copy `schema/settings.schema.json` there for editor checks, or leave the line out) and export the variables in your shell profile (`export EXA_API_KEY="your-key"`). Without a settings file, `web` reads the same variable names directly. A literal key in the file also works, but then the file holds a secret and `web providers` warns about it. Check the result with `skills/web/scripts/web providers` (Windows: `skills\web\scripts\web.cmd providers`): it prints the settings path, what is set up, what is missing and the order that results.

## Providers and settings

Each provider below adds coverage; `web` uses whichever it finds and falls back across them by itself.

Default order (from the provider replay of 2026-12-18): search Exa, then Monid context.dev, then TinyFish (Firecrawl search only when your settings list it); fetch TinyFish, Scrapling, Firecrawl, Exa, Monid, browser; X posts bird first; papers OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing, and AlphaXiv overviews for `alphaxiv.org/overview/<id>` links. A provider that is not set up is skipped: the header says `skipped=N` and `web providers` names them.

| Provider | Setup | Cost |
|---|---|---|
| TinyFish | `TINYFISH_API_KEY` (https://agent.tinyfish.ai/api-keys) | search and fetch free |
| Exa | `EXA_API_KEY` (https://dashboard.exa.ai/api-keys) | about $0.007 a search, $0.001 a page |
| Firecrawl | `FIRECRAWL_API_KEY` (https://firecrawl.dev) | credits (1 a page, more for PDFs and X posts) |
| Monid | `npm i -g @monid-ai/cli`, then store a Monid API key in the CLI with `monid keys add --label <label> --key <key>` (the CLI's active key is billed; there is no key in the web settings) | $0.002 a context.dev search or page, from your Monid balance |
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

Start from `schema/settings.example.json` (schema: `schema/settings.schema.json`; its relative `$schema` hint needs the schema file copied beside your settings file). The schema checks each field; the `web` command also checks what refers to another part of the file (an order names a defined provider, a command provider has the command line its order needs, `profile` names a defined profile), so run `web providers` after an edit. An optional `"version": 1` names the format; a file without it is read as version 1, and any other version is refused with a message naming the supported one (exit 2), except that `web check` prints that message as a warning and runs with the defaults. It holds job profiles (pick one with `--profile` or `RESEARCH_SKILL_PROFILE`), the search and fetch order per profile, per-kind orders (`papers`, `x`, `pdf`), and providers with their keys as `"$ENV_VAR"` references. A literal key in the file works but is discouraged: the file then holds a secret. Several keys for one provider take turns per call across runs; 401 and 402 move to the next key; a 429 waits what the service asks (at most 30 s) and goes to the next service. A command provider runs any scraper you have: `{"type": "command", "fetch": ["my-scraper", "{url}", "{out}"]}` (`{query}` and `{n}` for search; the search program prints, or writes to `{out}`, a JSON list of hits, or `{"results": [...]}`, each hit `{"title": "...", "url": "...", "date": "YYYY-MM-DD", "snippet": "..."}` with `date` and `snippet` optional; exit 0). Full contract: docs/web-command.md, "Settings file" and "Keys".

### Where reports go

Each run gets a new folder, `research-<date-time>-<topic>`: under the place you name when your machine's or project's instructions allow it (a conflict is reported before anything is written), else where those instructions keep reports, else under the system temp folder. One report per reader, plus `report.md` when several are merged. No folder is reused, so an earlier run's report is never read as evidence.

## Usage

| Tool | Invocation |
|---|---|
| pi | `/skill:research <topic>` |
| Claude Code | `/research <topic>` |
| Codex | `$research <topic>`, or pick it in `/skills` |

The skill also starts when a request matches its description (a multi-source research question).

## How it works

1. The caller makes the run folder and writes one numbered brief per independent angle (a focused question is one brief).
2. It launches one reader per brief with the same launch text: the pi agent from `agents/researcher.md`, another harness's subagent given `reader.md`, or, with no subagent tool, itself following `reader.md`. Same report, same checks.
3. The reader writes a Brief check list before it searches (each deliverable and each bound, such as an as-of date), reads primary sources, writes numbered findings each with a quote from a page it read and each number in its quote, keeps facts later than the as-of date under `After <date>`, and runs `web check` until `open=0`.
4. The caller runs `web check` and a scope pass (every number, extent word and condition in the answer stands in a quote) on each report and sends open items back once as a follow-up brief; several reports are merged into one file that keeps every finding's quote, renumbers findings and every reference to them (inside `own:` lines too), and that file is checked too.

### Tool Chain

Every search and page read goes through one command, `web`. The orders below are the defaults (measured in the provider replay of 2026-12-18); the settings file changes them per profile and per kind.

| Call | What it does |
|------|--------------|
| `web search` | Exa, then Monid context.dev, then TinyFish, each when set up (Firecrawl search only when the settings list it); a provider that fails or finds nothing hands over to the next. `--kind papers`: OpenAlex, arXiv, Semantic Scholar, then Exa only when those found nothing. `--kind x`: bird (when `bird check` finds an X login), then browse-x. Prints title, URL, date and a short snippet for every result. |
| `web fetch` | Tries routes in order until one returns the page: cache, plain HTTP for text files, then TinyFish, Scrapling, Firecrawl (its stealth proxy after a block), Exa, Monid, a browser, and plain HTTP last. X posts: bird, browse-x first. PDFs: TinyFish, Exa, Firecrawl, Monid. `alphaxiv.org/overview/<id>` links: AlphaXiv's overview. Saves the whole page to a file and prints the first 4,000 characters. |
| `web retraction` | Crossref notices for each DOI: retracted, a correction or concern, none, or error when the check was incomplete. |
| `web providers` | Shows the settings file path, what is set up and what is missing, and the order that results. |
| `web check` | Reads a finished report and lists what it still leaves open: a missing Brief check section, unticked Brief check lines, ticked lines whose answer names no existing numbered finding and no gap, gap ticks with no Gap pass row, gap pass rows with no second route or a route cell that says not run or not tried, Gaps lines that say a page was not read, findings without a quote, quotes that are not in the saved copy of their source, and numbers or dates in a finding that its quote does not hold. No network and no key required; it reads the settings and key variables only to mask key values in its output (a broken settings file is a warning, and the defaults apply), then each report, then each quoted source's saved copy: for a URL, the pinned copy in the report's evidence folder, then the web cache; for a local path, the file. It writes nothing. Exit 0 when it prints open=0. |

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
│           └── web.mjs           # The bundled command (bundled dependency notice: skills/web/THIRD-PARTY-NOTICES.md)
├── agents/researcher.md          # pi agent file: reads reader.md
├── src/web/                      # TypeScript source of web.mjs
├── test/                         # bun test test/
├── docs/web-command.md           # The command's contract
└── docs/release-proof.md         # How a release's end-to-end proof is run and recorded
```

Build and test: `bun install && bun run build && bun test test/`. The tests also need, beyond the JavaScript dependencies: `python3` with `jsonschema` 4.x (`pip install "jsonschema>=4,<5"`; one test checks the settings schema with Draft 2020-12), `sh`, `bash` and `dirname` (the launcher and AlphaXiv tests run them with stub programs on PATH), symlinks and executable file modes, and a free loopback port (the launcher tests serve pages on 127.0.0.1). Some tests assume POSIX paths, so the suite runs on macOS and Linux, not native Windows.

## Release scope

v1: the research skill, `reader.md`, and the `web` command with the settings file, the providers above and the default order measured by the provider replay of 2026-12-18.

A release is proved by a fresh install of its commit: the commit's full hash (`git rev-parse HEAD` on a clean tree), both skill folders copied from a clone at that hash into a new skills directory, two briefs, a check of each report with an empty cache, a follow-up and a merged report, recorded on one `E2E: commit=<hash> ...` line. Steps and record: [docs/release-proof.md](docs/release-proof.md).

## OS compatibility

The research skill finds its files from its own folder, so any install location works as long as `research/` and `web/` are siblings. Run so far on macOS only. Linux and WSL are expected to behave like macOS (POSIX paths, the same launcher) but are unverified. Windows: `skills\web\scripts\web.cmd` runs `web.mjs` with bun or node 22+, and settings, cache and key-turn files use `%APPDATA%` and the OS temp folder; unverified, never run on a Windows machine.

## Optional Skills

None is required. Each adds calls that `web` leaves out; the research skill uses them when it finds them. All three are by [@edxeth](https://github.com/edxeth).

| Skill | Install | Adds |
|-------|---------|------|
| [Exa](https://github.com/edxeth/superlight-exa-skill) | `npx skills add edxeth/superlight-exa-skill` | Similar-page trails, category and date-range search, AI answers |
| [Firecrawl](https://github.com/edxeth/superlight-firecrawl-skill) | `npx skills add edxeth/superlight-firecrawl-skill` | Site maps, batch scrape, recursive crawl, structured JSON extraction |
| [TinyFish](https://github.com/edxeth/superlight-tinyfish-skill) | `npx skills add edxeth/superlight-tinyfish-skill` | Direct TinyFish calls |

## Troubleshooting

- **A reader stops before its report is done.** Both benchmark rounds had one run that needed a resume (2026-12-18 run r12; 2026-12-19 run r04). In r12, on a health brief, a model's safety filter refused at the report-writing step with the evidence already saved; the step at which r04 stopped is not recorded. Resume the same run, pointing it at what is already on disk: `continue from the evidence folder <report name>.evidence/ and the partial report <report path>; keep every closed finding and finish the open items`. The reader then keeps what is closed (reader.md step 1).

## License

MIT
