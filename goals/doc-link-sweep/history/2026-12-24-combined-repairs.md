---
type: History
title: Combined documentation link repairs after the access trial merge
description: The final two files and the paired readings for waves three through five.
---

# Combined documentation link repairs after the access trial merge

After [#2317](https://github.com/beep-effect/inventory-import/pull/2317) merged, commit `1565dba04a`
brought main at `704c19101d` into the combined branch. The inventory grew from 7,328 to 7,347 modules.
That inventory found the 22 directions held for the merge. It still included eight edits to frozen
caller fixtures that the first CI plan rejected. The table counts retained repairs and all reader
calls, including the original readings of those fixtures.

| Batch | TypeScript files | Required directions | Paired reader calls |
| --- | ---: | ---: | ---: |
| [Wave three](2026-12-23-wave-three.md) | 218 | 1,088 | 110 |
| [Wave four](2026-12-23-wave-four.md) | 111 | 476 | 52 |
| [Wave five](2026-12-23-wave-five.md) | 57 | 306 | 36 |
| Deferred files | 2 | 22 | 4 |
| Total | 388 | 1,892 | 202 |

The final 20 directions in `packages/infra/src/StagePlan.rules.ts` connect stage settings and deployment
errors to their encoded forms. Two more in `apps/inventory/cli/src/commands/Auth/TrialSite.task.ts` connect
the Better Auth refusal to its code and message. The TypeScript changes are confined to comments.

Two independent Claude Fable 5.2 readers accepted all 22 blocks at `cc78964bc0` without a disagreement
or request for revision. The four calls used 1.11 combined reader minutes. The final batch receipt has
SHA-256 `f758a69a82cef8222cda0ba9e53bd2db5a1c6340d16964b856cd28a5f16440e4`.
The individual ballots and combined receipts remain outside the repository.

## Reconciliation after restoring the deployed callers

The first CI plan for [#2324](https://github.com/beep-effect/inventory-import/pull/2324) (job `159256033798`)
stopped before the substantive checks. Existing files in `apps/inventory/test/server/supported`
preserve the requests and responses of already deployed callers. CI rejects any change to those
copies, including a comment edit. Commit `d79892faca` restored both files to main.

At that commit, `bun run beep docs link-inventory` counted 7,347 modules and 136 exclusions. Eight
directions remain missing, six in `supported/mcp.ts` and two in `supported/page.ts`. The four existing
alias diagnostics in the Bombadil import screens experiment were unchanged. Matching the retained
edits by file, export and block digest confirmed two Keep decisions for each of the 1,892 blocks.
All 2,217 links in those exports resolved.

Step 3 remains open pending hosted checks, the merge record and reconciliation of the eight gaps.
Step 4 must exclude `apps/inventory/test/server/supported` from the absolute check. Requiring links
in those immutable copies would make the check impossible to pass. This branch leaves the inventory
exclusions, regression check and CI workflow unchanged.
