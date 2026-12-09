---
type: History
title: "check-selection step 4: the run-everything list narrows on three paths of four"
description: The rule files of the classifier as an explicit list held by an import test, the root decisions/ and .agents/ markdown as documents, bun.lock read by workspace, each replayed to 0 over the latest 100 merged pull requests; a workspace's package.json as that workspace's change read 1 and was reverted.
---

# Step 4: the run-everything list

The lane built the four narrowings of
[the decision on the run-everything list](../../../explorations/check-selection/decisions/2026-12-05-the-run-everything-list-narrows-on-all-four-paths.md),
as [research 04](../../../explorations/check-selection/research/04-the-run-everything-list-by-path.md) worked them
out, with the two answers of 2026-12-06:
[the root manifest still runs everything](../../../explorations/check-selection/decisions/2026-12-06-the-root-manifest-still-runs-everything.md)
and [the rule files are a list held by an import test](../../../explorations/check-selection/decisions/2026-12-06-the-rule-files-are-a-list-held-by-an-import-test.md).
Each narrowing is its own commit on `check-selection/step-4-run-everything`, so one can be dropped alone. Three
shipped; the fourth, the manifests, replayed to 1 red skipped and was reverted (below). The code is
in `packages/tooling/tool/cli/src/commands/Check/`: `CheckProfile.schema.ts` (the list, the documents table, the
profile), `LockReach.rules.ts` (the lockfile), `CheckChange.task.ts` and `CheckProfile.command.ts` (what is read).

## What the replay needed first

`bun run beep check replay` read every merge (1,400 and more), one GitHub request a commit, which is more than the
5,000 an hour the tools share, and it placed every commit with today's workspaces. It gained:

- `--last <n>`: the latest n merged pull requests only.
- each commit's workspaces read from git (`git ls-tree` and each manifest's blob, read once however many commits
  hold it), and from the fourth narrowing on, its base's too, as one graph; the lockfile at both, when it changed.
  Turbo's inputs are still today's.
- a commit's checks read a page of 100 at a time until the pages hold GitHub's `total_count`, in place of
  `gh api --paginate --slurp`, which the worker guest's gh (2.46) refuses: on main the replay stopped at its first
  commit there.

The rule is replayed from the code that holds it: each run below is the replay from that narrowing's commit, with the
paging change laid over it, on one window, `origin/main` at `057db66dd`.

## The window

The latest 100 merged pull requests, #1353 to #1450, 801 commits, 300 of them with checks (the others were pushes
superseded before CI answered). Read on 2026-12-09 between 11:27 and 12:23 UTC.

## The narrowings and their replays

"Would be skipped" is the commits of the 300 on which the profile would skip that job's work, of those on which the
job passed or failed. The first three runs, and the run of the branch's head after the revert, printed "no job the
profile would skip was red": 0 red skipped on every job. The fourth did not.

| Run | Commit | rest | web | slow | prove | verify | fold | reason | two-reviewers | preview | fallow | Red skipped |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules as on main | `86a00ba2d` | 50 | 94 | 50 | 94 | 94 | 89 | 94 | 81 | 35 | 50 | 0 |
| 1. Rule files | `565af779e` | 50 | 91 | 50 | 97 | 97 | 86 | 97 | 78 | 33 | 50 | 0 |
| 2. Documents | `26e9c180d` | 51 | 103 | 51 | 109 | 109 | 95 | 109 | 85 | 37 | 51 | 0 |
| 3. `bun.lock` | `90afdb6c3` | 51 | 103 | 51 | 109 | 109 | 95 | 109 | 85 | 37 | 51 | 0 |
| 4. Manifests (reverted) | `03c9ce42a` | 51 | 128 | 51 | 134 | 130 | 116 | 122 | 95 | 52 | 51 | 1 |
| Head, after the revert | `8e4cf9a82` | 51 | 103 | 51 | 109 | 109 | 95 | 109 | 85 | 37 | 51 | 0 |

### 1. The rule files

- **Before:** the folder `packages/tooling/tool/cli/src/commands/Check/` ran every job, any file of it.
- **After:** `ruleFiles`, 20 files: the profile and the plan (`CheckProfile.schema.ts`, `CheckProfile.command.ts`,
  `CheckChange.task.ts`, `CiPartition.schema.ts`, `CiPartitions.data.ts`, `CiPlan.rules.ts`, `LockReach.rules.ts`,
  `Ci/CiPlan.command.ts`, `Ci/CiPlan.task.ts`), what they import that decides (`Ci/Census.schema.ts`,
  `Ci/Ci.schema.ts`, `Ci/Runner.service.ts`, `Laws/ModelInputs.check.ts`, `Turbo.schema.ts`, `Repo.service.ts`,
  `Repo.schema.ts`, `Text.schema.ts`, `Sync.rules.ts`, `internal/toolThreads.ts`) and `Check.command.ts`, which routes
  `check profile` and was under the folder. `test/RuleFiles.test.ts` fails when a rule file imports a module inside the
  CLI that is neither listed nor named as deciding nothing (eight are, each with its reason).
- **Replay:** 0. The list is wider in one way and narrower in another: the five files outside `Check/` that no rule
  named now run everything (`web`, `fold`, `two-reviewers` and `preview` skip 2 to 3 fewer), and the other files of
  `Check/` no longer do (`prove`, `verify` and `reason` skip 3 more).

### 2. Documents

- **Before:** markdown under `docs/`, `goals/`, `explorations/` or at the root was a document; the root's
  `decisions/` and `.agents/` were unknown paths and ran every job.
- **After:** both are document folders, for markdown alone. The CLI's test compares the committed effect module
  index under `.agents/skills/effect-first-development/references/module-index/` with what the code renders, so that
  folder was first named as an input of the CLI's `test` (the schema index already was): a task read makes it code
  of the CLI before the documents table is asked.
- **Replay:** 0. 12 more skips of `prove`, `verify` and `reason`, 12 of `web`, 1 of `rest`.

### 3. `bun.lock`

- **Before:** `bun.lock` was on the list as `Install` and ran every job.
- **After:** the lockfile is read on both sides (`lockReach`). A workspace is touched when its own entry changed, or
  when its dependencies, followed through peers and optional peers, a nested copy and a hoisted one alike, meet a
  package added, removed or changed; the walk stops at another workspace's entry, which the graph carries. Every job
  still runs when a section the root manifest writes changed (`catalog`, `overrides`, `patchedDependencies`,
  `trustedDependencies`, the lock's version), when the root workspace's tools are reached, when a side is absent or
  does not read, or when the lock names a workspace no manifest does. `check changed` still takes the lockfile as a
  change to every package, and `check affects`, which does not read it, as a match.
- **Replay:** 0, and no count moved: in this window every merge that changed the lock also changed the root
  manifest, a patch or a kept package, a workspace's manifest (still on the list) or an
  unknown root file. Read on three of them: #1417 reaches `@beep/app-map`, #1368 `@beep/better-auth`, #1339
  `@beep/app-map`, `@inventory/app` and `@inventory/ontology`.

### 4. Manifests: reverted

- **Before:** a `package.json` of any name in any folder ran every job.
- **After:** a workspace's manifest is a change to that workspace. The profile places paths and walks the graph on
  the union of the base's workspaces (each manifest at the merge base, from git) and the change's: one workspace
  of the same name and folder has both sides' dependencies and scripts, and a workspace on one side only, or moved,
  is kept as that side has it, so a branch that drops an edge, a script or a workspace is judged by `main`'s graph
  too, and a deleted workspace's files are its change, not an unknown path. The root `package.json` runs everything,
  whole. A `package.json` in no workspace (`scratchpad/package.json`) is an unknown path and runs everything.
- **Replay:** 1, so it is not shipped. `two-reviewers` would have skipped 95 runs, and one of them was red: #1341 at
  `16d0dc84`, "fix(app-map): import the session lease as a type on its own line". Its change from the base held
  `bun.lock`, `packages/tooling/tool/app-map/package.json` and app-map's own files, which reach `@beep/app-map` alone,
  not a subject of `two-reviewers`. The red was the journey's browser: `two-reviewers FAIL TimeoutError: waitFor:
  Timeout 30000ms exceeded.` (run 47538124580). The next commit of the pull request, `769ae892f`, changed two of
  app-map's own files and passed. So the red reads as a flake the change could not have caused, but the replay does
  not read 0, and the rule of the lane is that such a narrowing is not shipped.
- **The revert** puts `package.json` of any folder back on the list as `Rules`; the root's stays first, as `Install`.
  The rest of the commit stays, since it only widens what runs: the union of the base's graph and the change's (an
  edge, a script or a workspace the branch removed is still read as `main` had it, and a deleted workspace's files
  are its change, not an unknown path), the replay reading both, and a path in two workspaces' folder touching both.
  Shipping the manifests is Benjamin's question, with this red.

## Rule names

No rule of `CheckProfile.schema.ts` was added, renamed or removed: the ten `ProfileJob`s and the `jobs` table are as
they were, and `CiPartitions.data.ts` was not touched. One test of the plan (`test/CiPlan.test.ts`) took
`Repo.service.ts`, now a rule file, as an ordinary change of the CLI, and takes `Ci/Census.task.ts` instead.

## Not done

- Turbo's inputs in the replay are today's, not each commit's.
- The heavy jobs run CLI code through `bun run beep` (`ci shared-cache`, `app journey`), and a change to the CLI's
  code reaches `rest` and `fallow` only. That gap was there before; leaving `Check/`'s other files off the list
  widens it to them.
- The lockfile's walk follows every peer and optional peer. Following only the peers a workspace also asks for, as
  research 04 suggests, would reach fewer; it is a narrowing of its own, not replayed.
- Nothing was read from a CI run of these rules: the acceptance box ("read from a run") waits for the pull request.
- The fourth narrowing waits on Benjamin: ship it reading the one red as the journey's flake, or keep every
  manifest on the list.
