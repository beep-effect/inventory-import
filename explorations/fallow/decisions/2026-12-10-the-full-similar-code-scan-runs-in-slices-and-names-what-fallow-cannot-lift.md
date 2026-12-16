---
type: Decision
title: "The full similar-code scan runs in slices and names what fallow cannot lift"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Shard and name the rest"
  - "One scan, partial named"
  - "Keep the box literal"
recommended: "Shard and name the rest"
answer: "Shard and name the rest"
superseded_by:
  - "explorations/fallow/decisions/2026-12-16-a-change-s-similar-code-scan-is-split-when-it-reaches-the-comparison-limit#a pull request's scan that reaches the comparison limit keeps warning"
---

# The full similar-code scan runs in slices and names what fallow cannot lift

Question: goals/fallow-burndown's SPEC asked for a full `fallow similar-code` scan "with no phase partial". The
nightly full scan of 2026-12-10 (run 48439235385, fallow 3.55.0) was partial in three phases: fallow's fixed limit of
1,000,000 comparisons admitted 1,414 of the 6,741 functions it extracted (1,414 × 1,413 / 2 = 998,991 pairs), leaving
21,718,179 pairs uncompared; 23 functions ran past the model's 1,024 tokens; and some function forms fell outside its
extraction limits. It also listed only the top 100 candidates. None of these limits is a setting in `.fallowrc.jsonc`.
How should the goal meet the box?

Answer: shard and name the rest. Benjamin chose this; the agent recommended the same. The nightly scan runs the
discovery once for each slice of source files (`--file`), with no cap on the candidates it lists, so every pair is
compared and the comparison phase completes. Every candidate found gets a verdict. What fallow cannot lift (functions
truncated at the model's token limit, the 20-neighbour cap, extraction skips) is named with its counts in the history,
and the SPEC box says so.

Rejected: one unsharded scan with the partial named, which leaves about four functions in five never compared; and
keeping the box literal, which fallow may never satisfy, so the goal could never complete.

This governs the goal's full scan only. A pull request's review keeps
[warning on a partial scan](2026-12-08-fallow-partial-similar-code-scan-warns.md).
