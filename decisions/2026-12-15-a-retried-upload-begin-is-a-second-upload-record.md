---
type: Decision
title: "A retried beginning of an upload is a second upload record"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep it"
  - "Id from the key"
  - "Look up by key"
recommended: "Keep it"
answer: "Keep it"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** beginning an upload records the fact on the model first, then writes its row to D1 (host-26 of the
[inventory](../goals/alchemy-domain-uptake/INVENTORY.md)). If the model records a beginning and D1 then refuses its
row, a retry with the same browser key begins a second upload record under a new id. What happens to the first?

**Answer:** keep it as it is. The first record has no row and ends at its one-hour deadline, as
[an unfinished upload does](2026-12-15-an-unfinished-upload-ends-an-hour-after-it-began.md); the retry goes on under
its own record. The other options were to derive the upload's id from the browser key, so a retry lands on the same
record, or to look up a record by its key before beginning a new one.

This replaces host-26's "a retried begin never starts a second upload" and its check "a begin whose row write fails
and is retried records nothing twice". What still holds is that a begin sent again after its row was written answers
the same id and records one `UploadBegun`.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they see. They see one upload; the record left behind leaves no Activity
line and ends within the hour.
