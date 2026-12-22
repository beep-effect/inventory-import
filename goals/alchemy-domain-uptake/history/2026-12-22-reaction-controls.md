---
type: History
title: Reaction coverage and the two writes of a staging
description: Negative controls for missing policies, calls and writes, and a stale list after reconnection.
---

# Reaction coverage and the two writes of a staging

On December 22 I applied the two staging changes in the
[mutation file](../../../packages/catalog/domain/mutants/mutants.json) separately to
[StageImport](../../../packages/catalog/domain/src/Import/commands/StageImport.command.ts)
on dankserver at `54686c0454`. I restored the source after each change.
`stage-only-finished` omitted ImportStaged. `stage-only-staged` omitted UploadFinished.
Both broke the [story that stages the import and finishes the upload together](../../../packages/catalog/domain/test/Upload.story.test.ts).

For tests-30, [story coverage](../../../packages/catalog/domain/test/StoryCoverage.test.ts)
checks the names in the policies of the story models as well as their triggering events.
Previously the write policy's confirmation could stand in for the channel policy's.
Removing TellTheChannel from its story model failed the coverage test. Removing the new
name check broke the new regression test alone. Changing all the TeamChannel calls in the
story text to calls on a different service also failed coverage. This is a source check.
The stories exercise the handlers and check the actual calls.

The [list test](../../../packages/catalog/domain/test/ImportLists.api.test.ts) closed the
reader's scope after a confirmation, took the import back and read the lists twice on a new
connection. Returning the earlier snapshot on the first read broke that test alone.
The six suites for coverage, upload, the two retry suites, channel delivery and import lists
passed all 39 cases on the branch. This exercised an in-process client. It was not seen on screen.

I then required every triggering event to appear in a file that declares the policy.
The channel policy responds to confirmation and take-back. A walk in a different
file also sees take-back. Deleting the channel story's take-back must still leave
the channel policy uncovered. All 17 coverage tests passed. Accepting just one of
the two events, or looking for the event in every file, each broke only the new case.
