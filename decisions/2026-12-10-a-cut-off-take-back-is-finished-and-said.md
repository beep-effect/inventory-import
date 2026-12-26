---
type: Decision
title: "A cut-off take-back is finished for the person, and said"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Both: mend it without a press, and say it"
  - "Say it only"
  - "Mend only, silently"
recommended: "Both: mend it without a press, and say it"
answer: "Both: mend it without a press, and say it"
decides: goals/take-back-agreement#2
governs:
  - packages/catalog/domain/src/Import/Imports.handler.ts
  - packages/catalog/domain/test/Endpoints.test.ts
  - apps/inventory/test/server/WorkerFaults.slow.test.ts
superseded_by:
  - "decisions/2026-12-25-finished-late-means-over-a-minute-after-the-press#a take-back is said to be finished late only where its request was cut off, however soon it was finished"
  - "decisions/2026-12-26-a-late-take-back-is-said-in-the-words-of-a-late-import#the server finishes D1's take-back itself, and the words say it was interrupted"
---

# A cut-off take-back is finished for the person, and said

**Question.** A take-back whose request is cut off after the catalog's model has taken the import back, and before
D1's one atomic write, leaves the model holding the import taken back while D1 still holds it imported, with nothing
said ([history](../goals/take-back-agreement/history/2026-12-10-an-import-in-the-split.md)). On screen the Result step
then reads "Imported items_messy.csv" over counts that read "Taken back 155"; a reopen makes it worse (it is accepted,
leaves the 155 items stored, and the review counts them Already there, so the import cannot be confirmed again); only
a second press of Take back brings the two together. It touches every item of the import (155 in the sample). What
does the person get?

**Answer.** The orchestrator, to whom Benjamin delegated the decisions while he is away, chose the recommendation:
both. Where the server finds an import the model holds taken back while D1 still holds it in force, it finishes D1's
take-back itself, with the same one atomic write a second press runs: items someone changed since are kept and
named, and the take-back is recorded, with an Activity line that says it finished late. The Result step says that the
take-back was interrupted and has now finished, with what it removed and kept. Two conditions: a reopen never acts on
an import in that state before the take-back is finished (it finishes it first, or is refused with words), and an
item D1 keeps that the model no longer holds is logged and named on the Result step.

**Rationale.** The person already confirmed this write when they pressed Take back: finishing it carries out their
decision and makes no new one ("nothing is written until the person confirms"). Saying it only would leave them on a
screen where their one other action, reopen, makes things worse. Mending silently hides the event from the result,
which must tell the whole truth.

**How to reverse.** A new decision; the take-back's write itself is unchanged by it.
