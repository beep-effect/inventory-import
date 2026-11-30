---
type: Decision
title: "A reopen pressed while a confirm's items are still being written is refused, and the person presses again"
date: 2026-11-30
state: answered
---

**Decision:** Under the model a confirm's items are written a few seconds after the press (catalog-18's saga). A
person may press Open again on that import during those seconds; today they cannot, because a confirm writes
everything in one batch. What happens to that press.

**Answer:** It is refused, nothing changes, and the person presses again, with a plain line such as "Still writing
this import's items. Try again in a moment." The same rule as a take-back pressed then (root `DECISIONS.md`, a
take-back pressed while items are being written). I chose; the agent recommended the same.

**Why:** one rule for both buttons, and a second confirm can never start while the first one's items are still being
written. Rejected: holding the press on the server until the items are written (bounded), which makes the press slow
and still ends in a refusal when the writing is slow.

**Where:** the Import aggregate: `ReopenImport` is refused while the confirm's items are not yet written (the same test
as `TakeBackImport`'s `ItemsStillBeingWritten`). The screen's words go in with the Result step (web work).
