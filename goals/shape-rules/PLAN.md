---
type: Plan
title: Shape rules, plan
description: The order of the shape-rules work, from the standards and the laws to a sweep by package, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rules, the objective and the acceptance. Status is one of `todo`, `doing`, `done`.
Progress is each law's ledger shrinking. A package is done when no ledger names it.

Branch `docs/shape-rules-goal`, from `main` at `214b9477`, holds this packet. Each later step has its own branch.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet | agent | done |
| 1 | Open questions answered and written in the decision log (all six, 2026-11-29) | Benjamin | done |
| 2 | Standards: R1 to R6 written with their checks; SF-9 amended; `docs/laws.md` names each law | agent | done |
| 3 | Laws, each with today's ledger and tests: `service-shape:check` (R1), `fn-return:check` (R2), `dual:check` widened (R3), `schema-types:check` (R4, R5), `opaque-structs:check` (R6), and the generated `Encoded` drift test | agent | done |
| 4 | Worked example by hand: `Answerer` first, from Benjamin's edits on main, then the rest of `packages/catalog/host` and `packages/catalog/model` | agent | todo |
| 5 | Lanes, a package each: catalog contract and web; access; usage; drivers; kernel; foundation outside the hashed kit; ontology; review; client; infra; patches; `apps/model`; `apps/inventory`; tooling last, since it holds the laws | volume pool, then agent | todo |
| 6 | Agents and hooks: `backend.md`, `effect-code-writer`, `domain` told the rules; the edit hook names a new break | agent | todo |
| 7 | Close: ledgers empty and deleted, `bun run check:full`, the messy sample seen on screen, the closing note | agent | todo |
| — | Merging each pull request | Benjamin | — |

Step 3 goes before any sweep, so a count cannot rise while the sweep runs. In step 5, R4 and R5's `typeof X.Type` to
`X` rewrite is a script a package. R6 goes before R4 and R5 in each package, since a struct that becomes a class
drops its `export type X` line; the type-check finds its `X.make` call sites. R1, R2 and R3 are hand work, because a return type and a dual's two signatures
are written, not derived.

## Current blocker

None. Step 4 is next.

## Where steps 2 and 3 stand

Both are on branch `shape-rules/standards-and-laws`, one pull request, since a standard that names a law which does
not exist yet would say what is not so. R1 to R3 are [shapes.md](../../docs/standards/shapes.md) (SH-1 to SH-3); R4
to R6 amend SF-9 in [schema-first.md](../../docs/standards/schema-first.md); `docs/laws.md` and `docs/commands.md`
name each law.

The ledgers, as the laws first counted them (in `packages/tooling/tool/cli/ledgers/`):

| Law | Rule | Places | Files |
| --- | --- | --- | --- |
| `service-shape:check` | R1 | 267 | 82 |
| `fn-return:check` | R2 | 790 | 231 |
| `dual:check`, `dual-generators.json` | R3 | 190 | 77 |
| `schema-types:check` | R4, R5 | 927 | 219 |
| `opaque-structs:check` | R6 | 295 | 112 |
| `encoded:check` | the drift test | no ledger: every package's file is current or it fails | |

Checked: each law's test (`packages/tooling/tool/cli/test/ShapeRules.test.ts`) refuses a broken case and passes a
good one; each law passes over the tree with its ledger; the counting script that wrote the ledgers gave the old
`dual` reader's two files, as main's `dual.json` holds. A drifted `Encoded` (one field's type changed in
`EncodedFinding`) failed the cli package's type-check, and passed again once restored: done by hand on the branch,
not on a scratch branch. Not checked: `bun run check:full`.

## Benjamin's edits on main

His `Answerer` edits are no longer in the primary clone's working copy: on 2026-11-29 they are the stash entry
"WIP on main: 85affe6f" (`stash@{0}` then). Step 4 reads them from it with `git stash show -p` and never pops it.

## Choices made along the way

- The goal comes from `explorations/ideal-architecture`, as `defaults-at-boundaries` did: these are code rules for the
  packages that exploration designed. They need no brief of their own.
- R3 widens `dual:check` and its ledger (`packages/tooling/tool/cli/ledgers/dual.json`). It is not a second law,
  because one rule on duals is cheaper to read than two.
- R3's wider count has a ledger of its own, `dual-generators.json`, under the same `dual:check`: main's `dual.json`
  would refuse the 77 files the wider reader adds as files added. It counts only what the older reader does not.
- A layer of plain values that needs no Effect is written `Layer.sync(X, () => { … })`, so SH-1's members are named
  inside it; a `Layer.succeed(X, { … })` with an inline object breaks R1.
- R4 reads exported schemas only: one that is not exported has no name to export its types under. A schema is a chain
  from a capitalised member of the file's `effect/Schema` (or `S.suspend`), or one annotated with `annoteSchema` or
  `.annotate`.
- R5 reads `S.Opaque`, `S.Class`, `S.TaggedClass` and `S.TaggedError` classes. A library's blocks (`Domain.Command`,
  `Domain.Event`, `Model.Class`) are its own and not read; they would be a question for Benjamin if he wants them.
- R4's per-case types of a tagged union are not counted by the law; the ban on `typeof X.cases.Model.Type` holds
  them.
- The drift test compares with `typeof X.Encoded` because Effect's language service refuses
  `S.Codec.Encoded<typeof X>` (`preferSchemaTypeProperty`); `schema-types:check` leaves alone exactly the
  `expectTypeOf<X.Encoded>().toEqualTypeOf<typeof X.Encoded>()` comparison.
