---
type: Decision
title: "How long the import's saga takes to write its items gets an item of its own"
date: 2026-11-30
state: answered
---

**Decision:** with no moves under way, the `CreateItems` saga still takes about 90 s to write the messy sample's 155
items on the local stack, about 0.6 s an item. Until it finishes, a take-back is refused with "still being written".
The question was whether to look at that separately, or leave it while the Result step says the items are being
written.

**Answer:** give it an item of its own: find where the time goes, and make the write faster. I chose; the agent
recommended the same.

**Why:** the person waits about a minute and a half after confirming before a take-back is possible, even with no moves.

**Where:** `packages/catalog/domain/src/Item/CreateItems.saga.ts` and its hosting in `apps/model`.
