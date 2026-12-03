# Deep Research Skill

Deep research on any topic, fully autonomous. One command, `web`, searches and reads the web through whichever of [Exa](https://exa.ai), [TinyFish](https://tinyfish.ai) or [Firecrawl](https://firecrawl.dev) you have a key for, and [AlphaXiv](https://alphaxiv.org) adds paper analysis. The result is a structured, cited report.

Uses **subagent delegation** to keep the main context clean: subagents do search/fetch/scrape work and return compact findings, while the main model scopes, verifies, and synthesizes.

Built on top of the excellent Exa, TinyFish, and Firecrawl superlight skills by [@edxeth](https://github.com/edxeth).

## Key Features

- **Any one key is enough**: `web` uses whichever of Exa, TinyFish or Firecrawl is configured, and TinyFish search and fetch are free. You do not choose a pipeline.
- **Fallback on blocked pages**: a page that answers 403 or comes back empty is tried through the next route, up to a real browser, before it is reported as blocked.
- **Every search result visible**: results come back as title, URL, date and a short snippet, so five results cost about 2 KB of context.
- **No repeat fetches**: each page is saved to a file and reused for an hour; `--grep` reads the saved copy.
- **Agent-agnostic**: works across Claude Code, Pi Agent, Codex, OpenCode, Cursor and other agents that load skills.
- **Any kind of question**: nine short pages (code, companies, registers, law, papers, health, products, news, what people say online) hold the sources, routes and traps of one kind of research each. A subagent reads only the pages that fit its angle.
- **Checked quotes**: every claim carries words copied from its source, and `web check` confirms they are in the saved page. A number the page does not contain, or a source nobody opened, is listed as open work.
- **A run ends at `open=0`**: a subagent lists what its angle must answer before it searches, and works until `web check` finds nothing open. An item it cannot answer by two routes goes into a gap pass table with both routes.
- **Optional extras**: similar-page trails (Exa), site maps, batch scrape and structured extraction (Firecrawl), arXiv overviews (AlphaXiv), public X posts without login (bird).

## Supported Harnesses

| Harness | Subagent Tool | Status |
|---------|--------------|--------|
| **Claude Code** | `Agent` tool | Full support |
| **Pi Agent** | `subagent` tool | Full support |
| **OpenCode** | `Task` tool | Full support |
| **Others** | Direct execution fallback | Works, no context isolation |

## Install

```bash
npx skills add FasalZein/deep-research-skill
```

This installs two skills: `research` (the protocol) and `web` (one search and fetch command that picks the provider). After restarting your session, the `/research` command is available.

`web` needs Node 22 or later, or Bun. Nothing else to install.

### Manual Install

```bash
git clone https://github.com/FasalZein/deep-research-skill.git
ln -s "$PWD/deep-research-skill/skills/research" ~/.claude/skills/research
ln -s "$PWD/deep-research-skill/skills/web" ~/.claude/skills/web
```

## Environment Variables

Set **any one** of these. `web` uses whichever it finds and falls back across them by itself.

```bash
export TINYFISH_API_KEY="your-key"         # https://agent.tinyfish.ai/api-keys  (search and fetch are free)
export EXA_API_KEY="your-key"              # https://dashboard.exa.ai/api-keys   (tried first for search when set)
export FIRECRAWL_API_KEY="fc-your-key"     # https://firecrawl.dev               (also reads pages that block other routes)

# Each accepts several keys separated by commas; one is picked per call:
export EXA_API_KEY="key1,key2,key3"
```

Run `skills/web/scripts/web providers` to see what is configured and the order that results. With no key at all, page fetch still works through plain HTTP and, when installed, [agent-browser](https://github.com/vercel-labs/agent-browser); search needs one key. AlphaXiv requires no key.

Optional: [bird](https://github.com/edxeth/bird) on PATH lets `web fetch` read public X posts and a profile's recent posts without a login.

### Research Artifacts

For multi-angle research (2+ subagents), each subagent writes its findings to `/tmp/research-<topic>-<timestamp>/`. The path is printed at the end of each research run. Works across Claude Code, Pi Agent, OpenCode, and any other harness.

To use a persistent location:

```bash
export RESEARCH_ARTIFACT_DIR="$HOME/research"
```

## Usage

```text
/research <topic>
```

Examples:

```text
/research the current state of Elliott Wave analysis algorithms
/research what's the landscape of AI code review tools in 2026
/research deep dive into WebSocket vs SSE for real-time data streaming
/research how does Raft consensus handle leader election
```

The skill runs autonomously: it scopes the question, launches subagents when useful, chains tools, verifies contradictions, and returns a cited report.

## How It Works

### Architecture: Subagent-Delegated Research

The main model is the research director. It scopes/refines the question, resolves tool paths once, spawns subagents for independent angles, and synthesizes only compact findings.

```text
Main Model (director)
├─ Scope/refine the question and source classes
├─ Preflight: ask `web providers` what is configured
├─ Subagents: search, fetch, scrape, crawl, deep-read sources
├─ Synthesis: merge findings, dedupe sources, weight authority/recency
└─ Verify: contradictions, gaps, and final cited report
```

Why subagents? Deep research creates lots of raw search and page content. Delegation keeps that raw output out of the main context so the final synthesis has room to think.

### Tool Chain

Every search and page read goes through one command, `web`:

| Call | What it does |
|------|--------------|
| `web search` | Exa, then TinyFish, then Firecrawl, whichever is configured; a provider that fails or finds nothing hands over to the next. Prints title, URL, date and a short snippet for every result. |
| `web fetch` | Tries routes in order until one returns the page: cache, bird (X posts), plain HTTP for text files, TinyFish, Exa, Firecrawl, Firecrawl's stealth proxy after a block, a browser, plain HTTP. Saves the whole page to a file and prints the first 12,000 characters. |
| `web providers` | Shows what is configured. |
| `web check` | Reads a finished report and lists what it still leaves open: a missing Brief check section, unticked Brief check lines, gap pass rows with no second route, Gaps lines that say a page was not read, findings without a quote, and quotes that are not in the saved copy of their source. No network. Exit 0 when it prints open=0. |

Each result starts with a line that names the provider that answered and the routes that failed before it, so a blocked source is reported as blocked and not silently dropped. The contract is in [docs/web-command.md](docs/web-command.md).

Optional extras, used when installed: the Exa skill (similar-page trails, category search), the Firecrawl skill (site map, batch scrape, structured extract) and AlphaXiv (arXiv paper overviews).

### How Many Subagents?

Do not always split into three.

- **Focused question** → 1 subagent.
- **Multi-angle landscape** → 2-3 subagents, one per independent angle.
- **Broad survey** → 3-5 subagents, one per source class or thesis.
- **Unresolved contradiction** → 1 targeted gap-checker.

Split by independent angle, not by tool.

### Direct Execution Fallback

If a harness has no subagent tool, run the same chain in the main context with reduced scope: use 1-2 focused searches, fetch/scrape only the top 3-5 sources, summarize evidence as you go, and avoid pasting raw page output into the final report.

### Report Output

Every report includes:

| Section | Description |
|---------|-------------|
| **TL;DR** | Direct answer under 100 words |
| **Key Findings** | Synthesized themes with inline citations `[1]`, `[2]` |
| **Landscape / Comparison** | Optional table comparing approaches/tools/methods |
| **Contradictions & Disputes** | Mandatory conflicts/consensus section |
| **Open Questions** | Known gaps |
| **Sources** | Numbered, authority-tagged sources |

## File Structure

```text
deep-research-skill/
├── skills/
│   ├── research/
│   │   ├── SKILL.md              # The research protocol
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

## OS Compatibility

Script path guidance supports common skill locations:

- `~/.agents/skills/`
- `~/.claude/skills/`
- Pi agent skill installs where `PI_SKILL_DIR` is available

Works on macOS, Linux, and Windows via WSL.

## Optional Skills

None is required. Each adds calls that `web` leaves out; the research skill uses them when it finds them. All three are by [@edxeth](https://github.com/edxeth).

| Skill | Install | Adds |
|-------|---------|------|
| [Exa](https://github.com/edxeth/superlight-exa-skill) | `npx skills add edxeth/superlight-exa-skill` | Similar-page trails, category and date-range search, AI answers |
| [Firecrawl](https://github.com/edxeth/superlight-firecrawl-skill) | `npx skills add edxeth/superlight-firecrawl-skill` | Site maps, batch scrape, recursive crawl, structured JSON extraction |
| [TinyFish](https://github.com/edxeth/superlight-tinyfish-skill) | `npx skills add edxeth/superlight-tinyfish-skill` | Direct TinyFish calls |

## License

MIT
