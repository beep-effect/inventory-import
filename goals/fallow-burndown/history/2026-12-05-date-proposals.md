---
type: History
title: Ambiguous dates in catalog review
description: Trace the measured date proposal risk and exercise how each date column supplies evidence for its own readings.
---

# Ambiguous dates in catalog review

On the landed `976d51b54`, Fallow 3.53.0 measured `dateProposal` at 9 cyclomatic, 10 cognitive and 33.0 CRAP,
with 33.33% coverage in the full catalog-domain fast suite. The implementation was identical on this change's
base, `742e49ecc`. [Full catalog report and Istanbul coverage](https://github.com/beep-effect/inventory-import/actions/runs/47521076596/artifacts/15933048409)

Date review now checks for a two-digit year first, then asks the existing date reader for both possible readings.
Empty cells, ISO dates and invalid dates already fall outside that case. The new fixtures stage a table and call
`review`. They check that the received and discontinued columns can point in opposite directions. They also check
the evidence counts, both labelled choices for mixed or absent evidence, the two-digit century exception, and the
single-reading form correction. [Date review fixtures](../../../packages/catalog/domain/test/DateReadings.test.ts)

The hosted comparison uses the same catalog fast-suite command, Node and Bun pins, Vitest V8 5.1.2, and all
TypeScript under the package's `src` on each revision. The changed revision is `d6a96b873`, which adds four
test cases. [Base run on 742e49ecc](https://github.com/beep-effect/inventory-import/actions/runs/47522042626/job/145680326908)
and [changed run on d6a96b873](https://github.com/beep-effect/inventory-import/actions/runs/47523728446).

The complete fast suite passed 576 tests on `742e49ecc` and 580 on `d6a96b873`.
With full-package coverage, `dateProposal` moved from 9 cyclomatic, 10 cognitive and
33.0 measured CRAP at 33.3% coverage to 7 cyclomatic, 6 cognitive and 7.0 measured
CRAP at 100% coverage. The catalog had 29 measured functions at or above 30 CRAP
on the base and 28 after this change. These counts describe this branch independently
of the total-row warning fixtures.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47522042626/artifacts/15936095334) · [Changed report](https://github.com/beep-effect/inventory-import/actions/runs/47523728446/artifacts/15935882620)
