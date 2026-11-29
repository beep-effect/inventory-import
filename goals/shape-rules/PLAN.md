---
type: Plan
title: Shape rules, plan
description: The order of the shape-rules work, from the standards and the laws to a sweep by package, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rules, the objective and the acceptance. Status is one of `todo`, `doing`, `done`.
Progress is each law's ledger shrinking. A package is done when no ledger names it.

Steps 0 to 3 merged in pull request #97. Steps 4 and 5 are on branch `shape-rules/sweep`, rebuilt on main after main
moved the catalog's and access's values into files of their own.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet | agent | done |
| 1 | Open questions answered and written in the decision log (all six, 2026-11-29) | Benjamin | done |
| 2 | Standards: R1 to R6 written with their checks; SF-9 amended; `docs/laws.md` names each law | agent | done |
| 3 | Laws, each with today's ledger and tests: `service-shape:check` (R1), `fn-return:check` (R2), `dual:check` widened (R3), `schema-types:check` (R4, R5), `opaque-structs:check` (R6), and the generated `Encoded` drift test | agent | done |
| 4 | Worked example by hand: `Answerer`, from Benjamin's edits on main; the rest of `packages/catalog/host` and `packages/catalog/model` are lanes of step 5 | agent | done |
| 5 | Lanes, a package each: catalog contract and web; access; usage; drivers; kernel; foundation outside the hashed kit; ontology; review; client; infra; patches; `apps/model`; `apps/inventory`; tooling last, since it holds the laws | volume pool, then agent | done |
| 6 | Agents and hooks: `backend.md`, `effect-code-writer`, `domain` told the rules; the edit hook names a new break | agent | done |
| 7 | Close: ledgers empty and deleted, `bun run check:full`, the messy sample seen on screen, the closing note | agent | done |

Not steps, and Benjamin's throughout: merging each pull request.

Step 3 goes before any sweep, so a count cannot rise while the sweep runs. In step 5, R4 and R5's `typeof X.Type` to
`X` rewrite is a script a package. R6 goes before R4 and R5 in each package, since a struct that becomes a class
drops its `export type X` line; the type-check finds its `X.make` call sites. R1, R2 and R3 are hand work, because a return type and a dual's two signatures
are written, not derived.

## Current blocker

None. What is left is Benjamin's: merging wave C4 (`shape-rules/wave-c4-inventory`) and the three fallow follow-ups
(#181, #187, #191).

## Closing note (2026-11-29)

Every rule of R1 to R6 now holds without a ledger. `bun run beep laws places .` finds 0 places: from 1,729 on the
morning of 2026-11-29 (2,469 when the laws first counted). The five shape-rule ledgers and `dual.json` are deleted on
`shape-rules/wave-c4-inventory`. Each law's spec has no ledger (`ledger: O.none()`), so a place outside its named
exceptions fails `bun run check`. `readonly.json` stays, because it belongs to another law. The edit hook
(`laws shapes`) reads each edited file against the exceptions alone. `laws lower` says "0 files lowered in 0 ledgers".

The waves: C1 #136; C2 `apps/model` #150, catalog domain #158, tooling #176; C3 catalog host and web #174; C4
`apps/inventory`, which is the closing pull request. "Shape rules, round seven" names the last four R1 exceptions, the
`apps/inventory` server layers and test twins that `Layer.succeed` an inline middleware. Benjamin chose the
recommendation. The fallow audits of C2 and C3 named duplication and complexity the waves brought in. #181, #187 and
#191 take them out, or say why each one that is left stays.

Checked on `shape-rules/wave-c4-inventory` after main's merge (#175, #176, #177, #179, #182):

- `bun run check:full`: 147 of 147 tasks.
- On a scratch branch (`scratch/encoded-drift`, deleted after), `StagedRow`'s written-out `Encoded` had `rowNumber`
  changed from `number` to `string`. `packages/catalog/contract`'s check then failed in its generated drift test
  (`rowNumber: "Expected: number, Actual: string"`).
- `git diff origin/main -- '**/*.lock.json' bun.lock` is empty.
- A scratch file holding one untyped generator failed `fn-return:check`, and the hook named it ("1 new breaks in 1
  files"). It was then removed.
- The messy sample, seen on screen. The dev server ran from this worktree on port 5181 with its own fresh database
  (`bun run db:reset`), and was stopped after.
  - "Use items_messy.csv" read 200 rows: 20 values fixed, Ready 155, Needs a decision 24, Cannot import 21. The total
    line read "155 to import: Stock value $40,259,038.27, EA 135,602, BX 87,424, KG 32,687, M 33,705, L 8,804".
  - "Import 155, skip 45" opened "Import 155 items?", and "Import 155 items" confirmed it.
  - The result screen read "Imported items_messy.csv", with Not imported 45, Imported 155, Already there 0 and All 200.
    Each of the 45 rows named its column and value (row 19: "Quantity on hand "12.5" is not a whole number.").
  - Items read "155 items".
  - The stored rows: 155 `item` rows in `org_prairie`, quantity 298,222 (the five unit totals added up), stock value
    40,259,038.27. `importOutcome` holds created 155 and notImported 45.

Not checked: the hosted preview of the closing pull request.

## Where step 5 stood

Before the last waves, on `shape-rules/sweep`, with `bun run check` passing: the laws' sweep tools (`laws places`, `laws lower`), the
lane brief ([LANE.md](LANE.md)), each law's named exceptions, and the lanes for foundation, client, kernel, drivers,
ui, patches and ontology, each at none. The first lanes for access, usage and review were written against main's
old layout and are redone on the new one.

Places left on 2026-11-29 (`bun run beep laws places packages` and `apps`): 1,729. Tooling 521, catalog model 299,
`apps/inventory` 158, catalog host 121, catalog contract 121, catalog web 111, review 80, access host 73, `apps/model`
73, access model 67, infra 48, usage model 35, access contract 14, usage contract 4, access web 4. By law: fn-return
663, schema-types 513, opaque-structs 240, service-shape 178, dual 135.

Exceptions, answered in "shape rules, round five" (Benjamin chose the recommendation each time): the four
middleware layers (access's `Identity` and usage's `Session` twins) and `InfraStage` are R1 exceptions, and the three
rules of `Allowance.transition.ts` whose source `Usage.lock.json` stores are R2 exceptions. "Round six" adds the 20
rules of the catalog's five `*.transition.ts` files whose source `Catalog.lock.json` stores (R2), and four more
`Session` middleware layers in catalog domain's tests and `apps/model` (R1).

Wave C1 (catalog contract, access, usage, review, infra) merged as #136, and wave C2's `apps/model` lane as #150
("shape rules, round six" names its two `Session` middleware layers, as #163). The rest of wave C2 is two pull requests from
main after #130's rename: `shape-rules/wave-c2-catalog` (catalog domain at none; the ten `decide`s are dual with
`Catalog.lock.json` unchanged) and
`shape-rules/wave-c2-tool` (the tooling CLI at none).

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

His `Answerer` edits were the stash entry "WIP on main: 85affe6f" on 2026-11-29. Step 4 read them with
`git stash show -p` and never popped it; the worked example carries them.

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
- Benjamin's answers on `X.make`, the exceptions and the drift test's reach are "shape rules, round four" in the
  decision log, since main already holds a "round three" on private schemas and errors.
- Step 6's hook is `.claude/hooks/shapes.sh`, beside `defaults.sh`: `bun run beep laws shapes <file>` reads the
  edited file with the six swept laws and names it when it holds more places than its ledger and exceptions allow
  (a third of a second). `effect-code-writer` is Benjamin's own agent in his home folder, not this repository's: its
  rules section was added there, so the change is not in this pull request.
