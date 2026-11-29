---
type: Standard
title: Services and generator functions
description: "A service's shape is a named interface and its layer names each member before it builds the service, every Effect.fn generator states its return type, and every named Effect.fn of two values or more is dual; each rule with the law that holds it."
tags: [effect, engineering]
status: draft
---

Three of my rules on how code is written, set on 2026-11-29 with `Answerer` as the example (R1 to R3 of
[the shape-rules goal](../../goals/shape-rules/SPEC.md); my words and answers are in
`explorations/ideal-architecture/DECISIONS.md`, "2026-11-29 — shape rules" and its two rounds). They change how code
reads, never what it does. The schema rules set the same day (R4 to R6) are SF-9 in [Schema first](schema-first.md).

They bind every package and app, tests included. Vendored code that another check holds byte for byte to its source
(the hashed kit under `packages/foundation/`, the Alchemy packages under `vendor/`), the agent skills (`.agents/`,
`.codex/`) and the scratchpad are left as they are, as the other shape laws leave them.

Each rule's law is named below. None of the three is built yet: they are step 3 of the goal, and each lands with a
ledger of today's files whose numbers only fall. Until then the `rg` line under each rule finds most of what it
refuses, and is not the law. The examples compiled under the repository's profile, Effect diagnostics included, on
2026-11-29, with the services they call stubbed.

## SV-1. A service's shape is a named interface, and its members are named in its layer

- The shape is `export interface XShape { ... }`, declared beside the service, with a doc comment on each member.
- The service is `class X extends Context.Service<X, XShape>()("…")`. No object type is written inline in the type
  arguments.
- Every layer that builds the service names each member first, as its own `const member: XShape["member"] = …`, and
  ends `X.of({ member, … })` with shorthand properties only. No logic is written inside `X.of(...)`. This holds for
  `Layer.effect` and `Layer.succeed`, for a static twin on the class (`Answerer.off`) and for a test's memory layer.

```ts
/** The model service of the catalog. */
export interface AnswererShape {
  /** Whether a model can be asked now. */
  readonly status: ModelAvailability
  /** One structured answer, decoded through `schema`; a model that cannot answer is an `AiUnavailable`. */
  readonly ask: {
    <Sc extends AnswerSchema>(schema: Sc): (self: ModelQuestion) => Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
    <Sc extends AnswerSchema>(self: ModelQuestion, schema: Sc): Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
  }
}

export class Answerer extends Context.Service<Answerer, AnswererShape>()(
  "@inventory/catalog-model/Answer/Answerer.port/Answerer"
) {}

export const AnswererOpenRouter = Layer.effect(
  Answerer,
  Effect.gen(function* () {
    const openRouter = yield* OpenRouter
    const status: AnswererShape["status"] = availabilityOf(openRouter.status)
    const ask: AnswererShape["ask"] = dual(
      2,
      Effect.fnUntraced(function* <Sc extends AnswerSchema>(
        self: ModelQuestion,
        schema: Sc
      ): Effect.fn.Return<ModelAnswered<Sc["Type"]>, AiUnavailable> {
        return yield* askModel(openRouter, { question: self, schema })
      })
    )
    return Answerer.of({ status, ask })
  })
)
```

The shape has a name so a reader, a twin and a test can say `AnswererShape["ask"]` instead of repeating its type;
the members have names in the layer so each one is read, typed and traced on its own, and `X.of` reads as a list of
what the service offers.

Check: `service-shape:check` (not yet built; goal step 3). Until it is:
`rg -n -U 'Context\.Service<\s*\w+,\s*\{' <package>/src` finds none, and no `X.of({` holds a `key: value` property.

## SV-2. Every `Effect.fn` and `Effect.fnUntraced` generator states its return type

The generator's signature ends `: Effect.fn.Return<A, E, R>` (`R` and `E` left out when they are `never`). This holds
even where the const's own annotation (`XShape["member"]`) already fixes the type: the return type is read where the
body is, and a change to the body that changes it fails at the body, not at a caller.

```ts
const load = Effect.fn("Items.load")(function* (
  actor: Member,
  codes: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<Item>, NotAllowed, ItemStore> {
  const store = yield* ItemStore
  return yield* store.byCodes(actor, codes)
})
```

Check: `fn-return:check` (not yet built; goal step 3). Until it is:
`rg -n -U 'Effect\.fn(Untraced)?(\("[^"]*"\))?\(\s*function\*\s*(<[^>]*>)?\([^)]*\)\s*\{' <package>/src` finds none.

## SV-3. Every named `Effect.fn` and `Effect.fnUntraced` of two values or more is `dual`

So it can be piped. The first value is the one it acts on. The function is `dual(2, Effect.fn(...)(function* (self,
…) { … }))` (or `dual(3, …)`), and its two signatures, data-first and data-last, are written on the const: R1's
`XShape["member"]` for a service member, an overload type for a helper.

- **Only a function declared with a name** is read: a const, a service member. A function handed to a call as an
  argument (an `HttpApiBuilder` handler, an `Effect.forEach` body) is outside the rule, since the order of its values
  belongs to the API it is passed to.
- **An optional or a rest value** is not written: the generator takes its subject and one required options value, so
  `dual(2, …)` stays exact. No predicate `dual((args) => …)`.
- **Whatever its values are called.** Today's `dual:check` reads only a helper that names its subject `self`, `cause`,
  `error` or `input`, which is why `askModel(openRouter, options)` in `Answerer.adapter.ts` passes it. This rule reads
  every named `Effect.fn` of two values or more.

```ts
type Restock = {
  (options: RestockOptions): (self: Item) => Effect.Effect<Item, NotAllowed>
  (self: Item, options: RestockOptions): Effect.Effect<Item, NotAllowed>
}
export const restock: Restock = dual(
  2,
  Effect.fn("Items.restock")(function* (self: Item, options: RestockOptions): Effect.fn.Return<Item, NotAllowed> {
    return yield* checkRestock(self, options)
  })
)
// pipe(item, restock({ quantity: 8 })) and restock(item, { quantity: 8 }) are the same call
```

Check: `dual:check`, widened (goal step 3; today it reads only helpers whose subject is `self`, `cause`, `error` or
`input`, and service members of two values or more). Its ledger stays `packages/tooling/tool/cli/ledgers/dual.json`:
one rule on duals is read in one place.
