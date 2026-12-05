---
type: History
title: Duplicate syntax readers and ledger reports
description: Traced clone groups in the CLI laws, their shared behavior and the revisions used to compare them.
---

# Duplicate syntax readers and ledger reports

Fallow traced the law code on `4a96c84a8`. The affected files were identical at the comparison base
`986afdcc7`. [Clone traces and full duplication report](https://github.com/beep-effect/inventory-import/actions/runs/47503263694/artifacts/15925437499)

| Traced group | Shared behavior |
| --- | --- |
| `dup:d45bcfae` | Six syntax readers accept an OXC Identifier or IdentifierName with a string name. Other readers have different node requirements and keep their own checks. |
| `dup:d3c2ceeb`, `dup:dcd33e32` | Eleven law readers enforce the source budget before parsing, preserve the first parse failure and report a missing program at offset zero. The literal-case law also reads the parser's comments. |
| `dup:7c28f8f6`, `dup:acf5eab7`, `dup:b3720c69` | Ledger-backed findings share the count of listed files and the fields that describe a change in standing. Laws with different descriptions for the file field retain those descriptions. |
| `dup:ae144b3e` | A ledger message, a change in a file's standing and an unread file print the same diagnostic lines across the laws. |

Each law still owns the wording and data for its rule-specific findings. The public tagged unions retain their
case names, fields and annotations. The ledger traversal group `dup:aeddcbab` remains for separate review.

The [paired hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47504523135) compares
`986afdcc7` and `28657ebd7` using the same Fallow configuration. On each source revision it requests the full
clone report, a complexity scan at 7/10 and the fourteen CLI test files for the affected syntax and ledger rules.

Both revisions passed all 200 tests. Fallow reported 254 clone groups, 612 instances and 6,009 duplicated lines on the base. The changed revision had 240 groups, 543 instances and 5,667 duplicated lines. All seven traced fingerprints above disappeared. The separate ledger traversal still had three instances. [Base report](https://github.com/beep-effect/inventory-import/actions/runs/47504523135/artifacts/15925709195) and [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47504523135/artifacts/15926482093).

The [dead-code report](https://github.com/beep-effect/inventory-import/actions/runs/47504147634/artifacts/15926710901) also paired the identity syntax reader's `Node`, `isNode` and `children` exports with those in the try-statement reader. The node bounds, type guard and child iteration, including exclusion of the parent backlink, were identical. Both identity laws now use the existing definitions, and the keyed field and list readers use the same node validation.

## Per-file ledger comparisons

On main `742e49ecc`, the component-name, event-prop and props-type laws still contained the 102-token
`dup:aeddcbab` group from the [workspace scan](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471).
The 54-token group `dup:9145d95c` also covered four other laws. Reading the file comparison in the atom-build and
atom-name laws brought the total to nine callers with the same behavior.

Revision `fbea27a94` shares the comparison across all nine. Every law still chooses its own files and reader.
An unread file retains every diagnostic. For a readable file, an unlisted file keeps its findings, a count that
holds produces none, a rise puts the standing before the individual findings, and a fall or clean file produces
the standing alone. The comparison preserves input file order with up to sixteen concurrent reads. The waits law
still puts stale exceptions before ledger problems and file findings.

All 144 tests across the nine CLI law suites passed on both revisions. Fallow scanned 2,019 files each time.
The two traced fingerprints disappeared, including all three instances of `dup:aeddcbab` and all seven of
`dup:9145d95c`. Across the workspace, groups fell from 213 to 209, instances from 479 to 464 and duplicated
lines from 6,030 to 5,951.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47525942707/artifacts/15935759848)
and [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47525942707/artifacts/15935988837).
