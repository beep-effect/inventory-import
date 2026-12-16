---
type: History
title: "catalog-06a and catalog-30: the row save endpoint goes, 2026-12-04"
description: The first half of catalog-06 and all of catalog-30, once web-19 step 3b deleted the screen's last row save.
---

# catalog-06a and catalog-30: the row save endpoint goes, 2026-12-04

Built on the branch of #1184 (web-19 step 3b), which deleted the last caller of `PUT /imports/:id/decisions` in the
screen. This first half of catalog-06 removes the endpoint and everything only it used. The store's `decide` (the
port, its memory twin and the D1 adapter's batch), the `Decided` union, `ComparedAt` and the store-level tests stay for
the second half, with tests-15 and tests-16.

## What left

- The contract: the `decide` endpoint, `SaveRequest` with its `over`, `DecideRejection` and the struct `DecidedSince`
  (`Import/values/DecidedSince.value.ts`). `madeOn` and `DecisionDelta` stay: the confirm carries them.
- The handler: `decide`, `saveChecked`, `Saved`, `SaveAsked`, the `Waited` part of `judged` (now four arguments), and
  `stagedRevision`. `madeOnRead` reads only the rows a request sets.
- `Import/Waited.rules.ts` whole (catalog-30), with `WaitedRows.test.ts`, `WaitedRows.property.test.ts` and
  `apps/inventory/test/server/WaitedRows.slow.test.ts`.
- The tests that were only about the save: the contract's decode of its answer, the OpenAPI description of
  `decidedSince`, `SaveRequest`'s properties and bounds, `DraftHolds.test.ts` (it compared `overBound` with
  `SaveRequest`; `overBound` went with it), the Endpoints case "a decision is saved under a new revision", the twin's
  refusal of a save after the confirm, the accept in `Suggestions.slow.test.ts`, and the three WriteLimits cases of a
  50,000-row save over HTTP.

## What the remaining tests do instead

A test that needed a colleague's decision stored before a confirm writes it through the store
(`apps/inventory/test/server/support/saved.ts`, `savedBy`), or carries it as the confirm's own unsent decisions
(`Imports.slow`, `ImportsTwin`). The Security tests of a row in both lists and of the bounded validation answer now
send the confirm, which checks the same `set` and `clear`.

## Where each WaitedRows case is held now

| Case | Held by |
| --- | --- |
| decided by somebody else since: not written, named with theirs, the other rows written (twin and slow) | `Review.story.test.ts`, "when someone else decided the row first, the act is refused with whose decision is there"; each row is its own act |
| what is stored is one of those named: written | the same story's first act, taken |
| a decision that says nothing and no decision are the same | `Review.story.test.ts`, "a save that leaves the row as it is records nothing, seen or not: the answer says no change" |
| cleared while somebody else decided it since: theirs stays | `Review.story.test.ts`, "an undo that puts back another person's decision stops there" |
| sent twice (the answer was lost) (twin and slow) | `ActReplies.api.test.ts`, "the same commandId sent twice returns the first reply, and nothing more is committed" |
| Use mine: named again with theirs among them, written over theirs | not carried: an act sent again naming theirs as seen is a `DecideRow` whose `saw` is the current state; no story names that resend yet |
| a row beside those named in `over` is not compared | no longer a case: every act names what it saw and is compared |
| a colleague's decision of the row lands between comparison and write | `Review.story.test.ts`, "when someone else decided the row first..." (the comparison and the record are one decision) |
| a colleague's decision of another row lands in between | no longer a case: another row is another act |
| a colleague's put-back of a row held a moment before | `Review.story.test.ts`, "an undo that puts back another person's decision stops there" |
| a confirm lands in between | `Review.story.test.ts`, "an act made before a confirm is not taken after the import is opened again" |
| overtaken on every try: busy after `draftTries` | no longer a case: the model orders the acts; the sentence for a busy import under the model is Benjamin's open question in catalog-06 |
| overtaken by the same person's other tab: the words | as above |
| the store answers `moved` for the revision it was compared at | stays with the store's `decide` until the second half |
| a viewer is refused; another organization finds no import (twin and slow) | `Review.story.test.ts`, "a viewer changes nothing: ... row act, undo, group or group undo" and "an id no import has, and another organization's import in any state, are answered alike: not found" |
| the store answers `moved` when a save of what is stored came after the comparison | stays with the store's `decide` until the second half |
| (property) a row not named was last pressed by its sender, and stored as a decision she named | `Deciding.prove.test.ts`, "keeps every rule of the import, of the row and its own, for every state and every input" |

One case is not carried ("Use mine"). It is named in the pull request for a story before the second half.
