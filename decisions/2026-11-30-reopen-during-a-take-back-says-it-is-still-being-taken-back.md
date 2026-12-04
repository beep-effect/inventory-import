---
type: Decision
title: "Reopen pressed while a take-back is still finishing says the import is still being taken back"
date: 2026-11-30
state: answered
governs:
  - packages/catalog/domain/test/ReopenStillTakenBack.test.ts
---

**Decision:** after Take back, the catalog's model removes the import's items one by one. That takes about 5 to 7
seconds for the 155-item sample, and longer for a bigger file. A Reopen pressed in that time is refused, and the person
read "Nothing was written. Try again in a moment.", which does not say what is still running. The choices were:
- keep those words;
- say that the import is still being taken back;
- make Reopen wait for the take-back, then reopen.

**Answer:** say it. Reopen is still refused while the take-back runs, but its sentence names the reason and the one
thing to do: "This import is still being taken back. Reopen it once that finishes." Reopen is still offered, and works
once the take-back is recorded. I chose; the agent recommended the same.

**Why:** the person learns why nothing happened and what to do next, and their data is unchanged. Rejected:
- keeping "Try again in a moment.", which is true but gives no reason;
- a Reopen that waits, which could hang the press for seconds on a large import.

**Where:** the Result step's Reopen, `ReopenImport`'s `StillBeingTakenBack` refusal, as answered in `reopen` in
`packages/catalog/domain/src/Import/Imports.handler.ts`.
