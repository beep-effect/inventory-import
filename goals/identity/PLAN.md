---
type: Plan
title: "Identity, plan"
description: The steps of the identity goal, from the package and the law to a sweep for each workspace and the close, with their status.
from: explorations/identity
---

# Plan

[SPEC](SPEC.md) holds the objective, the law's eight rules and the acceptance; the
[brief](../../explorations/identity/BRIEF.md) holds the sketch. The numbers in the sweeps' rows are those of
`scratchpad/experiments/identity/law-fix/MEASURE.md`, made at `7adebfed` by a prototype written before four of the
decisions: run the census command on `main` as it then is before a sweep, and trust its count over the row. Status
is `todo`, `doing`, `done` or `dropped`. Each step is one pull request from `main`.

## The steps that build

| # | Step | What it does | Status |
| --- | --- | --- | --- |
| 1 | The package | `Identity.ts` and its tests move from the experiment into `packages/foundation/modeling/identity` as a local file of the still-vendored package, offered as `@beep/identity/Identity`; the vendor record and its check learn a local export. The pointer's `term` and `path` keys are declared to Effect's annotations in `@beep/vocabulary`'s `Pointer.ts`. `docs/standards/identity.md` is written, and `docs/standards/index.md` lists it. Nothing imports the new file yet. | todo |
| 2 | The law, the fix and the kernel | `Laws/Identity.check.ts` with `internal/identityCode.ts`, to the eight rules of the SPEC, with a fixture test of each rule and the sceptic's bypass cases (`law-audit/bypass.test.ts`) as its controls; `identity:check` in `bun run check`, `identity:fix`, and a census command, all on the CLI's `bin.main.ts`. The law covers a package whose `identity.ts` is made with the new composer. The tools that match today's method names learn the new ones beside them (the lines are in research 05 and 08). `create-package` writes the new line. `Document.rules.ts` shortens both forms of component name, and `Security.test.ts` refuses any that starts with `_`. `packages/kernel` is converted and is the first covered package. `docs/laws.md` gains the law. | todo |

Step 2 needs step 1 merged. If the vendor record cannot take a local export without more than a small change,
step 1 puts the file in a new owned package under a provisional name instead, and the close renames it: say so in
the step's pull request and in the choices below.

## The sweeps

One package a pull request, any order within a group, each needing step 2 merged. A sweep: run the census; settle
the names given twice; `bun run identity:fix`; `bun run format` on the files it changed; write each missing
description from its declaration's doc comment and list them in the body; settle each name that differs; delete
the sentence "its identity is the one it had in ..." where the fix replaced a segment; update the tests that
assert an identifier or `Expected <Name>`; for a model package, run its proof and diff its lock. The columns are
files the fix changes, and what is left for a person as descriptions / names that differ / names given twice.

| # | Package | Files | For a person | Status |
| --- | --- | --- | --- | --- |
| 3 | `packages/access/contract` | 14 | none | todo |
| 4 | `packages/access/domain` | 16 | none | todo |
| 5 | `packages/drivers/better-auth` | 7 | none | todo |
| 6 | `packages/drivers/d1` | 5 | none | todo |
| 7 | `packages/drivers/openrouter` | 7 | none | todo |
| 8 | `packages/foundation/browser/browser` | 1 | none | todo |
| 9 | `packages/foundation/modeling/csv` | 11 | none | todo |
| 10 | `packages/foundation/modeling/vocabulary` | 4 | none | todo |
| 11 | `packages/foundation/ui-system/form` | 7 | none | todo |
| 12 | `packages/infra` | 10 | none | todo |
| 13 | `packages/usage/contract` | 4 | none | todo |
| 14 | `packages/foundation/primitive/observability` | 3 | 1 / 0 / 0 | todo |
| 15 | `apps/model` | 7 | 1 / 0 / 0 | todo |
| 16 | `packages/usage/domain` | 13 | 1 / 0 / 0 | todo |
| 17 | `packages/access/web` | 20 | 1 / 0 / 0 | todo |
| 18 | `packages/foundation/modeling/xlsx` | 14 | 1 / 1 / 0 | todo |
| 19 | `packages/access/host` | 11 | 0 / 1 / 2 | todo |
| 20 | `packages/ontology` | 13 | 2 / 0 / 2 | todo |
| 21 | `packages/client` | 16 | 5 / 0 / 0 | todo |
| 22 | `packages/foundation/ui-system/ui` | 15 | 4 / 0 / 1 | todo |
| 23 | `packages/review` | 83 | 4 / 3 / 0 | todo |
| 24 | `packages/catalog/web` | 35 | 7 / 0 / 0 | todo |
| 25 | `apps/inventory` | 22 | 14 / 0 / 0 | todo |
| 26 | `packages/catalog/host` | 19 | 14 / 1 / 3 | todo |
| 27 | `packages/catalog/contract` | 89 | 14 / 2 / 2, and one hand-written check identifier | todo |
| 28 | `packages/tooling/tool/cli` | 162 | 8 / 5 / 14 | todo |
| 29 | `packages/catalog/domain` | 233 | 14 / 12 / 16 | todo |

Notes on single rows:

- 16 and 29: the `CurrentActor` key keeps its literal, and the sweep adds the test that pins it.
- 19, 20 and 27, and the kernel in step 2: four checks written in their schema's chain under the schema's name
  (`StagePassword`, `NonBlankSecret`, `HeaderLine`, `NfcText`) lose the name, as a check carries none; the wire
  sides of `Instant` and `UnitCost` keep theirs.
- 24 waits on `goals/public-surface`'s hold on catalog-web pull requests (ui-grammar step 12): check that goal's
  plan first.
- 25: the composer is `apps/inventory/src/internal/identity.ts`, added to the includes of the web, server and CLI
  type-check projects; `apps/inventory/cli/src` imports it, and the two trees share one set of names.
- 26: `Answerer.adapter.ts`'s class built in a function is hoisted to the module.
- 28: the CLI gets its own `identity.ts` in place of `$RepoCliId` from `@beep/identity/packages`, which 163 of its
  files import. Its 14 names given twice are settled first. The law's own fixtures are strings and are not read.
- 29: the 16 names given twice are settled first, with a prefix (`ItemState` for `State` in `Item.state.ts`); the
  schema class `Row` of `Reading/values/Row.value.ts` takes a prefixed name, since the aggregate `Row`'s name is a
  stream id. All 106 blocks are in this package and `packages/usage/domain`.

`packages/foundation/testing/test-throw` and `packages/foundation/typing/unsafe-assert` declare nothing; they get
their `identity.ts` at the close.

## The close

| # | Step | What it does | Status |
| --- | --- | --- | --- |
| 30 | The close | `@beep/identity` leaves the vendor sync: `vendor.json`, `Id.ts`, `packages.ts`, the RDF modules and their tests are deleted, and `Identity.ts` is the package. `Curie` and `VocabShape` move to `@beep/vocabulary`; `defect` moves to where its seven callers are. `VendorSubset.data.ts` gains the 13 source patches that put `@beep/schema` and `@beep/utils` on the new API, and a rewrite for each copied test that asserts an identifier. The two workspaces that declare nothing get their `identity.ts`. The law's rule about covered packages is deleted, and it requires `identity.ts` everywhere. The tools' matchers for the old method names, and the OpenAPI shortening's `_beep_` form, are deleted. The standards that describe the old composer are rewritten (`schema-first.md`, `schema-first-development-prompt.md`, `internals.md` PS-14, `imports.md`, `new-packages.md`, `no-throw.md`, `architecture.md`). `bun run scratch:graduate identity`. | todo |

Step 30 needs every sweep merged.

## Blocker

None. Step 1 can start.

## Choices made along the way

None yet.
