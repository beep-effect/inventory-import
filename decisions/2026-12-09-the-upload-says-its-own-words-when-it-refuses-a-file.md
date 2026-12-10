---
type: Decision
title: "The upload says its own words when it refuses a file"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/ui-sdk-migration
options:
  - "Keep the new words"
  - "Reword them"
recommended: "Keep the new words"
answer: "Keep the new words"
---

# The upload says its own words when it refuses a file

**Question.** ui-sdk's file upload reports why it refused a file as a reason code, not a sentence, so the upload step
now writes the sentence itself (`rejectedSentence` in `packages/catalog/web/src/Upload/UploadStep.rules.ts`). A file
of the wrong type reads, as before, `"x" is not a spreadsheet. Choose a .csv or .xlsx file.` Too many files used to
show the old library's own words ("Too many files") and would now read `Choose one file at a time: "x" was not
taken.` Any other refusal would read `"x" could not be taken. Choose a .csv or .xlsx file.` No stored data is
touched.

**Answer.** I chose to keep the new words. The agent recommended the same.

**Rationale.** They are in the app's own voice and say what to do next, where the old text was the library's.

**Reversal.** A new decision with other words; only the sentence in `rejectedSentence` changes.
