---
type: Plan
title: Effect.fn everywhere, plan
description: The order of the wrapped-generator sweep over the tests, a package a lane, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rule, the objective and the acceptance. Each lane retired its workspace generator ledger shards.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's answer written down ([generators are Effect.fn](../../explorations/ideal-architecture/decisions/2026-11-29-generators-are-effect-fn.md)) | Benjamin | done |
| 2 | The law's second reader with its ledger, its tests, SH-2 and `docs/laws.md`; the 13 source places rewritten | agent | done |
| 3 | Lanes, a package each, largest first: `packages/tooling/tool` (623 places, 74 files), `packages/catalog` (442, 66), `packages/ontology` (238, 7), `apps/inventory` (205, 47), `packages/foundation/modeling` (171, 8), `packages/drivers` (95, 13), `packages/client` (50, 11), and the rest together (103, 26) | volume pool, then agent | done |
| 4 | Close: verify zero places and no shards, set `fnGenSpec.ledger` to `O.none()`, record the closing note | agent | done |

The counts are from 2026-11-29. A lane runs `bun run beep laws places <folder>`, rewrites each place in SH-2's form,
runs `bun run beep laws lower`, and commits the ledger with the code. Each rewritten generator states its return type,
which `fn-return:check`'s first half then reads.

## Closing note

The nine sweep pull requests were #317, #322, #323, #326, #327, #328, #330, #331 and #332. The final
inventory app merge, `e449b3a` (#327), removed the last workspace shard. On main at `4eb8024d`,
`bun run beep laws places .` reported zero places and Git listed no `fn-gen.json` shards. The close-out
sets `fnGenSpec.ledger` to `O.none()` so the generator rule runs without a ledger.

## Current blocker

None.
