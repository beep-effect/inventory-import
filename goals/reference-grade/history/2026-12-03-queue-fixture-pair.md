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

Both current heads passed Fallow audit and Preview. On `main` at
`63467f26d5b78d612fc5a41a309ff8fc7c27078a`, Git can construct each independent merge and the combined merge
without conflicts. The independent trees each contain just their own test. The combined tree is
`8c3dc1984f6f7806b1909349c64e9b5b906f52c6`; its only changes from that base are the two fixture files.
The [CI run for fixture A](https://github.com/beep-effect/inventory-import/actions/runs/47281591905) and
the [CI run for fixture B](https://github.com/beep-effect/inventory-import/actions/runs/47281599100) passed
both required checks on their published heads. Git combining the trees does not exercise the tests or the live
queue.

The local publication hook was skipped at Benjamin's instruction to conserve workstation compute. GitHub's checks
passed on both pull requests. GitHub's timelines record `kriegcloud` adding B at 06:59:12 UTC and A at 07:00:37 UTC
on 2026-12-04. The queue readback showed them adjacent, B at position 10 and A at position 11. A fixture that
lands is removed through a normal cleanup pull request after the refusal is recorded.

The queue built B first. Its [merge-group CI run](https://github.com/beep-effect/inventory-import/actions/runs/47286911763)
checks `9b656f70c6d8633db417fd945c141239291ae09a`, whose second parent is B's independently green head. That
merge adds only B's test to its first parent.

A's [merge-group CI run](https://github.com/beep-effect/inventory-import/actions/runs/47287410283) checks
`e20728ef8496742bdb6cbeb119de899ef5047d58`. GitHub returned B's queue commit as its first parent and A's
independently green head as its second parent. Both fixture files are present in the tree. The catalog-domain
job failed on the two intended assertions. Each test found the other fixture file and failed with
`expected true to be false`. The [job log](https://github.com/beep-effect/inventory-import/actions/runs/47287410283/job/144887329959)
shows both failures.

GitHub retired that group branch while A remained in the queue. It rebuilt B at
`d2e7466f60e00c962eb5b3dee5d2678fc200ad4c`, which
[passed merge-group CI](https://github.com/beep-effect/inventory-import/actions/runs/47288169326).
It then built A at `b5a784fe80d47afb860db4d283a4c4bae42ef5f4` on that exact B commit.
Both fixtures are present in the rebuilt tree. The [combined run](https://github.com/beep-effect/inventory-import/actions/runs/47289678086)
again failed the two intended assertions in its
[catalog-domain job](https://github.com/beep-effect/inventory-import/actions/runs/47289678086/job/144894796223).

B subsequently merged at `d2e7466f60e00c962eb5b3dee5d2678fc200ad4c`. Its timeline records removal
from the queue for reason `merged`. The rebuilt run's
[required aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/47289678086/job/144898412417)
also failed. On 2026-12-04 at 07:38:10 UTC GitHub removed A from the queue with reason `failed_checks`.
The pull request had no queue entry and was then closed unmerged. [Cleanup pull request #1049](https://github.com/beep-effect/inventory-import/pull/1049)
deletes only B's test and goes through the normal hosted checks and merge queue.

The [cleanup CI run](https://github.com/beep-effect/inventory-import/actions/runs/47291361444) passed both required
checks at `f9e26b13852b85eb02cec440da3f517cf925050c`. GitHub recorded `kriegcloud` adding it to the queue on
December 4 at 07:57:55 UTC. The file stays on `main` until that cleanup merges.

The [first cleanup merge group](https://github.com/beep-effect/inventory-import/actions/runs/47294750452)
passed both required checks on `63787b0e2d12085fbced22f25bc593483e8e8377`. GitHub rebuilt the group
after the queue changed. The [replacement build](https://github.com/beep-effect/inventory-import/actions/runs/47296038384/job/144915717940)
on `e5da91b3b9c288b596eba6f1c98545f4b6e69c58` received a hosted runner shutdown signal during the app build,
which exited 137. GitHub removed it with reason `failed_checks` at 08:38:09 UTC. The pull request's required
checks were still green and there were no review threads. At 08:39:27 UTC it returned to the normal queue at the
same expected head.

The following group failed the internals law introduced by a pull request ahead of the cleanup. GitHub rebuilt it
after that entry left the queue. The [rebuilt cleanup group](https://github.com/beep-effect/inventory-import/actions/runs/47301356042)
passed both required checks on `662a4332693ad531927dac2daf94e9c39fb87870`. GitHub's timeline records removal
for reason `merged` at 09:05:54 UTC on December 4. Readback of `main` at
`8e1fb7b0b86be9c5895f3e51ca6ba229f085d87f` found neither fixture file.
