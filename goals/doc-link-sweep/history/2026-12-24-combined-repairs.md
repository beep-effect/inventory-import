---
type: History
title: Combined documentation link repairs after the access trial merge
description: The final two files and the paired readings for waves three through five.
---

# Combined documentation link repairs after the access trial merge

After [#2317](https://github.com/beep-effect/inventory-import/pull/2317) merged, commit `1565dba04a`
brought main at `704c19101d` into the combined branch. The inventory grew from 7,328 to 7,347 modules.
It still found only the 22 directions held for that merge.

| Batch | TypeScript files | Required directions | Paired reader calls |
| --- | ---: | ---: | ---: |
| [Wave three](2026-12-23-wave-three.md) | 218 | 1,088 | 110 |
| [Wave four](2026-12-23-wave-four.md) | 111 | 476 | 52 |
| [Wave five](2026-12-23-wave-five.md) | 59 | 314 | 36 |
| Deferred files | 2 | 22 | 4 |
| Total | 390 | 1,900 | 202 |

The final 20 directions in `packages/infra/src/StagePlan.rules.ts` connect stage settings and deployment
errors to their encoded forms. Two more in `apps/inventory/cli/src/commands/Auth/TrialSite.task.ts` connect
the Better Auth refusal to its code and message. The TypeScript changes are confined to comments.

Two independent Claude Fable 5.2 readers accepted all 22 blocks at `cc78964bc0` without a disagreement
or request for revision. The four calls used 1.11 combined reader minutes. The final batch receipt has
SHA-256 `f758a69a82cef8222cda0ba9e53bd2db5a1c6340d16964b856cd28a5f16440e4`.
The individual ballots and combined receipts remain outside the repository.

## Reconciliation

At `cc78964bc0`, `bun run beep docs link-inventory` reported zero missing directions in 7,347 modules
with 136 exclusions. Four pre-existing alias diagnostics in the Bombadil import screens experiment
were unchanged. Matching each receipt to the final file, export and block digest accounted for all
1,900 edited blocks. The inventory resolved all 2,226 links in those exports.

The paired readings cover the edits. Hosted CI still needs to check the combined branch. Record the
merge and its checks before closing step 3. The separate transition to an absolute gate remains open.
