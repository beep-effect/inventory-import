---
type: Exploration
title: Codemods and deterministic fixes
description: Which codemods and deterministic lint fixes to write so a refused change is repaired by a command, the ledgers empty by sweep, and the checks cost less to run.
status: graduated
stage: graduated
next: nothing; the goal `safe-fixes` is being built
---

# Codemods and deterministic fixes

Benjamin asked which codemods and deterministic lint fixes would raise the rate of development, speed up CI and
make the quality checks cheaper ([capture](CAPTURE.md)). Graduated on 2026-12-05 to the goal
[safe-fixes](../../goals/safe-fixes/SPEC.md), when Benjamin said
[the brief matches](decisions/2026-12-05-the-codemods-brief-matches.md). The [brief](BRIEF.md) maps four later goals.

| Report | Headline |
| --- | --- |
| [01 The laws by how each can be repaired](research/01-law-census.md) | 89 laws classed: 15 have a safe repair from syntax, 9 need types, 36 a reviewed rewrite, 18 none, 11 are not about code; 8 of the 24 safe ones are built. How often a law refuses is not recorded anywhere. |
| [02 Engines for fixes and what the checks cost](research/02-engines-and-costs.md) | Every repair that exists is an `oxc-parser` walk and a splice by span; oxlint's plugins fix but see no types and hold no ledger; one edit starts five hook processes; the root laws' job has a median of 7 min 42 s. |

## Decisions

Twenty-one, answered by Benjamin on 2026-12-05, each as recommended.
`bun run beep decisions list explorations/codemods` prints them.

- [Repairs first, sweeps second, one engine later](decisions/2026-12-05-repairs-first-sweeps-second.md)
- [A fix is safe, or a reviewed codemod](decisions/2026-12-05-a-fix-is-safe-or-reviewed.md)
- [Safe fixes run in the edit hook and in lint:fix](decisions/2026-12-05-safe-fixes-run-in-the-edit-hook-and-lint-fix.md)
- [Upgrade codemods are a later slice](decisions/2026-12-05-upgrade-codemods-are-a-later-slice.md)
- [A fix is written on the laws' own harness](decisions/2026-12-05-a-fix-is-written-on-the-laws-own-harness.md)
- [One edit hook parses once](decisions/2026-12-05-one-edit-hook-parses-once.md)
- [Type-dependent fixes stay out of the hook](decisions/2026-12-05-type-dependent-fixes-stay-out-of-the-hook.md)
- [One parse for every law is its own later goal](decisions/2026-12-05-one-parse-for-every-law-is-its-own-later-goal.md)
- [The first goal is one hook and the syntax fixes](decisions/2026-12-05-the-first-goal-is-one-hook-and-the-syntax-fixes.md)
- [A rewrite that changes behaviour is reviewed](decisions/2026-12-05-a-rewrite-that-changes-behaviour-is-reviewed.md)
- [The readonly law leaves the vendored components](decisions/2026-12-05-readonly-leaves-the-vendored-components.md)
- [The test-asserts sweep yields the value](decisions/2026-12-05-the-test-asserts-sweep-yields-the-value.md)
- [The first goal is about a week of lanes](decisions/2026-12-05-the-first-goal-is-about-a-week-of-lanes.md)
- [The hook records counts in a local file](decisions/2026-12-05-the-hook-records-counts-in-a-local-file.md)
- [The brief matches](decisions/2026-12-05-the-codemods-brief-matches.md)
- [The hook's timing is taken on the workstation](decisions/2026-12-05-the-hook-timing-is-taken-on-the-workstation.md)
- [The option-identity law leaves the vendored components](decisions/2026-12-05-option-identity-leaves-the-vendored-components.md)
- [The guard shape of test-asserts is fixed with the None shapes](decisions/2026-12-05-the-guard-shape-of-test-asserts-is-fixed-with-the-none-shapes.md)
- [The hook's record is one file in the git common dir](decisions/2026-12-05-the-hooks-record-is-one-file-in-the-git-common-dir.md)
- [An overlapping rewrite waits for the next pass](decisions/2026-12-05-an-overlapping-rewrite-waits-for-the-next-pass.md)
- [A guard given to toBe(false) becomes assertFalse](decisions/2026-12-05-a-guard-given-to-tobe-false-becomes-assertfalse.md)

## Deferred

- **To the goal `safe-fixes`, as its own measurement:** the hook's time budget. Nothing may be measured on the
  workstation while its compute limit holds.
- **To the second goal, `typed-fixes`:** which reader of types a type-dependent fix uses, since ts-morph's
  TypeScript 6.0 is not the compiler CI judges with.
- **To each later goal:** its appetite.

## Goals

`bun run beep docs links explorations/codemods` lists this packet's goals and their status. The first is
[safe-fixes](../../goals/safe-fixes/SPEC.md).

## Trail

- 2026-12-05: opened from Benjamin's request; four decisions on the aim, the two tiers, where fixes run and upgrades.
- 2026-12-05: research 02 (engines and costs); four decisions on the engine, the one hook, type fixes and one parse.
- 2026-12-05: research 01 (the census); four decisions on the first slice, what counts as safe, the vendored
  components and the test-asserts form. Brief drafted.
- 2026-12-05: the appetite, the hook's record and the brief's sign-off; graduated to the goal `safe-fixes`.
