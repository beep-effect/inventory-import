---
type: History
title: Public module acceptance and remaining limits
description: Evidence for each acceptance criterion and the boundary of the two consumer examples.
---

# Public module acceptance and remaining limits

The [implementation and fixture transcripts](2026-12-16-public-imports.md) record the tested revision and
commands for [the acceptance criteria](../SPEC.md#acceptance). [PR #2038](https://github.com/beep-effect/inventory-import/pull/2038)
contains the creator, policy, verifier and tests.

After the policy and write steps were split for review, I replayed all six commands in a fresh copy of
the fixture at `38d6626620dd37619e11130958279f4ab5e635a3`. The reports and final package trees matched
the original proof byte for byte. The CLI type check, 121 focused tests and the internals, boundaries and
pattern-keys checks passed. The local Fallow audit passed with zero complexity findings.
The repeat `bun run check:changed` passed all 296 tasks (receipt `mxq39g0z-6sys8w`).
The final commit `78d57797d800b907fd680421b86907e28755cf3f` added two similarity review records.
Both Fallow jobs passed in [Fleet run 49794515899](https://github.com/beep-effect/inventory-import/actions/runs/49794515899).

| Criterion | Evidence |
| --- | --- |
| Existing invocations and help | Both CLI test projects passed at the reviewed revision (1,950 and 2,736 tests). The help and creation guide give the same preview, create and adopt commands. The package name `module` and first-folder `--module` remain available. |
| Both public paths | Creating the config-file module added one exact key. Adopting the access-domain file used its existing rules pattern. Repeated adoption kept the tree unchanged. |
| Verification and refusal | The consumer probe checked resolution, type usage and private sibling denial. Refusal cases cover unsafe paths, stale targets, collisions, aliases and kinds. Injected failure restored the tree, including unrelated edits. |
| Exposure consent | The tests list both additional paths, change one file and reject the stale digest. Nested denials and consumer requirements still apply. |
| Repository checks | The linked transcripts include the internals, boundaries, pattern-keys and changed-tree checks. |

The virtual consumer models a server app. It does not execute source code or prove the contents of a release.
[Manifest enforcement](../../manifest-enforcement/SPEC.md) owns workspace migration.
[Package lookup](../../package-lookup/SPEC.md) owns search and caller-specific evaluation.
