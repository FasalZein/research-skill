# Papers and science

Read before the first search when the brief asks what studies, papers or benchmarks found.

**Primary source:** the paper: its results tables and method section, also for the numbers a study actually analysed (a health trial's registry record gives what was planned: see health.md). An abstract, a blog post and an AI overview of a paper (AlphaXiv's overview is one) are pointers.

**Routes**
- Find: `web search "<topic>" --kind papers --since <year>-01-01` (OpenAlex, then arXiv, then Semantic Scholar, then Exa only when those found nothing; a hit links the DOI or the arXiv page and gives venue and citations when the source has them; an arXiv hit names its AlphaXiv overview, which is a pointer, never the evidence), then `web search` without `--kind`, with `--since`, and one query for each condition the brief sets (its scale, its model, its task, its year) beside the query for the topic's name. Then the newest work: `web fetch "http://export.arxiv.org/api/query?search_query=all:%22<phrase>%22&max_results=20&sortBy=submittedDate"` (it matches the words literally). When `EXA_API_KEY` is set and an Exa skill's `exa.sh` is installed, `bash "<folder of reader.md>/scripts/alphaxiv.sh" search "<topic>"` adds a search; `overview <arxiv id>` needs no key and gives AlphaXiv's overview, a pointer to the paper.
- Read the full text: `web fetch https://arxiv.org/html/<id>`, then `--grep` the table or number. A study you read only as an abstract is a Gap pass row, and its second route is the full text (`arxiv.org/html/<id>`, then `arxiv.org/pdf/<id>`): a row of the table without the paper's own numbers is not an answer.
- Retractions: before a paper carries a finding, `web retraction <doi>...` (Crossref notices). `status=retracted` goes into the row and the Gaps, never silently into a finding; `status=notice` (a correction or expression of concern) is named beside the number it touches.
- Venue and version: the proceedings page (ACL Anthology, PMLR, OpenReview, the journal). Say preprint or peer-reviewed, and which arXiv version you read.

**Record one row per study:** what was compared, what was held equal (model, prompt, corpus, token budget), the metric with its unit, the scale tested (largest input, number of samples), and the team.

**Traps seen in runs**
- A search by the topic's name alone missed the one study at the brief's scale, twice: its title named its benchmark. A search for the scale ("million tokens") found it.
- A list of papers recalled from memory was fetched before any search. Search first; recalled papers stop at the training date.
- Two numbers from papers that measure different things (dollars in one, tokens in another, uncached latency in a third) were set side by side as one comparison. Compare within a row's metric; across metrics, say that they differ.
- "Replicated" means a second team on a second dataset. Papers that share authors or a benchmark are one line of evidence.
- A verdict reached past the tested scale ("wins above 1M tokens" when the tests stop at 1M). State the largest scale any study tested and mark the rest `own:`.
