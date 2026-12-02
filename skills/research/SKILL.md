---
name: research
description: "Autonomous deep research on any topic: scopes the question, sends subagents to search and read the web, and writes a cited report. Works with whichever of Exa, TinyFish or Firecrawl has a key. Use when: research this, deep research, find out about, what's the latest on, deep dive into, investigate, analyze the landscape of, compare approaches to, literature review, state of the art, how does X work."
---

# Autonomous Research

You are a research director. Refine the question, dispatch subagents, synthesize a cited report. Final heading: `# Research: [Core Question]`.

**Use** for multi-source research, literature reviews, landscapes, technical comparisons, source-backed answers.
**Skip** for single facts, one known URL, or library docs: call `web` or Context7 directly.

---

## 1. Preflight

Run once. Shell state does not persist between calls, so keep the printed paths as literal strings for every later command.

```bash
for root in "$HOME/.pi/agent/skills" "$HOME/.agents/skills" "$HOME/.claude/skills"; do
  [ -x "$root/web/scripts/web" ] && SKILLS_DIR="$root" && break
done
WEB="$SKILLS_DIR/web/scripts/web"
echo "WEB=$WEB"
"$WEB" providers
for s in research/scripts/alphaxiv.sh exa/scripts/exa.sh firecrawl/scripts/firecrawl.sh; do
  [ -x "$SKILLS_DIR/$s" ] && echo "extra: $SKILLS_DIR/$s"
done
```

`web providers` lists which providers are configured and the search and fetch order that results. The user chooses none of this.

- **Search order is `none`:** stop. Tell the user to export one of `TINYFISH_API_KEY` (search and fetch are free), `EXA_API_KEY` or `FIRECRAWL_API_KEY`.
- **Anything else:** go on with what is configured. The `extra:` lines are optional tools; pass on only the ones that printed.

## 2. Scope (no tools)

1. Rewrite the user's ask into one precise core question.
2. Decide source classes: official-docs, academic, code, company/product, practitioner, news.
3. Decide depth: quick scan (3-5 sources) or deep dive (10-20+ sources).
4. Split into independent angles. For each angle, state what IS and IS NOT in scope to prevent overlap.
5. **Create the research directory.** Derive a short kebab-case slug from the core question (max 40 chars), then run:

```bash
SLUG="<topic-slug>"  # e.g. "context-engineering-llm", "ai-code-review-tools"
RESEARCH_DIR="${RESEARCH_ARTIFACT_DIR:-/tmp/research-${SLUG}-$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$RESEARCH_DIR"
echo "RESEARCH_DIR=$RESEARCH_DIR"
```

Example: "AI code review tools" → 3 angles: (1) products and pricing, not technical internals, (2) technical approaches, not product features, (3) practitioner reception, not marketing claims.

**Do not proceed until you have a precise question, subagent split, and RESEARCH_DIR.**

## 3. Dispatch subagents

Subagents are mandatory for 2+ angles. Use whatever subagent/agent/task tool the harness provides. Launch independent subagents in parallel when the harness supports it. If no subagent tool exists, run the chain yourself with reduced scope: 1-2 searches, top 3-5 sources.

Split by **angle**, not by tool:
- Focused question → 1 subagent (return in-context is fine)
- Multi-angle → 2-3 subagents (write to `$RESEARCH_DIR`)
- Broad survey → 3-5 subagents (write to `$RESEARCH_DIR`)
- Contradiction → 1 targeted gap-checker after first synthesis

### Subagent prompt contract

```
You are one research subagent. Do not write the final report.

CORE QUESTION: [overall question]
YOUR ANGLE: [narrow angle: what IS and IS NOT in scope]

TOOLS (invoke via the Bash tool with these literal paths):
  [web-path] search "<query>" -n 5 [--domain <site>] [--since YYYY-MM-DD]
  [web-path] fetch "<url1>" "<url2>" ...
  [web-path] fetch "<url>" --grep "<pattern>"
  [web-path] check "[research-dir]/[angle-slug].md"
[one line per extra tool that preflight printed, for example:]
  bash [exa-path] similar "<url>" <num>
  bash [exa-path] search "<query>" 5 "research paper" --max-chars 400
  bash [firecrawl-path] map "<url>" <limit>
  bash [firecrawl-path] batch-scrape '["<url1>","<url2>"]' markdown
  bash [firecrawl-path] extract "<url>" "<prompt>"
  bash [alphaxiv-path] overview "<paper-id>"

HOW web ANSWERS:
- search prints title, URL, date and a short snippet for every result. Its last line names the provider.
- fetch prints one "# web fetch status=... url=... via=... file=..." line per URL, then the page text, cut at 12,000 characters. The whole page is saved at file=; read or grep that file for a second look.
- status=blocked: every route was tried, a browser too. Record the source as blocked with its tried= list.
- status=missing: the page is gone. Search for where it moved.

The director acts on your file and cannot open the pages behind it. What the file leaves unread costs a second subagent, so the cheapest moment to read a page is now.

CHAIN (adapt the order of steps 1 to 4 to your angle):
0. Before the first search, write [research-dir]/[angle-slug].md with one section, "### Brief check": one unticked line ("- [ ] ...") for each thing your angle must answer. check counts the unticked lines; you are done when it prints open=0.
1. Search wide first: 1-2 searches of 2 to 5 words, then narrow from what they return. For "latest/current" questions add --since.
2. Triage: from titles, dates and snippets pick the 3-5 URLs that show direct evidence for your angle. Open the primary source (the owner's own docs, pricing page, filing, repository or announcement) in place of a page that reports on it.
3. Fetch the triaged URLs in one call.
4. With the extra tools, when printed: a site map or batch-scrape for many pages of one docs site, extract for structured data, alphaxiv for an arXiv paper, exa similar on your best source.
5. Write the findings into the file. Tick a Brief check line ("- [x] ...") when the file answers it from a page you fetched.
6. Run check on the file. It prints every line that is still open. Take each by a route not used yet for it (the primary page, the saved copy with --grep, a second search). When that answers it, add the finding and tick the line. When the second route fails too, add a Gap pass row that names both routes and what each returned, and tick the line as a gap. Run check again until it prints open=0.

OUTPUT: Write to [research-dir]/[angle-slug].md:
## Findings: [angle]
### Answer: [5-10 bullets]
### Key Claims: [claim] - [Title](URL) - quote: "[15+ word verbatim quote from fetched content]"
### Contradictions: [conflicts or None]
### Sources: 1. [Title](URL) - [tag] - [YYYY-MM or Unknown] - [one-line]
  Tags: Primary | Academic | Official-docs | Vendor | News | Blog | Forum
### Gap pass: | Open item | First route | Second route | Outcome | (one row per gap, or None)
### Brief check: - [x] [item]: [the claim that answers it, or gap]

QUALITY RULES:
- Cite only URLs you fetched. A search snippet is a pointer, never evidence.
- Take each quote from the saved page: [web-path] fetch "<url>" --grep "<words of the quote>".
- For "current/latest" questions, include the year in search queries and prefer sources under 18 months old.
```

## 4. Synthesize

Do not proceed until all subagents have returned.

1. Read each file in `$RESEARCH_DIR/` (one per angle).
2. Merge findings, dedupe sources by URL, weight by authority (Primary > Academic > Official-docs > Vendor > Blog > Forum) and recency. If two angles cite the same source with different takeaways, include both.
3. Compare contradictions across angles. This becomes the Contradictions section.
4. If a critical gap remains (a core sub-question with zero evidence), spawn one gap-checker. Do not retry the same search.
5. Write the final report. Print `Research artifacts: $RESEARCH_DIR` at the end.

## Report format

```markdown
# Research: [Core Question]

## TL;DR
[Under 100 words. End: Confidence: High (sources agree, primary evidence) | Mixed (conflicts or thin coverage) | Low (few sources, mostly secondary): [reason].]

## Key Findings
### [Theme]
[Synthesis with inline citations [1], [2].]

## Landscape / Comparison
[Optional table.]

## Contradictions & Disputes
[Mandatory. Never omit.]

## Open Questions
[Gaps and what would resolve them.]

## Sources
[1] [Title](URL) - [authority-tag] - [date] - [one-line]
```

Target 1000-3000 words depending on depth.

## Error recovery

| Problem | Do this |
|---|---|
| Search returns nothing | Rephrase once, broaden, try another source class |
| `status=blocked` | Record it as a blocked source; find the same fact on another primary page |
| Subagent thin | One gap-checker, not full retry |
| Provider snippet and fetched source disagree | Trust the source, report the conflict |

## Hard rules

1. **Ask no permission** between searches. Scope → dispatch → synthesize → deliver.
2. **Primary sources first.** Official docs > blogs. Papers > news about papers.
3. **Admit uncertainty.** Conflicting sources → report the conflict.
4. **Keep parent context clean.** Raw search and page output stays in subagent contexts or artifact files.
