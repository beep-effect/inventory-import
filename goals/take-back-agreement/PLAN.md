---
type: Plan
title: "take-back-agreement, plan"
description: "The steps of the take-back-agreement goal: the split shown and recorded on a stack, Benjamin's choice, the build with its slow test, the journey's case, and the close."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance; the
[brief](../../explorations/verification-ladder/BRIEF.md) the sketch and the rabbit holes. Begun on 2026-12-10, after `goals/workflow-table` closed. Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Put an import into the split on a fresh stack (the request cut off mid-walk, as trial 4's run E2), and record what reopen, confirm again, import again, take back again and an item edit each do; trace where the request waits for the walk | A history file: each action seen on screen and read from what is stored; the wait's file and line ([history](history/2026-12-10-an-import-in-the-split.md)) | | done |
| 2 | Benjamin chooses: say it on the Result step, bring the two back together without a press, or both | An answered decision in the packet | 1 | done |
| 3 | Build the choice, with a slow test that cuts the request off between the two writes and reads both stores | The test failing on the code before and passing after; seen on screen on a fresh stack; on the preview | 2 | done |
| 4 | The `take-back` journey gains the split as a case, where step 2's answer can be driven from the screen | The journey failing on the code before step 3 and passing after | 3 | done |
| 5 | Close: SPEC `status: done`, Acceptance checked, in a Markdown-only pull request | `bun run beep goals done take-back-agreement` prints complete | 1 to 4 | done |

## Closing note

2026-12-11. Every step is in `main`, and every acceptance line in [SPEC.md](SPEC.md) was checked against `main` at
`f853becd6` before it was ticked. The last line is made true by the merge of this pull request.

What changed. A take-back cut off between the catalog model's write and D1's is finished on the next read of the
import (`finishedIfCutOff` in `packages/catalog/domain/src/Import/Imports.handler.ts`), recorded as a late take-back,
and said on the Result step ("…was interrupted and has now finished…") and in Activity ("Finished a take-back that was
interrupted"); an item changed in between is kept and named. A reopen finishes such a take-back first, and is refused
in words while the model's view still walks it.

Pull requests: step 1 in #1697; steps 2 to 4 in #1698; this close. Each names `goals/take-back-agreement`.

Step 3's preview look was not made: [history](history/2026-12-11-not-seen-on-the-preview.md) and its
[decision](../../explorations/verification-ladder/decisions/2026-12-11-take-back-agreement-closes-not-seen-on-the-preview.md).
Whether deployed Workers cancel a handler on a dropped connection stays open for Benjamin.
