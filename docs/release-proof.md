# Release proof

A release is one commit. Its proof is an end-to-end run of the public workflow from a fresh install of that commit, recorded with the commit's hash. A run from another commit, or from a working checkout or an install made before, proves that build, not the release.

## Steps

1. **Candidate.** In the repository, `git status --porcelain` prints nothing (a clean tree), then `git rev-parse HEAD` gives the full hash. Run `bun install --frozen-lockfile`, `bun run typecheck` and `bun test` on it.
2. **Fresh install.** Clone the repository into a new folder and `git checkout <hash>` there. Copy both skill folders with `cp -R` (not `ln -s`) into a new, empty skills directory, the way [README.md, Install](../README.md#install) describes, plus `agents/researcher.md` for pi. Record the skills directory and the output of `git -C <clone> rev-parse HEAD`. Start a new agent session that loads skills from that directory only.
3. **Run.** Ask one research question that the caller splits into two briefs. Record each report path and the `web check` line its reader ended on.
4. **Cold check.** Run `web check` on each report with `WEB_CACHE_DIR` set to a new, empty folder, so it reads only the pinned copies. Record each line.
5. **Follow-up.** Send one follow-up brief for an open item (research SKILL.md, section 4, step 3) and record its `web check` line afterwards.
6. **Merge.** Record the merged report's path, its `web check` line with the cold cache, and the scope pass result: each sentence or row the scope pass did not accept is listed as an exception.

## Record

The proof file (kept with the release notes, outside the repository, since it holds local paths) starts with one line:

```
E2E: commit=<full hash> install=<skills directory> (fresh cp -R of that commit) briefs=2 check=<open=N for each report> cold=<open=N for each report> follow-up=<open=N> merge=<open=N> scope=<exceptions, or none>
```

Below it: the commands run with their output, each report path, and every scope exception with the sentence it concerns. `open=0` from `web check` is not scope acceptance: a report can check `open=0` and still carry scope exceptions.
