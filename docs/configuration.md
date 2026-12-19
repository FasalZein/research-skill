# Configuration

Keys, providers and the settings file of the `web` command. The full contract is in [web-command.md](web-command.md), sections "Settings file" and "Keys".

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

The `$schema` line points at `settings.schema.json` beside the settings file: copy `schema/settings.schema.json` there for editor checks, or leave the line out. Export the variables in your shell profile (`export EXA_API_KEY="your-key"`). Without a settings file, `web` reads the same variable names directly. A literal key in the file also works, but then the file holds a secret and `web providers` warns about it. Check the result with `skills/web/scripts/web providers` (Windows: `skills\web\scripts\web.cmd providers`): it prints the settings path, what is set up, what is missing and the order that results.

## Providers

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

## Settings file

Optional. Without it the defaults apply. Location:

| OS | Path |
|---|---|
| macOS, Linux | `$XDG_CONFIG_HOME/research-skill/settings.json`, else `~/.config/research-skill/settings.json` |
| Windows | `%APPDATA%\research-skill\settings.json` |
| any | `RESEARCH_SKILL_SETTINGS=/path/to/settings.json` overrides |

Start from [`schema/settings.example.json`](../schema/settings.example.json) (schema: [`schema/settings.schema.json`](../schema/settings.schema.json); its relative `$schema` hint needs the schema file copied beside your settings file). The schema checks each field. The `web` command also checks what refers to another part of the file (an order names a defined provider, a command provider has the command line its order needs, `profile` names a defined profile), so run `web providers` after an edit.

- **Version.** An optional `"version": 1` names the format; a file without it is read as version 1, and any other version is refused with a message naming the supported one (exit 2), except that `web check` prints that message as a warning and runs with the defaults.
- **Profiles and orders.** The file holds job profiles (pick one with `--profile` or `RESEARCH_SKILL_PROFILE`), the search and fetch order per profile, per-kind orders (`papers`, `x`, `pdf`), and providers with their keys as `"$ENV_VAR"` references.
- **Keys.** A literal key in the file works but is discouraged: the file then holds a secret. Several keys for one provider take turns per call across runs; 401 and 402 move to the next key; a 429 waits what the service asks (at most 30 s) and goes to the next service.
- **Command providers.** A command provider runs any scraper you have: `{"type": "command", "fetch": ["my-scraper", "{url}", "{out}"]}`. For search, use `{query}` and `{n}`; the search program prints, or writes to `{out}`, a JSON list of hits, or `{"results": [...]}`, each hit `{"title": "...", "url": "...", "date": "YYYY-MM-DD", "snippet": "..."}` with `date` and `snippet` optional, and exits 0.
