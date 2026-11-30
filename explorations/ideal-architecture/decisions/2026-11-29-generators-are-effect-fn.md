---
type: Decision
title: "Generators are Effect.fn: no function returns Effect.gen, and the tests' callbacks fall on a ledger"
date: 2026-11-29
state: answered
reversal: "Drop generatorsWrapped and fnGenSpec from fn-return:check in packages/tooling/tool/cli/src/commands/Laws/, delete ledgers/fn-gen.json and goals/fn-gen-everywhere, and restore SH-2's check paragraph."
---

Question: `attempt` in `packages/catalog/host/src/internal/importColumns.ts` was written
`(triesLeft: number): Effect.Effect<ChoicesSaved> => Effect.gen(function* () { … }).pipe(Effect.orDie)`, against
Benjamin's standing rule ("functions returning effect generators should always use either `Effect.fnUntraced` or
`Effect.fn`"), and `bun run check` passed it. Why, and how far should the fix reach?

Why it slipped: `fn-return:check` (SH-2) reads only a generator already handed to `Effect.fn` or `Effect.fnUntraced`,
and says so: "a function that is not a generator is not read". A plain arrow that returns `Effect.gen(…)` is not a
generator, so it was read by no law, and its generator stated no return type either. The rule lived in a standing
instruction with no check behind it.

What the law found once written: 1917 places, 13 in source code and 1904 in tests, almost all
`it.effect("…", () => Effect.gen(function* () { … }))` in 246 files.

Answer ("I chose; the agent recommended the same"): **a ledger for the tests.** `fn-return:check` gains a second
reader (`generatorsWrapped`) that refuses every function, not itself a generator, that returns `Effect.gen(…)`, chained
or not, in source and tests alike. The pull request that adds it migrates the 13 source places. The tests are held in
`packages/tooling/tool/cli/ledgers/fn-gen.json` at today's counts (1927 places in 252 files once main's newer tests
were merged), a number that only falls, and
`goals/fn-gen-everywhere` sweeps them file by file until the ledger is deleted.

What stays as it was: a value (`const run = Effect.gen(…)`, `Layer.effect(X, Effect.gen(…))`) is not a function and is
not read; a function that returns something built from a gen (`Effect.map(Effect.gen(…), f)`) is not read.

Rejected: migrating all 1904 test sites in one pull request (about 250 files, conflicting with the open sweeps); leaving
tests out of the rule for good (the rule says "always", and Effect.fnUntraced takes an `it.effect` callback as is).
