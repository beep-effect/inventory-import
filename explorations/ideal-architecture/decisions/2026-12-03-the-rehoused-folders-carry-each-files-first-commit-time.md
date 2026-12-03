---
type: Decision
title: "the re-housed folders carry each file's first-commit time"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 2. [The re-housing](2026-12-03-the-fourteen-migrations-are-rehoused-byte-for-byte.md)
fixed each folder's shape (`<timestamp>_<old name>`), not its fourteen digits. Step 2 used the UTC time of the commit
that first added each file (`git log --diff-filter=A --follow`), so the folders sort in the old order and before any
migration drizzle-kit writes: `20261118191225_0001_init` to `20261201022556_0014_import_batch_rows`. He was asked by
dialog, with the recommended option first, and chose it.

- Question: which timestamp should the 14 folders carry?
- Answer: "First-commit time (Recommended)". Each folder's digits are the UTC time its file was first committed, as
  built. Nothing is rebuilt.
- Rationale: the digits say when each migration was written, from the history itself, and keep the old order.
  Rejected: "a synthetic sequence" (digits that mean nothing but the order).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 2.
- Reverse: rename the fourteen folders; Alchemy's ledger matches by hash, and `db migrate`'s fixed list changes with
  them.
