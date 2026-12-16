---
type: Decision
title: "A change's similar-code scan is split when it reaches the comparison limit"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Split only when capped"
  - "Keep warning"
  - "Fail when capped"
recommended: "Split only when capped"
answer: "Split only when capped"
supersedes:
  - "explorations/fallow/decisions/2026-12-09-a-similar-code-scan-that-leaves-functions-without-a-vector-fails#the comparison cap still only warns"
  - "explorations/fallow/decisions/2026-12-10-the-full-similar-code-scan-runs-in-slices-and-names-what-fallow-cannot-lift#a pull request's scan that reaches the comparison limit keeps warning"
governs:
  - packages/tooling/tool/cli/src/commands/Ci/SimilarCode.task.ts
---

# A change's similar-code scan is split when it reaches the comparison limit

Question: the nightly run of everything on main was red on "Fallow similar code review" again and again (issue #1683),
each time for pairs no pull request had been asked about. fallow stops one discovery at 1,000,000 comparisons, and a
pull request's scan only warned of it. Of 166 merge queue scans read from 2026-12-11 to 2026-12-15, 12 stopped there,
of 11 pull requests, leaving between 90,832 and 3,245,886 pairs uncompared. The two pairs open on 2026-12-15 came from
one of them (#1879, 940,800 pairs uncompared). Should a pull request's scan still only warn?

Answer: split it, only when it is capped. Benjamin chose this; the agent recommended the same. A change under the limit
is scanned once, as before. One that reaches it is scanned again in halves of its files until no discovery reaches the
limit, as the nightly scan's slices are, so its author settles every pair before the merge.

This replaces, for the comparison limit alone, the warning a pull request's scan kept in
[the full scan's decision](2026-12-10-the-full-similar-code-scan-runs-in-slices-and-names-what-fallow-cannot-lift.md)
and [the one on missing vectors](2026-12-09-a-similar-code-scan-that-leaves-functions-without-a-vector-fails.md). fallow's other limits (the model's tokens, 20
neighbours a function, what it does not extract) still warn, and a change to one file that reaches the limit alone
cannot be split and still warns.

Rejected: keeping the warning, since each large change could turn the next night red; and failing a capped scan, which
leaves a large change no way through.
