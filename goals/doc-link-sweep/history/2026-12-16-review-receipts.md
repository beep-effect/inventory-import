---
type: History
title: Resume two independent documentation readings
description: How to run the first inventory pass and distinguish review coverage from approval to publish.
---

# Resume two independent documentation readings

The [companion law](../../doc-link-law/SPEC.md) closed in
[#1973](https://github.com/beep-effect/inventory-import/pull/1973). Step 1 adds the
[full review mode](../../../docs/agents.md) to the existing loop. The pilot remains step 2.

## Evidence and recovery

The [inventory](../../../packages/tooling/tool/cli/src/commands/Docs/DocInventory.task.ts)
reconciles all Git inputs before selecting an owner. A module can have zero blocks. The report
still lists it. Each physical block receives an identity from its file, declaration identifiers,
kind and occurrence. An export without a block remains visible with its existing exemption.

The [review](../../../packages/tooling/tool/cli/src/commands/Docs/DocSweep.task.ts)
starts with a pending report. Each session receives at most 24 items from one file. Its input
includes the source, resolved links, candidate declarations and hashes of relevant target files.
A response must account for the batch exactly once. The first reader's response is saved by
atomic rename before the independent session starts. Neither session sees the other's answers.

Resume compares the review instructions and evidence, including block, source and destination
hashes. The receipt retains the original revision of each reading. A fresh report names the
current commit, both verdicts, elapsed times and open items. A complete report establishes
review agreement only. Package checks, publication and final reconciliation remain separate.

## Verification

The [fixture tests](../../../packages/tooling/tool/cli/test/DocSweep.test.ts) use temporary Git
repositories and scripted readers. They exercise an interruption, a missing answer, agreement on
unchanged items, a target-only change, a newly added module, an unchanged rerun and escalation.
[The hosted CLI job](https://github.com/beep-effect/inventory-import/actions/runs/49728960231/job/153190842990)
and [the second CLI test group](https://github.com/beep-effect/inventory-import/actions/runs/49728960231/job/153190842966)
passed on `9e1015d80d` in [PR #1984](https://github.com/beep-effect/inventory-import/pull/1984).
These fixtures use no subscription sessions.
