---
type: Goal
title: "ci-cache"
description: Turbo's results shared between runs and the workstation on beep-effect's cache Worker, as ci-speed's step 9 built them, seen working once Benjamin's tokens exist and the GitHub stack is deployed.
status: done
from: explorations/ideal-architecture
carriedFrom: goals/ci-speed
---

# `ci-cache`

Carried out of [ci-speed](../ci-speed/SPEC.md) on 2026-11-29 by
[Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-9-moves-to-a-goal-of-its-own.md): ci-speed's step 9 is built and
merged (#33, #34) and cannot be seen working until the three `--team inventory` tokens are in 1Password and the
GitHub stack is deployed. This goal holds only that: the code is in main, and what is left is his by-hand steps and
reading the runs after them. [PLAN.md](PLAN.md) has the steps.

## Objective

A pull request replays what main's push and the workstation wrote to the inventory team on beep-effect's cache
Worker, a fork gets nothing, and no other team is reachable with this repository's tokens.

## Non-goals

- Everything else of ci-speed: its objective, its other steps and its acceptance stay there.
- No deploy by an agent, of this repository's GitHub stack or of beep-effect's cache Worker, and no token in a chat,
  a log or a file in either repository.

## Constraints

ci-speed's constraints hold, the workstation's conditions above all
([ci-speed PLAN](../ci-speed/PLAN.md), "What the workstation's write token rests on").

## Acceptance

Moved from ci-speed's acceptance as written there, except the documents-only half of the second box, which Benjamin
[reworded on 2026-12-25](decisions/2026-12-25-a-documents-only-pull-request-replays-what-reads-no-changed-document.md):

- [x] This repository reads and writes its own team on the Worker and no other: a request with this team's token
      for team `beep` is refused (403), shown once with `curl`. [Read-token responses and inventory writes](history/2026-12-22-team-and-replay.md#team-boundary).
- [x] A pull request that touches only documents replays every cacheable task of the check that reads none of the
      changed documents, and one whose commit passed `bun run check` locally replays all of the check's cacheable tasks
      and the proofs: "N cached" in its log.
      [#826](history/2026-12-03-step-7-readings.md) replayed 24 of 28 cacheable laws.
      [#2349](history/2026-12-22-team-and-replay.md#what-pull-request-2349-replayed) replayed six results
      computed on the workstation. [December 25](history/2026-12-25-documents-and-the-checked-commit.md): #2393 replayed all 415 cacheable
      tasks of a local check and the proofs. Nine documents-only pull requests replayed 221 tasks. The 57 that ran again
      each read a changed file.
- [x] A push to main shows "0 cached" for the check job's tasks, and its results are what the next pull request
      replays.
- [x] `test:slow` replays on CI when the app's closure is unchanged.

## Decisions

- [A documents-only pull request replays every cacheable task that reads none of the changed documents](decisions/2026-12-25-a-documents-only-pull-request-replays-what-reads-no-changed-document.md)
- [ci-speed's shared cache (step 9) moves to a goal of its own](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-9-moves-to-a-goal-of-its-own.md)
- ci-speed's three "CI speed" entries in [DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), which
  settled who writes to the cache and where its settings live.

Opened from ci-speed's step 9, moved by his decision of 2026-11-29. [Opening record](../../explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-9-moves-to-a-goal-of-its-own.md).
