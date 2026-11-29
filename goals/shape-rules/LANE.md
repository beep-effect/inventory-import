---
type: Plan
title: Shape rules, a package lane
description: What one lane of the shape-rules sweep does to one package, in what order, what it may not change, how it checks its work and what it hands back.
from: explorations/ideal-architecture
---

# A package lane

One lane takes one package (or one folder of `apps/`) to none in every shape-rules ledger. The rules are R1 to R6
in [SPEC.md](SPEC.md); their words and examples are [shapes.md](../../docs/standards/shapes.md) (R1 to R3) and SF-9
in [schema-first.md](../../docs/standards/schema-first.md) (R4 to R6). The worked example is `Answerer`:
`packages/catalog/model/src/Answer/Answerer.port.ts`, `packages/catalog/host/src/Answerer.adapter.ts` and
`packages/catalog/contract/src/Answer/AnsweredBy.read.ts`. Read all three before the first edit.

## What is left

`bun run beep laws places <package folder>` names every place under the folder that breaks a rule, with its law:
`service-shape:check` (R1), `fn-return:check` (R2), `dual:check` (R3, and the older rule on helpers naming their
subject), `schema-types:check` (R4, R5), `opaque-structs:check` (R6). The lane is done when it prints `0 places`.

## The order, in each package

1. **R6.** Each named `const X = S.Struct(…)` or `S.TaggedStruct(…)` becomes
   `class X extends S.Opaque<X, { readonly brand: unique symbol }>()(S.Struct({…}).pipe($I.annoteSchema("X", { description })))` (keep the
   annotation it had; `.annotate({ identifier, description })` stays as written) with R5's namespace. Its
   `export type X = typeof X.Type` line goes. Every object literal that was an `X` becomes `X.make({…})`: the
   type-check finds them, in other packages too. `make` copies its input, drops a key the schema does not know and
   throws when a check fails, so (Benjamin, "round three") write `X.make({…}, { disableChecks: true })` wherever the
   data is not validated yet (staging, a file's cells, typed text, a request checked on encode), and plain `X.make`
   only on decoded or constant data. A struct whose identity a screen relies on (one compared with `===`, or a React
   prop redrawn only when it is a new object) is not converted: list it in the hand-back.
2. **R4, R5.** Each exported schema gets `export type X = typeof X.Type` (not a class) and
   `export declare namespace X { export type Encoded = … }`, or `export interface Encoded { … }` for a class. Write
   the encoded side out by reading the schema: `S.OptionFromOptionalKey(S.String)` is `readonly x?: string`,
   `S.Option(S.String)` is `O.Option<string>`, a brand is its base type, a `S.decodeTo` is its encoded side, a field
   that is another schema is `Other.Encoded`. A tagged union's namespace exports a type per case,
   `export type Model = Extract<X, { readonly _tag: "Model" }>`, and each case's `Encoded`. Then every
   `typeof X.Type` becomes `X`, `typeof X.Encoded` becomes `X.Encoded`, `typeof X.cases.Model.Type` becomes `X.Model`.
   Run `bun run beep laws encoded --write`: it writes the package's `test/Encoded.types.test.ts`, and the package's
   type-check then says where a written-out `Encoded` is wrong. Fix the `Encoded`, never the schema.
3. **R1.** A service's shape becomes `export interface XShape` beside it (its members' doc comments move with them),
   `Context.Service<X, XShape>()`. In every layer that builds `X` each member is
   `const member: XShape["member"] = …` and the layer ends `return X.of({ member, … })`. A `Layer.succeed(X, { … })`
   becomes `Layer.sync(X, () => { …; return X.of({ … }) })`. A member that used `X["Service"]["m"]` writes
   `XShape["m"]`.
4. **R3.** A named `Effect.fn` or `Effect.fnUntraced` of two values or more becomes `dual(2, …)` with its two
   signatures on the const (copy `askModel`'s form), the value it acts on first. Where its callers pass that value
   first today, their calls do not change. Where they do not, reorder the values and fix each call. A value that is
   optional or a rest value becomes one required options value. A helper that cannot be dual without changing what
   it does is not changed: it is listed in the hand-back with the reason.
5. **R2.** Every `Effect.fn` and `Effect.fnUntraced` generator states `Effect.fn.Return<A, E, R>`: what it returns,
   its failure (`never` for none) and what it needs (left out for none). Hover the inferred type, or write it and let
   the type-check say. A generic generator keeps its type parameters.

## What a lane may not do

- Change what the code does: no schema's decoded or encoded shape, no value, no branch, no message. A lock file
  (`**/*.lock.json`) never changes; if one would, stop and say so.
- Edit a ledger (`packages/tooling/tool/cli/ledgers/`): the session that owns the branch runs `bun run beep laws lower`.
- Edit vendored code: the files a kit manifest hashes (`bun run vendor:check` fails), `vendor/`, `.agents/`, `.codex/`.
- Turn a rule off, add an `@effect-diagnostics` comment, a type assertion, `as`, `any` or `unknown` to make a type fit.
- Rename a service, a member or a schema, beyond R1's `XShape`.
- Push, open a pull request or merge.
- Add an exception to a law (`serviceShapeExceptions`, `opaqueStructsExceptions` in
  `packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts`): that is Benjamin's decision. A place that
  cannot follow a rule without changing what the code does is left as it is and listed in the hand-back, with why.

## How a lane checks and hands back

- `bun run check:changed` before every commit (it type-checks the packages that depend on this one), and the
  package's own tests pass. Commit at each working step with a conventional message (`refactor(<package>): …`),
  ending with the attribution line the session gives.
- The hand-back says: the commits, what `laws places` printed at the end, each place left and why, what was checked,
  and anything outside the package that had to change.
