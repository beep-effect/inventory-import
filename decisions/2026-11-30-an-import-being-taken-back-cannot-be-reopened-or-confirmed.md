---
type: Decision
title: "An import whose take-back is still walking its items cannot be reopened or confirmed until the walk is done"
date: 2026-11-30
state: answered
---

**Decision:** A take-back undoes its items one at a time over a few seconds (catalog-22). Whether the import may be
reopened or confirmed again while that walk is still running.

**Answer:** Refused until the walk is done, with words such as "This import is still being taken back. Try again in a
moment." The same rule as while a confirm's items are being written. I chose; the agent recommended the same.

**Why:** every take-back then gets its numbers and its line. Rejected: allowing both, which leaves the interrupted
take-back without its numbers or Activity line, and an item replaced meanwhile not taken back.

**Where:** catalog-22 (`goals/alchemy-domain-uptake/INVENTORY.md`), the Import aggregate's `ReopenImport` and
`ConfirmImport`.
