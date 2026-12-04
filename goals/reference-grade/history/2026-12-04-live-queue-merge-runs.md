---
type: History
title: "First green merge groups on main"
description: "Record merge-queue provenance and the main push runs that can count toward the green streak."
---

# First green merge groups on main

GitHub's pull request timelines show both entries added to queue `MQ_kwDOVzcdFM4ABfwR`, then removed with the reason
`merged` at the same commit the corresponding merge-group run checked.

| Pull request | Merge commit | Merge-group CI |
| --- | --- | --- |
| [#1028](https://github.com/beep-effect/inventory-import/pull/1028) | `0f2db04d2e3f7160ee58b55281c40be904a1261b` | [47277319991](https://github.com/beep-effect/inventory-import/actions/runs/47277319991) passed |
| [#1037](https://github.com/beep-effect/inventory-import/pull/1037) | `63467f26d5b78d612fc5a41a309ff8fc7c27078a` | [47277486899](https://github.com/beep-effect/inventory-import/actions/runs/47277486899) passed |

GitHub advanced `main` to the second commit in one push. The [push CI run](https://github.com/beep-effect/inventory-import/actions/runs/47279099966)
passed. This is one of the twenty consecutive green pushes required by the spec. The
[reference workflow](https://github.com/beep-effect/inventory-import/actions/runs/47280446883) then advanced `reference`
to the same commit, which the remote ref readback confirmed.

## Second main push in the streak

The next push advanced `main` to `a01d2375cfc603c48c71d26d17bfc9ba55af11fc` in one update. The
comparison with `63467f26d5b78d612fc5a41a309ff8fc7c27078a` shows three PR merge commits. The timeline for each
shows a queue removal with reason `merged` and a merge at the commit the group checked.

| Pull request | Merge commit | Merge-group CI |
| --- | --- | --- |
| [#1026](https://github.com/beep-effect/inventory-import/pull/1026) | `c2015369925dc197917cd5e18bf5f75b25a1fea4` | [47282835302](https://github.com/beep-effect/inventory-import/actions/runs/47282835302) passed |
| [#1027](https://github.com/beep-effect/inventory-import/pull/1027) | `d932fa7c1ea592c97fc40ce233bd93bc48150883` | [47282910135](https://github.com/beep-effect/inventory-import/actions/runs/47282910135) passed |
| [#1030](https://github.com/beep-effect/inventory-import/pull/1030) | `a01d2375cfc603c48c71d26d17bfc9ba55af11fc` | [47282911515](https://github.com/beep-effect/inventory-import/actions/runs/47282911515) passed |

The [push CI run](https://github.com/beep-effect/inventory-import/actions/runs/47286855232) passed. The streak
contains two consecutive green pushes. The [reference update](https://github.com/beep-effect/inventory-import/actions/runs/47288497763)
passed, and GitHub returned `a01d2375cfc603c48c71d26d17bfc9ba55af11fc` for `reference`.

## Third main push

The next push contains one PR merge, [#1038](https://github.com/beep-effect/inventory-import/pull/1038).
Its timeline records removal for reason `merged`. The merge commit
`882074e4e52ed40e124bd1319ca92e4b2e430010` matches the commit its
[merge-group CI](https://github.com/beep-effect/inventory-import/actions/runs/47288161627) passed.
The [push CI run](https://github.com/beep-effect/inventory-import/actions/runs/47289676365) passed.
The remote `reference` ref subsequently matched that commit.

## Cancelled pushes

The next two push runs, [47289742789](https://github.com/beep-effect/inventory-import/actions/runs/47289742789)
and [47289905814](https://github.com/beep-effect/inventory-import/actions/runs/47289905814), ended cancelled.
The CI workflow groups `main` pushes under one concurrency key. The group keeps one waiting run, so a newer
push can replace a waiting run while another is still running. The two cancellations break the sequence of
three green pushes. The next candidate is
[47289954868](https://github.com/beep-effect/inventory-import/actions/runs/47289954868), on
`d2e7466f60e00c962eb5b3dee5d2678fc200ad4c`. It passed, starting the new streak at one. The
[reference workflow](https://github.com/beep-effect/inventory-import/actions/runs/47293224514) passed and the
remote `reference` ref moved to that exact commit.

[Pull request #1043](https://github.com/beep-effect/inventory-import/pull/1043) gives each main push CI run its own
concurrency group. Pull request, release and merge-group runs keep their existing groups. Main push runs can finish
out of order. The ledger command therefore tries recent successful pushes and rejects any candidate that makes it
compare HEAD with itself, including when a newer green commit's merge base is HEAD. The reference workflow only
advances the ref, even when an older passing run finishes later.

The next push carries [#1039](https://github.com/beep-effect/inventory-import/pull/1039).
GitHub removed it from the queue for reason `merged` at 07:47:32 UTC on December 4.
The commit `71f25c81d6cec9002f1fbc4f01a6ee471b5e0d72` has B's landed commit as its first parent and
matches the [passing merge-group run](https://github.com/beep-effect/inventory-import/actions/runs/47290814251).
Its [push CI run](https://github.com/beep-effect/inventory-import/actions/runs/47292069595) was still waiting
for a hosted runner when verified.
