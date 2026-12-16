---
type: Decision
title: Preserve the upstream v1 hash inputs for occurrence IDs and quote keys
date: 2026-11-23
state: answered
chose: orchestrator
asked: delegated
options:
  - "Preserve v1"
  - "Introduce v2"
recommended: "Preserve v1"
answer: "Preserve v1"
reversal: Widen the unit element to OffsetUnit and decode the elements into a plain struct instead of through Anchored.
governs:
  - packages/foundation/modeling/text/src/Occurrence.ts#OccurrenceElements
  - packages/foundation/modeling/text/src/Occurrence.ts#OccurrenceSchema
  - packages/foundation/modeling/text/src/QuoteKey.ts#QuoteNormalization
---

On 2026-12-10, the orchestrator chose to preserve v1 under Benjamin’s delegation. The UTF-16 unit in `occurrence/v1` is `utf16-code-unit`. The normalization identifier in `quote-key/v1` is `nfkc-dehyphenate/v1`. Both strings contribute bytes to the hash, so changing their casing would change existing identifiers. No caller requires a v2 encoding.

The twelve elements after the `occurrence/v1` domain tag follow the order goal decision `p0-rq4-occurrence-id-confirmed-mention-id-derives-from-it` fixes.
The unit element is the literal `utf16-code-unit`: one range spelled in two units must not mint two ids (goal decision `p2-occurrence-id-minting-and-proof-gate`).
Decoding builds the `Anchored` row through its own schema, so a golden vector whose width disagrees with its quote fails as a schema issue; encoding reads the row's fields.
Rejected: an `OffsetUnit` element, which lets equal ranges hash apart by spelling.

[Upstream decision](https://github.com/beep-effect/beep-effect/blob/4ea81404b8e/packages/foundation/modeling/text/decisions/2026-11-23-occurrence-preimage-elements.md)
