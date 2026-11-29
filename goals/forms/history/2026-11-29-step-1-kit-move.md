---
type: History
title: "Steps 0 and 1: the design read, the kit moved"
description: What steps 0 and 1 of the forms plan did and what was left as written.
from: goals/forms
---

# Steps 0 and 1, 2026-11-29

## 0. Benjamin reads the design

Done: pull request 168 (the experiment, its note and this goal's draft) merged on 2026-11-29, after round four
answered where one field's rule lives.

## 1. The kit moves

Done on branch `forms/step-1-kit-move`, pull request 205. `packages/ui` is at `packages/foundation/ui-system/ui`,
its name still `@inventory/ui` and its family still `ui-system`. Pull request 156, which the step waited for, had
merged.

Left as written: the frozen logs, the decision, history and research files, the two old briefs of
`explorations/ideal-architecture`, and three tooling tests (`Boundaries`, `ConfigSync`, `Strict`) whose fixtures use
`packages/ui` as a made-up path under `packages/*`.

Seen on screen from the branch, port 5174: the first screen styled, "Use items_messy.csv" to Review (200 rows read;
Needs a decision 24, Cannot import 21, Ready 155), Items opened, no error in the console. Not seen: the dark theme,
People, Activity, a production build.
