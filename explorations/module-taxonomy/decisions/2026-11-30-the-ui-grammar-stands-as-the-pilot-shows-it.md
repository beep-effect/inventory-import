---
type: Decision
title: "the UI grammar stands as the pilot shows it"
date: 2026-11-30
state: answered
---

Step 5 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) is his: he reads the pilot before any law is written
or any other package moves. The pilot is two pull requests: #382, the notices of `packages/catalog/web` as the first
module folder (`src/Notices/`, read by the app through the first pattern key with a `.tsx` target), and #383, the
kit's `PageHeader` as a flat compound with its skeleton beside it, built on #382. He was shown the folder's tree, a
call site of the compound and what a person sees differently, then asked by dialog, the recommended option first.
He chose the recommended option.

- Question: does the grammar stand as the pilot shows it?
- Answer: "It stands; merge both (Recommended)": both pull requests are queued to merge themselves when their checks
  pass, and step 6 (the laws, one pull request each) starts.
- Rationale: the pilot met four rulings and no reason to change a decision of 2026-11-29; each ruling is its own
  file of this date. Rejected: "Hold; I will read them first" (nothing of step 6 starts); "It needs a correction".
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 5.
- Reverse: a later step that shows the grammar wrong asks him again; the pilot's two modules are small enough to
  follow a correction in one pull request each.
