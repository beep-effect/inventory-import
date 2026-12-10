---
type: Decision
title: "A partial similar-code scan warns; a candidate without a verdict fails"
date: 2026-12-08
state: superseded
chose: benjamin
asked: dialog
options:
  - "Warn on partial"
  - "Fail on partial"
  - "Shard the CI scan"
recommended: "Warn on partial"
answer: "Warn on partial"
decides: "goals/fallow-burndown#10"
superseded_by:
  - "explorations/fallow/decisions/2026-12-09-a-similar-code-scan-that-leaves-functions-without-a-vector-fails"
---

# A partial similar-code scan warns; a candidate without a verdict fails

Question: fallow's similar-code discovery stops at limits it fixes itself (1,000,000 comparisons, 20 neighbours per
function, 15 minutes of embedding), so a large scan often ends partial. Should `bun run beep ci similar-code` fail on a
partial discovery, or warn?

Answer: warn, naming each unfinished phase and the work fallow skipped, and fail on every candidate the scan did find
that has no verdict. Benjamin chose this; the agent recommended the same. Failing on partial would block pull requests
for limits no change of ours can lift.

Rejected: failing on a partial scan; and sharding the pull request's scan into file slices, more CI time and workflow
code, with the 20-neighbour cap still leaving one catalog-domain slice partial.

Reverse: a new decision that fails on partial, or shards the scan.
