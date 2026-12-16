---
type: Decision
title: "A similar-code scan that leaves functions without a vector fails"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Fail on missing vectors"
  - "Keep warning"
  - "Fail on any partial"
recommended: "Fail on missing vectors"
answer: "Fail on missing vectors"
supersedes:
  - "explorations/fallow/decisions/2026-12-08-fallow-partial-similar-code-scan-warns"
decides: "goals/fallow-burndown#10"
governs:
  - packages/tooling/tool/cli/src/commands/Ci/SimilarCode.task.ts
superseded_by:
  - "explorations/fallow/decisions/2026-12-16-a-change-s-similar-code-scan-is-split-when-it-reaches-the-comparison-limit#the comparison cap still only warns"
---

# A similar-code scan that leaves functions without a vector fails

Question: the required "Fallow similar code review" gave a different answer on each run of the same code. A pull
request's Actions cache is seen by that pull request alone and main kept no vectors, so a pull request's first run
embedded about 6,700 functions cold, stopped at fallow's 15 minutes and left hundreds without a vector (737, 2,029 and
2,065 on #1510's runs); a later run on the warmer cache found pairs the first never compared, in files the pull request
had not changed. The fix keeps a warm cache on main through the nightly job and runs the discovery again from the cache,
at most three times, while functions are left without a vector (`bun run beep ci similar-code-scan`). If functions are
still without a vector after the three runs, should the job fail?

Answer: fail, naming how many functions have no vector. The build runs the discovery at most four times, not three: a
cold cache, about 6,700 functions, embeds about 2,000 in each 15-minute run. The other partial phases, the comparison and neighbour caps,
give the same answer on every run of the same code and still only warn, as
[the earlier decision](2026-12-08-fallow-partial-similar-code-scan-warns.md) set for them. Benjamin chose this; the
agent recommended the same. A required check gives the same answer twice.

Rejected: warning on missing vectors, where a pair skipped on one run can turn a later run red; and failing on every
partial phase, which blocks pull requests on limits no change of ours can lift.

Reverse: a new decision that makes missing vectors a warning again.
