---
type: Goal
title: Shape rules
description: "Six rules Benjamin set on 2026-11-29 for how services, generator functions and schemas are written, each stated in the standards, held by a law whose ledger only falls, and met by every package: a service's shape is a named interface, its members are named in its layer, every Effect.fn generator states its return type, every Effect.fn of two values or more is dual, every struct schema is an S.Opaque class, and every schema exports its types under its own name, with no change to what the code does."
status: done
from: explorations/ideal-architecture
---

# Shape rules

Benjamin set six rules on 2026-11-29, with `Answerer` as the worked example. His uncommitted edits to
`packages/catalog/model/src/Answer/Answerer.port.ts` and `packages/catalog/host/src/Answerer.adapter.ts` on `main`
show the first rule. The rules and his words are in the decision log (below, Decisions). The order of the work, who
does each part and where it stands are in [PLAN.md](PLAN.md).

## The rules

**R1. A service's shape is a named interface, and its members are named in its layer.**

- The shape is `export interface XShape { ... }`, declared beside the service, with a doc comment on each member.
- The service is `class X extends Context.Service<X, XShape>()("…")`. There is no inline object type in the type
  arguments.
- Inside the `Layer.effect` (or `Layer.succeed`) that builds it, each member is its own
  `const member: XShape["member"] = …`. The layer ends `return X.of({ member, … })`, with shorthand properties only.
  No logic is written inside `X.of(...)`.

```ts
export const AnswererOpenRouter = Layer.effect(
  Answerer,
  Effect.gen(function* () {
    const openRouter = yield* OpenRouter
    const status: AnswererShape["status"] = availabilityOf(openRouter.status)
    const ask: AnswererShape["ask"] = dual(2, Effect.fnUntraced(function* <Sc extends AnswerSchema>(
      self: ModelQuestion,
      schema: Sc
    ): Effect.fn.Return<ModelAnswered<Sc["Type"]>, AiUnavailable> {
      return yield* askModel(openRouter, { … })
    }))
    return Answerer.of({ status, ask })
  })
)
```

**R2. Every `Effect.fn` and `Effect.fnUntraced` generator states its return type** as `Effect.fn.Return<A, E, R>`.
This holds even where a `XShape["member"]` annotation already fixes the type.

**R3. Every `Effect.fn` and `Effect.fnUntraced` of two values or more is `dual`**, so it can be piped. The first value
is the one it acts on. Its two signatures are written on the const (R1's `XShape["member"]`, or an overload type).
The existing `dual:check` reads only a helper that names its subject `self`, `cause`, `error` or `input`. That is why
`askModel(openRouter, options)` in `Answerer.adapter.ts` passes it today. R3 reads every one, whatever its values are
called.

**R4. A schema that is not a class exports its types under its own name.**

```ts
export const Sku = S.String.pipe(S.brand("Sku"))
export type Sku = typeof Sku.Type
export declare namespace Sku {
  export type Encoded = string
}
```

**R5. A class or `S.Opaque` schema exports only its encoded type.** The class already names the decoded type.

```ts
export class SomeStruct extends S.Opaque<SomeStruct, { readonly brand: unique symbol }>()(
  S.Struct({ someField: S.String }).pipe($I.annoteSchema("SomeStruct", { description: "…" }))
) {}
export declare namespace SomeStruct {
  export interface Encoded {
    readonly someField: string
  }
}
```

**R6. Every struct schema is an `S.Opaque` class**, in R5's form. A named `const X = S.Struct({…})` or
`S.TaggedStruct(…)` becomes `class X extends S.Opaque<X, { readonly brand: unique symbol }>()(S.Struct({…}).pipe(…)) {}`,
and gets R5's namespace. The brand is a type, so what is decoded and encoded stays the same.
But an object literal no longer type-checks as `X`, so every place that builds one writes `X.make({…})`. `make` is
not free: it copies the object, drops a key the schema does not know and throws when a check fails, so it is
`X.make({…}, { disableChecks: true })` where the data is not validated yet ("round four").
A schema SF-9 makes an `S.Class` or `S.TaggedClass` (instance members, an `.extend` chain, a stored entity) stays
one.

Under R4 to R6, code that uses a schema's type writes `Sku`, `Sku.Encoded` or `SomeStruct.Encoded`. It never
writes `typeof Sku.Type` or `typeof SomeStruct.Encoded`. The one place `typeof X.Type` stays is R4's own
`export type X` line.

## What is there today

Counted on `main` at `214b9477` over `packages/` and `apps/`, leaving out `vendor/` and the scratchpad. The counts
are from `rg`, not from the laws, which do not exist yet. The laws count again in step 2.

| Rule | Today |
| --- | --- |
| R1 | 76 `Context.Service` declarations; how many have an inline shape, or logic inside `X.of`, is counted in step 2 |
| R2 | about 872 `Effect.fn` and `Effect.fnUntraced` calls in 251 files; 7 state `Effect.fn.Return` |
| R3 | `dual:check`'s ledger names 2 files; Effect.fn of two values or more not yet counted |
| R4 | 424 `export type X = typeof X.Type` lines; 2 `declare namespace X { Encoded }` blocks, both `typeof X.Encoded` |
| R4, R5 | 545 `typeof X.Type` or `typeof X.Encoded` in code that uses a schema; 324 Opaque and 51 `S.Class` or `S.TaggedClass` schemas |
| R6 | 307 named `const X = S.Struct(…)` or `S.TaggedStruct(…)`; about 889 `S.Struct` calls in all, most nested in another schema |

Where they are: `packages/tooling/tool` (67 files with `Effect.fn`), `packages/catalog/model` (46), `apps/inventory`
(30, tests included), `packages/foundation/modeling` (17), then a long tail of one to ten files a package.

[SF-9](../../docs/standards/schema-first.md) already asks for R4's `export type X = typeof X.Type` and for the brand
on every class. It does not ask for the namespace, and nothing counts it.

## Objective

- R1 to R6 are written in the standards, each with its check, the people-first order kept. R4 to R6 amend SF-9.
- Each rule is held by a law in `bun run check`, with a ledger that only falls, compared with main's as the other
  ledgers are.
- Every ledger is empty and deleted: no package, app or test breaks a rule outside a named exception.
- A hand-written `Encoded` cannot drift from its schema without failing the type-check.
- The agents that write code here (`.claude/agents/backend.md`, `effect-code-writer`, `domain`) are told the rules
  and the laws. The Claude Code edit hook names a broken rule as a file is written, as `defaults.sh` does for the
  defaults law.

## Non-goals

- No change to what the code does: no new behaviour, no change to a schema's decoded or encoded shape, and no model's
  lock file changed (`packages/catalog/model/test/Catalog.lock.json` and the others).
- Vendored code is left as it is: each file a kit manifest under `packages/foundation/` hashes (`@beep/schema`,
  `@beep/identity`, `@beep/utils`), and the Alchemy packages under `vendor/`. `bun run vendor:check` holds them byte
  for byte to their source. The agent skills (`.agents/`, `.codex/`) and the scratchpad are left too, as the shapes
  laws leave them.
- No `S.Class` or `S.TaggedClass` becomes `S.Opaque` because of this goal. SF-9 says which schemas are classes; R6
  covers struct schemas only.
- No renaming of services, members or schemas beyond R1's `XShape`.

## Constraints

- Branches and worktrees under `.claude/worktrees/<lane>`, never `main` (`CLAUDE.md`, "How we work").
- `bun run check:changed` before every commit, `bun run check` before every push. Each commit leaves the app working.
- A law lands with today's ledger before any package is swept, so the counts only fall from then on.
- Mechanical rewrites (`typeof X.Type` to `X` where `X` already exports its type) are done by a script, run once a
  package and then deleted. Hand work goes package by package.
- Model routing follows `~/.claude/CLAUDE.md`. Package lanes are bounded volume work, so they go to the volume pool
  first. Each lane commits and hands back; the session that owns the branch pushes and opens the pull request.

## Answered, Benjamin's

Answered on 2026-11-29 ("shape rules, round one" to "round four" in the decision log). He chose the
recommendation each time.

- **R6 covers named structs only**: the 307 `const X = S.Struct(…)` and `S.TaggedStruct(…)`. A nested struct
  becomes a named Opaque only where code outside its schema names its type.
- **`Encoded` is written out**, and a generated type test per package (`Equals<X.Encoded, typeof X.Encoded>` for
  each schema) fails `bun run check` when it drifts.
- **R1 covers every layer**: `Layer.effect`, `Layer.succeed`, static twins such as `Answerer.off`, and memory layers.
- **R3, an optional or rest value**: the generator is rewritten to take its subject and one required options value,
  so `dual(2, …)` stays exact.
- **R3, a callback**: a function handed to a call as an argument is outside R3. Only a function declared with a name
  (a const or a service member) must be `dual`.
- **R6, building a value**: `X.make({…}, { disableChecks: true })` where the data is not validated yet, plain
  `X.make` on decoded or constant data. A struct whose identity a screen relies on stays plain, a named exception
  (review's 12 per-press structs).
- **Exceptions**: a place that cannot follow a rule without changing what the code does is named in its law's source,
  with its file, its number of places and its reason. Adding one is Benjamin's. The ledgers are still emptied.
- **The drift test** reads each package's `src/` only.
- **R4, a tagged union's cases**: the union's namespace exports a type per case (`AnsweredBy.Model`) and each case's
  encoded type. Code writes `AnsweredBy.Model`, never `typeof AnsweredBy.cases.Model.Type`.

Round three, the same day, on gaps found while writing the standards (step 2); he chose the recommendation each time.

- **R4 and R5 bind exported schemas.** A schema its file does not export writes `type X = typeof X.Type`, unexported
  and with no namespace, when its type is named; it is exported if its `Encoded` is needed.
- **R5 covers `S.TaggedError`**, as a class schema.
- **A union's class case** is named by its class (`Fixed`, `Fixed.Encoded`); the union's namespace holds only its own
  `Encoded`. A type per case is for inline cases.
- **An inline case's encoded type is `AnsweredBy.Model.Encoded`**, a namespace per case inside the union's.

## Acceptance

- [x] `docs/standards/` states R1 to R6, each with its check. SF-9 is amended for R4 to R6. `docs/laws.md` names
      each law. `bun run docs:check` passes.
- [x] `bun run beep laws` lists a law for R1, R2, R3 (the widened `dual:check`), R4/R5 and R6, each in `bun run check`.
      Each has a test in `packages/tooling/tool/cli/test/` that refuses a broken case and passes a good one.
- [x] Every ledger for these laws is empty and deleted. `bun run check` passes with none of them.
- [x] A hand-written `Encoded` changed by one field fails `bun run check`, shown by doing it on a scratch branch.
- [x] `bun run check:full` passes. `git diff main -- '**/*.lock.json'` is empty.
- [x] The messy sample stores 155 items through Confirm, and the result screen, the Items table and the stored rows
      agree, seen on screen. Nothing a person sees changed.
- [x] `.claude/agents/backend.md`, `effect-code-writer` and `domain` state the rules and name the laws. The edit hook
      refuses a new break with the line to write.
- [x] PLAN.md says what was done, what was checked and what was not.

## Decisions

- [2026-11-29 — shape rules: services, generators, dual and schema types](../../explorations/ideal-architecture/DECISIONS.md)

Opened from his six rules of 2026-11-29. [Opening record](../../explorations/ideal-architecture/DECISIONS.md).
