---
type: Decision
title: "Of two confirms of one import pressed at once, only the press the model recorded is written in D1; a press after a known failure is written"
date: 2026-11-30
state: answered
governs:
  - apps/inventory/test/server/ConfirmRevision.slow.test.ts
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
superseded_by:
  - "decisions/2026-12-25-a-press-the-app-accepted-is-finished-for-the-person#a new press is written after the first press's write is known to have failed"
---

**Decision:** Two presses of Confirm on the same picture (two tabs, or a second click with a new press) both reach the
catalog's model. The model records the first and refuses the second (`NotOpen`). The confirm handler let that
refusal through to D1's write, so D1 wrote whichever press's batch landed first. That could be the press the model
refused, answered "imported", while the press the model recorded was told "already imported". Which press D1 writes.
Then, once that is refused: a press whose D1 write failed after the model recorded it leaves the model holding the
import confirmed and D1 holding it open, so a new press is refused too. What a new press does then.

**Answer:** Refuse the refused press. D1 writes only the press the model recorded; the other press is answered as
already imported, in the words it gets today, and nothing of it is written. A new press is written after all when the
first press's write is known to have failed: its "Import failed, nothing was written" line, which names that press, is
stored. Two tabs pressing at once are still refused. A standing confirm of the press's own still goes ahead, and an
import the model has no record of still finishes as before. I chose both; the agent recommended the same both times.

**Why:** the model's record and D1's batch name the same press and the same person, and a press the model refused is
never written while the press it took may still land, as the standing rule says ("a press from a screen that is behind
is never silently dropped or applied, it is held and shown"). A person whose confirm failed on our side can still
confirm again. Rejected: letting D1's write go ahead for the refused press, which left the model's record and D1 naming
different confirms; refusing every later press, which leaves an import nobody can confirm until it is taken back.

**Where:** this narrows "When the model's counts and D1's disagree at Confirm or Take back, D1 wins and the
disagreement is logged" (2026-11-30) for this one case: a `NotOpen` from another press's confirm is a refusal, not a
disagreement, unless that press's write is known to have failed. Built in `Imports.handler.ts` (`refusedConfirm`; a
failed confirm's line carries the press's id as its own), `ImportCommands.confirm` in
`apps/inventory/src/server/Models.service.ts`, and `ImportStore.confirmFailed`. Asserted by the slow case "two presses
of Confirm on the same picture, sent at once" in `apps/inventory/test/server/ConfirmRevision.slow.test.ts` and by "a
confirm that fails part-way…" in `apps/inventory/test/server/FailedWrites.slow.test.ts` (tests-22).
