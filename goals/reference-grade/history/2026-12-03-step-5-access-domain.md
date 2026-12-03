---
type: History
title: "Step 5, access-domain's unchecked ledger emptied"
description: What emptied access-domain's unchecked ledger in step 5 of reference-grade (#706), moved out of the plan.
from: goals/reference-grade
---

# Step 5: access/domain, 2026-12-03

Merged in #706. `access/domain`, 1 place: the seed account's decode in `internal/memory.ts`, a proof that sat in a bare options
object of `S.encodeTo`, which the law does not read as a decode. Its two getters are now handed over as
`SchemaTransformation.makeTransformation`, the same schema, and the account still goes on to `MemoryAccount`'s own
checks, its email key's match among them. No refusal moves.

Checked: `@inventory/access-domain`'s type-check and its 77 tests, `unchecked:check` and `opaque-structs:check`.
