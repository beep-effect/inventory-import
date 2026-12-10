---
type: History
title: "A held act's refusal survives a reload, 2026-12-10"
description: Why a held review act read back from the tab's kept queue lost its rejection's class, the evidence in Effect's sources, and the schema change that keeps it.
---

# A held act's refusal survives a reload, 2026-12-10

Found by reading the code, from `origin/main` at **0872f58961**. No test, type check, law, lint, fallow or turbo was
run here; the test below is for CI to run.

## What was wrong

A tab keeps its queue of review acts as JSON text (`StoredReviewQueue`, `withJsonText`). A held act keeps its refusal
as `QueuedActRefused`, whose `rejection` was `S.Unknown`. The rejections are `Domain.Rejection` classes, which are
`Schema.TaggedError` classes.

- Written: `S.Unknown` encodes the instance as it is, and `JSON.stringify` calls the error's `toJSON`
  (`effect/src/internal/core.ts`, `Error.toJSON`: its own fields, `_tag` among them, since `Schema.TaggedError`
  puts `_tag` in the struct the constructor assigns). The text holds `{"_tag":"UndoneSince","by":…,"change":…}`.
- Read back: `S.Unknown` decodes that to a plain object. Its `_tag` is kept.
- Tested: `UndoneSince.is` is `S.is(this)`, which checks the class's type side, a `Declaration` whose guard is
  `input instanceof self || Predicate.hasProperty(input, ClassTypeId)` (`effect/src/Schema.ts`,
  `getClassSchemaFactory`). `ClassTypeId` is a getter on the prototype, so JSON never carries it, and a plain object
  fails.

So after a reload, in `RetryQueuedReviewAct.rules.ts`: an undo of a row's step held by `UndoneSince` or
`MatchedSince` (`afterHeldRowUndo`) was sent again at once instead of waiting for the read; an undo of a group held by
`ReviewMovedOn` (`afterHeld`), an undo held by `GroupedAfter` (`afterGrouped`) and a decision held by `MatchedSince`
(`afterRematch`) were held for good. The words for a refusal (`ReviewActFailure.rules.ts`, `Rejection.is`) fell back
to the general ones.

## The change

`QueuedActRefused.rejection` is now a union of the four review commands' own `Rejection` unions (from their
`rejects`), then `S.Unknown`. A kept rejection a command declares decodes back into its class; anything else (a
refusal a newer model sends, a field kept in another shape) falls through to `S.Unknown` and loads as the data it was
kept as, so an old queue never stops the review. A queue kept before the change heals on its next read wherever the
text `toJSON` wrote is the class's encoded form, as it is for the four rejections the retry reads (their fields are a
string and numbers); the test reads one such text back.

The test is `packages/catalog/web/test/Draft/HeldRefusalReload.test.ts`.
