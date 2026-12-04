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
to the same commit, which the remote ref readback confirmed. The two temporary fixtures still need independent green
checks before their queue refusal can be measured.
