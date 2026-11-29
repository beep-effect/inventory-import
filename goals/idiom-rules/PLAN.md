---
type: Plan
title: Idiom rules, plan
description: The order of the idiom-rules work, from the standards and the two laws to a sweep by package, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rules, the objective and the acceptance. A step's status is `todo`, `doing` or `done`.
Progress shows as each law's ledger shrinking. A package is done when no ledger names it.

This packet is on branch `docs/idiom-rules-goal`, cut from `main` at `62379396`. Each later step gets its own
branch.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet | agent | done |
| 1 | Open questions answered and written in the decision log (round one, all three, 2026-11-29) | Benjamin | done |
| 2 | Standards: I1 to I3 with their checks, I1 beside SF-3 to SF-5 in `schema-first.md`; `building.md`'s "Comments and documentation" amended for I3; `docs/laws.md` and `docs/commands.md` name each law | agent | todo |
| 3 | Laws, each with today's ledger and tests: `empty-checks:check` (I2, `.length` and `""`) and `module-headers:check` (I3), both `listedLaw`s over `oxc-parser`'s tree, as the shape-rules laws are | agent | todo |
| 4 | Worked example by hand: Benjamin's three files (`PeopleStore.adapter.ts`, `data-table-state.ts`, `Imports.handler.ts`), then the rest of `packages/access` | agent | todo |
| 5 | Header script: every `//` header becomes JSDoc, one package for each commit, then the script is deleted | agent | todo |
| 6 | Lanes, one package each, for I2 read against I1 and for the 101 missing headers: catalog model, contract, host and web; review; ui (its own pieces, then the vendored components); foundation outside the hashed kit; ontology; client; usage; drivers; kernel; infra; patches; `apps/model`; `apps/inventory`; tooling last, since it holds the laws | volume pool, then agent | todo |
| 7 | Agents and hooks: `backend.md`, `frontend.md` and `domain.md` told the rules; the edit hook names a new break | agent | todo |
| 8 | Close: ledgers empty and deleted, `bun run check:full`, the messy sample seen on screen, the closing note | agent | todo |
| — | An I1 move that changes what a person sees, or a model's lock file | Benjamin | — |
| — | Merging each pull request | Benjamin | — |

Step 3 comes before any sweep, so no count can rise while the sweep runs. Step 5 comes before step 6 so that a lane
writing a missing header does not also convert one: after step 5, every header the ledger names is a missing one.

## Current blocker

None. Step 2 is next.

## What the laws read

- **Files.** Every code file git would commit, except what the shapes laws leave out (`shapesLeftOut`: `.agents/`,
  `.codex/`, the scratchpad and `vendor/`) and the kit's hashed files (`leavesHashedKit`). The vendored ui
  components are read, unlike Stage D of the type-check. Benjamin's array example is one of them.
- **`empty-checks:check`.** A `.length` compared with `0`, or with `1` by `>=` or `<`, either way round. A
  `.length` negated, or used as the test of an `if`, a `?:`, a `while`, a `&&` or `||` operand or `Boolean(…)`. An
  optional chain (`xs?.length`) counts the same. `A.length(…)` and `Str.length(…)` compared the same way, and any
  `===`, `!==`, `==` or `!=` with the literal `""`. The law reads syntax only, so its words name both predicates. The
  type-check refuses `Str.isEmpty` on an array, so a wrong pick cannot pass.
- **`module-headers:check`.** The first comment in the file, past a hashbang and the directive comments I3 lets
  through. In any file, a `//` or a `/* */` there is a break. In a source module (not a test, not a config, not a
  vendored ui component), having no comment there is a break too, and so is a JSDoc block with no
  `@packageDocumentation` that documents the first declaration. Which paths count as tests and configs is fixed in
  step 3 and written here.

## How the sweep reads a place

For each place `empty-checks:check` names:

1. Is the test there because the data must not be empty (a payload, a stored row, a value from the file or the
   config)? Then it is I1: the schema where the data comes in gains `S.NonEmptyArray`, `S.NonEmptyString` or
   `.check(S.isNonEmpty())`, and the test is deleted. If the decode now refuses what the screen used to handle, or
   the schema is in a model with a lock file, stop and put it to Benjamin.
2. Otherwise it branches on a result the code just computed (as `PeopleStore.adapter.ts:149` does on the rows an
   insert returned). That is I2: the predicate replaces the test.

Each I1 move is listed below with its schema as the sweep makes it.

## I1 moves

None yet.

## Choices made along the way

- The goal comes from `explorations/ideal-architecture`, as `shape-rules` and `defaults-at-boundaries` do. These are
  code rules for the packages that exploration designed and need no brief of their own.
- I1 has no law. A syntactic reader cannot tell a rule on data from a branch on a result, and a reader that guessed
  would flag the wrong places. I2's law makes the sweep look at each test once, and PLAN.md records what it decided.
- One law reads both arrays and strings. The fix depends on the type, which a syntactic reader does not have, and
  the type-check catches a wrong pick.
- The counts in SPEC.md came from a throwaway `oxc-parser` reader run from the scratchpad, never committed. Step 3's
  laws count again and their ledgers are the record.
