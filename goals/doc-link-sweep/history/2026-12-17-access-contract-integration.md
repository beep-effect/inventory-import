---
type: History
title: Access contract verification and merge
description: How the two readers verified the add-person response and how the accepted blocks matched the merge.
---

# Access contract verification and merge

The reread on `372c235993` cleared the last [reader settings finding](2026-12-17-access-contract.md#second-verification).
CodeRabbit then pointed out that the add-person endpoint returns a `Result`
even when the HTTP status is 200. The first correction linked directly to
`Person.Encoded`, which the documentation check found ambiguous.

On `6aa66b5729`, the readers disagreed about linking the encoded values
to their schemas. The final wording names the schemas as decoders and
explains what the form receives on each branch. Both readers accepted
the schema and encoded type on `f2f24e094c`.

All four required checks passed. The full review made six reader calls
and verified paired verdicts for all 173 items. No findings, escalations
or missing companion directions remained. The local archive of receipts,
report and run log has SHA-256
`ae64b04e54545d3c42888aca85e00130b111c0d5744d6774a84d7f9df869723b`.

[PR #2128](https://github.com/beep-effect/inventory-import/pull/2128)
merged as [`65aae81d05`](https://github.com/beep-effect/inventory-import/commit/65aae81d05806e165c4126c548cb4aa6152e7109).
All 63 source and target file hashes and all 173 block hashes matched
the merged tree.

## Inventory after the merge

The workspace inventory counted 56,383 items across 7,125 modules and
119 owners. The four unresolved export aliases belong to the Bombadil
import screens experiment. All 173 contract and 800 domain item identifiers
and ranges matched their respective reviews.

The contract edits changed 19 files referenced by 35 earlier domain batches
covering 229 items. The domain sources themselves stayed unchanged. Refresh
those batches against their targets during final reconciliation.
