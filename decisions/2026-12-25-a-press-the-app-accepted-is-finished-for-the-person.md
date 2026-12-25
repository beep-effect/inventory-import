---
type: Decision
title: "An import the app accepted is finished for the person when one of its own writes fails"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Finish it for them"
  - "Let them confirm again"
  - "Undo it"
recommended: "Finish it for them"
answer: "Finish it for them"
decides: goals/alchemy-domain-uptake#3
supersedes:
  - "decisions/2026-11-30-of-two-confirms-at-once-only-the-model-s-press-is-written#a new press is written after the first press's write is known to have failed"
governs:
  - packages/catalog/domain/src/Import/Imports.handler.ts
  - packages/catalog/domain/test/Endpoints.test.ts
  - apps/inventory/test/server/ConfirmRefusedAfterModel.slow.test.ts
  - apps/inventory/test/server/FailedWrites.slow.test.ts
  - apps/inventory/test/server/ActivityModelLines.slow.test.ts
---

# An import the app accepted is finished for the person when one of its own writes fails

**Question.** You press Import, the app accepts it and starts writing the items, then one of the app's own writes
fails. What should the person get? Until now they read "Nothing was saved. Try again in a moment.", Activity said
"Import failed, nothing was written", and the review stayed open. The items were being written all the same: in the
sample all 155 appeared under Items while the import still asked to be confirmed.

**Answer.** Finish it for them. The page says the items are being written, then shows the result, with no second press.
Where the app never accepted the press, today's "Nothing was saved. Try again" stays, because there it is true. I
chose; the agent recommended the same.

**Rationale.** The person made their decision when they pressed Import, and finishing it makes no new one for them.
Confirming again asks them to repeat a press that was already taken. Undoing it would show items and then remove them,
and the undo can fail too. A confirm cut off by a reload is already finished this way, and so is a take-back.

**What it replaces.** Of the decision of 2026-11-30 only the part that let a new press be written once the first one's
write had failed. A press the app accepted no longer leaves a failure line, so there is nothing to press again. The
rest stands: of two presses at once only the one the model recorded is written. A press that already has a failure
line from before this decision may still be followed by a new one.

When the app cannot tell whether the press was accepted, it says neither: the person reads "Nothing could be loaded
just now. Try again in a moment." and no failure line is written.

**How to reverse.** A new decision. Imports finished this way stay as they are, and can be taken back like any other.
