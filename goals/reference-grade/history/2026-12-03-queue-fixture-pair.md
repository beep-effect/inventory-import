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

Fallow then treated the peer's literal file URL as an unresolved import. The fixtures now read their shared test
directory and check for the other fixture's filename among its entries. The first fixture's Preview also reported a
Worker startup CPU limit. The revised heads each start a new Preview and CI run.

The first directory-based runs passed Fallow audit and Preview. They failed independently because the test runner
requires a callback returning the Effect and because the fixture header named the goal. The current heads declare the
callback's full Effect return type and describe the test's purpose in the header.

| Fixture | Pull request | Published head |
| --- | --- | --- |
| A | [#1034](https://github.com/beep-effect/inventory-import/pull/1034) | `64289017906e5c7a74a07f3f09b4cb51c98e1a54` |
| B | [#1036](https://github.com/beep-effect/inventory-import/pull/1036) | `c25507fe033fa0d4ab0ab1f74688c0c5b5e16d9a` |

The local publication hook was skipped at Benjamin's instruction to conserve workstation compute. GitHub's checks
run on both pull requests. Once those checks pass individually, the pair can enter the queue. A fixture that lands
is removed through a normal cleanup pull request after the refusal is recorded.
