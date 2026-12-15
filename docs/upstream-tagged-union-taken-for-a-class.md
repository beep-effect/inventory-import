---
type: Note
title: "For the authors of @alchemy.run/domain: a tagged-union schema is taken for one of the library's classes"
description: The note to send upstream about the loader of the prover and the explorer, which takes every Effect 4 tagged-union schema for a class of the library. What it does, how one model's saga broke the search of every rule, the workaround in this repository, and what a fix would change. Not sent; sending it is Benjamin's.
tags: [tooling, dependencies, verify]
---

# For the authors of `@alchemy.run/domain`: a tagged-union schema is taken for one of the library's classes

Found on 2026-12-15 in #1879 (move 5 of `goals/alchemy-domain-uptake`, the suggestion pass). Benjamin chose to record
it as a finding and keep the workaround, with no patch (`explorations/alchemy-domain/decisions/2026-12-15-the-tagged-union-trap-is-recorded-upstream.md`).

## What happens

The loader recognises one of the library's own classes by its name keys and by a string `tag`
(`src/Prove/internal/Source.ts:78-92`). In Effect 4 a tagged-union schema (`S.Union([...]).pipe(S.toTaggedUnion("_tag"))`)
is a function that carries `tag: "_tag"`, and it keeps it through `S.annotateKey`.

`Explore` calls `loader.adopt(model)` (`src/Explore.ts:239`), which collects every such value the model lists
(`Source.ts:261-271`), a saga's `definition.result` included (`src/Saga.ts:296`). When the only collected value with
the identity "tag `_tag`" is a tagged union, `canonical()` (`Source.ts:282-290`, applied to every export at `:313`)
takes every other `_tag` union the prover loads for that one value.

## What it broke

A saga listed its outcome, a two-case tagged union (`Done`, `Failed`), as its result:

```ts
result: { outcome: PassOutcome.pipe(S.annotateKey({ description: "How the pass ended" })) }
```

The model's command and event unions were then read as that outcome. Their `guards` were built from its cases, so
`ImportCommand.guards.ConfirmImport` was `undefined`, and calling it stopped the interpreter (`Interpreter.ts:2660`).
Every rule that calls a guard of a `_tag` union across the model's aggregates went unread ("the explorer could not
read …"), and every `sometimes` rule went unreached. Unions keyed by another field, and `isAnyOf`, were not touched.
The proofs run on their own adopt no model, so they passed, and only the search failed.

## The workaround here

The saga lists the outcome behind `S.suspend`, which carries no `tag` and no `cases`, and decodes the same:

```ts
outcome: S.suspend((): S.Codec<PassOutcome, PassOutcome.Encoded> => PassOutcome).pipe(
  S.annotateKey({ description: "How the pass ended" })
)
```

Any later block that lists a raw tagged union (a saga's result, an input) falls into the same trap.

## What a fix would change

Recognise a class by `tag` only when the value is not an Effect Schema (`Schema.isSchema`), or by a brand the
library's own constructors set. Then no schema a model lists changes what another union is taken for.
