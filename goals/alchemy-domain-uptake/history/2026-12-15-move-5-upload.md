---
type: History
title: "catalog-36, catalog-37, catalog-38 and host-26: the upload, 2026-12-15"
description: An upload as a record of its own in the catalog's model, ended by a deadline an hour after it began, and staged into its import by one decision, with what was written, what was left out and what no check has yet said.
---

# catalog-36, catalog-37, catalog-38 and host-26: the upload

The upload's lane of move 5, built under Benjamin's three answers of 2026-12-15 (the actor of a command no person
pressed, staging as one decision, the deadline). Nothing was run on the workstation: hosted CI is the check, and until
it has run nothing below is known to type-check or pass.

## Built

- `Upload`, an aggregate keyed by the upload's id, which is its import's id. `BeginUpload { uploadId, rows, pieces }`
  records `UploadBegun { organizationId, by, rows, pieces }` once (`AlreadyBegun` after); `DiscardUpload` records
  `UploadDiscarded { by }` for its starter only (`NotUploading`, 404, for anyone else and for an upload not on its
  way); `ExpireUpload` records `UploadExpired { organizationId }` on an upload still on its way and nothing otherwise.
  `ExpireUpload` reads no actor, checks no permission and names no one, and no Api a person or the site reaches serves
  it. Five transitions.
- `StageImport` is a decision over `Import` and `Upload`: it records `UploadFinished { by }` and `ImportStaged`
  together or neither. It left `Import`'s own commands. An upload not on its way for the sender is refused
  `NotUploading`, which the site answers with the words of an upload that is not there. Seven transitions, and the
  relation `AnImportIsOfItsUploadsOrganization`.
- The policy `UploadDeadline` schedules `ExpireUpload` on the upload's instance when `UploadBegun` is recorded, after
  `abandonedAfter` (one hour, still the one number, in `Staging/Upload.rules.ts`). The projection `UploadPieces`
  deletes an expired upload's row and pieces through `DraftStore.dropExpiredUpload`, a marked batch in D1 that a
  replay finds done. The model's `eventually` rule `EveryUploadEnds`, and three `sometimes` rules.
- The begin's sweep of older uploads is gone, in the memory twin and in D1: a begin deletes nothing.
- The begin and the cancel stay HTTP and record the fact first, through the port `UploadCommands` (the site sends
  `BeginUpload` under `upload:<key>` and `DiscardUpload` under `discard:<id>` on `CatalogServerApi`). A begin sent
  again with its key names the upload its row already has. Where no model is reached (the port absent) both endpoints
  write as before.
- A cancelled or an expired upload leaves no Activity line.

## What differs from the item as written

- The deadline's command id is the fixed text `expire`, not `expire:<id>`. A schedule is kept per instance, so it is
  one deadline per upload either way; the search follows a policy's schedule only when its `after` is a number and its
  command id a fixed text (`node_modules/@alchemy.run/domain/src/Explore/internal/ModelSearch.ts:2268`), and with the
  id built from the upload's the rule `EveryUploadEnds` would be searched without the deadline.
- The projection's write is a member of `DraftStore`, not a port of its own.
- The memory twin's `dropExpiredUpload` deletes nothing: the in-memory import store and the in-memory model are two
  worlds, and no test in memory reads an expired upload's pieces. D1 is tested (`ExpiredUploads.slow.test.ts`).
- The deadline counts from when the policy runs, which is after the begin's commit, not from the begin's own time.
- `FinishUpload` is not built, by his answer.

## For whoever deploys it

- An upload in flight when this is deployed has no record: its finish is refused as an upload that is not there, and
  the person chooses the file again. Its row and pieces are no longer swept by a later begin.
- A begin whose fact is recorded and whose row then fails to store leaves a record with no pieces, which ends at its
  deadline; the retry takes a fresh id.
- An import staged before this has no upload record. The relation is written so that it speaks only of an import and
  an upload that both exist.

## Checks

Written, none run: eleven stories of the upload, its deadline at exactly the hour and not a millisecond before, and
the staging (`test/Upload.story.test.ts`); the proofs' tests (`test/Upload.prove.test.ts`,
`test/Staging.prove.test.ts`, which bound the path count at 4,096 and state no exact number, since none has been
printed); the endpoints' order (`test/UploadRecordedFirst.test.ts`); the Apis' refusals; D1's delete, once, of its own
organization only, with no Activity line. Every test that stages an import now begins its upload first.

The lock's seventeen new entries were written by hand from the rules' text, because `UPDATE_VERIFY_LOCK=1` could not
be run; the first hosted `verify` says whether each matches. The verify test's count of rules with a standing is 171
(was 158) by arithmetic.

Not known until CI runs: the path counts; whether the search reaches the three `sometimes` rules of the review that
now sit one act deeper (`ARowsDecisionCanBeUndone`, `AGroupCanBeUndone`, `AnImportsItemsCanBeWritten`), for which
`test/takeBackWitness.ts` holds a directed story each and passes over the search's "never reached" for five rules
where it passed over two; whether the search follows the policy; what each of the twenty-nine mutants is held by (all
are kept as held by a story). The `docs-reviewed` ledgers were not rehashed. Nothing was seen on screen: no screen
changed.
