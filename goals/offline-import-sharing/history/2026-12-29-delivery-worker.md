---
type: History
title: What step 5 settled in the worker
description: Where the worker's record and sender differ from the plan, and what steps 3, 4, 6 and 7 have to connect.
---

# What step 5 settled in the worker

[Step 5](../PLAN.md) built the delivery record and the sender in `packages/catalog/local`. The
[package's README](../../../packages/catalog/local/README.md) describes the commands, the replies and the requests.

## The record

- The attempts have no column of their own. The upload's key and its id are part of the state `Uploading`, so one save
  moves both.
- A choice keeps its content beside its delivery. A new edit deletes the cancelled presses, and an uncertain Undo still
  needs what it was pressed on.
- Each run of the sender writes a new `run` into the draft's row first. An answer that reaches an earlier run finds
  another value there and is dropped.
- A run starts with a save, so a full or failing disk sends nothing. The sender then tries again after a pause that
  doubles from one second to a minute.
- `Opened` was added to the commands. An online review knows of a reopened import before any delivery does. It counts
  for the choices made after it. One that waits keeps the opening it was made at, and the next delivery drops it by name.
- An upload that expired or was discarded starts again under a key made from its own id. A random key could be lost with
  the save that held it, and the file would then become two imports.
- An Undo of a choice the import recorded nothing for is answered `AlreadySo`, not `AlreadyShared`: the shared review
  has no step for it.
- The sender keeps the draft's file in memory from run to run, and lets it go once the draft is gone.
- "Use theirs" on a held take-back keeps the choice in the import and leaves the press undone. On a choice that was
  never recorded it takes the press out of the draft's history.
- Redo of a press whose Undo went to the server makes a new choice with a new id. The withdrawal binds the old one for
  good.

## Letting go

- It is refused as `NotShared` while the draft is private or uploading, and as `Uncertain` while the outcome of a choice
  is not known. A file the server refused for good may be let go.
- Choices that wait to be sent do not refuse it. Step 7 lists or settles them before it calls the command.
- A definite "there is no such import" settles a withdrawal as cancelled. A lost answer never does.

## What is not connected

- `MatchColumn` answers no change number. The adapter reads it from the review after the match, and takes 0 where the
  columns were the same.
- The upload answers as step 3 built it, by reading and by a test of its endpoint with the draft's rules. No run has
  sent a file from the worker to a real server.
- `Finished` can come before the import can be read. The sender keeps the import's ID, and a read that finds nothing
  settles nothing. A later run reads again.
- No page passes `sharesAs`. Step 6 decides when to, and until then no draft leaves a device.

## The withdrawal

- `cancel` in `draftDeliveryHttp.ts` sends step 4's `WithdrawAct`. It names the choice by the step its command carries,
  and a match and its take-back carry one too.
- After a withdrawal the choice is sent again under its first request id. Only that id reads the receipt, so only that
  answer says whether the choice was recorded first.
- A choice that another worker withdrew is kept as refused, with `WithdrawnSince` as the reason.
- A server that lacks pieces at the finish gave no answer about the file. The next run begins again under the same key
  and sends every piece. This ends, because one upload has one deadline and a repeated begin sets no new one.

## A known limit for step 7

After "Use theirs" on a column match, a required field can be without a column, and the draft then opens on Match. An
Undo of an edit works there, but its Redo is refused, for an edit can be redone only in the review. Matching the field
is a new press, and a new press deletes the undone ones, so the person has to type that edit again. A test of the draft
store holds the rule that refuses it, so it was left as it is. Step 7 can keep Undo off for an edit while the draft
waits on Match.

## Two notes for the words

- "Use mine" on a held take-back writes what the cell read before the choice was typed. That is not always the value
  the file had.
- Only a row's latest undo is known. A dropped choice with a record may name one the import no longer holds, so never
  say that its value is still there without reading the import.
