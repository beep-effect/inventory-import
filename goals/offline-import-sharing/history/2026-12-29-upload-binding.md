---
type: History
title: What step 3 built and what later steps have to know
description: How begin uses the key's binding, what it answers after an upload ended, and what the sender and the screens have to do with it.
---

# What step 3 built and what later steps have to know

[Step 3](../PLAN.md) keeps each upload key's binding in D1. `beginUpload` binds the key, begins the upload under the ID
the binding answers, stores the pending row and then asks the model once more how the upload stands.

## What begin answers

- `Uploading`: the upload is on its way and its row is stored.
- `Finished`, `Discarded` or `Expired`: the upload ended earlier. Nothing is stored. The answer still names the first ID.
- `UploadKeyReused` (409): the key was sent before with another start.
- `Bound` is never an answer of begin, because begin always begins the upload it answers.

## For the sender (step 5)

- After an import was removed, its key still answers `Finished`. Only a read of the import says that it is gone.
- `Finished` can arrive a moment before the import can be read. Finish it again by its ID, or read it later. Both are safe.
- A begin that fails can have bound the key, begun the upload or both. Send the same start again under the same key.
- After `Expired` or `Discarded` a new attempt needs a new key.

## For the screens (step 7)

- `UploadKeyReused` has no words of its own yet. `sayError` says the general sentence for a failure it does not know.
  The online upload draws a new key for each file and sends the same start again, so it does not reach this refusal.

## What stays open

- If the server stops between storing the row and asking again, and the upload ended in that moment, its row stays. The
  model refuses every finish of it, so it cannot become an import. The organization's departure deletes it.
- An upload still under way when the migration `20261229224741_upload_attempt` runs has no binding row. A begin sent again
  then gets a new ID, and the file must be sent again. Settle this before deployments resume: seed the bindings of the
  pending uploads, or compare the stored ID with the bound one.
- A begin now makes two calls to the model and one more write to D1 than before.
- The new refusal of `BeginUpload` (`UploadEnded`) has stories. It has no mutant yet, because step 4 owns that file.
