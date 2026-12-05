---
type: Standard
title: Misused spread
description: No spread copies what it loses, a class instance's prototype, an iterable's items or a string's characters; a class instance is copied with Struct.assign, and a check that reads every file's types holds it.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

A spread is written only where it copies everything the value is. Three kinds lose something without a word:

- **A class instance**, a Schema class most of all: `{ ...item, quantity: 8 }` keeps the own fields and drops the
  prototype, its getters and methods. Copy it with Effect's named merge, `Struct.assign` from `effect/Struct`, then
  make the class again from the result: `Item.make(Struct.assign(item, { quantity: 8 }))`. It copies the same own
  fields the spread did, so nothing else changes
  ([the decision](../../explorations/ideal-architecture/decisions/2026-12-05-a-class-instance-is-copied-with-struct-assign.md)).
- **An iterable in an object**: `{ ...new Set([1, 2]) }` is `{}`. Write what was meant: `A.fromIterable(set)` for its
  items, or `A.append(list, item)` for a longer list.
- **A string in an array**: `[..."ab"]` splits on code points, where `"ab".length` counts UTF-16 units. Write
  `Str.split(text, "")` for a text of known characters (the three in the code were ASCII), or `A.fromIterable(text)`
  where code points are meant.

`Struct.assign`'s type is its own merge of the two, so it does not reduce for a type parameter or spread over a wide
union. Where a function must keep a generic signature (`withProblem<Row extends ReviewRow>`), write
`Object.assign({}, row, { standing })`: the same own fields, typed as an intersection. For a union with a match of its
own, copy in each case (`ReviewActEntry.match(entry, { Waiting: (w) => Struct.assign(w, { act }), … })`). A plain
object literal spread into another (`{ ...defaults, ...options }`) is not a class instance and passes.

## The check

`bun run beep laws misused-spread`, part of `bun run check`. It is oxlint's `typescript/no-misused-spread`, an error,
with every other category off (`.oxlintrc.misused-spread.jsonc`), on the engine every typed law runs, `tsrs-lint`. It
reads every code file git would commit, the scratchpad included: unlike [deprecated APIs](deprecated-apis.md), an
experiment copies a class the same way the package it graduates into will. `.agents/` is left out by name in the law
(`leftOut`): the agent skills' code, copied as published and run by no part of the app; the check says so each time it
passes.

```
packages/use/src/Use.ts:6:25  Using the spread operator on class instances will lose their class prototype.
```

It also fails, as [deprecated APIs](deprecated-apis.md) does and with the same reading:

- **A profile that is anything but the one rule as an error**: an `allow` list on the rule, an `overrides`,
  `ignorePatterns` or `extends` entry, a second rule, or the rule at `warn` or `off`. Nothing is checked, and it says
  where the profile differs.
- **A comment that turns the rule off**, in any file it reads: `oxlint-disable` or `eslint-disable`, for a line, the
  next line or the file, that names `no-misused-spread` or names no rule at all.
- **A file oxlint passed over**: it read fewer files than it was handed.

A code file no tsconfig includes, outside the scratchpad, is refused by the deprecated law, which reads those files with
the same projects; this one does not say it twice. The scratchpad's code is in its own `tsconfig.json`.

Its answer is kept by Turborepo on the same inputs as the deprecated law's, with the scratchpad's code and
`scratchpad/package.json` added.

## What it cannot see

The rule reads spread syntax only, so `Object.assign({}, item)` written where `Struct.assign` fits passes: that is a
matter for review.
