---
type: History
title: What step 2 added to the plan
description: The states, holds and take-backs the delivery rules brought in, and what steps 4, 5 and 7 have to know of them.
---

# What step 2 added to the plan

[Step 2](../PLAN.md) wrote the service contracts, their twins and the delivery rules. The rules needed more than the
plan says. This page holds what the later steps have to know.

## The rules

- `DecideRow` and `MatchColumn` refuse a choice made on an older change, and a fresh read fills in the newest one. A
  colleague's match of another field, or their decision on another cell of the row, would then pass unseen. The rules
  compare who made the newest change with what this draft recorded, and hold the choice if a colleague made it.
- A held choice keeps its reason and what was shown. "Use mine" lets it pass over that and nothing newer. "Use theirs"
  gives it up. A choice that would change nothing is settled as accepted and never held.
- An Undo pressed while a send is uncertain can find the choice recorded. The record then keeps the owed take-back, and
  Confirm waits for it. The delivery of a choice has three more states for this: take-back owed, take-back sent and
  taken back.

## For step 4, cancellation

- The take-back is a command of its own with its own saved ID: `UndoRowStep`, a new match for a column, or a
  `DecideRow` that puts the earlier value back. Step 2 chooses it from a fresh read and holds it if a colleague changed
  the row or column since.
- The sender needs to know what lies under the member's step. The delivery service's `under` call reads it, which is the
  `MyStepUnder` query.

## For step 5, the worker

- The delivery tables also keep a choice's take-back, the reason it is held and what the person let it pass over.
- A held choice takes "Use mine" or "Use theirs", each with the hold the screen showed.
- A withdrawal can stay unanswered for good. If the import no longer exists on the server and the withdrawal is not yet
  known, no answer will ever settle the choice, so it stays Cancelling. A command that always refuses an uncertain
  choice could then never let go of that draft. Its rule must name this case: a definite answer that the import is
  missing means that nothing more can be recorded. A lost answer does not.

## For step 7, the screens

- A choice is shown as waiting, held, uncertain, refused, on its way back or shared. A held one shows both values with
  whose each is, and the two buttons to pick one.
- Where the shared draft was discarded or expired on the server, a choice can be Cancelling with a withdrawal that will
  never be answered. Do not make the person wait for it to settle.
