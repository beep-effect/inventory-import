---
type: Plan
title: Effect.fn everywhere, plan
description: The order of the wrapped-generator sweep over the tests, a package a lane, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rule, the objective and the acceptance. Progress is
`packages/tooling/tool/cli/ledgers/fn-gen.json` shrinking; a package is done when the ledger names none of its files.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's answer written down ([generators are Effect.fn](../../explorations/ideal-architecture/decisions/2026-11-29-generators-are-effect-fn.md)) | Benjamin | done |
| 2 | The law's second reader with its ledger, its tests, SH-2 and `docs/laws.md`; the 13 source places rewritten | agent | done |
| 3 | Lanes, a package each, largest first: `packages/tooling/tool/cli` (617 places, 71 files), `packages/ontology` (238, 7), `packages/catalog/web` (215, 31), `apps/inventory` (205, 47), `packages/catalog/domain` (181, 22), `packages/foundation/modeling` (171, 8), `packages/client` (50, 11), and the rest together (227, 49) | volume pool, then agent | todo |
| 4 | Close: the ledger empty and deleted, `fnGenSpec.ledger` set to `O.none()`, `bun run check:full`, the closing note | agent | todo |

The counts are from 2026-11-29. A lane runs `bun run beep laws places <folder>`, rewrites each place in SH-2's form,
runs `bun run beep laws lower`, and commits the ledger with the code. Each rewritten generator states its return type,
which `fn-return:check`'s first half then reads.

## Current blocker

None. Step 3 is open to any lane.
