---
type: History
title: What step 4 settled about a withdrawal
description: What the withdrawal of a choice does and does not do, what was seen on Durable Objects, and what step 5 has to know.
---

# What step 4 settled about a withdrawal

[Step 4](../PLAN.md) added `WithdrawAct` to the import. This page holds what the later steps have to know.

## What it does

- `WithdrawAct` takes the import and the step of a `DecideRow` or a `MatchColumn`. It records `ActWithdrawn` with the
  step and the sender. From then on, the import refuses that step from that sender with `WithdrawnSince`, before any
  other check of a choice.
- It takes no change number, so an open review stays current and Confirm is not held.
- It says nothing of whether the choice was recorded before it, and takes nothing back. Resend the choice under its own
  command ID: a receipt means it was recorded, `WithdrawnSince` means it was not and never will be.
- The step has to be a UUID, which every screen makes its steps from. A crafted step could otherwise spell another
  member's.
- An act on a group cannot be withdrawn, since this goal sends none.

## What step 5 has to know

- `MatchColumn` takes an optional `step`, and only a match sent with one can be withdrawn. The two rules that make a
  match, `ColumnPick.rules.ts` and `TakeBack.rules.ts` in `packages/catalog/domain/src/Delivery/`, set it since step 5.
- A new command ID on a choice that was recorded is answered `WithdrawnSince` too. Only the original command ID reads
  the receipt.
- A closed import answers the withdrawal with `NotOpen`, and one that is gone with `ImportNotFound`. Neither says what
  became of the choice. The resend does.
- A choice made before a confirm is answered `ConfirmedSince` once the import is open again, also when it was withdrawn.
  It cannot be recorded either way.
- A refused choice does not keep the draft on the device. Letting the draft go sends no withdrawal for it, because the
  marks its command carries only fall further behind the import's. A withdrawal is sent only when the person undoes the
  refused choice.

## How many an import keeps

The import keeps every step withdrawn since it was last opened, about 80 characters each, and none is dropped while its
choice could still arrive. A confirm ends them all, because a choice made before it is refused by its opening. No limit
is set: each is one uncertain Undo of one person. A program that sent thousands would make the import's state larger,
and nothing stops it.

## The race on Durable Objects

The app's stack test sends twelve choices and their withdrawals together to one import. A withdrawal that left at the
same moment as its choice always won, because `DecideRow` reads the row and the import before it decides and
`WithdrawAct` has the import alone. The test therefore lets two thirds of the withdrawals leave one or two reads later.
In the run that was read, eight choices were recorded and four were refused. For each, the import's history held the
choice before its withdrawal or not at all, the answer agreed with the history, and a late copy was refused. How the
order falls under heavier load was not measured.
