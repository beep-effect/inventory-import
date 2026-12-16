---
type: History
title: "What protects the reference branch"
description: "The effective GitHub rules, the passing update on December 15 and the skipped update after a failed push."
---

# What protects the reference branch

At main `79fab319def523bc24acc2abe7595009c93d5729`, the scoped Vitest run of
`Ci.test.ts`, `ReferenceWorkflow.test.ts` and `Unchecked.test.ts` passed 42 tests together.
`StackDeclarations.test.ts` passed 50. The command's bare Git fixture advances to a newer commit,
keeps it when the older run finishes, and refuses a commit off main and a divergent reference.

On December 15 [push CI](https://github.com/beep-effect/inventory-import/actions/runs/49537443942)
passed and the [reference workflow](https://github.com/beep-effect/inventory-import/actions/runs/49537452328)
succeeded. [Rule suite 5835629839](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835629839)
records github-actions[bot] moving the ref from `6ac18af71a` to `9b1febab28`. Both rules passed.
The remote read back `9b1febab28ba4f47d459c1d44595ea5ae94ae7a9`.
The December 3 [failed push](https://github.com/beep-effect/inventory-import/actions/runs/47168418180)
and [skipped workflow](https://github.com/beep-effect/inventory-import/actions/runs/47169963590)
still report failure and skipped for the same `1fc6ed0e`. The [plan](../PLAN.md#step-4-the-reference-point)
records the unchanged ref observed then.

GitHub's [effective rules](https://api.github.com/repos/beep-effect/inventory-import/rules/branches/reference)
returned deletion and non_fast_forward, both from [ruleset 28639534](https://github.com/beep-effect/inventory-import/rules/28639534).
The ruleset was active on exactly `refs/heads/reference`, with no exclusions or bypass actors.
A writer can still advance it. The failed rule-suite query returned no entries. This verifies enforcement
settings. No live deletion or forced rewrite was attempted, so there is no observed rejection to cite.
