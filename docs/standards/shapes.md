---
type: Standard
title: Service and generator shapes
description: A service's shape is a named interface and its layers name each member; every Effect.fn generator states its return type; every named generator, and every plain function named at module scope, of two values or more is dual; each held by a law whose ledger only falls.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

My rules, 2026-11-29 (goals/shape-rules, R1 to R3; the schema rules R4 to R6 are SF-9 in
[schema-first.md](schema-first.md)). A reader who opens a service sees its whole contract in one interface, finds
each member's implementation under that member's name, reads what every generator returns without hovering it, and
can pipe every function that acts on a value.

In the examples, `Effect` is `effect/Effect`, `Layer` is `effect/Layer`, `Context` is `effect/Context`, and `dual`
comes from `effect/Function`.

A package not yet swept still uses the old composer.

## SH-1. A service's shape is a named interface, and its layers name each member

The shape is `export interface XShape { … }`, declared beside the service with a doc comment on each member. The
service is `class X extends Context.Service<X, XShape>()($I.id("X"))`, never with an object type written in its type
arguments. Every layer that builds `X` (`Layer.effect`, `Layer.succeed`, `Layer.sync`, a static twin such as
`Answerer.off`, a memory layer, a test's layer) writes each member as its own `const member: XShape["member"] = …`
and ends `return X.of({ member, … })`, with shorthand properties only and no logic inside `X.of(…)`. A layer of plain
values that needs no Effect is `Layer.sync(X, () => { … })`, so its members are named inside it.

An API group's endpoints, the object the app hands to `handlers.handleAll(…)`, are named the same way, with no
service and no shape of their own: the group is an `Effect.gen` value, named `…Endpoints`, that names each endpoint
`const list = Effect.fn("items.list")(…)` and ends `return { list, page, … }` with shorthand properties only. Its
contract is the group's HttpApi contract, which `handleAll` holds it to. A helper that builds some of a service's
members (its return type is `XShape` or a `Pick` of it) follows the layer's rule: each member a `const m: XShape["m"]`,
ending `return { m, … }` with shorthand properties only. (Rounds eight and nine, 2026-11-29.)

```ts
export interface AnswererShape {
  /** Whether a model can be asked now. */
  readonly status: ModelAvailability
  /** One structured answer, decoded through `schema`. */
  readonly ask: {
    <Sc extends AnswerSchema>(schema: Sc): (self: ModelQuestion) => Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
    <Sc extends AnswerSchema>(self: ModelQuestion, schema: Sc): Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
  }
}

export class Answerer extends Context.Service<Answerer, AnswererShape>()($I.id("Answerer")) {}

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

The law (`service-shape:check`, in `bun run check`) refuses a service whose second type
argument is not the interface `XShape` of its own file, a layer whose service is not built by `X.of({ … })`, and a
member of it that is not shorthand for a `const` typed `XShape["member"]`. A layer it cannot follow (a service made
by a helper, `Layer.effect(X, Effect.map(…))`) is not read. It also refuses a function whose return type is `XShape` or a `Pick` of it
that does not end `return { m, … }` in shorthand, and an `Effect.fn` or `Effect.fnUntraced` written inline in the
object a `const …Endpoints = Effect.gen(…)` returns or in the one handed to `handleAll`.

Check: `bun run beep laws service-shape`

## SH-2. Every generator states its return type

Every `Effect.fn` and `Effect.fnUntraced` generator is written `function* (…): Effect.fn.Return<A, E, R> { … }`,
with what it returns, how it fails and what it needs. This holds even where `XShape["member"]` already fixes the
type: the line says it where the body is read.

```ts
export const pageOf = Effect.fn("Items.pageOf")(function* (
  query: ItemQuery
): Effect.fn.Return<ItemPage, ItemsUnavailable, ItemStore> {
  const store = yield* ItemStore
  return yield* store.page(query)
})
```

A function that returns `Effect.gen(…)` is a generator too, written the long way round, and is written `Effect.fn` or
`Effect.fnUntraced` the same way (Benjamin's standing rule; [generators are Effect.fn](../../explorations/ideal-architecture/decisions/2026-11-29-generators-are-effect-fn.md)):
`Effect.fn("name")` for a named step, `Effect.fnUntraced` for a callback or a loop. A `.pipe(…)` after the gen moves
to the generator's own pipeables, which are given the call's values after the effect.

```ts
// Not: const attempt = (triesLeft: number): Effect.Effect<Saved> => Effect.gen(function* () { … }).pipe(Effect.orDie)
const attempt: (triesLeft: number) => Effect.Effect<Saved> = Effect.fnUntraced(
  function* (triesLeft: number): Effect.fn.Return<Saved, SchemaError> { … },
  Effect.orDie
)
```

A value is not a function: `const run = Effect.gen(function* () { … })` stays as it is.

The law (`fn-return:check`) refuses a generator handed to `Effect.fn` or
`Effect.fnUntraced` whose return type is not `Effect.fn.Return<…>`, and a function that is not a generator but returns
`Effect.gen(…)`, including chained calls. Both halves of the check apply without a ledger.

Check: `bun run beep laws fn-return`

## SH-3. Every function, and every function type we declare, of two values or more is dual, but a React hook

A generator given a name (a `const`, or a service member through SH-1's `const`) that takes two values or more is
`dual`, whatever its values are called, so it can be piped. The first value is the one it acts on (`self` in a
service member). Its two signatures are written on the const: SH-1's `XShape["member"]`, or an overload type. An
optional or a rest value becomes one required options value, so `dual(2, …)` stays exact. A generator handed to a
call as an argument (`Effect.forEach(rows, Effect.fnUntraced(…))`) is outside the rule: the call sets its order.

```ts
export const markRow: {
  (decision: Decision): (self: Row) => Effect.Effect<Row, RowRefused>
  (self: Row, decision: Decision): Effect.Effect<Row, RowRefused>
} = dual(
  2,
  Effect.fn("Review.markRow")(function* (self: Row, decision: Decision): Effect.fn.Return<Row, RowRefused> {
    return yield* decide(self, decision)
  })
)
```

The same holds for a plain function given a name at module scope (`function f(a, b)`, `const f = (a, b) => …`,
`const f = function (a, b) {…}`), exported or not, in tests too, whatever its values are called (2026-11-29, [dual,
widened](../../explorations/ideal-architecture/decisions/2026-11-29-dual-every-named-helper.md)): `servedIn(edge,
answer, dispose)` passed the law before, because none of its values had a subject's name. Three values are
`dual(3, …)`, the subject first. Left out: a React hook (`use` and a capital), whose data-last form would call it from
the function it returns; a function declared inside another function's body; and a `const` with a type of its own,
which that type orders.

```ts
const servedIn: {
  <R>(answer: Answer<R>, dispose: Effect.Effect<void>): <ER>(edge: Edge<R, ER>) => Served
  <R, ER>(edge: Edge<R, ER>, answer: Answer<R>, dispose: Effect.Effect<void>): Served
} = dual(3, <R, ER>(edge: Edge<R, ER>, answer: Answer<R>, dispose: Effect.Effect<void>): Served => …)
```

A class's static member is held the same way (2026-11-30, [dual covers class
statics](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-class-statics.md)): a static method or a
static field holding a function (plain, or made by `Effect.fn`), of two values or more, on a class declared at module
scope, is a typed field written `dual(…)`. An instance method acts on `this` and is outside the rule, and so is a
static field with a type of its own that is not `dual`. A group of operations with no instance is not a class of
statics at all: it is the module, imported as a namespace (`import * as Csv from "@beep/csv/Csv"`; [format
facades](../../explorations/ideal-architecture/decisions/2026-11-30-format-facades-are-module-namespaces.md)), so a
bundle keeps only the operations it reads.

```ts
export class Member extends S.Opaque<Member, { readonly brand: unique symbol }>()(S.Struct({ … })) {
  static readonly allows: {
    (member: Pick<Member, "role">, minimum: Role): boolean
    (minimum: Role): (member: Pick<Member, "role">) => boolean
  } = dual(2, (member: Pick<Member, "role">, minimum: Role): boolean => hasRole(member.role, minimum))
}
```

The rule's last widening (2026-11-30, [dual covers every function but a
hook](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-every-function-but-a-hook.md)) leaves out
only a React hook and a function whose order is not ours to set. It adds four places. A function type we declare with
one signature (an interface's or a type literal's member, a React prop, an options object's callback, a type alias, a
`const` or a field typed by one) is written as its two signatures, so what implements it is `dual(…)`, which the
type-check then holds. A function declared inside another function's body, a component's and a hook's included, is
dual like one at module scope. So is an object's member where the object is a declaration of its own (a `const`'s with
no type, or what a function with no stated return type returns), and a class's instance method or field. Left free: a
callback handed to a call (`A.reduce(xs, 0, (acc, x) => …)`, a JSX attribute), which takes the call's order, and an
object whose order a library sets, which names that library's type (`satisfies Pick<Storage, "setItem">`, `const go:
History["pushState"] = …`). A function type a parameter takes is a callback's, and is not read either.

```ts
export interface Holds {
  readonly left: {
    (member: string, held: Atom.Atom<unknown>): (registry: AtomRegistry.AtomRegistry) => void
    (registry: AtomRegistry.AtomRegistry, member: string, held: Atom.Atom<unknown>): void
  }
}

return {
  left: dual(3, (registry: AtomRegistry.AtomRegistry, member: string, held: Atom.Atom<unknown>): void => …)
}
```

The law (`dual:check`) holds this with three readers: the older rule on helpers that name
their subject `self`, `cause`, `error` or `input`, R3's named generators, and the widened rule's functions (at module
scope, a class's statics, declared types, functions inside another, own objects' members, instance members). The
first two keep no ledger: goals/shape-rules emptied and deleted them. The widened rule keeps none either:
goals/dual-everywhere emptied and deleted its ledger on 2026-11-29.

Check: `bun run beep laws dual`

## The laws' lists

Each law reads every code file git would commit but `.agents/`, `.codex/`, `scratchpad/`, `vendor/` and the files
beep-effect's kit holds by their hashes. The sweep (goals/shape-rules) emptied each law's ledger and deleted it on
2026-11-29, so every place is refused but the exceptions each law names in its source, with the file, its number of
places and the reason (`packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts`). Adding one is my decision.
