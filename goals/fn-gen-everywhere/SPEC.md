---
type: Goal
title: Effect.fn everywhere
description: "No function returns Effect.gen: every test's it.effect callback held by fn-return:check's ledger is written Effect.fnUntraced with its return type, and the ledger falls to none and is deleted, with no change to what a test does."
status: active
from: explorations/ideal-architecture
---

# Effect.fn everywhere

## Objective

`attempt` in `packages/catalog/host/src/internal/importColumns.ts` returned `Effect.gen(…)` from a plain arrow and
passed `bun run check`: `fn-return:check` read only generators already handed to `Effect.fn`. Benjamin chose on
2026-11-29 ([generators are Effect.fn](../../explorations/ideal-architecture/decisions/2026-11-29-generators-are-effect-fn.md))
that the law refuses every function returning `Effect.gen(…)`. The source places were fixed when the law landed. The
tests' 1927 places in 252 files (after main's merge of 2026-11-29) are held by `packages/tooling/tool/cli/ledgers/fn-gen.json`; this goal sweeps them and
deletes it.

## Non-goals

- A value built by `Effect.gen` (`const run = Effect.gen(…)`), and a function that returns something built from one
  (`Effect.map(Effect.gen(…), f)`): the rule does not read them.
- Any change to what a test does or checks.

## Constraints

- The house form is in [shapes.md](../../docs/standards/shapes.md), SH-2:
  `it.effect("…", Effect.fnUntraced(function* (): Effect.fn.Return<A, E, R> { … }))`, a `.pipe(…)` after the gen as
  the generator's own pipeables.
- The ledger only falls: `bun run beep laws lower` after each lane, never a raised number.
- A place that cannot be written so without changing what a test does is an exception named in the law's source, and
  adding one is Benjamin's decision.

## Acceptance

- [x] `bun run beep laws fn-return` refuses a function that returns `Effect.gen(…)`, with a test in
      `packages/tooling/tool/cli/test/ShapeRules.test.ts`; SH-2 and `docs/laws.md` say so.
- [x] The 13 source places are rewritten; the ledger names test files only.
- [ ] `bun run beep laws places <package>` prints no `fn-return:check` place for every package in [PLAN.md](PLAN.md).
- [ ] `packages/tooling/tool/cli/ledgers/fn-gen.json` is deleted and `fnGenSpec.ledger` is `O.none()`;
      `bun run check:full` passes.

## Decisions

- [2026-11-29: generators are Effect.fn](../../explorations/ideal-architecture/decisions/2026-11-29-generators-are-effect-fn.md)
