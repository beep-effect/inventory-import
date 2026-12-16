---
type: History
title: CLI and access coverage across the functional migration
description: Measured complexity and risk on the actual first parent and landed merge of PR 1204, including the uncovered goal-opening records.
---

# CLI and access coverage across the functional migration

The hosted jobs compared the first parent `3f0195bb0` with the landed merge `976d51b54`. Each revision
used Node 22.23.4, Bun 1.4.4 and Vitest V8 5.1.2 with coverage of the owning package's
`src/**/*.{ts,tsx}`. Fallow 3.53.0 read that revision's Istanbul map. The CLI's seven-second timing
assertion ran without instrumentation on each revision. All other fast tests ran under coverage.

| Measurement | First parent | Landed merge |
| --- | ---: | ---: |
| Access-contract tests passed | 90 | 90 |
| Access-contract functions with measured CRAP ≥30 | 0 | 0 |
| CLI tests passed, including the separate timing assertion | 3,218 | 3,220 |
| CLI functions with measured CRAP ≥30 | 44 | 33 |
| Of those CLI functions, findings in paths changed by the merge | 25 | 14 |

These are counts on each revision. A refactor can move, split or rename a function. The changed-path count
includes every measured function in those files. [First-parent CLI artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934066551)
and [landed CLI artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934885616).

## Individual functions

| Function | Cyclomatic, before → after | Cognitive, before → after | Coverage, before → after | Measured CRAP, before → after |
| --- | ---: | ---: | ---: | ---: |
| `ReaderSettings.negotiated` | 21 → 4 | 36 → 3 | 97.14% → 100% | 21.0 → 4.0 |
| `PacketGoals.task.ts docsMigratePacketGoals` | 76 → 19 | 152 → 29 | 80.30% → 87.50% | 120.1 → 19.7 |
| `PacketGoals.task.ts packetInverseCheck` | 23 → 5 | 37 → 7 | 52.50% → 61.54% | 79.7 → 6.4 |
| `ontologyTermsCode.ts read` | 56 → 13 | 149 → 24 | 98.82% → 100% | 56.0 → 13.0 |
| `identityCode.ts generalSeen` | 48 → 5 | 52 → 4 | 92.19% → 100% | 49.1 → 5.0 |
| `Identity.check.ts identityLaw` | 36 → 7 | 96 → 6 | 88.54% → 91.67% | 37.9 → 7.0 |
| `DocBlock.rules.ts descriptionOf` | 40 → 12 | 69 → 7 | 87.95% → 100% | 42.8 → 12.0 |

The packet migration and ontology reader still exceeded both limits at the landed revision. The description
reader still exceeded the cyclomatic limit. Later revisions of any of these functions need their own measurements.
[First-parent access artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934465427)
and [landed access artifact](https://github.com/beep-effect/inventory-import/actions/runs/47521210336/artifacts/15934260342).

## Recorded goal openings

In the landed CLI report, `recordedOpening` measured 7 cyclomatic, 3 cognitive and 56.0 CRAP at 0% coverage.
It handles historical rows where the opening fact names a request without linking its source.
The implementation and original packet migration fixtures were identical on `976d51b54` and `742e49ecc`.

Five cases added at `e84bdd27b` run the migration against temporary Git repositories. The valid case checks the
exact fact and relative decision link written to the goal specification. Four refusal cases check the diagnostic
and original bytes of the table and specification for a different packet, unknown goal, altered fact or missing
decision document. [Packet migration fixtures](../../../packages/tooling/tool/cli/test/PacketGoals.test.ts)

The initial hosted runner lacked ripgrep, which the published-search fixture invokes. The replacement
runner installed it before exercising the same packet suite on all three revisions.

## Applying the migration

The full CLI report above measured the migration entry point at 19 cyclomatic and 29 cognitive after #1204.
At `95f7757ac`, it delegates file replacement and receipt validation. One check now compares the original
bytes and resolved path at both write boundaries. The first pass checks every planned edit before writing any.
The second checks each target after preparing its replacement and immediately before renaming it.
The migration publishes the receipt after the document writes succeed.

Two additional temporary-repository cases change a real document at those boundaries. One changes a later
target during the first pass. The other changes the first target after the replacement is prepared.
Both check the diagnostic, the competing writer's bytes, the untouched sibling and the absence of a receipt.

The base passed its five tests. With the five opening cases, all ten tests passed on `e84bdd27b`.
Coverage of `recordedOpening` rose from 0% to 100%, and its measured CRAP fell from 56.0 to 7.0 at
the same 7 cyclomatic and 3 cognitive. The migration entry point measured 19 cyclomatic, 29 cognitive
and 19.7 CRAP at 87.5% coverage on both. All twelve tests passed on `95f7757ac`, including both
competing-writer cases. The entry point measured 7 cyclomatic, 6 cognitive and 7.0 CRAP at 95%
coverage. No measured function in this file reached 30 CRAP on either revision with the opening cases.
[Base](https://github.com/beep-effect/inventory-import/actions/runs/47528095025/artifacts/15936746937),
[opening cases](https://github.com/beep-effect/inventory-import/actions/runs/47528095025/artifacts/15937001002)
and [migration repair](https://github.com/beep-effect/inventory-import/actions/runs/47528095025/artifacts/15936174133).

The [XLSX writer coverage comparison](2026-12-05-xlsx-escaping.md) records the earlier change to worksheet escaping.
