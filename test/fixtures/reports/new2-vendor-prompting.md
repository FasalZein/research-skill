# Research: Vendor prompting guidance for Opus 5.5, Sonnet 5.5 and GPT-6.1 Sol

Checked 2026-12-02. The brief also says "Today is 2026-11-03"; I used 2026-12-02 as the harness instructs. Anthropic docs pages and OpenAI developer pages carry no publication date. Where a page is undated I give the model release date or the page's own date and say so.

## TL;DR
- **Anthropic (Opus 5.5, Sonnet 5.5):** The model-specific pages say little about emphatic wording for these two models. The explicit anti-emphasis statements are on older-model sections or in Claude Code docs. Claude Code docs say adding IMPORTANT to a CLAUDE.md line "probably won't fix it". The Opus 5.5 and Sonnet 5.5 pages themselves say to remove old workarounds: no-thinking rules, instructions that stood in for thinking, old "hold findings" rules, and (Opus 5) explicit verification steps. They also say effort, not prompt text, is the reliable control for thinking.
- **OpenAI (GPT-6.1 Sol):** There is no Sol-specific prompting guide. OpenAI's pages cover the GPT-6 family, were written for Astra, and the live guide now describes GPT-6.2. They say: drop "run tests" and "read all docs before every edit" instructions, drop blanket "always ask" rules, replace elaborate recipes with outcome and boundaries, and keep AGENTS.md short and contextual.
- **Always-loaded file length:** Only Claude Code gives a number: under 200 lines per CLAUDE.md. OpenAI says "short, accurate", with no number.

## Key Findings

### (a) Defaults that prompts no longer need to state
- Opus 5 (carries into 5.5) verifies its own work without being told. Remove explicit verification instructions; they cause over-verification and waste tokens with no quality loss. — https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5 ("Task scope and over-verification"; undated). Opus 5.5's guide says existing Opus 5 prompts "should perform well without changes" and its patterns still apply — https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5 (undated; model released 2026-09-22, https://www.anthropic.com/claude-opus-5-5). The Opus 5 page is the source for this item, so it is an Opus 5 statement inherited by 5.5, not a 5.5 measurement.
- Sonnet 5.5 "generally checks its work before it reports a change as done"; only at `low` effort does it sometimes skip checks. Add a verification paragraph only if you see unverified "done" reports. — https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5 ("Verification on coding tasks"; undated; release 2026-09-28, https://www.anthropic.com/claude-sonnet-5-5).
- Sonnet 5.5 adds tests, docs and small supporting files that fit the repo even when unasked, at every effort level. If you want that off, add a "don't add features, tests, files, docs or refactors that weren't asked for" paragraph. Anthropic says most teams will welcome the default. — same Sonnet 5.5 page ("Steer initiative and scope").
- Opus 5.5 gives user updates during long tasks without prompting; to get a first-tool-call intent line and a closing recap, ask. The guide says to remove older rules such as "hold all findings for the final response". — Opus 5.5 page ("User-facing progress updates") and Sonnet 5.5 line "Next, remove older instructions such as 'hold all findings for the final response.'"
- Anthropic general guide: Claude's latest models are more concise and may skip summaries after tool calls; ask if you want them. — https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices ("Communication style and verbosity"; undated). Note Opus 5 runs long by default (so the general "concise" default does not apply to Opus 5; the page says prompt for brevity). Whether 5.5 changed this is not stated on the Opus 5.5 page I read.
- GPT-6 Astra (Sol-family guidance): "Previous models needed encouragement to run tests and check their work. GPT-6 Astra does that on its own, so the same instructions can lead to unnecessary testing." Also, it works out what to read without a full-repo-map instruction. — https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra (undated page; summarised in https://openai.com/index/practical-guide-building-gpt-6/, 2026-10-02). **Scope: written about Astra; the 2026-10-02 guide applies it to the "GPT-6 family" and names GPT-6.1 Sol. The Astra blog itself warns that guidance that helps Sol or Luna may overconstrain Astra, so Sol-specific behaviour may differ.**
- Live OpenAI guide (GPT-6.2 Astra/Sol, not 6.1): writing is "more concise and direct by default"; revisit "be concise" instructions. — https://developers.openai.com/api/docs/guides/prompt-guidance (undated). **Applies to GPT-6.2, not verified for 6.1 Sol.**
- Older 6-family snapshot of the same guide (captured 2026-10-25/26) lists for Astra: tends toward detailed, formatted responses; thorough testing, which for small tasks can be broader than needed. — https://spybara.com/openai/api/history/docs/en/2026-10-25-2300..2026-10-26-2059/guides/prompt-guidance/ (third-party archive of the OpenAI page; treat as pointer; the same text is on https://developers.openai.com/api/docs/guides/latest-model/gpt-6-astra, undated). This conflicts with the "concise by default" line above; they describe different model versions (Astra 6.0 vs 6.2).

### (b) Instructions that backfire
- **Emphatic/ALL-CAPS:** "Where you might have said 'CRITICAL: You MUST use this tool when...', use 'Use this tool when...'" — general best-practices page, tool-use section. **Scope: stated for Claude Opus 4.5 and 4.6 (older models), not 5.5.** Treat as a precedent, not a 5.5 finding.
- Claude Code: "If you keep adding emphasis to a CLAUDE.md line and Claude still misses it, that's a sign the line belongs in a hook." and "adding IMPORTANT probably won't fix it" — https://code.claude.com/docs/en/best-practices (undated; model-agnostic). Claude Academy: "Current models follow a plainly worded line, and piling on emphasis mostly makes Claude over-apply the rule." — https://academy.claude.com/courses/claude-code-in-action/a-claude-md-that-follows (undated; Anthropic course; "current models" not named).
- **Negative instructions:** "Tell Claude what to do instead of what not to do" (example: not "Do not use markdown"). Also "NEVER use ellipses" is the less effective example; give the reason instead. — general best-practices page ("Control the format", "Add context"). Applies to current models generally; not 5.5-specific. Claude Academy adds: name the replacement instead of only banning.
- **Negative "don't think" rules:** Opus 5.5 — remove any rule telling the model not to think; the guide says to remove it either way. Sonnet 5.5 with `between_tools`: such instructions make internal XML tags more likely in visible output. Asking Sonnet 5.5 in the system prompt to think less "doesn't reliably reduce its thinking"; lower effort instead. — Opus 5.5 and Sonnet 5.5 pages.
- **Over-prescriptive steps:** "Prefer general instructions over prescriptive steps. 'think thoroughly' often produces better reasoning than a hand-written step-by-step plan." — general best-practices page (thinking section; undated). Also Opus 5.5 page: remove instructions that make the model write its reasoning in the response; they can trigger a `reasoning_extraction` refusal.
- **Restrictive filters read literally:** On Opus 5, "only report high-severity issues" or "be conservative" is followed literally and the model reports less. — Opus 5 page. **Opus 5 scope; not restated on the 5.5 page I read.**
- **OpenAI over-prescription:** "many skills were written as elaborate itineraries or recipes. Models have gotten much better at understanding nuance and ambiguity, so overly specific guidance can now hinder results where it previously helped." — Astra blog. Skill descriptions that over-emphasise when to use a skill load irrelevant instructions. Scope: Astra.
- **OpenAI blanket "ask first" / strong boundary language:** "Astra could take it too seriously and may stop work where you'd actually be happy for it to continue"; replace blanket "always ask" rules with clear boundaries. — Astra blog; https://openai.com/index/practical-guide-building-gpt-6/ (2026-10-02). Scope: Astra; the 2026-10-02 guide generalises to the GPT-6 family.
- **OpenAI "read X before every edit":** called excessive for a typo fix; it "burns context and slows work down". Make doc references conditional. — Astra blog.
- **OpenAI sensitivity to instruction files:** Astra "can be more sensitive to instructions contained in skills and other files, such as AGENTS.md. We strongly recommend auditing..." — latest-model/gpt-6-astra page (undated). Unclear or conflicting skill guidance may make it pause and block early (search snippet from the same page). Scope: Astra.
- **Long rule lists / contradictions:** Claude Code docs: if two instructions contradict, Claude may pick one arbitrarily; "Longer files consume more context and reduce adherence." — https://code.claude.com/docs/en/memory (undated). Claude Academy: "Every line competes with every other line for Claude's attention."
- **A caution on prompt additions that work:** Both Anthropic pages give prompts that raise persistence. They warn the prompts raise cost (more tool calls, more tokens) and should not replace your rules for risky or irreversible actions. — Opus 5.5 and Sonnet 5.5 pages.

### (c) Length and structure of always-loaded instructions for coding agents
- Claude Code: "target under 200 lines per CLAUDE.md file"; group under markdown headers and bullets; move part-of-codebase rules to path-scoped `.claude/rules/`; imports organise but do not cut context cost. — https://code.claude.com/docs/en/memory (undated). Auto-memory loads the first 200 lines or 25KB of MEMORY.md (same page).
- Claude Code: include only what Claude "couldn't work out from the code itself": exact test/typecheck/lint commands, misleading code areas, decisions. Every line takes attention on every task. `/doctor prompt-audit` flags instructions written for older models. — https://code.claude.com/docs/en/best-practices (undated).
- Claude Code: CLAUDE.md is "context", not enforced configuration; use a PreToolUse hook for hard rules. — memory page and best-practices page.
- OpenAI Codex: "A short, accurate AGENTS.md is more useful than a long file full of vague rules." Add rules after repeated mistakes; split task-specific material into referenced files. — https://learn.chatgpt.com/guides/best-practices (undated). No line count given. Recommended content: repo layout, how to build/test/review, what done means.
- OpenAI: AGENTS.md should say when particular docs and tests are relevant and authorise safe routine workflows (example: local tests on disposable fixtures, run and rerun without approval). Skill roots should be minimal routers with short descriptions (progressive disclosure). — Astra blog; guide of 2026-10-02.
- OpenAI caching: stable instructions first, changing details later. In the live GPT-6.2 guide, put reusable instructions in a `developer` message first in `input`, not top-level `instructions`. **GPT-6.2 only; I did not verify the same for 6.1 Sol.** — prompt-guidance page.
- Sample coding prompts from OpenAI are short (four lettered rules for code style; two short paragraphs for persistence) and are labelled "a starting point"; "evaluate them with your chosen model and workload" (2026-10-25/26 snapshot). Anthropic's sample paragraphs are also short (two to four sentences each).

## Recommendations
1. Keep the always-loaded file under 200 lines (Anthropic's number; use it for AGENTS.md too as an inference, since OpenAI gives none). Content: commands, non-obvious repo traps, definition of done, decision boundaries.
2. Delete: "be thorough", "run tests", "verify before finishing" blanket rules, "read all docs first", "NEVER/MUST/CRITICAL" wrappers, no-think rules. Re-add one at a time only when a transcript shows the symptom (Anthropic: add instructions for symptoms you observe).
3. State boundaries as allow/ask lists, not "always ask". Put non-negotiable rules in hooks or sandbox settings, not in emphasised prose.
4. Control cost and thinking with effort settings (Opus 5.5 default `medium`; Sonnet 5.5 starts at `high` default or `medium` for well-specified agentic coding; GPT-6.1 Sol default `medium`, https://developers.openai.com/api/docs/models/gpt-6.1-sol).
5. Run an eval before relying on any 6.1 Sol-specific claim; OpenAI's guidance was written for Astra and has moved on to 6.2.

## Evidence Trail
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5 — Opus 5.5 model guide (read in full via grep and fetch).
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5 — Opus 5 guide, source of verification and literal-filter findings.
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5 — Sonnet 5.5 guide.
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices — cross-model guide; covers 5.5 models in its list.
- https://www.anthropic.com/claude-opus-5-5 (2026-09-22) and https://www.anthropic.com/claude-sonnet-5-5 (2026-09-28) — release dates (from search results; not opened in full).
- https://code.claude.com/docs/en/memory, https://code.claude.com/docs/en/best-practices, https://academy.claude.com/courses/claude-code-in-action/a-claude-md-that-follows — Claude Code always-loaded file guidance.
- https://openai.com/index/practical-guide-building-gpt-6/ (2026-10-02) — OpenAI guide naming GPT-6.1 Sol.
- https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra — the AGENTS.md and skills guidance.
- https://developers.openai.com/api/docs/guides/prompt-guidance (now GPT-6.2), https://developers.openai.com/api/docs/guides/latest-model/gpt-6-astra, https://developers.openai.com/api/docs/models/gpt-6.1-sol, https://openai.com/index/introducing-gpt-6-1-sol/ (release 2026-09-29 per https://developers.openai.com/api/docs/changelog).
- https://learn.chatgpt.com/guides/best-practices — Codex AGENTS.md advice.
- Not used as evidence (third-party): claude.dev blog, Better Stack, Habr, promptessor, claudefa.st, aicatchup, bettertoken, skills.sh. The claude.dev blog snippet ("Remove Sonnet 5 workarounds... 'do not be lazy'") is a pointer; I could not confirm it is an Anthropic publication, so it is excluded.

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|
| Anthropic doc dates | page text and search "no date" | announcement pages for release dates | Closed for release dates (2026-09-22, 2026-09-28); doc edit dates remain a gap |
| Anti-emphasis statement for 5.5 specifically | grep Opus 5.5 and Sonnet 5.5 pages for CRITICAL/emphasis | general guide and Claude Code docs | Gap for 5.5-specific; found only for Opus 4.5/4.6 (older) and model-agnostic Claude Code docs |
| Sol-specific OpenAI prompting guide | search "GPT-6.1 Sol prompting guide" | model page and guide pages | Gap: none exists; model page points to the GPT-6 guide; 6-family guidance written for Astra |
| GPT-6.1-era text of OpenAI prompt guide | live page | Spybara archive of 2026-10-25/26 | Closed with a third-party archive; live page is now GPT-6.2 |
| Opus 5.5 default response length | grep 5.5 page | best-practices page | Gap: not stated for 5.5 in pages read |
| Date of OpenAI Astra blog and ChatGPT Learn page | page text | search result | Gap: undated; the 2026-10-02 guide summarises the blog, so it was published on or before then |
| OpenAI numeric AGENTS.md length | Codex best-practices page | Astra blog | Gap: no number published in pages read |

## Gaps / Uncertainty
- Anthropic and OpenAI doc pages are undated; dates given are release or guide dates.
- No emphatic-wording guidance specific to Opus 5.5 or Sonnet 5.5 found; evidence is older-model or model-agnostic.
- GPT-6.1 Sol has no dedicated guide; GPT-6 family guidance was written for Astra, and the live page is GPT-6.2.
- Opus 5.5 and Sonnet 5.5 pages were read with truncation (fetch cut at 12,000 characters plus grep); sections not matched by my greps may hold more; the Opus 5.5 and Sonnet 5.5 pages were not read end to end.
- Brief states two "today" dates; I used 2026-12-02.

## Table
| Guidance item | Vendor | Model scope | Source | Date |
|---|---|---|---|---|
| Remove explicit verification instructions; model verifies on its own | Anthropic | Opus 5 (inherited by 5.5 per 5.5 page) | prompting-claude-opus-5 | undated; Opus 5.5 released 2026-09-22 |
| Sonnet 5.5 checks work by default; add check paragraph only at low effort if skipped | Anthropic | Sonnet 5.5 | prompting-claude-sonnet-5-5 | undated; released 2026-09-28 |
| Sonnet 5.5 adds unasked tests/docs; opt-out paragraph | Anthropic | Sonnet 5.5 | prompting-claude-sonnet-5-5 | undated |
| Remove old "hold findings" and no-think rules | Anthropic | Opus 5.5, Sonnet 5.5 | 5.5 pages | undated |
| Lower effort, not "think less" prompts | Anthropic | Sonnet 5.5, Opus 5.5 | 5.5 pages | undated |
| Soften "CRITICAL: You MUST" to plain wording | Anthropic | Opus 4.5/4.6 only (older) | claude-prompting-best-practices | undated |
| Tell what to do, not what not to do; give reasons | Anthropic | Current Claude models (general) | claude-prompting-best-practices | undated |
| General instructions over prescriptive steps | Anthropic | Current models (general) | claude-prompting-best-practices | undated |
| Emphasis (IMPORTANT) will not fix ignored CLAUDE.md lines; use hooks | Anthropic | Model-agnostic (Claude Code) | code.claude.com/docs/en/best-practices | undated |
| CLAUDE.md under 200 lines; headers and bullets; path-scoped rules | Anthropic | Model-agnostic (Claude Code) | code.claude.com/docs/en/memory | undated |
| Include only what code cannot show | Anthropic | Model-agnostic (Claude Code) | code.claude.com/docs/en/best-practices | undated |
| Drop "run tests" and "read all docs before every edit" instructions | OpenAI | GPT-6 Astra; applied to family in 2026-10-02 guide (names Sol) | developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra | undated |
| Replace recipes with outcome and boundaries; short skill descriptions | OpenAI | GPT-6 Astra / family | same blog; openai.com/index/practical-guide-building-gpt-6 | 2026-10-02 (guide) |
| Replace blanket "always ask" with decision boundaries | OpenAI | Astra / family | same | 2026-10-02 |
| Audit AGENTS.md and skills; Astra is more sensitive to them | OpenAI | GPT-6 Astra | developers.openai.com/api/docs/guides/latest-model/gpt-6-astra | undated |
| "Be concise" instructions need revisiting; writing is concise by default | OpenAI | GPT-6.2 only | developers.openai.com/api/docs/guides/prompt-guidance | undated |
| Short, accurate AGENTS.md; split task-specific docs | OpenAI | Codex, model-agnostic | learn.chatgpt.com/guides/best-practices | undated |
