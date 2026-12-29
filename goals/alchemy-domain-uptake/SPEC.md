---
type: Goal
title: "Alchemy domain uptake"
description: "Use as close to all of @alchemy.run/domain as the app allows: 221 places, found by the domain agent's sweep at e1c3e6d, where a block of the library (views, queries, projections, streams, policies, sagas, external systems, served Apis, hosts, Vault, the operator's tools) replaces or adds to hand-written code, each built or closed with its reason."
status: done
from: explorations/alchemy-domain
---

# Alchemy domain uptake

Benjamin asked, on 2026-11-26, whether the app uses `Domain.View`, `Query`, `Projection`, `Stream`, `Policy`,
`ExternalSystem` and `Api`, and any other block of `@alchemy.run/domain` it could. It uses Aggregate, Command, Event,
Rejection, Decision, Relation, Model, RequestContext, Prove, Story, Verify and the lock, in
`packages/catalog/model`, in memory, and nothing else. His goal, in his words: "Complete refactors or rewrites of
existing modules or entire packages is warranted. Our goal is to use as close to 100% of the libraries concepts,
abstractions & and patterns as possible". He made one exception: "No need for foldkit"
([DECISIONS](../../explorations/alchemy-domain/DECISIONS.md), 2026-11-26).

The `domain` agent ([.claude/agents/domain.md](../../.claude/agents/domain.md), on Fable 5.2 medium, written from
[research 08](../../explorations/alchemy-domain/research/08-the-library-at-e1c3e6d.md)) swept the repository and
found 221 places. They are in [INVENTORY](INVENTORY.md), one item each, ordered by the brief's moves in
[PLAN](PLAN.md).

## Objective

Every item in the inventory is either **built**, with its **Fails without it** check passing in `bun run check` or
`check:full`, or **closed**, with the reason it did not hold up when tried or the decision of his that ruled it out.
When the last one is settled, every block of the library but Foldkit and `EffectUI` is in use here or listed under "Blocks with no
use here" with a reason that still holds.

## Non-goals

- **Foldkit.** His answer of 2026-11-26. The admin page that watches the allowance is a React screen on atoms.
- **`EffectUI`.** His answer of 2026-12-03
  ([decision](../../explorations/alchemy-domain/decisions/2026-12-03-effect-ui-is-not-used.md)). The screens stay React on
  atoms.
- **Sealing a group's rows.** His answer of 2026-12-03
  ([decision](../../explorations/alchemy-domain/decisions/2026-12-03-a-group-s-rows-are-not-sealed.md)). Sealed, Vault,
  KeyStore and KeyWrap have no use here.
- **A second design.** [The brief](../../explorations/alchemy-domain/BRIEF.md) is the design of what is built
  (which blocks, their rules, the order of moves) and its order of moves is this goal's order. An item that
  disagrees with it on any of those is a question for him, never a quiet change to it. Where a file lives is not the
  brief's to say (the constraint below).
- **Anything deployed.** No item needs a stage, a preview or a deployment
  ([the decision](../../explorations/alchemy-domain/decisions/2026-12-29-the-uptake-needs-nothing-deployed.md)).
- **Carrying stored rows over.** Decision 37: each move starts empty, with `bun run db:reset` locally.

## Constraints

- **A file's home is the registry's.** The brief and the inventory were written on 2026-11-26, a day before the
  module kinds were decided. Where either names a file's ending, its folder, its exports or how it is imported, the
  [module-taxonomy](../../explorations/module-taxonomy/BRIEF.md) brief and its decisions 1 to 21 govern, as
  `laws block-files` holds them: one event to `<Tag>.event.ts` with its `evolve`, one command to `<Tag>.command.ts`
  with its `decide`, a state, a transition and a union each in a file of its kind, a port in `.port.ts`, and the
  rest as the registry (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`) places them. His answer of
  2026-11-28, "Taxonomy for where, domain brief for what". [module-kinds-everywhere](../module-kinds-everywhere/SPEC.md)
  moves and renames the files that exist; this goal builds new blocks into those homes.
- **An item is read against the code before its brief is written**, every item and not only the forty marked _not
  verified_: its "Where" names lines that have moved, and its "Becomes" may put a block where the registry does not.
- **Answered decisions bind.** Decisions 1 to 40 (all but 21a) and the Foldkit answer are binding as written in the
  exploration's `DECISIONS.md`. The nine items that go against one wait for a new decision of his.
- **The brief is signed** (2026-11-26, "I've approved"): a Build brief names this goal, as
  `.claude/agents/domain.md`, "What binds you", asks.
- **Open decisions are asked when their move opens** (42 to 55, 60 to 62, 21a; 56 was answered when move 3 opened), through `AskUserQuestion`, and
  written down at once.
- **One item to a brief**, built by the `domain` agent, schema first, then the contract, then the code. An item
  marked _not verified_ is read against the code before its brief is written.
- **No sentence a person reads changes** without his decision. The import's outcomes, counts and take-back still meet
  the import rules in `CLAUDE.md`, and the messy sample still stores 155 items.
- **The model's proofs stay proved.** A rule changed on purpose updates the lock once with `UPDATE_VERIFY_LOCK=1`,
  in the commit that changes it.

## Acceptance

- [x] Every item in [INVENTORY](INVENTORY.md) has a status in [PLAN](PLAN.md): `done` with its check named, or
      `closed` with its reason.
      Counted on December 29 over the [audit list](PLAN.md#inventory-audit-on-december-25): 221 items, the same 221 ids
      in both files, 194 `done` each with a linked check, 27 `closed` each with a reason, none open.
- [x] `bun run check` and `bun run check:full` pass after each move.
      Two full CI runs on main hold everything both commands run, and both passed: [one for moves 3, 4, 5, 8, 9 and
      10](history/2026-12-29-the-finished-moves-proved.md) and [one with all ten moves in
      it](history/2026-12-29-move-6-proved.md). Each was made after its moves had landed. Neither shows that the checks
      passed right after each move.
- [x] `bun run --cwd packages/catalog/domain verify` passes, with the lock committed.
      [Verification on main](history/2026-12-21-catalog-verification.md).
- [x] The messy sample imported through Confirm on a fresh database stores 155 items, and the Result step, the Items
      table and the stored rows agree, seen on screen after moves 3, 4 and 5.
      [Three fresh imports](history/2026-12-21-move-3-readback.md). The move 3 run timed out waiting
      for Result. Reopening that import showed the matching counts.
- [x] Every block the library exports at the pinned commit, Foldkit and `EffectUI` apart, is imported somewhere in `packages/` or
      `apps/`, or listed under "Blocks with no use here" with a reason that still holds.
      [Pinned package inventory](INVENTORY.md#package-at-6f7c0aa-on-december-21), checked again on main at
      `7da71a1a8e`. All 30 import locations matched. The table accounts for the other 35 modules, the 26 additional
      root exports and the 17 nested modules.
- [x] `bun run beep docs check` passes. See the [catalog verification record](history/2026-12-21-catalog-verification.md).

## Decisions

- 2026-11-26: Foldkit is not used ("No need for foldkit").
- 2026-11-26: the brief is signed ("I've approved").
- 2026-11-28: a file's home is the registry's ("Taxonomy for where, domain brief for what"); the inventory's renamed
  paths were rewritten the same day ([module-kinds-everywhere](../module-kinds-everywhere/PLAN.md), step 1).
- 2026-12-29: [nothing deployed is required](../../explorations/alchemy-domain/decisions/2026-12-29-the-uptake-needs-nothing-deployed.md).
- The rest are the exploration's [DECISIONS](../../explorations/alchemy-domain/DECISIONS.md).
