---
type: History
title: "Two temporary pull requests exercise the merge queue"
description: "Record the approved fixture pair, the local results and the hosted proof as it proceeds."
---

# Two temporary pull requests exercise the merge queue

Benjamin chose **Run the hosted proof (Recommended)** after seeing that each fixture passed on its own and both
failed together. Each pull request adds one temporary catalog-domain test. The test fails when the other fixture
file appears in the same tree. Git can combine these changes without a textual conflict, so the queue must run the
checks on the combined tree to catch the incompatibility.

The local Vitest run of the original catalog-contract fixtures passed one test for each isolated fixture. The combined
run executed both tests and both assertions failed as intended. Hosted CI passed each test but rejected the direct
filesystem import in the type checker. Each fixture now uses the domain package's Effect filesystem layer. Both branches
start from `f9e53c7b7457c9b03d09f13bea157d71a4de0b76`.

| Fixture | Pull request | Published head |
| --- | --- | --- |
| A | [#1034](https://github.com/beep-effect/inventory-import/pull/1034) | `5cce2f8ab0ccbf2661378e01d0f120fda04c80b8` |
| B | [#1036](https://github.com/beep-effect/inventory-import/pull/1036) | `6afe41afbe1162a0a7ee4b6d682b79b3c61fcbec` |

The local publication hook was skipped at Benjamin's instruction to conserve workstation compute. GitHub's checks
run on both pull requests. Once those checks pass individually, the pair can enter the queue. A fixture that lands
is removed through a normal cleanup pull request after the refusal is recorded.
