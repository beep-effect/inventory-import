---
type: Plan
title: Dual everywhere, plan
description: The order of the widened dual law's sweep, a package a lane, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rule, the objective and the acceptance. Status is one of `todo`, `doing`, `done`. Progress
is `packages/tooling/tool/cli/ledgers/dual.json` shrinking; a package is done when the ledger names none of its files.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's three answers written down ([dual, widened](../../explorations/ideal-architecture/decisions/2026-11-29-dual-every-named-helper.md)) | Benjamin | done |
| 2 | The law widened with its ledger, its tests, SH-3 and `docs/laws.md`; `App.layer.ts` fixed | agent | done |
| 3 | Lanes, a package each, largest first: `packages/tooling/tool` (335 places, 97 files), `packages/foundation/ui-system/ui` (186, 30), `packages/catalog/web` (127, 46), `packages/catalog/domain` (86, 37), `packages/foundation/modeling` (75, 22), `apps/inventory` (35, 19), `packages/ontology` (52, 9), `packages/review` (28, 15), `packages/client` (16, 7), and the rest together (43, 32) | volume pool, then agent | todo |
| 4 | Close: the ledger empty and deleted, `dualPlainSpec.ledger` set to `O.none()`, `bun run check:full`, the closing note | agent | todo |

The counts are from 2026-11-29. A lane runs `bun run beep laws places <folder>`, rewrites each place in SH-3's form,
runs `bun run beep laws lower`, and commits the ledger with the code. `apps/inventory/scripts/*.mjs` (6 places) wait
for their port to commands (goals/commands-only) rather than being rewritten here.

## Lane progress

- Repository CLI is done. After the Laws commands landed, the remaining 65 source helpers and 92 test helpers were converted.
- Catalog domain is done. The ledger records zero places, the package type-check passed, and 293 focused tests passed.
- Access domain and host are done. The ledger records zero places, both package type-checks passed, and 23 focused tests passed.
- Review is done. The ledger records zero places, the package type-check passed, and the changed check passed all 151 review tests.
- Client is done. The ledger records zero places, the package type-check passed, and the changed check passed.
- Catalog contract is done. The ledger records zero places, the package type-check passed, and the changed check passed all 104 contract tests.
- Catalog host is done. The ledger records zero places, the package type-check passed, and the changed check passed.
- OpenRouter has zero places in the ledger, and its package type-check passed.

## Current blocker

None. Step 3 is open to any lane.
