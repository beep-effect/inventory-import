---
type: Decision
title: "Wave A (text and annotation) merges now as #1674; epistemics and Waves B to F continue in follow-up pull requests"
date: 2026-12-14
state: answered
decides: goals/knowledge-substrate-ports
chose: benjamin
asked: dialog
options:
  - "Merge #1674 now as a Wave A (text + annotation) checkpoint and continue epistemics + Waves B-F in a follow-up PR"
  - "Resume #1674 to finish epistemics (rest of Wave A), then merge it"
  - "Keep #1674 held and resume porting all remaining waves (epistemics + Waves B-F) before merging"
recommended: "Merge #1674 now as a Wave A (text + annotation) checkpoint and continue epistemics + Waves B-F in a follow-up PR"
answer: "Merge #1674 now as a Wave A (text + annotation) checkpoint and continue epistemics + Waves B-F in a follow-up PR"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-09-the-knowledge-substrate-goal-is-one-pull-request"
  - "explorations/ideal-architecture/decisions/2026-12-10-one-successor-for-the-knowledge-substrate-ports"
---

# Wave A (text and annotation) merges now as #1674; epistemics and Waves B to F continue in follow-up pull requests

I chose; the agent recommended the same.

## Question

Pull request #1674 (`knowledge-substrate-ports/wave-a`) is mergeable and green across all CI checks (only the `hold`
label check is red), with 53 commits porting the remaining `@beep/text` modules and `@beep/annotation`. `epistemics`
and Waves B to F are not ported yet, while the 2026-12-09 and 2026-12-10 decisions kept all six waves in one pull
request. How should #1674 be handled?

## Answer

Merge #1674 now as a Wave A (`text` and `annotation`) checkpoint and continue `epistemics` and Waves B to F in follow-up
pull requests.

## Rationale

Landing the 53 green commits now locks in the completed `@beep/text` and `@beep/annotation` ports before dependency
updates and Alchemy re-pinning cause merge conflicts across the branch. Remaining waves continue incrementally through
the same hosted CI and merge gate.

## How to reverse

Record a new decision requiring the remaining waves to accumulate in a single pull request before merging.
