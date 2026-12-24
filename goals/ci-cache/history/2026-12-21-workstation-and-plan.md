---
type: History
title: What the plan for pull request 2202 replayed after a local check
description: The plan replayed all thirteen matching cacheable tasks. Its selected tasks leave the workstation write and proof replay unverified.
---

# What the plan for pull request 2202 replayed after a local check

The workstation finished `bun run check` at 08:33:48 UTC on December 21 at `defba4a6d0`,
the head of [#2202](https://github.com/beep-effect/inventory-import/pull/2202). The only
change was a Markdown file. Turbo summary `3NmAmdefETzMajNERpijYb5QT2M` reports 920 successful
tasks. Of those, 842 came from the remote cache and 55 from local storage. Of the 23 tasks
that ran, 19 disabled caching. All four domain proofs came from the remote cache.

The [plan job](https://github.com/beep-effect/inventory-import/actions/runs/50761210641/job/156640811151)
started at 08:33:59 UTC and reported 49 cached of 68 successful tasks. I joined its
[Turbo summary](https://github.com/beep-effect/inventory-import/actions/runs/50761210641/artifacts/17421136574)
to the local summary by task ID, then compared the hashes and the source of each hit.
Both runs used strict environment mode.

| Plan tasks | Remote hits | Executed |
| --- | ---: | ---: |
| Cacheable with the same hash | 13 | 0 |
| Cacheable with a different hash | 36 | 6 |
| Caching disabled | 0 | 13 |

CI checked the merge `72024d6a4b` with main at `2e69096c9d`. The six cacheable misses
were conflict markers, decision pointers, formatting, keys, provenance and scripts.
Each had the same eight changed inputs compared with the workstation. Three were under
`goals/alchemy-domain-uptake` and five under `packages/foundation/modeling/kit-description`.
These match the files main had gained since the branch point.

The four cacheable tasks computed on the workstation were `deprecated:check`, `imports:check`,
`promises:check` and `schema-operations:check`. The plan omitted all four and the proofs.
The thirteen matches show reuse of existing results. They cannot identify a workstation
write. For that comparison, retain a local cacheable miss and a subsequent remote hit on
the same hash in a pull request that selects the task. Check the proof tasks separately.
