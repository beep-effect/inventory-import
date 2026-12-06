---
type: Decision
title: "The scratchpad meets every standard, in one pull request"
date: 2026-12-05
state: answered
chose: benjamin
asked: chat
options:
  - "Stage green PRs"
  - "One strict migration"
  - "Enforcement draft only"
recommended: "Stage green PRs"
answer: "One strict migration"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-scratchpad-checks"
---

I asked: "Despite main being green at one point I see many @effect/tsgo violations slipping through in scratchpad. I
want all repository standards enforced on the scratchpad to the same degree as all other apps and packages in the
repository. See this work & all fixes need to get the new checks on scratchpad passing through to one singular
mergeable PR."

I chose against the staged rollout I had taken earlier the same day: the formatter, the shared Effect diagnostics,
the linter and every source law apply to `scratchpad/` as they apply to a package, in `bun run check` and in CI, and
the change that turns them on also fixes every existing violation, so it lands as one pull request (#1342) and never
leaves an experiment unchecked on `main`. This also ends what was left of the 2026-11-22 scratchpad entry of
`explorations/ideal-architecture/DECISIONS.md` on checks: answers 2 ("Its own commands only") and 3 ("Types on, bans
at graduation") give way to the options rejected then, "Fully in check and CI" and "Everything applies". Secrets,
private paths, and nothing importing from the scratchpad stay refused as before.
