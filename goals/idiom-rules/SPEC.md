---
type: Goal
title: Idiom rules
description: "Three rules Benjamin set on 2026-11-29 for how code says a list or a text is empty and how a module documents itself: an emptiness constraint on data is a schema's check at its boundary, every other emptiness test is an effect/Array or effect/String predicate, and a module opens with a JSDoc header in beep-effect's form, never a // comment. Each rule is held by a law whose ledger only falls and is met by every package, with no change to what the code does."
status: done
from: explorations/ideal-architecture
---

# Idiom rules

On 2026-11-29 Benjamin set three rules, pointing at
`packages/access/host/src/PeopleStore.adapter.ts:149`, `packages/foundation/ui-system/ui/src/components/data-table/data-table-state.ts:104`
and `packages/catalog/model/src/Import/Imports.handler.ts:1-3` as examples. His words and his answers are in the
decision log (see Decisions below). [PLAN.md](PLAN.md) has the order of the work, who does each part and where it
stands.

## The rules

**I1. An emptiness rule on data is a schema check, made at the boundary where the data comes in.** When the code
tests a list or a text for emptiness because that data must not be empty (a payload, a stored row, a file's
reading, a config value), the schema says so and decodes it once:

```ts
// a list that must hold one at least
export const Recipients = S.NonEmptyArray(Email)
// or, when the type stays ReadonlyArray
export const Tags = S.Array(Tag).check(S.isNonEmpty())
// a text that must hold something
export const Label = S.NonEmptyString
export const Name = S.String.check(S.isNonEmpty())
```

After that line the code trusts the type (`NonEmptyReadonlyArray<A>` or the checked schema's type) and tests nothing
again, as SF-3 to SF-5 already ask for absence and defaults. I1 has no law of its own, because whether a test
guards a rule on the data or branches on a result only a reader can tell. I2's law flags every raw test, so each
one is looked at once in the sweep and either moves into a schema under I1 or becomes I2's predicate.

**I2. Every other emptiness test is a predicate from `effect/Array` or `effect/String`.**

| Instead of | Write |
| --- | --- |
| `xs.length === 0`, `!xs.length`, `A.length(xs) === 0` | `A.isReadonlyArrayEmpty(xs)` |
| `xs.length > 0`, `xs.length !== 0`, `xs.length >= 1`, `xs.length` as a condition | `A.isReadonlyArrayNonEmpty(xs)` |
| `s.length === 0`, `s === ""`, `!s.length` | `Str.isEmpty(s)` |
| `s.length > 0`, `s !== ""`, `s.length` as a condition | `Str.isNonEmpty(s)` |

`A.isReadonlyArrayNonEmpty` narrows to `NonEmptyReadonlyArray<A>`, so `A.headNonEmpty` and the other non-empty
functions need no `Option` after it. A mutable array takes the same `Readonly` predicate, which accepts an `Array`,
and `readonly:check` moves mutable arrays to `ReadonlyArray` anyway. A comparison with `""` counts as an emptiness test (Benjamin, round one). Counts other
than zero and one (`xs.length === 2`, `a.length === b.length`) are outside I2.

**I3. A module opens with a JSDoc header, never a `//` comment.** The header follows beep-effect's form
(`.patterns/jsdoc-documentation.md` there): a lead paragraph that says what the module is for and the one thing a
reader must not break, then `@packageDocumentation`. It carries no `@since`: decision 18 of
`explorations/module-taxonomy` keeps `@since` to the exports of a model's block files (Benjamin, round one).

```ts
/**
 * The import and item endpoints. The one thing a reader must not break: the browser never sends a row to write.
 * `commit` reads the staged file back from storage and runs the same pure `review` the screen ran, so a row the
 * screen refused cannot be written by a crafted request.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
```

Every source module we wrote has one (round one). A test, a config file (`vite.config.ts`, `vitest.config.ts`) or a
vendored component may go without one, but if it has a header, the header is JSDoc. The header comes first in the
file. Only a hashbang or a tool's directive comment (`// @ts-…`, `/// <reference …>`, `// oxlint-…`) may come
before it. A `"use client"` directive comes after it.

## What is there today

Counted on `main` at `62379396` by a throwaway reader over `oxc-parser`'s tree. It read 1,179 committed `.ts`, `.tsx`
and `.mts` files under `packages/` and `apps/`, leaving out the 90 files the kit manifests hash. `vendor/` is not
under those roots. These counts are the reader's, not the laws'. The laws count again in step 3.

| Rule | Today |
| --- | --- |
| I2, `.length` | 407 places in 122 files: 386 compared with zero, 10 negated, 10 used as a condition, 1 compared with one. Of them, 371 are in `src` and 36 in tests; 109 are in the vendored `packages/foundation/ui-system/ui/src/components` and `hooks` |
| I2, `""` | 219 comparisons in 112 files, found with `rg` (which did not leave out the hashed kit); 33 are in the vendored ui components |
| I3, a `//` header | 618 files (382 `src`, 236 tests); 38 are vendored ui components |
| I3, no header | 340 files: 101 of our own source modules must gain one; 78 vendored components, 31 config files and 130 tests may stay without |
| I3, a first JSDoc block with no `@packageDocumentation` | 17 files. It is a header missing its tag or the doc of the first declaration; step 3's law tells them apart |
| I3, already in form | 204 files, none with `@since` |

Most places are in a few packages. Length tests: `packages/foundation/ui-system/ui` (115), `packages/tooling/tool` (94),
`packages/catalog/web` (55), `packages/catalog/model` (52), `packages/review` (40), `packages/foundation/modeling` (17).
`//` headers: `packages/catalog/model` (175), `packages/catalog/contract` (70), `packages/tooling/tool` (47),
`packages/foundation/ui-system/ui` (44), `packages/catalog/web` (40), `packages/foundation/modeling` (34). Every other package has
between 1 and 27.

The vendored components keep Stage D, the type-check exception that turns every Effect language-service rule off
(`docs/laws.md`). This goal's laws read those components anyway, because Benjamin's array example is one of them
(`data-table-state.ts`). Its rules join the type-check exceptions only if he says so.

## Objective

- I1 to I3 are written in the standards, each with its check. `docs/building.md`, "Comments and documentation",
  says JSDoc where it says a file opens with its decision.
- I2 and I3 are each held by a law in `bun run check`. Each law has a ledger that only falls and is compared with
  main's, as the other ledgers are.
- Every ledger is empty and deleted. No package, app or test breaks a rule outside a named exception.
- Every emptiness test the sweep keeps as code was first read against I1. The places that moved into a schema are
  listed in PLAN.md.
- The agents that write code here (`.claude/agents/backend.md`, `frontend.md`, `domain.md`) are
  told the rules and the laws. The Claude Code edit hook names a broken rule as a file is written, as `defaults.sh`
  does for the defaults law.

## Non-goals

- No change to what the code does or what a person sees. An I1 move that would change what someone sees is a
  product decision: it goes to Benjamin and stays I2 until he answers. One example is a decode that now refuses an
  empty list where the screen used to show a message.
- No model lock file changes (`packages/catalog/model/test/Catalog.lock.json` and the others). A schema that gains a
  check under I1 in a model is a lock change, so it is put to Benjamin first.
- Vendored code under `vendor:check` stays as it is: the files the kit manifests hash under `packages/foundation/`
  and the Alchemy packages under `vendor/`. The agent skills (`.agents/`, `.codex/`) and the scratchpad are left too,
  as the shapes laws leave them (`shapesLeftOut`).
- Length tests other than zero and one, and `S.isMinLength(n)` for n above one, are outside this goal.
- No `@since`, `@category` or Example added to a module header, and no doc rewritten beyond turning `//` into JSDoc,
  except for writing the 101 missing headers.

## Constraints

- Branches and worktrees go under `.claude/worktrees/<lane>`, never on `main` (`CLAUDE.md`, "How we work").
- `bun run check:changed` before every commit, `bun run check` before every push. Each commit leaves the app working.
- A law lands with today's ledger before any package is swept, so the counts only fall from then on.
- Converting a `//` header is mechanical: the same words go into a `/** … */` block with `@packageDocumentation`. It
  is done by a script, run once for each package and then deleted. The 101 missing headers are written by hand,
  because their lead says what the module is for. I2's rewrite is hand work: each place is read against I1 first,
  and whether it tests a string or an array is decided by its type, which the type-check confirms.
- Model routing follows `~/.claude/CLAUDE.md`. Package lanes are bounded volume work, so they go to the volume pool
  first. Each lane commits and hands back. The session that owns the branch pushes and opens the pull request.

## Answered, Benjamin's

Round one, 2026-11-29 ("idiom rules, round one" in the decision log). He chose the recommendation each time.

- **Every source module we wrote has a header.** The 618 `//` headers become JSDoc, and the 101 of our own source
  modules with none get one written. Vendored components, configs and tests may go without a header, but if they
  have one it is JSDoc.
- **No `@since` in a module header.** It is a lead and `@packageDocumentation`, as the 204 existing headers are.
  Decision 18 stands.
- **A comparison with `""` is under I2.** It becomes `Str.isEmpty` or `Str.isNonEmpty`, and the same law reads it.

## Acceptance

- [x] `docs/standards/` states I1 to I3, each with its check. `docs/building.md` is amended for I3. `docs/laws.md`
      and `docs/commands.md` name each law. `bun run docs:check` passes.
- [x] `bun run beep laws` lists `empty-checks:check` (I2) and `module-headers:check` (I3), each in `bun run check`.
      Each has a test in `packages/tooling/tool/cli/test/` that refuses a broken case and passes a good one.
      Covered: a `.length` compared with zero, negated and used as a condition, `A.length`, `""`, a `//` header, a
      missing header in `src`, and a header after `"use client"`.
- [x] Every ledger for these laws is empty and deleted. `bun run check` passes with none of them.
- [x] PLAN.md lists each place that moved into a schema under I1, with its schema.
- [x] `bun run check:full` passes. `git diff main -- '**/*.lock.json'` is empty, or names only a lock change
      Benjamin approved.
- [x] The messy sample stores 155 items through Confirm, and the result screen, the Items table and the stored rows
      agree, seen on screen. Nothing a person sees changed.
- [x] `.claude/agents/backend.md`, `frontend.md` and `domain.md` state the rules and name the
      laws. The edit hook refuses a new break and gives the line to write instead.
- [x] PLAN.md says what was done, what was checked and what was not.

## Decisions

- [2026-11-29 — idiom rules: emptiness tests and module headers](../../explorations/ideal-architecture/DECISIONS.md)
- [2026-11-29 — idiom rules, round one: which modules need a header, `@since`, comparisons with `""`](../../explorations/ideal-architecture/DECISIONS.md)
- [2026-11-29 — idiom rules, round two: where I1 is numbered, which files need a header](../../explorations/ideal-architecture/DECISIONS.md)

Opened from his three rules of 2026-11-29. [Opening record](../../explorations/ideal-architecture/DECISIONS.md).
