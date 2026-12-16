---
type: Decision
title: "The local commands run the first stage only; tests, proofs and builds are CI's"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Local runs the first stage only"
  - "Local runs everything CI would select"
  - "A local run is opt-in"
recommended: "Local runs the first stage only"
answer: "Local runs the first stage only"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-local-checks-before-pr-publication#run every locally reproducible check that hosted CI selects for that change"
---

# Local runs the first stage only

## Question

What do `check:changed` before a commit and the pre-push hook run? By check-footprint's baseline a documents push
takes 12 minutes on the workstation and a code push 28 to 33, and local checks were turned off on the workstation
after its swap filled ([research 02](../research/02-what-this-repository-runs-today.md), "Local").

## Answer

Benjamin chose "Local runs the first stage only"; the agent recommended the same (dialog, 2026-12-05).

The local commands run what CI's first job runs
([a run starts with one cheap job](2026-12-05-a-run-starts-with-one-cheap-job.md)): classify the change, then the
laws it touches, on the changed files. Tests, proofs and builds are CI's. One command and one selection serve both
places.

Of the decision "Local checks before pull request publication", the part "run every locally reproducible check
that hosted CI selects for that change" is superseded. The hook, Lefthook, the pinned base and the draft with
evidence stand.

## Options

- **Local runs the first stage only.**
- **Local runs everything CI would select.** Certainty before the push, for minutes of workstation time and memory.
- **A local run is opt-in.** A law's refusal is first seen on CI.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one puts the selected tests and builds back in the hook.
