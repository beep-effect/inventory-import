---
type: Plan
title: "Identity, plan"
description: The steps of the identity goal, from the package and the law to a sweep for each workspace and the close, with their status.
---

# Plan

[SPEC](SPEC.md) holds the objective, the law's eight rules and the acceptance; the
[brief](../../explorations/identity/BRIEF.md) holds the sketch. The numbers in the sweeps' rows are those of
`scratchpad/experiments/identity/law-fix/MEASURE.md`, made at `7adebfed` by a prototype written before the last
three rounds of decisions: run the census on `main` as it then is before a sweep, and trust its count over the
row. Status is `todo`, `doing`, `done` or `dropped`. Each step is one pull request from `main`.

## The steps that build

| # | Step | What it does | Status |
| --- | --- | --- | --- |
| 1 | The package | See "Step 1" below. | done |
| 2 | The law, the fix and the kernel | See "Step 2" below. | done |

### Step 1

- `bun run beep create-package` makes an owned package named `@beep/identity-next` (the family that fits a
  foundation modeling package; `docs/standards/new-packages.md`). Its `src/Identity.ts` is
  `scratchpad/experiments/identity/Identity.ts`; its tests are the cases of the experiment's `scenarios.ts`,
  `scenarios.test.ts` and `types.test-d.ts` that need only Effect. The probe composer the tests use lives under
  `test/`, since the package itself declares nothing and has no `src/internal/identity.ts`.
- The scenarios that use `LiteralKit` or a domain block, and the cases of `rewrites/` worth keeping, become tests
  of a package that already depends on `@beep/schema` and `@alchemy.run/domain`: after the close `@beep/schema`
  depends on this package, so a dev dependency back would be a cycle. The step picks the package and says which
  in its history file.
- `Identity.ts`'s one compiler claim is already `unsafeAssert<Annotated<Schema>>(rebuilt, "<reason>")` from
  `@beep/unsafe-assert`; the step adds its one entry to the package's `ledgers/unsafe-asserts.json`, with the
  reason word for word.
- `bun run check` passes with the package read by every law, and `bun run format` has run on its files (the
  formatter does not read the scratchpad, and two lines of `types.test-d.ts` are over 120 characters). The
  experiment's `Identity.ts` was read by the laws' own readers for dual, readonly, defaults, literal-aliases and
  module headers, each finding nothing; the exports, internals and boundaries laws were not run on it, since they
  depend on the package's layout. `scenarios.ts` was written as a scratch file: read as a test of a package, one
  generator in it has no return type (`:292`) and its eight schema classes declare no `Encoded` side.
- The pointer's `term`, `path` and `noTerm` keys are declared to Effect's annotations in `@beep/vocabulary`'s
  `Pointer.ts`, with the types its helpers return (`string`, `LiftPath<string, string, string>`,
  `NoTermRead.Encoded`), as `rewrites/value-schemas/kernel/Terms.augment.ts` does in the experiment. An
  augmentation is global: a first attempt at `path` with a looser type broke kernel files.
- `docs/standards/identity.md` is written, and `docs/standards/index.md` lists it.
- Nothing imports the package yet.

### Step 2

- `Laws/Identity.check.ts` with `Laws/internal/identityCode.ts`, to the eight rules of the SPEC, with a fixture
  test of each rule and the sceptic's bypass cases (`scratchpad/experiments/identity/law-audit/bypass.test.ts`)
  as its controls. `bun run beep laws identity` is the check, a task of the tooling package's `turbo.json` and so
  part of `bun run check`; `--write` is the fix, `--tests` the fix's mode for `test/`, `--census` the count. The
  law covers a package whose `identity.ts` is made with the new composer.
- `@beep/identity-next` becomes a dependency of every owned workspace that will have an `identity.ts`, in this one
  pull request, with what `bun run beep config-sync` derives: one change to `bun.lock`, and no sweep makes another.
- The tools that match today's method names learn the new ones beside them: `Laws/internal/shapesCode.ts:633-637`,
  `SchemaIdioms/SchemaIdiomHints.rules.ts:97`, `Laws/internal/ontologyTermsCode.ts:356-364`,
  `Laws/internal/internalsCode.ts`, and `Laws/ShapeRules.check.ts:301`'s message.
- `create-package` writes the new line and a first test asserting `$I.id("Smoke")` is `<npm name>/Smoke`; its
  `composerOf`, `composeLine` and `pascal` go, and its four tests are updated. The four-word limit on a package
  name goes with the old composer that needed it, unless it has another reason.
- `Document.rules.ts` shortens both forms of component name, and `Security.test.ts` refuses any that starts with
  `_`.
- `packages/kernel` is converted, `src` and `test`, and is the first covered package. Every test in the
  repository that asserts one of its identifiers is updated
  (`apps/inventory/test/server/RefusalLines.test.ts:74`, and what
  `rg '@beep/inventory/kernel/' apps packages -g '!**/src/**'` finds), with `docs/qa/QA.md`'s quoted log lines.
- The form package gains the test that no form message carries an identifier.
- The documents and skill references that show how a schema, a service or a block is named are rewritten to the
  three verbs, each with one line saying a package not yet swept still uses the old composer:
  `docs/building.md`, `docs/patterns.md`, `docs/laws.md` (which also gains the law), `docs/standards/shapes.md`,
  `engineering.md`, `effect-imports.md`, `schema-first.md`, `schema-first-development-prompt.md`, `README.md`, and
  the references of the `schema-first-development`, `effect-first-development` and `crispen` skills under
  `.agents/skills/` (never a copied `SKILL.md`).

Step 2 needs step 1 merged.

## The sweeps

One package a pull request, each from `main` with step 2 merged. Rows 3 to 13 first, in any order and in
parallel; then rows 14 to 29 in the table's order, by the work left for a person. A sweep, in order:

1. `bun run beep laws identity --census` for the package, and compare its count of declarations with a search of
   the package's `src` for the constructors of SPEC rule 5. A difference is a hole in the law: stop, and repair
   the law first in its own pull request.
2. `bun run beep laws identity --write`, then `--write --tests`.
3. `bun run format -- <the files changed>`.
4. `bun run beep laws identity`. For each name given twice, put a prefix on the written literal
   (`$I.id("ItemState")` for `class State` of `Item.state.ts`); for each name that differs, write the declaration's
   name. No class or const is renamed.
5. Write each missing description: the first sentence of the declaration's doc comment, or one sentence from its
   fields and callers where it has none.
6. Delete the sentence "its identity is the one it had in ..." where the fix replaced a segment.
7. Update every test in the repository that asserts one of the package's identifiers or `Expected <Name>`
   (`rg '<the package's old root>/' apps packages docs -g '!**/src/**'`).
8. Type-check and run the package's tests. A type error the fix caused is repaired in the fix, in its own pull
   request first, never by hand here.
9. For `packages/catalog/domain` and `packages/usage/domain`: run the package's proof, and show that
   `git diff origin/main...HEAD -- <its lock file>` prints nothing.
10. The pull request's body lists the descriptions written (those with no doc comment under their own heading),
    the names settled, and the identifiers other tests asserted. The sweep adds
    `history/<date>-<package>.md` and leaves this file alone.

A sweep that passes a day, or whose fix leaves more than its row says, stops and writes what it found to
`history/<date>-<package>.md`; the other sweeps go on.

The columns are files the fix changes in `src`, test files that import the package's composer today, and what is
left for a person as descriptions / names that differ / names given twice.

| # | Package | Files | Tests | For a person | Status |
| --- | --- | --- | --- | --- | --- |
| 3 | `packages/access/contract` | 14 | 1 | none | done |
| 4 | `packages/access/domain` | 16 | 1 | none | done |
| 5 | `packages/drivers/better-auth` | 7 | 2 | none | done |
| 6 | `packages/drivers/d1` | 5 | 4 | none | done |
| 7 | `packages/drivers/openrouter` | 7 | 1 | none | done |
| 8 | `packages/foundation/browser/browser` | 1 | 1 | none | done |
| 9 | `packages/foundation/modeling/csv` | 11 | 1 | none | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 10 | `packages/foundation/modeling/vocabulary` | 4 | 1 | none | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 11 | `packages/foundation/ui-system/form` | 7 | 3 | none | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 12 | `packages/infra` | 10 | 0 | none | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 13 | `packages/usage/contract` | 4 | 0 | none | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 14 | `packages/foundation/primitive/observability` | 3 | 2 | 1 / 0 / 0 | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 15 | `apps/model` | 7 | 0 | 1 / 0 / 0 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 16 | `packages/usage/domain` | 13 | 0 | 1 / 0 / 0 | done [notes](history/2026-12-03-catalog-and-usage-sweeps.md) |
| 17 | `packages/access/web` | 20 | 1 | 1 / 0 / 0 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 18 | `packages/foundation/modeling/xlsx` | 14 | 3 | 1 / 1 / 0 | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 19 | `packages/access/host` | 11 | 3 | 0 / 1 / 2 | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 20 | `packages/ontology` | 13 | 6 | 2 / 0 / 2 | done [notes](history/2026-12-03-additional-workspace-sweeps.md) |
| 21 | `packages/client` | 16 | 0 | 5 / 0 / 0 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 22 | `packages/foundation/ui-system/ui` | 15 | 0 | 4 / 0 / 1 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 23 | `packages/review` | 83 | 2 | 4 / 3 / 0 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 24 | `packages/catalog/web` | 35 | 0 | 7 / 0 / 0 | done [notes](history/2026-12-03-catalog-web-sweep.md) |
| 25 | `apps/inventory` | 22 | 0 | 14 / 0 / 0 | done [notes](history/2026-12-03-app-and-browser-sweeps.md) |
| 26 | `packages/catalog/host` | 19 | 0 | 14 / 1 / 3 | done [notes](history/2026-12-03-catalog-and-usage-sweeps.md) |
| 27 | `packages/catalog/contract` | 89 | 0 | 14 / 2 / 2, and one hand-written check identifier | done [notes](history/2026-12-03-catalog-and-usage-sweeps.md) |
| 28 | `packages/tooling/tool/cli` | 162 | 2 | 8 / 5 / 14 | done [notes](history/2026-12-03-repo-cli.md) |
| 29 | `packages/catalog/domain` | 233 | 0 | 14 / 12 / 16 | done [notes](history/2026-12-03-catalog-and-usage-sweeps.md) |

Notes on single rows:

- 3: `Session/values/Membership.value.ts` spreads `noTerm("screen")` into its record, which needs step 1's
  declaration of that key.
- 16 and 29: the `CurrentActor` key keeps its literal, and the sweep adds the test that pins it.
- 17: `Access/AccessForms.runtime.ts` passes a const (`formPressFailedTag`) as an error's tag and name; the law
  wants the literal in both places.
- 19, 20 and 27, and the kernel in step 2: four checks written in their schema's chain under the schema's name
  (`StagePassword`, `NonBlankSecret`, `HeaderLine`, `NfcText`) lose the name, as a check carries none; the wire
  sides of `Instant` and `UnitCost` keep theirs.
- 24 waits for `goals/ui-grammar` step 12, which moves catalog-web's files into module folders and which
  `goals/public-surface` holds catalog-web pull requests for: read both plans first.
- 25: the composer is `apps/inventory/src/internal/identity.ts`, added to the includes of the web, server and CLI
  type-check projects; `apps/inventory/cli/src` imports it, and the two trees share one set of names. Check
  first that the boundaries law lets `cli/src` import it, and that `goals/ui-grammar` step 13 is not moving the
  same files.
- 26: `Answerer.adapter.ts`'s class is built in a function over a generic codec and stays there; its struct takes
  `$I.annotate("AiAnswer", ...)` in place of the hand-written `identifier`.
- 27: five declared schemas carry `toCodecArbitrary` or `toEquivalence` beside a hand-written identifier (`Cost`,
  `CountedResult`, `DecisionParts` here; `GeneratedWorkbook` and `ConfirmWriteFields` in row 29). Each keeps its
  keys and takes its name through `$I.annotate`.
- 28: the CLI gets its own `identity.ts` in place of `$RepoCliId` from `@beep/identity/packages`, which 161 of its
  `src` files and `test/support/hookIO.ts` import. It waits for `goals/root-scripts` step 5, which rewrites the
  same command files. The law's own fixtures are strings and are not read.
- 29: the schema class `Row` of `Reading/values/Row.value.ts` takes a prefixed name, since the aggregate `Row`'s
  name is a stream id. All 106 blocks are in this package and `packages/usage/domain`.

`packages/foundation/testing/test-throw` and `packages/foundation/typing/unsafe-assert` declare nothing and get
no `identity.ts`.

## The close

| # | Step | What it does | Status |
| --- | --- | --- | --- |
| 30 | The close | See "Step 30" below. | done [notes](history/2026-12-03-owned-identity-package.md) |

### Step 30

- The vendored `packages/foundation/modeling/identity` is deleted whole (`vendor.json`, `src`, `test`, `ledgers`,
  `README.md`), and `VendorSubset.data.ts` drops it from `packages`, `entries`, `tests` and `testRewrites`.
  `@beep/identity-next` moves to that folder and takes the name `@beep/identity`: the import line of each
  `identity.ts`, each `package.json` dependency and `bun.lock` change. Its `README.md` is an owned package's.
- `Curie` and `VocabShape` move to `@beep/vocabulary`; the two tests that import `@beep/identity/Vocab`
  (`packages/ontology/test/Pointers.test.ts`, `packages/foundation/modeling/vocabulary/test/Pointer.test.ts`)
  import them from there.
- `defect` becomes `src/Defect.ts`, a `local` file of the vendored `@beep/utils`, exported as `./Defect`.
  `Laws/Throw.check.ts`'s `kitDefectFile`, `Throw.test.ts`, `Try.test.ts` and `docs/standards/no-throw.md` name
  the new path.
- `@beep/schema` and `@beep/utils` each get a `local` `src/internal/identity.ts`. `VendorSubset.data.ts` gains 16
  source patches, each with its reason (13 files that call the old composer, 3 more that only import `defect`),
  a rewrite for each copied test that asserts an identifier, and the specifiers the patched files now import in
  `allowedOutside`.
- `.oxlintrc.assertions.jsonc`, `.fallowrc.jsonc` and what `bun run beep config-sync` derives lose the old
  package's entries.
- The law's rule about covered packages is deleted. It reads every owned workspace and refuses one that declares
  something without an `identity.ts`.
- The tools' matchers for the old method names and their tests, and the OpenAPI shortening's `_beep_` form, are
  deleted. The line "a package not yet swept still uses the old composer" leaves each document, and
  `docs/standards/internals.md`, `imports.md`, `new-packages.md`, `docs/architecture.md` and
  `docs/upstream-internals-of-the-vendored-packages.md` are brought in line.
- The scratchpad experiment is removed (Benjamin, 2026-12-03: "Once we've completed the goals. Lets remember to
  remove the scratchpad experiment."): `bun run beep scratch graduate identity --to <the package's Identity.ts>
  --learned "<one line>"` deletes `scratchpad/experiments/identity/` and leaves its line in `scratchpad/LOG.md`.
  What of `law/`, `law-fix/` and `rewrites/` is worth keeping has moved into a package before then; the rest goes
  with the folder.

Step 30 needs every sweep merged.

## Benjamin's

- Merging steps 1, 2 and 30: each hands back its pull request's address and waits for him. A sweep merges
  through the gate when green at the pushed head (`bun run beep pr merge <n> --wait --head <sha>`), as
  [he decided](../../explorations/identity/decisions/2026-12-03-sweeps-merge-through-the-gate.md).
- Row 24's release from `goals/public-surface`'s hold.

## Blocker

None. Step 1 can start.

## Choices made along the way

None yet. A choice a step makes is written to `history/<date>-<step>.md` and linked here by the plan's owner.
