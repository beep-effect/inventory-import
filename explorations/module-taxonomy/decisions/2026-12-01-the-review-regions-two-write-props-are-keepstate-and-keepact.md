---
type: Decision
title: "the review region's two write props are keepState and keepAct"
date: 2026-12-01
state: answered
---

Step 10 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) renames `ReviewRegion`'s props `onState` and
`onAct`: the decision of 2026-11-29 on the four smaller conventions says a prop that takes an atom is named for the
atom, and that these two are renamed, but not to what. Both are writable atoms the region writes after every press.
It touches 2 props, 2 fields of `RegionInput` and 5 caller lines, for example
`onState={modeled ? liveReviewState(view.id) : given.decisions}` in catalog-web's `ReviewStep.screen.tsx`. Asked by
dialog, the recommended option first; the recommended option was chosen. The answer came on the night of 2026-12-01,
while the orchestrator session reported that Benjamin had delegated decisions to it: it is listed for him to confirm.

- Question: what are `onState` and `onAct` called?
- Answer: "keepState, keepAct (Recommended)".
- Rationale: a write is named with an imperative verb under the rule on how an atom is named, and the caller reads
  what the region does with the atom. Rejected: "state, acts" (nouns; `state` beside the `decisions` prop reads like
  a second input); "decisionsTo, actsTo" (says where each goes, in a form the repository uses nowhere else).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 10.
- Reverse: rename the two props and the two `RegionInput` fields, and change their 5 callers and
  `docs/review-table.md`. Nothing stored or shown changes.
- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02.
