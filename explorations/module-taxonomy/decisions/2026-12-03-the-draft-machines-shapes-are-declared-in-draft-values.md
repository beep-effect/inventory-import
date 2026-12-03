---
type: Decision
title: "the draft machine's shapes are declared in Draft/values/"
date: 2026-12-03
state: answered
---

Step 12 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) moves the draft machine's `update` into
`Draft/Draft.state.ts`. `update` calls the ten transition files, and those import the machine's shapes from the state
file today, for example `internal/draftSends.ts:15` imports `Draft, DraftEffect, Flight, Side, Stepped, Waiting,
deltaOf, eachDecision, only`. That is an import cycle between a state file and its rules, which the step may not
make. It touches the 10 transition files, `Draft.rules.ts` and `Draft.state.ts`, with 44 readers. Asked by dialog on
2026-12-03, the recommended option first; the recommended option was chosen.

- Question: how does the draft machine avoid the cycle once `update` is in its state file?
- Answer: "Shapes in Draft/values/ (Recommended)".
- Rationale: `State`, `Message`, `Intent` and `Stepped` are declared in value files under `Draft/values/` with their
  identifiers unchanged; `Draft.state.ts` names them and holds `initial` and `update`; the transition and helper
  files import the values and `Draft.rules.ts`, never the state file. Imports run one way and readers still read the
  machine whole. Rejected: "Fold transitions into the state file" (no cycle, but one file of about 2,000 lines and
  the transition files are lost); "update stays in Draft.rules.ts" (the smallest diff, but the machine's body is not
  in its state file).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 12, the draft machine's pull request.
- Reverse: move the declarations back into the state file and fold or re-point the transition files. Nothing stored
  or shown changes.
