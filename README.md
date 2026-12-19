# research-skill

An agent skill for web research. You ask your coding agent a question; a reader searches, reads the pages through the bundled `web` command, and writes a report in which every finding carries a quote from a page it saved. `web check` then confirms each quote is on its saved page before the report counts as done.

## When to use it

- **A focused question:** one brief and one reader.
- **A question with independent angles** (each answerable without the others): one reader per angle, then one merged report.
- **A single fact or one page:** skip the skill and call `web search` or `web fetch` directly.

## Install

Put both skill folders, `skills/research` and `skills/web`, side by side in your tool's skills directory. `web` needs Node 22 or later, or Bun.

```bash
git clone https://github.com/FasalZein/research-skill research-skill
R="$PWD/research-skill/skills"
ln -s "$R/research" "$R/web" ~/.pi/agent/skills/   # pi
ln -s "$R/research" "$R/web" ~/.claude/skills/     # Claude Code
ln -s "$R/research" "$R/web" ~/.agents/skills/     # Codex
```

Create the skills directory first if it does not exist (`mkdir -p ~/.claude/skills`). Use `cp -R` instead of `ln -s` for a copy that `git pull` does not update. Project-level folders, Windows, the pi subagent file and the sources for each path: [docs/install.md](docs/install.md).

### For agents

Run these steps in order. Stop and report when a step does not print what it says.

1. Pick the skills directory for the tool you run in: pi `~/.pi/agent/skills`, Claude Code `~/.claude/skills`, Codex `~/.agents/skills`.

	```bash
	SKILLS="$HOME/.claude/skills"
	```

2. Clone the repository. Success prints `Cloning into '<path>'...` and exits 0.

	```bash
	git clone https://github.com/FasalZein/research-skill "$HOME/research-skill"
	```

3. Link both skill folders. Success prints nothing and exits 0. If `ln` prints `File exists`, an install is already there: ask the user before you replace it.

	```bash
	mkdir -p "$SKILLS"
	ln -s "$HOME/research-skill/skills/research" "$HOME/research-skill/skills/web" "$SKILLS/"
	```

4. Verify. Success exits 0. The first line starts with `settings:`, and later lines start with `search order:` and `fetch order:`.

	```bash
	"$SKILLS/web/scripts/web" providers
	```

5. Read the `search order:` line. A name outside brackets means web search is ready. If every name is in brackets, such as `(tinyfish: no-key)`, tell the user that web search needs a key (see [Keys](#keys)). Paper search works without a key.

6. Tell the user to start a new session so the tool loads the skill.

## Keys

Every key is optional. With none, `web fetch` reads pages over plain HTTP and paper search works (OpenAlex, arXiv, Semantic Scholar). General web search needs one search provider:

```bash
export TINYFISH_API_KEY="..."   # free search and page reads: https://agent.tinyfish.ai/api-keys
export EXA_API_KEY="..."        # paid search and page reads: https://dashboard.exa.ai/api-keys
```

Firecrawl, Monid, Semantic Scholar, the settings file, several keys per provider and the provider order: [docs/configuration.md](docs/configuration.md).

## Example

In pi (Claude Code: `/research`; Codex: `$research`):

```text
/skill:research What does the EU AI Act require of providers of general-purpose AI models, as of 2026-06-30?
```

The agent answers in the chat and gives you the run folder. A focused question like this one gets one brief:

```text
research-20261219-101500-eu-ai-act-gpai/
└── 01-gpai-obligations/
    ├── report.md            # TL;DR, the tables the brief asked for, Key Findings, Gap pass, Brief check
    └── report.evidence/     # a saved copy of every page the report quotes
```

Each finding in `report.md` names its source and quotes it:

```text
1. <finding> [<page title>](<url>) quote: "<the sentence as the page has it>"
```

The saved pages make the check repeatable later, with no cache: `web check report.md` prints `open=0` when every quote is on its page. Facts later than the as-of date sit under `After 2026-06-30`. What the reader could not find is listed under Gap pass, with the two routes it tried.

How a run works, where folders go and what each `web` call does: [docs/how-it-works.md](docs/how-it-works.md).

## Compared with a coding agent and plain web search

Features only. Neither speed nor answer quality has been measured against such an agent.

| Feature | research-skill | Coding agent with plain web search |
|---|---|---|
| Every finding carries a quote from its source | Yes, required by `reader.md` | Depends on the agent and the prompt |
| Each quote is checked against a saved copy of the page | Yes, `web check` | Depends on the agent |
| Pages are saved in the report folder, so the check works later with no cache | Yes, `report.evidence/` | Depends on the agent |
| An as-of date bounds the answer, and later facts stay apart | Yes, under `After <date>` | Depends on the prompt |
| Gaps are listed with the routes tried | Yes, a Gap pass row with two routes | Depends on the agent |
| Several search and page-read providers, with a fallback order | Yes, set in the settings file | Depends on the agent's tools |
| Several keys per provider, taken in turn | Yes, for Exa, TinyFish, Firecrawl and Semantic Scholar | Depends on the search tool |
| Paper routes: OpenAlex, arXiv, Semantic Scholar, and a Crossref retraction check | Yes, `--kind papers` and `web retraction` | Depends on the agent's tools |
| Key values hidden in output and saved pages | Yes, `web` masks them | Depends on the tool |
| Works in pi, Claude Code and Codex | Documented for all three; tested in pi only | Not applicable |

## Tested on

Run only in [pi](https://github.com/earendil-works/pi) on macOS: two blind-judged benchmark rounds (2026-12-18 and 2026-12-19) of six briefs each (papers, a durable-workflow runtime choice, health evidence, product pricing, EU law, an IPO filing), plus the automated tests. Claude Code, Codex, Linux and Windows are unverified: the install steps follow each tool's documentation, and the automated tests (`bun test`) run on macOS only so far.

## Troubleshooting

- **`web providers` shows every search provider in brackets.** No search provider is set up. Set `TINYFISH_API_KEY` or `EXA_API_KEY` (see [Keys](#keys)), then run `web providers` again.
- **The skill does not show up.** `research/` and `web/` must sit side by side in the skills directory. Start a new session after you install.
- **`web` does not start.** Install Node 22 or later, or Bun.
- **A reader stops before its report is done.** Both benchmark rounds had one run that needed a resume (2026-12-18 run r12; 2026-12-19 run r04). In r12, on a health brief, a model's safety filter refused at the report-writing step with the evidence already saved; the step at which r04 stopped is not recorded. Resume the same run, pointing it at what is already on disk: `continue from the evidence folder <report name>.evidence/ and the partial report <report path>; keep every closed finding and finish the open items`. The reader then keeps what is closed (reader.md step 1).

## More

- [docs/install.md](docs/install.md): paths per tool, subagents, operating systems, optional skills.
- [docs/configuration.md](docs/configuration.md): keys, providers and costs, the settings file.
- [docs/how-it-works.md](docs/how-it-works.md): the run, report folders, the `web` calls.
- [docs/web-command.md](docs/web-command.md): the `web` command's full contract.
- [docs/development.md](docs/development.md): layout, build and test.
- [docs/release-proof.md](docs/release-proof.md): how a release's end-to-end proof is run and recorded.

## License

MIT
