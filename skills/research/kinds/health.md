# Health and medicine

Read before the first search when the brief asks what the medical or nutrition evidence shows.

**Primary source:** the trial report or the systematic review itself, and the regulator's own opinion or decision. News, supplement sites and society press releases are pointers.

**Routes**
- Find reviews and trials: `web fetch "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=<terms>+AND+meta-analysis[pt]&retmode=json&retmax=20"` (ids), or `web fetch "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=<terms>&format=json&pageSize=20"`.
- Read the full text on `pmc.ncbi.nlm.nih.gov`; `--grep` the pooled estimate, the number of trials and participants, the funding and conflict-of-interest statements.
- Corrections, before you write a review's row: look for a corrigendum, a re-analysis, an author reply or a published comment (PubMed "Erratum in" and "Comment in" lines; `web fetch "https://api.crossref.org/works?query.bibliographic=<title>&rows=5&select=DOI,title,update-to,relation"`). When one exists, read its full text (`web fetch "https://doi.org/<DOI>"`, its PMC or Europe PMC copy) and take the pooled estimate from it. In one run a correction removed the only significant pooled effect.
- Registries: `web fetch "https://clinicaltrials.gov/api/v2/studies?query.term=<terms>&pageSize=20"`, ISRCTN, the review's PROSPERO record. They show trials with no published result and whether an outcome was registered before the trial ran.

**Record one row per trial dataset** (a trial published twice is one row): population, dose and duration, outcome type, primary or subgroup or exploratory, result with its interval. Grade by outcome and population (healthy adults, older adults, sleep-deprived), with the review's own certainty rating quoted.

**Traps seen in runs**
- A trial's dose was taken from a review's table of trials and came out ten times too high. Take what a trial planned (dose, size, duration, pre-specified outcomes) from its registry record, and what it actually gave and analysed (dose received, exposure, analysed population) from its full methods and results; the abstract points at both. When the two differ, report both.
- A superseded estimate was quoted as current: the run found the re-analysis through a commentary, could not open the author reply, and kept the original SMD in the table. The row carries the corrected figure, quoted from the correction, with the correction named. When the correction's figure is still unread after its second route, the cell reads "superseded by <correction>; corrected figure not read", and the Gap pass row lists both routes.
- A scientific opinion and a legal decision were merged (the agency assessed; the Commission refused the claim). Name each body with its own document.
- A registry record was read to its first matching paragraph and the subgroup was reported as not planned. Grep the saved record for the subgroup's word. (Judge errors r01, r09.)
- A subgroup effect was reported as a finding. Say whether the protocol named the subgroup in advance, from the registry record.
