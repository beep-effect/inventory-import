---
type: Standard
title: Emptiness tests and module headers
description: Every emptiness test that is not a rule on data is a predicate of effect/Array or effect/String, and every module opens with a JSDoc header, never a // comment; each held by a law that refuses every place outside a named exception.
tags: [effect, engineering]
status: draft
---

My rules, 2026-11-29 (goals/idiom-rules, I2 and I3; the first rule, I1, is SF-10 in
[schema-first.md](schema-first.md)). A reader sees what a test means from its name, not from a number compared with
zero, and learns what a module is for and what not to break from the first lines of the file, in the form the docs
tools read.

In the examples, `A` is `effect/Array` and `Str` is `effect/String`.

These are the idiom *rules*: laws that refuse an edit. The idiom *hints* and *indexes* from beep-effect are another
thing that shares the word. `.claude/hooks/schema-idiom.sh` hints at a schema field named like a richer value, and
`bun run beep schema-idioms` and `bun run beep effect-idioms` look up the Schema index and the Effect module index.
They only advise and never fail a check (decision of 2026-11-29, "effect idioms", in
`explorations/ideal-architecture/DECISIONS.md`).

## ID-1. Every other emptiness test is a predicate of `effect/Array` or `effect/String`

First ask SF-10's question: is the test there because the data must not be empty? Then it belongs in the schema. Any
other emptiness test, one that branches on a result the code just computed, is a predicate:

| Instead of | Write |
| --- | --- |
| `xs.length === 0`, `!xs.length`, `A.length(xs) === 0` | `A.isReadonlyArrayEmpty(xs)` |
| `xs.length > 0`, `xs.length !== 0`, `xs.length >= 1`, `xs.length` as a condition | `A.isReadonlyArrayNonEmpty(xs)` |
| `s.length === 0`, `s === ""`, `!s.length` | `Str.isEmpty(s)` |
| `s.length > 0`, `s !== ""`, `s.length` as a condition | `Str.isNonEmpty(s)` |

`A.isReadonlyArrayNonEmpty` narrows to `NonEmptyReadonlyArray<A>`, so `A.headNonEmpty` and the other non-empty
functions need no `Option` after it. A mutable array takes the same `Readonly` predicate. A comparison with `""` is an
emptiness test too. Counts other than zero and one (`xs.length === 2`, `a.length === b.length`) are outside the rule.

```ts
const inserted = yield* store.insert(rows)
if (A.isReadonlyArrayNonEmpty(inserted)) {
  const first = A.headNonEmpty(inserted)
}
```

Check: `bun run beep laws empty-checks` (`empty-checks:check`, in `bun run check`) refuses a `.length`, `A.length(…)`
or `Str.length(…)` compared with `0` (or with `1` by `>=` or `<`) either way round, one negated, one that is the test
of an `if`, a `?:`, a `while`, a `do … while` or a `for`, an operand of `&&` or `||`, or the value of `Boolean(…)`, and
any `===`, `!==`, `==` or `!=` with the literal `""`. An optional chain (`xs?.length`) counts the same. It reads
syntax only, so its line names both predicates; the type-check refuses `Str.isEmpty` on an array, so a wrong pick
cannot pass.

## ID-2. A module opens with a JSDoc header, never a `//` comment

The header follows beep-effect's form (`.patterns/jsdoc-documentation.md` there): a lead paragraph that says what the
module is for and the one thing a reader must not break, then `@packageDocumentation`. It carries no `@since`
(`explorations/module-taxonomy`, decision 18, keeps `@since` to the exports of a model's block files).

```ts
/**
 * An organization's people on D1. The rule not to break: an organization never ends up without an admin, and the
 * check and the write are one statement, so two admins demoting each other at the same moment cannot both succeed.
 *
 * @packageDocumentation
 */
import { D1 } from "@beep/d1/D1"
```

Every source module we wrote has one. A test, a tool's configuration file or a vendored ui component may go without
one, but if it has a header, the header is JSDoc. The header comes first in the file: only a hashbang or a tool's
directive comment (`// @ts-…`, `/// <reference …>`, `// oxlint-…`, `// eslint-…`) may come before it. A
`"use client"` directive comes after it.

Check: `bun run beep laws module-headers` (`module-headers:check`, in `bun run check`) reads the first comment of each
file, past a hashbang and those directives, before any statement. In any file, a `//` or a `/* */` comment there is
refused, and so is a comment placed after an opening `"use client"`. In a source module, no comment there is refused,
and so is a JSDoc block with no `@packageDocumentation`, which is either a header missing its tag or the doc of the
first declaration. A test is a file under a `test/`, `tests/` or `__tests__/` folder or one named `*.test.*` or
`*.spec.*`; a configuration file is one named `*.config.*`; the vendored ui components are
`packages/ui/src/components/` and `packages/ui/src/hooks/`, Stage D of the type-check (`docs/laws.md`). Everything
else is a source module.

## The laws' lists

Each law reads every code file git would commit but `.agents/`, `.codex/`, `scratchpad/`, `vendor/` and the files
beep-effect's kit holds by their hashes, and reads the vendored ui components as well. Neither has a ledger: the
sweep of goals/idiom-rules emptied both and deleted them, so every place is refused. The one list left is
`empty-checks:check`'s named exceptions in its source (`emptyChecksSpec` in
`packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts`), each a file with its number of places and its
reason: today two, each a `.length` on a value that is neither a list nor a text (an item's measured length in
`CellReading.rules.ts`, a `MutableList`'s count in csv's `internal/machine.ts`). A file holds exactly its number, so
one place fixed is a lower number to write. Adding one is Benjamin's decision ("idiom rules, round three" in
`explorations/ideal-architecture/DECISIONS.md`).

Given files (`bun run beep laws empty-checks <file>…`, `laws module-headers <file>…`), each law reads only those. That
is how the Claude Code edit hook (`.claude/hooks/idioms.sh`) answers an edit at once, with the line and what to
write.
