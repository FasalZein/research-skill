# Development

## Layout

```text
research-skill/
├── skills/
│   ├── research/
│   │   ├── SKILL.md              # What the caller does: run folder, briefs, launch, accept, synthesis
│   │   ├── reader.md             # What a reader does: steps and report layout
│   │   ├── kinds/                # One page per kind of question, read on demand
│   │   └── scripts/alphaxiv.sh   # AlphaXiv paper lookup (no API key needed)
│   └── web/
│       ├── SKILL.md              # How to call web and read its header line
│       └── scripts/
│           ├── web               # Launcher (Bun, else Node)
│           ├── web.cmd           # Windows launcher
│           └── web.mjs           # The bundled command (bundled dependency notice: skills/web/THIRD-PARTY-NOTICES.md)
├── agents/researcher.md          # pi agent file whose body sends the agent to reader.md
├── schema/                       # Settings JSON schema and example
├── src/web/                      # TypeScript source of web.mjs
├── test/                         # bun test test/
└── docs/                         # Install, configuration, how it works, the web command's contract, release proof
```

`skills/research/reader.md` is read by a subagent, or inline by the caller when the harness has no subagent tool. A reader writes `report.md`, with command output saved in `report.evidence/` beside it.

## Build and test

```bash
bun install --frozen-lockfile
bun run build       # src/web/ -> skills/web/scripts/web.mjs
bun run typecheck
bun test test/
```

The tests also need, beyond the JavaScript dependencies:

- `python3` with `jsonschema` 4.x (`pip install "jsonschema>=4,<5"`; one test checks the settings schema with Draft 2020-12).
- `sh`, `bash` and `dirname` (the launcher and AlphaXiv tests run them with stub programs on PATH).
- Symlinks and executable file modes.
- A free loopback port (the launcher tests serve pages on 127.0.0.1).

Some tests assume POSIX paths, so the suite runs on macOS and Linux, not native Windows. So far it has run on macOS only.

## Release scope

v1: the research skill, `reader.md`, and the `web` command with the settings file, the providers in [configuration.md](configuration.md) and the default order measured by the provider replay of 2026-12-18.

A release is proved by a fresh install of its commit: the commit's full hash (`git rev-parse HEAD` on a clean tree), both skill folders copied from a clone at that hash into a new skills directory, two briefs, a check of each report with an empty cache, a follow-up and a merged report, recorded on one `E2E: commit=<hash> ...` line. Steps and record: [release-proof.md](release-proof.md).
