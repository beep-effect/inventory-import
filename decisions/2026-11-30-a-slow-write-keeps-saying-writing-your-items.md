---
type: Decision
title: "When the items take more than 10 seconds to be written, the Result step keeps saying \"Writing your items\""
date: 2026-11-30
state: answered
---

**Decision:** After Confirm, the Result step asks the model for the import's numbers and waits up to 10 seconds for
its items to be written. What it shows when they are still not written by then.

**Answer:** it keeps saying "Writing your items" and asks again in the background, with no numbers until they are read
back from what is stored. I chose; the agent recommended the same.

**Why:** a slow write is not a failure, and the person sees nothing new, only a longer wait. Q7 already says no counts
until the items are written. Rejected: a line saying the write is slow with a page that refreshes itself, which adds a
sentence for a case the person cannot act on; and an error with Try again, which calls a write still running a
failure.

**Where:** catalog-19 (`goals/alchemy-domain-uptake/INVENTORY.md`), `ImportResultCounts`: its `ConsistencyTimeout`
reaches the Result step, which keeps the writing state and asks again. The screen half is the later web work that
moves the Result step onto the query.
