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
| 2 | Benjamin chooses: say it on the Result step, bring the two back together without a press, or both | An answered decision ([product decision](../../decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said.md): both, delegated to the orchestrator) | 1 | done |
| 3 | Build the choice, with a slow test that cuts the request off between the two writes and reads both stores | The test failing on the code before and passing after; seen on screen on a fresh stack; on the preview | 2 | doing |
| 4 | The `take-back` journey gains the split as a case, where step 2's answer can be driven from the screen | The journey failing on the code before step 3 and passing after | 3 | done |
| 5 | Close: SPEC `status: done`, Acceptance checked, in a Markdown-only pull request | `bun run beep goals done take-back-agreement` prints complete | 1 to 4 | todo |
