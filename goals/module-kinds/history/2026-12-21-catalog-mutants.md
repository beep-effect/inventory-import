---
type: History
title: All 338 catalog mutants on December 21
description: The complete catalog run caught every mutation, including all 229 keys from the model move.
---

# All 338 catalog mutants on December 21

I ran `bun run beep mutants packages/catalog/domain --all --jobs 1` starting at
`301baff581`. During the run I committed the registry evidence as `301771771f`.
Only the goal's PLAN and SPEC changed. Both commits have the same Git tree for
`packages/catalog/domain`, `1decdf6cc7dcfac161f4c4297a01d1f805acbd3d`.

The command exited zero after 11,403 seconds. Each key in the catalog's
`mutants/mutants.json` had exactly one result. I matched the keys against
`packages/catalog/model/mutants/mutants.json` at `d9d42b6737` (#65) to count the
original cases separately. No case timed out or escaped detection.

| Cases | Rule | Proof | Story | Total |
| --- | ---: | ---: | ---: | ---: |
| Keys from #65 | 139 | 44 | 46 | 229 |
| Later keys | 58 | 14 | 37 | 109 |
| All keys | 197 | 58 | 83 | 338 |

The runner reported 325 matches and 13 improvements. A rule caught each of the
following changes where the trial had only a story.

- From #65 — `stage-viewer`, `stage-staged`, `stage-f-organizationId`, `stage-f-rows`, `stage-f-columns`, `stage-f-by`.
- Later — `begin-already`, `discard-by`, `stage-notuploading`, `stage-upload-by`, `stage-f-finished-by`, `stage-only-finished`, `stage-only-staged`.

This run covers every catalog mutant. The repository's `check:full` includes a
sample alongside its other checks and requires its own result.

## Comparison with main after the November replay merged

At `b7271d1a0a`, I compared the catalog manifest with the one at `301baff581`.
The manifest and all the files it names matched byte for byte. The 338 cases
target 33 source files and use eight proof files and seven story files. The
manifest still includes all 229 keys from #65.

I ran `bun run beep mutants packages/catalog/domain --sample --jobs 1` at
`b7271d1a0a`. All four baselines passed. Rules caught four cases, proofs caught
four and a story caught one. No case timed out. The sample took 154 seconds
and left the checkout clean. A rule caught `stage-f-rows` again. The counts
for all 338 cases above come from the earlier full run.

## December 21 scheduled run on main

The [scheduled proofs](https://github.com/beep-effect/inventory-import/actions/runs/50864085697)
at `a04ec2c364` ran all 338 Catalog cases. I compared the first attempt of each job with the
manifest at that commit. The four shards reported
[85](https://github.com/beep-effect/inventory-import/actions/runs/50864085697/job/156993379772),
[84](https://github.com/beep-effect/inventory-import/actions/runs/50864085697/job/156993379760),
[84](https://github.com/beep-effect/inventory-import/actions/runs/50864085697/job/156993380116) and
[84](https://github.com/beep-effect/inventory-import/actions/runs/50864085697/job/156993379482)
results. The [separate job](https://github.com/beep-effect/inventory-import/actions/runs/50864085697/job/156993379725)
caught `row-open`.

Every manifest key appeared exactly once. Rules caught 197, proofs caught 58 and stories caught 83.
All 229 keys from #65 were present, with 139 caught by rules, 44 by proofs and 46 by stories.
The jobs reported 325 matches and 13 improvements. The repository-wide full check remains a
separate requirement.

## Checks after the replay

At `a04ec2c364`, `bun run check` passed 920 of 920 tasks and `bun run docs:check`
accepted 3,835 documents. The [seven November snapshots](../PLAN.md#replaying-the-november-checks)
have their own results. The two subsequent merges changed Google Workspace comments,
agent routing, its tests and documentation. Neither changed the Catalog tree. I matched
the 338 distinct scheduled results against the manifest again at `9392768b38`.
[Main CI](https://github.com/beep-effect/inventory-import/actions/runs/50915680766)
passed the mutant sample, domain verification and the documentation and root laws.

The local `check:full` retry at `a04ec2c364` also ran the Catalog sample.
Rules caught four mutations, proofs four and a story one. All nine finished
without a timeout. A rule caught `stage-f-rows`, where the trial expected a story.

## Full check on December 21

The workstation ran both commands on main at `a04ec2c364`. The standard check passed
920 of 920 tasks. The full retry exited zero with 949 of 949 successful, including
915 cache hits (Turbo summary `3Nnytvt4qazHZIXxn73pTEm8t8N`).

I compared that revision with `5c20c12e84`. The [Workspace comments](https://github.com/beep-effect/inventory-import/pull/2229)
and [model routing](https://github.com/beep-effect/inventory-import/pull/2232) passed their main checks.
[PR #2230](https://github.com/beep-effect/inventory-import/pull/2230) passed its checks and added
a cleanup before Turbo starts. Its regression test checks that a deleted example is gone
when the child starts. The task list and partitions stayed the same. I therefore count
the earlier pass for that workload, with the cleanup covered separately by the CLI test.
The workstation run predates the cleanup. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/50925955065)
has its own result for the combined tree.
