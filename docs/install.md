# Install

The repository holds two skill folders, `skills/research` and `skills/web`. Put both in the same skills directory, side by side: the research skill finds `web` at `../web/scripts/web` from its own folder, so any install location works as long as `research/` and `web/` are siblings. `web` needs Node 22 or later, or Bun.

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

Create the skills directory first if it does not exist (`mkdir -p ~/.claude/skills`). Start a new session, then invoke the skill:

| Tool | Invocation |
|---|---|
| pi | `/skill:research <question>` |
| Claude Code | `/research <question>` |
| Codex | `$research <question>`, or pick it in `/skills` |

The skill also starts when a request matches its description (a multi-source research question).

Check the install with `skills/web/scripts/web providers` (Windows: `skills\web\scripts\web.cmd providers`) from the skills directory: it prints the settings path, what is set up, what is missing and the order that results.

## Subagents

The research skill launches one fresh-context agent per brief when the tool has a subagent tool, and otherwise follows `reader.md` itself in the same session (same report, same checks).

pi has no built-in subagent tool. With a subagent extension, copy `agents/researcher.md` into the agents folder that extension reads (see its documentation). The file names only pi's standard tools (read, write, grep, find, ls, bash) and no model or extension, so the agent runs on your default model; add a `model:` line or extensions in your copy if you want them. Its body reads `reader.md` and `web` from the paths in the launch text, else `reader.md` from `~/.pi/agent/skills/research/` and `web` from the launcher `reader.md` names for the shell. Without a subagent extension the skill follows `reader.md` in the session itself.

## Operating systems

Run so far on macOS only. Linux and WSL are expected to behave like macOS (POSIX paths, the same launcher) but are unverified. Windows: `skills\web\scripts\web.cmd` runs `web.mjs` with bun or node 22+, and settings, cache and key-turn files use `%APPDATA%` and the OS temp folder; unverified, never run on a Windows machine.

## Optional skills

None is required. Each adds calls that `web` leaves out; the research skill uses them when it finds them. All three are by [@edxeth](https://github.com/edxeth).

| Skill | Install | Adds |
|-------|---------|------|
| [Exa](https://github.com/edxeth/superlight-exa-skill) | `npx skills add edxeth/superlight-exa-skill` | Similar-page trails, category and date-range search, AI answers |
| [Firecrawl](https://github.com/edxeth/superlight-firecrawl-skill) | `npx skills add edxeth/superlight-firecrawl-skill` | Site maps, batch scrape, recursive crawl, structured JSON extraction |
| [TinyFish](https://github.com/edxeth/superlight-tinyfish-skill) | `npx skills add edxeth/superlight-tinyfish-skill` | Direct TinyFish calls |
