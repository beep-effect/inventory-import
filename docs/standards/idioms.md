---
type: Standard
title: Emptiness tests, module headers and list methods
description: Every emptiness test that is not a rule on data is a predicate of effect/Array or effect/String, every module opens with a JSDoc header, never a // comment, and every list method the type-check misses is an effect/Array call; each held by a law that refuses every place outside a named exception.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

My rules, 2026-11-29 (goals/idiom-rules, I2 and I3; the first rule, I1, is SF-10 in
[schema-first.md](schema-first.md)). A reader sees what a test means from its name, not from a number compared with
zero, and learns what a module is for and what not to break from the first lines of the file, in the form the docs
tools read.

In the examples, `A` is `effect/Array` and `Str` is `effect/String`.

These are the idiom *rules*: laws that refuse an edit. The idiom *hints* and *indexes* from beep-effect are another
thing that shares the word. `bun run beep hook schema-idiom` hints at a schema field named like a richer value, and
`bun run beep schema-idioms` and `bun run beep effect-idioms` look up the Schema index and the Effect module index.
After its existing checks pass, `bun run beep hook idioms` also suggests filter APIs for three shapes in TypeScript:
a mapped collection of Options immediately compacted, consecutive parsers returning on a present reading, and
multiple directory exclusions on one path. The [three filter traits](../../explorations/traits/decisions/2026-12-04-effect-filter-idioms.md)
describe when the suggestion fits. These hints and the indexes only advise and fail no law; the one exception is each index's `index --check`, which exits non-zero when the
committed index is stale (decision of 2026-11-29, "effect idioms", in `explorations/ideal-architecture/DECISIONS.md`).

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

The law (`empty-checks:check`, in `bun run check`) refuses a `.length`, `A.length(…)`
or `Str.length(…)` compared with `0` (or with `1` by `>=` or `<`) either way round, one negated, one that is the test
of an `if`, a `?:`, a `while`, a `do … while` or a `for`, an operand of `&&` or `||`, or the value of `Boolean(…)`, and
any `===`, `!==`, `==` or `!=` with the literal `""`. An optional chain (`xs?.length`) counts the same. It reads
syntax only, so its line names both predicates; the type-check refuses `Str.isEmpty` on an array, so a wrong pick
cannot pass.

Check: `bun run beep laws empty-checks`

## ID-2. A module opens with a JSDoc header, never a `//` comment

The header follows beep-effect's form (`.patterns/jsdoc-documentation.md` there): a lead paragraph that says what the
module is for and the one thing a reader must not break, then `@packageDocumentation`. It carries no `@since`: no
doc block does while no package is versioned ([documentation.md](documentation.md), DOC-5).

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

The law (`module-headers:check`, in `bun run check`) reads the first comment of each
file, past a hashbang and those directives, before any statement. In any file, a `//` or a `/* */` comment there is
refused, and so is a comment placed after an opening `"use client"`. In a source module, no comment there is refused,
and so is a JSDoc block with no `@packageDocumentation`, which is either a header missing its tag or the doc of the
first declaration. A test is a file under a `test/`, `tests/` or `__tests__/` folder or one named `*.test.*` or
`*.spec.*`; a configuration file is one named `*.config.*`; the vendored ui components are
`packages/foundation/ui-system/ui/src/components/` and `packages/foundation/ui-system/ui/src/hooks/`. Everything
else is a source module.

Check: `bun run beep laws module-headers`

## ID-3. A list method the type-check does not flag is still an `effect/Array` call

My rule, 2026-11-29 ("native array and string methods" in `explorations/ideal-architecture/DECISIONS.md`). The
type-check's `preferEffectArray`, `preferEffectString` and `preferEffectRecord` already refuse `.map`, `.filter`,
`.find`, `.join`, every string method and `Object.keys` everywhere, the screens included. They leave these list
methods alone, so this rule names them:

| Instead of | Write |
| --- | --- |
| `xs.includes(x)` | `A.contains(xs, x)` |
| `xs.slice(n)`, `xs.slice(0, n)`, `xs.slice(-n)`, `xs.slice(0, -n)` | `A.drop(xs, n)`, `A.take(xs, n)`, `A.takeRight(xs, n)`, `A.dropRight(xs, n)` |
| `xs.at(i)`, `xs.at(-1)` | `A.get(xs, i)`, `A.last(xs)` (each an `Option`) |
| `xs.indexOf(x)`, `xs.lastIndexOf(x)` | `A.findFirstIndex(xs, (y) => y === x)`, `A.findLastIndex(…)` (each an `Option`) |
| `xs.sort(compare)` | `A.sort(xs, order)`, with an `Order`: a copy, so use its result |
| `xs.reverse()` | `A.reverse(xs)` |
| `xs.concat(ys)` | `A.appendAll(xs, ys)` |
| `Array.from(it)`, `Array.from({ length: n }, f)`, `Array.of(a, b)` | `A.fromIterable(it)`, `A.makeBy(n, f)`, `A.make(a, b)` |

Mutation (`push`, `splice`, `pop`, `shift`), `.length` and indexing are outside the rule: they have no twin that
keeps the code's cost and meaning. A `Uint8Array` of a file's bytes keeps its own methods, which `effect/Array` does
not cover; the three files that scan bytes are the law's named exceptions, and a fourth is my decision.

The law (`native-arrays:check`, in `bun run check`) refuses a call of one of those
eight methods on any value, and `Array.from(…)` or `Array.of(…)`, through an optional chain too. It reads syntax only:
the string methods of the same names never reach it, since the type-check refuses them first. It does not read a call
on a namespace import (`A.sort(…)`, `Str.slice(…)`), on a tagged union's guards (`ViewChange.guards.sort(change)`,
whose keys are case names) or on a computed member, nor a plain `.mjs` script. It reads the vendored ui components
as well.

Check: `bun run beep laws native-arrays`

## The laws' lists

Each law reads every code file git would commit but `.agents/`, `.codex/`, `scratchpad/`, `vendor/` and the files
beep-effect's kit holds by their hashes. All three read the vendored ui components as well.
No law has a ledger: the sweep of goals/idiom-rules emptied the first two and deleted them, and `native-arrays:check`
came in with none, so every place is refused. The lists left are the named exceptions in each law's source
(`emptyChecksSpec` and `nativeArraysSpec` in `packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts`), each
a file with its number of places and its reason. `empty-checks:check` names two, each a `.length` on a value that is
neither a list nor a text (an item's measured length in `CellReading.rules.ts`, a `MutableList`'s count in csv's
`internal/machine.ts`); `native-arrays:check` names three, the files that scan a `Uint8Array` of a file's bytes. A file
holds exactly its number, so one place fixed is a lower number to write. Adding one is Benjamin's decision ("idiom
rules, round three" and "native array and string methods, round two" in `explorations/ideal-architecture/DECISIONS.md`).

Given files (`bun run beep laws empty-checks <file>…`, `laws module-headers <file>…`, `laws native-arrays <file>…`),
each law reads only those. That is how the Claude Code edit hook (`bun run beep hook idioms`) answers an edit at once,
with the line and what to write.

## ID-4. Use Effect values throughout temporal logic

Decode an instant into `DateTime.Utc` and an elapsed interval into `Duration.Duration` where their encoding enters
the program. Choose the codec by the declared unit. `S.DateTimeUtcFromMillis` reads epoch milliseconds.
A stored allowance day uses a count of UTC days. For a resolved civil date, validate the calendar day, hold UTC
midnight, and format with `DateTime.formatIsoDateUtc`. Keep unresolved input available for review.

Compare UTC instants with the DateTime order. `DateTime.distance(start, end)` yields a signed duration.
Use `Effect.timed` for an operation measured on one process's monotonic clock. Retain duration precision until the
external consumer specifies its units and rounding. The [reference inventory](../../goals/canonical-effect-time/API.md)
lists the installed constructors and codecs. The edit hook advises on arithmetic and ordering over time projections and native clock readings. The public kernel Instant requires a valid ISO date-time with an explicit zone, and encodes canonical UTC text.
The [temporal trait](../../.agents/traits/temporal-values-stay-canonical.md) covers values whose meaning depends on their callers.

Judged: the reviewer

## ID-5. Count dictionary keys with effect/Record

Use `R.size(ledger)` for the number of own enumerable string keys.
The typed law `bun run beep laws record-counts` resolves the imported
operations and the argument in its TypeScript project. It recognizes
`R.keys(ledger).length`, `A.length(R.keys(ledger))` and
`pipe(ledger, R.keys, A.length)`, including renamed imports. It leaves
native Object calls to preferEffectRecord and emptiness tests to ID-1.
Keep the keys when the caller needs their names. Counting entries can
invoke getters, so the law leaves that choice to the author.

The edit hook suggests checking read order before replacing an entries
snapshot with R.collect or a spread update with R.set. Keep a snapshot
when processing one property can change the next. Keep a spread when
evaluating the new value before the copy could change an old value.

Check: `bun run beep laws record-counts`
