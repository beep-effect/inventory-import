---
type: History
title: Shared traversal for the CLI failure laws
description: Consolidate the source-file gate and syntax-tree traversal behind the failure laws while retaining their file scopes and finding order.
---

# Failure law readers

The [hosted clone report](https://github.com/beep-effect/inventory-import/actions/runs/47510879716/artifacts/15928788444)
contained nine clone groups with multiple instances in `failuresCode.ts`. This batch starts at `96a00c8d0`.
Each public reader duplicated the listed law's two calling forms and the test-file exclusion. Seven readers
also walked the same nodes in the same order. The rule for swallowed failures needs two passes over the nodes,
and the scope rule checks imports before reading the rest of the tree. Those rules retain their own traversals.

The failure-law suite exercises both findings and accepted forms, including browser and server boundaries,
span helper exceptions, metric file locations and test files. Commit `74b05811b` also checks that supplying
the file first produces the same two source lines as supplying the syntax tree first. Compare the clone groups
and complexity of each source revision with those same cases.
