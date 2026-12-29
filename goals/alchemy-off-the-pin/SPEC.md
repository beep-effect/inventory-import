---
type: Goal
title: "alchemy-off-the-pin"
description: The Alchemy packages taken from npm's releases instead of the copy pinned in vendor/alchemy, now that the newest release holds every block the code imports, with the repository's patches carried and every check passing again.
status: dropped
from: explorations/ideal-architecture
carriedFrom: goals/reference-grade
---

# `alchemy-off-the-pin`

**Dropped on 2026-12-29** by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed.md). The
[closing note](PLAN.md#closing-note) says what stays and how to take it up again. The text below is as it was.

Opened from [reference-grade](../reference-grade/SPEC.md), step 12, by
[Benjamin's decision](../reference-grade/decisions/2026-12-03-the-way-out-of-the-alchemy-pin-is-a-goal-run-after-reference-grade.md):
on 2026-12-03 `bun run beep vendor alchemy ceiling` found that npm's `2.0.0-beta.88` holds all 182 blocks of Alchemy
the code imports. It runs after reference-grade's open steps. [PLAN.md](PLAN.md) has the steps, which are the five of
`vendor/alchemy/README.md`, "The way out".

## Objective

Every Alchemy package the repository uses comes from npm by its version, as any dependency does: no file kept in
`vendor/alchemy`, no `overrides` line for one, and the repository's patches to them registered for the release.

## Non-goals

- No change to what the code does with Alchemy. Where the release behaves otherwise than the pinned `main` build, the
  code is answered to the release, and each such change is named in the plan.
- No deploy. The stacks keep their resources; a deploy on the new packages is Benjamin's.
- Not a move to a newer release than the one the ceiling command passed on, unless that one fails the check and a
  newer one passes it.

## Constraints

- The ceiling command passes on the release taken (`bun run beep vendor alchemy ceiling`), before anything is moved.
- `bun.lock` is written by `bun install` from npm, never by hand, and names nothing in `vendor/alchemy` and nothing
  on `pkg.alchemy.run`.
- A patch is carried, re-made or dropped by what `bun run beep patches check` and `bun run beep patches prove` say on
  the release, never on reading alone ([docs/patches.md](../../docs/patches.md)).

## Acceptance

- [ ] **The release holds every block**: `bun run beep vendor alchemy ceiling` passes on the version taken.
- [ ] **Each workspace asks for the release by version**: no `overrides` line in the root `package.json` names an
      Alchemy or `@distilled.cloud` package, and `rg 'vendor/alchemy|pkg.alchemy.run' bun.lock package.json` finds
      nothing.
- [ ] **The patches hold on the release**: `bun run beep patches check` and `bun run beep patches prove` pass, each
      Alchemy patch registered as `<name>@<version>` in `patchedDependencies` or dropped with its reason in the plan.
- [ ] **Everything passes again**: `bun run check:full -- --force`, nothing replayed.
- [ ] **The pin is gone**: `vendor/alchemy`, `sources.json`, `alchemy:check`, `alchemy:repin` and `beep vendor alchemy
      check` and `repin` are removed, and the ceiling command reads the installed release; `docs/patches.md` says the
      patches apply to npm's releases.

## Decisions

- [The way out of the Alchemy pin is a goal of its own, opened now and run after reference-grade](../reference-grade/decisions/2026-12-03-the-way-out-of-the-alchemy-pin-is-a-goal-run-after-reference-grade.md)
