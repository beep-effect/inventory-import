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
- `Opened` was added to the commands. An online review knows of a reopened import before any delivery does.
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

- The withdrawal has no command in `main` yet. Over HTTP it answers `NoAnswer` without a request, so an uncertain Undo
  stays uncertain. When step 4 lands, `cancel` in `draftDeliveryHttp.ts` sends it, and `MatchColumn` carries its step.
- `MatchColumn` answers no change number. The adapter reads it from the review after the match, and takes 0 where the
  columns were the same.
- Step 3's upload attempts are not in `main` either. The adapter follows the contract of step 2.
- No page passes `sharesAs`. Step 6 decides when to, and until then no draft leaves a device.

## Two notes for the words

- "Use mine" on a held take-back writes what the cell read before the choice was typed. That is not always the value
  the file had.
- Only a row's latest undo is known. A dropped choice with a record may name one the import no longer holds, so never
  say that its value is still there without reading the import.
