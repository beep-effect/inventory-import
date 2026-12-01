---
type: Decision
title: "The disableChecks law lands before unions:check"
date: 2026-11-30
state: answered
---

Step 5 of [reference-grade](../../../goals/reference-grade/PLAN.md) adds a law for `disableChecks: true` (163
places) and rewrites constructors at the same boundaries as
[schema-and-unions](../../../goals/schema-and-unions/SPEC.md). Laws that landed beside open branches turned `main`
red 7 times (reference-grade's plan). Asked by dialog on 2026-11-30. He chose the option the agent recommended.

- Question: in what order do the two run?
- Answer: "Step 5's law first (Recommended)". The `disableChecks` law and its ledger land first. Then `unions:check`
  lands. Then each package gets one lane that clears both ledgers for that package.
- Rejected: folding step 5 into this goal. Running the two independently (the same files are edited twice).
- Where: the goal's step 3 waits on reference-grade's step 5. reference-grade's step 5 points at this goal's lanes
  for its packages.
- Reverse: give each goal its own lanes.
