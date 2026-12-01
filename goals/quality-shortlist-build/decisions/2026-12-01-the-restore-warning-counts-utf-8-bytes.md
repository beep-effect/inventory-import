---
type: Decision
title: "The dump's restore warning counts a row's UTF-8 bytes, as D1 does"
date: 2026-12-01
state: answered
---

**Decision:** `bun run infra db dump` warns of rows longer than D1 loads back ("N rows of <table> are longer than D1
loads back (100000 bytes a statement): a restore leaves them out."). It measured each row in characters while the
sentence, and D1's limit on one statement, are in bytes, so a row of accented or other non-ASCII text over the limit
in bytes and under it in characters was restored short without a word. Should it count UTF-8 bytes, or keep counting
characters and change the sentence?

**Answer:** Count UTF-8 bytes. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the
orchestrator chose Count UTF-8 bytes, the recommendation.

**Why:**
- D1 refuses a statement by its bytes, so only a byte count names every row a restore leaves out.
- The sentence already says "bytes a statement": it stays word for word.

Rejected: keep counting characters. A row of multibyte text that D1 refuses would go unnamed.

**Where:** `packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts` (`tooLongToRestore`, `longestStatement`),
with its tests in `packages/tooling/tool/cli/test/DatabaseDump.test.ts`.
