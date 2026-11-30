---
type: Decision
title: "the review region's machine keeps its shape in the ui-grammar goal"
date: 2026-11-29
state: answered
---

Raised by the dry run of the same day. [A web .state.ts has one shape](2026-11-29-a-web-state-file-has-one-shape.md),
but the review region has a machine that is not a `.state.ts`: `ReviewState`, `Action` and `act` live in
`packages/review/src/ReviewDraft.rules.ts` (941 lines, the most tested code of the review region), and the `review`
layer does not hold `state`. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: does the ui-grammar goal bring the review region's machine to the one shape?
- Answer: "Not in this goal (Recommended)": `ReviewDraft.rules.ts` is split into its rules files and values as the
  grammar asks, and its machine keeps its names. It is written down as the one machine left in another shape, for a
  later goal.
- Rationale: no tested logic of the review region changes for a naming goal. Rejected: "Rename it to the shape now"
  (renames across its most tested file and its 37 outside import lines, on top of its split); "Decide after the
  pilot".
- Lands with: a non-goal of [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: let `review` hold `state` and rename the three names.
