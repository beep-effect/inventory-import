---
type: Decision
title: "A whole-tree local run keeps the branch's paths and is judged"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#1
options:
  - "Record paths and judge them"
  - "Keep them apart, unjudged"
recommended: "Record paths and judge them"
answer: "Record paths and judge them"
---

# A whole-tree local run keeps the branch's paths and is judged

## Question

A local run of the whole tree (`bun run check`, a single law) is told no changed paths, so its check record kept
none and `ci relevance` printed it apart, unjudged. How should a whole-tree local run be treated?

## Answer

Benjamin chose "Record paths and judge them"; the agent recommended the same (dialog, 2026-12-09).

At its start, a whole-tree run outside CI keeps the branch's changed paths against `origin/main` in its record's
`covered`, the key and reader a run of a change already uses. The report judges such a run as it judges a run of a
change. A run recorded before it kept them stays apart, and a branch of more than 100 changed paths stays "paths not
all kept".

## Rationale

The branch's paths against main are what the run proves before a push; with them its tasks are judged by the same
rules as a run of a change, and the record's reader and bound are unchanged.

## Rejected

"Keep them apart, unjudged": no record change, but the local runs that cost the most time would never be judged.

## How to reverse it

A new decision; `recordedRun` in `CheckRecorder.service.ts` stops reading the branch's paths for a run of the whole
tree, and those runs fall back to apart.
