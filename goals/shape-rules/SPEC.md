---
type: Goal
title: Shape rules
description: "Six rules Benjamin set on 2026-11-29 for how services, generator functions and schemas are written, each stated in the standards, held by a law whose ledger only falls, and met by every package: a service's shape is a named interface, its members are named in its layer, every Effect.fn generator states its return type, every Effect.fn of two values or more is dual, every struct schema is an S.Opaque class, and every schema exports its types under its own name, with no change to what the code does."
status: active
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
and gets R5's namespace. The brand is a type, not a runtime change, so what is decoded and encoded stays the same.
But an object literal no longer type-checks as `X`, so every place that builds one writes `X.make({…})`.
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

## Open, Benjamin's

These are asked before step 1. Each changes what a law reads.

1. **R4 and R5: is `Encoded` written out, or `typeof X.Encoded`?** Written out, as in his examples, it reads without
   a hover, but it can drift from the schema. The recommendation is written out, plus a generated type test per
   package (`Equals<X.Encoded, (typeof X)["Encoded"]>` for each schema) that `bun run check` type-checks. The other
   choice is `export type Encoded = typeof X.Encoded` inside the namespace, as `RowDecisionFlags` does today, which
   cannot drift and needs no test.
2. **R1 on a static twin.** His `Answerer.off` example still writes `ask: dual(…)` inside `Answerer.of(...)`, in a
   `Layer.succeed`. Does R1 cover `Layer.succeed` twins and memory layers too? Recommendation: yes. A member is named
   in a `const` before `X.of` wherever it is built, and an `Effect.gen` is not needed for that.
3. **R3's exceptions.** A function handed to a call as an argument (an `HttpApiBuilder` handler, an
   `Effect.forEach` body) takes the order its caller sets. Is it outside R3, as it is outside `dual:check` today?
   Recommendation: yes. A generator with an optional or rest value cannot be told apart by `dual(2, …)`. Does it take
   a predicate `dual((args) => isSubject(args[0]), …)`, or is it rewritten to take one options value instead?
   Recommendation: one options value.
4. **R4 for a tagged union's cases.** Code writes `typeof AnsweredBy.cases.Model.Type` today. Does the union's
   namespace export a type per case (`AnsweredBy.Model`), or does each case get a same-name type at top level?
   Recommendation: a type per case in the union's namespace.

5. **R6's reach.** Does it cover only a named struct (a `const`, 307 today), or also a struct written inline as a
   field's type or a union's member? Recommendation: named only. A nested struct becomes a named Opaque only where
   code outside the schema names its type. Is a `S.TaggedStruct` case of a tagged union one too? Recommendation:
   yes, where the case is named, because that is the struct people build with `make`.

## Acceptance

- [ ] `docs/standards/` states R1 to R6, each with its check. SF-9 is amended for R4 to R6. `docs/laws.md` names
      each law. `bun run docs:check` passes.
- [ ] `bun run beep laws` lists a law for R1, R2, R3 (the widened `dual:check`), R4/R5 and R6, each in `bun run check`.
      Each has a test in `packages/tooling/tool/cli/test/` that refuses a broken case and passes a good one.
- [ ] Every ledger for these laws is empty and deleted. `bun run check` passes with none of them.
- [ ] A hand-written `Encoded` changed by one field fails `bun run check`, shown by doing it on a scratch branch
      (only if open question 1 is answered "written out").
- [ ] `bun run check:full` passes. `git diff main -- '**/*.lock.json'` is empty.
- [ ] The messy sample stores 155 items through Confirm, and the result screen, the Items table and the stored rows
      agree, seen on screen. Nothing a person sees changed.
- [ ] `.claude/agents/backend.md`, `effect-code-writer` and `domain` state the rules and name the laws. The edit hook
      refuses a new break with the line to write.
- [ ] PLAN.md says what was done, what was checked and what was not.

## Decisions

- [2026-11-29 — shape rules: services, generators, dual and schema types](../../explorations/ideal-architecture/DECISIONS.md)
