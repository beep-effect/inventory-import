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
  gives it up.
- Only an answer of the import settles a choice. A read can be older than the import, so a choice that the read shows
  as done already is sent too, without a hold. The import checks it and answers change 0 when it recorded nothing. After
  a new match it would record the row's same decision anew, now as this draft's own. A colleague's unseen decision is
  therefore shown first there, also when both values are equal. Otherwise the next choice on the row would overwrite it.
- A value equal to what the cell reads is still sent, because a later match could otherwise lose it. A colleague's own
  unseen decision on the row, or a newer group that names it, holds it first.
- A hold names a person for a column only if a match of theirs gave that field the column it reads. `by` is kept for
  each field and can be null. For a cell that reads a typed value nobody is named: the review names the last author of
  the row's whole decision, who may have found that value there.
- An Undo pressed while a send is uncertain can find the choice recorded. The record then keeps the owed take-back, and
  Confirm waits for it. The delivery of a choice has three more states for this: take-back owed, take-back sent and
  taken back.
- An import confirmed and opened again takes no choice made before that confirm (`explorations/alchemy-domain/DECISIONS.md`,
  row 13). Each choice keeps the opening it was made under, and the draft keeps the newest one it knows. A newer one
  turns every waiting choice and owed take-back of an older opening into Dropped, a tenth state. It keeps the recorded
  command when only the take-back came too late.

## For step 4, cancellation

- The take-back is a command of its own with its own saved ID: `UndoRowStep`, a new match for a column, or a
  `DecideRow` that puts the earlier value back. Step 2 chooses it from a fresh read and holds it if a colleague changed
  the row or column since.
- An owed take-back keeps why the import refused it last. After a refusal that can pass (a new match, a group, an undo)
  a fresh `UndoRowStep` is built. After one that lasts, the earlier value is shown first (`ValueNotPutBack`) and written
  with `DecideRow` only once the person chose it.
- An import that was opened again refuses the old choice, so the trap in the plan holds: `ConfirmedSince` drops it.
- The sender needs to know what lies under the member's step. The delivery service's `under` call reads it, which is the
  `MyStepUnder` query.

## For step 5, the worker

- The delivery tables also keep a choice's take-back with its last refusal, the reason it is held and what the person let
  it pass over. The draft keeps its `opening`, which has to be there when it is read. An accepted choice always keeps its
  command, also with change 0.
- An Undo pressed on a choice that was accepted a moment before must say that it is already shared.
- A stored offline draft whose review lacks a required field under the new column rule should open on Match.
- When a read shows a newer opening and no choice waits, save it with `dropped`. Otherwise the next choice made on the
  reopened import is dropped once more. A sent or refused choice does not hinder this: it keeps its own opening and is
  settled by its own answer. A choice or take-back that still waits is left to the delivery, which can tell from the
  read whether the import took it back before the confirm.
- Keep the intent of an undone choice until its take-back is settled. Without it the take-back cannot be built, and
  every run ends Unsettled with nothing for the person to press.
- A held choice takes "Use mine" or "Use theirs", each with the hold the screen showed.
- A withdrawal can stay unanswered for good. If the import no longer exists on the server and the withdrawal is not yet
  known, no answer will ever settle the choice, so it stays Cancelling. A command that always refuses an uncertain
  choice could then never let go of that draft. Its rule must name this case: a definite answer that the import is
  missing means that nothing more can be recorded. A lost answer does not.

## For step 7, the screens

- Not built: on a held take-back "Use mine" writes what the cell read before the choice was typed, also where an undo
  would still bring back a colleague's value under it. The hold shows that truthfully. Offering the value the undo would restore is better.
- Dropped choices are named before Confirm, with no "Use mine". One without a record is left out of what the device
  shows, or the next choice is held against a value the import never had.
- The review tells only the latest undo of a row. A dropped choice with a record can therefore be one the import no
  longer holds. Never say that its value is still there without reading the import.
- A choice is shown as waiting, held, uncertain, refused, dropped, on its way back or shared. A held one shows both values with
  whose each is, and the two buttons to pick one.
- Where the shared draft was discarded or expired on the server, a choice can be Cancelling with a withdrawal that will
  never be answered. Do not make the person wait for it to settle.
