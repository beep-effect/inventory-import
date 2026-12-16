---
type: Decision
title: "A stopped run notes its turbo run with counts unknown"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#1
options:
  - "Note it, counts unknown"
  - "Leave the record as it is"
recommended: "Note it, counts unknown"
answer: "Note it, counts unknown"
---

# A stopped run notes its turbo run with counts unknown

## Question

A run stopped while turbo ran (78 of 216 end lines on this host) wrote its `Ended` line with no turbo note, so the
report could not tell it ran turbo at all. Should the check record note the turbo run when a run is interrupted?

## Answer

Benjamin chose "Note it, counts unknown"; the agent recommended the same (dialog, 2026-12-09).

When a run is stopped while turbo runs, its `Ended` line notes that turbo run with `stopped: true` and no counts. A
line written before reads as `stopped: false`, as before. The report counts a stopped run's time from a kept summary
where one exists, and says how many stopped runs had none.

## Rationale

The run did spend that time; noting it keeps the turbo run in the count, and an unknown count is said rather than
guessed.

## Rejected

"Leave the record as it is": a third of the local runs would keep no turbo run and their time would stay uncounted.

## How to reverse it

A new decision; the runner stops noting a stopped turbo run. The `stopped` key keeps its decoding default, so lines
already written still read.
