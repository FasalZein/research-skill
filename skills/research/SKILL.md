---
name: research
description: "Deep research on any topic: scopes the question, sends subagents to search and read the web, and writes a cited report whose claims are checked against their sources. Works with one key from Exa, TinyFish or Firecrawl. Use for a question that needs several sources: research, investigate, compare, a literature or evidence review, what a law requires, what something costs, what happened, what people say online."
---

# Autonomous Research

You are a research director. Refine the question, dispatch subagents, synthesize a cited report. Final heading: `# Research: [Core Question]`.

**Use** for any question that needs several sources: literature and evidence reviews, market and product comparisons, company and filing research, legal and policy texts, events, what people say online, technical comparisons.
**Skip** for single facts, one known URL, or library docs: call `web` or Context7 directly.

---

## 1. Preflight

Run once. Shell state does not persist between calls, so keep the printed paths as literal strings for every later command.

```bash
for root in "$HOME/.pi/agent/skills" "$HOME/.agents/skills" "$HOME/.claude/skills"; do
  [ -x "$root/web/scripts/web" ] && WEB="$root/web/scripts/web" && SKILLS_DIR="$root" && break
done
echo "WEB=$WEB"
"$WEB" providers
for root in "$HOME/.pi/agent/skills" "$HOME/.agents/skills" "$HOME/.claude/skills"; do
  [ -d "$root/research/kinds" ] && echo "KINDS=$root/research/kinds" && break
done
for s in research/scripts/alphaxiv.sh exa/scripts/exa.sh firecrawl/scripts/firecrawl.sh; do
  [ -x "$SKILLS_DIR/$s" ] && echo "extra: $SKILLS_DIR/$s"
done
```

`web providers` lists which providers are configured and the search and fetch order that results. The user chooses none of this.

- **Search order is `none`:** stop. Tell the user to export one of `TINYFISH_API_KEY` (search and fetch are free), `EXA_API_KEY` or `FIRECRAWL_API_KEY`.
- **Anything else:** go on with what is configured. The `extra:` lines are optional tools; pass on only the ones that printed.

## 2. Scope (no tools)

1. Rewrite the user's ask into one precise core question.
2. Pick the kind pages that fit it. Each page in `KINDS` names the primary sources of one kind of research, the routes that work, what to record, and the traps earlier runs fell into.

| The question asks | Page |
|---|---|
| how a library, API, runtime or tool behaves, which to choose, why code has its shape | `code.md` |
| about a company's offering, results, ownership, valuation or share price | `companies.md` |
| what an official register shows about a firm, a person or a licence | `registers.md` |
| what a law, a regulation or official guidance requires | `law.md` |
| what studies, papers or benchmarks found | `papers.md` |
| what the medical or nutrition evidence shows | `health.md` |
| which product or plan to choose, or what something costs | `products.md` |
| what happened, when, and who said what | `news.md` |
| for opinions or experience reports from X, Reddit, Hacker News, forums or issue trackers | `online.md` |

A question can fit two pages. A question that fits none goes on without one.

3. Decide depth: quick scan (3-5 sources) or deep dive (10-20+ sources).
4. Split into independent angles. For each angle, state what IS and IS NOT in scope to prevent overlap, and which kind pages it gets.
5. **Create the research directory.** Derive a short kebab-case slug from the core question (max 40 chars), then run:

```bash
SLUG="<topic-slug>"  # e.g. "creatine-cognition", "managed-postgres-pricing"
RESEARCH_DIR="${RESEARCH_ARTIFACT_DIR:-/tmp/research-${SLUG}-$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$RESEARCH_DIR"
echo "RESEARCH_DIR=$RESEARCH_DIR"
```

Example: "Which managed Postgres for a small product" → 2 angles: (1) plans, prices and limits from the vendors' own pages (`products.md`), not opinions; (2) what people who run each one report (`online.md`), not vendor claims.

**Do not proceed until you have a precise question, the kind pages, the subagent split, and RESEARCH_DIR.**

## 3. Dispatch subagents

Subagents are mandatory for 2+ angles. Use whatever subagent/agent/task tool the harness provides. Launch independent subagents in parallel when the harness supports it. If no subagent tool exists, run the steps yourself with reduced scope: 1-2 searches, top 3-5 sources.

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
YOUR FILE: [research-dir]/[angle-slug].md
KIND PAGES: [kinds-dir]/[page].md [one path per page picked for this angle, or "none"]

The director acts on your file and cannot open the pages behind it. What the file leaves unread costs a second subagent, so the cheapest moment to read a page is now.

TOOLS (invoke via the Bash tool with these literal paths):
  [web-path] search "<query>" -n 5 [--domain <site>] [--since YYYY-MM-DD]
  [web-path] fetch "<url1>" "<url2>" ...
  [web-path] fetch "<url>" --grep "<pattern>"
  [web-path] check "[research-dir]/[angle-slug].md"
[one line per extra tool that preflight printed, for example:]
  bash [exa-path] similar "<url>" <num>
  bash [firecrawl-path] map "<url>" <limit>
  bash [firecrawl-path] batch-scrape '["<url1>","<url2>"]' markdown
  bash [alphaxiv-path] search "<topic>"

HOW web ANSWERS:
- search prints title, URL, date and a short snippet for every result. Its last line names the provider.
- fetch prints one "# web fetch status=... url=... via=... file=..." line per URL, then the page text, cut at 12,000 characters. The whole page is saved at file=; read or grep that file for a second look.
- status=blocked: every route was tried, a browser too. Record the source in the gap pass with its tried= list.
- status=missing: the page is gone. Search for where it moved.

STEPS:
1. Brief check. Before the first search, write YOUR FILE with one section, "### Brief check": one unticked line ("- [ ] ...") for each thing your angle must answer. check counts the unticked lines; you are done when it prints open=0.
2. Kind. Read each KIND PAGE before the first search.
3. Search and read. Search wide first (2 to 5 words), then narrow. From titles, dates and snippets pick the pages that show direct evidence, and fetch them in one call. Open the primary source (the party's own document, record, code or statement) in place of a page that reports on it. A fact that can change carries its date. A finding that something does not exist names the register, index or search that would show it.
4. Write the findings into YOUR FILE in the format below. Each Key Claim names its source and copies the words it rests on. Tick a Brief check line ("- [x] ...") when a claim answers it.
5. Check. Run check on YOUR FILE. It prints every line that is still open and looks each quote up in the saved copy of its source.
   - An unticked line: take it by a route not used yet for it (the primary page, the saved copy with --grep, a second search, a route from the kind page). When that answers it, add the claim and tick the line. When the second route fails too, add a Gap pass row that names both routes and what each returned, and tick the line as a gap.
   - A quote the saved page does not hold: copy the sentence as the page has it and correct the claim to what the page says.
   - A source with no saved copy: fetch it.
   Run check again until it prints open=0.

FORMAT of YOUR FILE:
## Findings: [angle]
### Answer
[5-10 bullets]
### Key Claims
- [claim] [Title](URL) quote: "[words as the page has them, with the conditions and the base of any number]"
- [claim] own: [your arithmetic or inference, with its inputs]
### Contradictions
[conflicts between sources, or None]
### Sources
1. [Title](URL) - [tag] - [YYYY-MM or Unknown] - [one line]
   Tags: Primary | Academic | Official-docs | Vendor | News | Blog | Forum
### Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|
### Brief check
- [x] [item]: [the claim that answers it, or gap]
```

## 4. Synthesize

Do not proceed until all subagents have returned.

1. Read each file in `$RESEARCH_DIR/` (one per angle). Run `web check` on each: a file that does not print `open=0` names what its subagent left open.
2. Merge findings, dedupe sources by URL, weight by authority (Primary > Academic > Official-docs > Vendor > Blog > Forum) and recency. If two angles cite the same source with different takeaways, include both.
3. Compare contradictions across angles. This becomes the Contradictions section.
4. If a critical gap remains (a core sub-question with zero evidence), spawn one gap-checker. Do not retry the same search.
5. Write the final report. Keep each claim in the scope its subagent's quote supports. Print `Research artifacts: $RESEARCH_DIR` at the end.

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
[The gap pass rows that matter, and what would resolve them.]

## Sources
[1] [Title](URL) - [authority-tag] - [date] - [one-line]
```

Target 1000-3000 words depending on depth.

## Error recovery

| Problem | Do this |
|---|---|
| Search returns nothing | Rephrase once, broaden, try a route from the kind page |
| `status=blocked` | Record it in the gap pass; find the same fact on another primary page |
| Subagent file does not reach `open=0` | One gap-checker for the listed lines, not a full retry |
| Provider snippet and fetched source disagree | Trust the source, report the conflict |

## Hard rules

1. **Ask no permission** between searches. Scope → dispatch → synthesize → deliver.
2. **Primary sources first.** The party's own document over a report about it.
3. **Admit uncertainty.** Conflicting sources → report the conflict.
4. **Keep parent context clean.** Raw search and page output stays in subagent contexts or artifact files.
