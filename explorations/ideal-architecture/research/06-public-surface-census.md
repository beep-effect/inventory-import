---
type: Research
title: The public-surface census
description: Every workspace read by laws internals at f0c51c75 - each file classed as public, internal, test, vendored or generated, every break of the public-surface rules by rule and package, the type imports from internal/ read one by one, what fallow adds, and the count and one example behind each question that is Benjamin's.
---

# The public-surface census

Step 3 of [goals/public-surface](../../../goals/public-surface/PLAN.md). Written 2026-12-03 from the output of
`bun run beep laws internals --workspaces --files` at commit `f0c51c75` (the law's own commit, on `main` at
`1465c938`), with `node_modules` installed. The rules are the draft
[docs/standards/internals.md](../../../docs/standards/internals.md), PS-1 to PS-14. These counts replace the scout's
([history](../../../goals/public-surface/history/2026-12-03-scout.md)); where they differ, the reason is given.

To run it again:

```sh
bun run beep laws internals                      # what was read, a count for each rule, every break
bun run beep laws internals --rule self-import   # one rule's breaks
bun run beep laws internals --workspaces         # and a line for each workspace
bun run beep laws internals --files              # and a line for each file with its class
```

## What was read

35 workspaces and 2415 files under their `src/` and `test/` folders, and under `cli/src/` and `cli/test/` of
`apps/inventory`, which keeps its CLI beside its source: 1202 public, 167 internal, 872 test, 173 vendored, 1
generated. A file is the first of these that fits: a test (under `test/`, or named `.test.ts`),
generated (under a `generated/` folder), vendored (it opens "// Vendored from beep-effect", or sits in the kit's
`src/components` or `src/hooks`), internal (under an `internal/` folder of `src/`), public. So a vendored package's
internal files count as vendored: `@beep/identity`, `@beep/schema` and `@beep/utils` hold 7 such files between them.
`--files` prints the class of each of the 2415.

A second reader, an agent that did not write the law or this report, ran the law again and checked it against the
repository with `jq` and `rg` alone: every `package.json`, every key into `internal/`, the re-exports, the index
files, the nested folders, `identity.ts`, the readers of 9 keys, 8 of the leak rows and 7 of the files said not to
leak. It agreed with every count of the two tables below. It found four statements here that were wrong, now
corrected, and things the law did not read: `apps/inventory/cli` and a named key onto an index file, both of which
the law now reads, and those under "What the law does not read". A third reader then tried to refute the counts
behind each open question: it corrected the readers of the 15 keys (PS-2) and widened PS-7 from 4 exports to 11.

## Every workspace

Keys are the keys of `exports`; Pattern counts the keys with a `*` and a target; Null counts the keys whose target
is `null`.

| Workspace | Keys | Pattern | Null | Files | Public | Internal | Test | Vendored | Generated | Breaks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `apps/inventory` | none | 0 | 0 | 198 | 88 | 0 | 110 | 0 | 0 | no-exports 1, no-identity 1 |
| `apps/model` | 9 | 0 | 0 | 50 | 17 | 1 | 32 | 0 | 0 | reexported-internal 1, internal-name 1, no-identity 1 |
| `packages/access/contract` | 6 | 5 | 0 | 18 | 14 | 1 | 3 | 0 | 0 | undenied-internal 1 |
| `packages/access/domain` | 8 | 7 | 0 | 35 | 22 | 3 | 10 | 0 | 0 | undenied-internal 1, reexported-internal 2, internal-type-import 3 |
| `packages/access/host` | 13 | 0 | 0 | 30 | 10 | 6 | 14 | 0 | 0 | exported-internal 2, internal-name 1 |
| `packages/access/web` | 8 | 7 | 0 | 42 | 33 | 1 | 8 | 0 | 0 | undenied-internal 1 |
| `packages/catalog/contract` | 8 | 7 | 0 | 116 | 95 | 1 | 20 | 0 | 0 | undenied-internal 1, internal-name 1, no-identity 1 |
| `packages/catalog/domain` | 19 | 18 | 0 | 378 | 276 | 13 | 89 | 0 | 0 | undenied-internal 2, internal-type-import 1, nested-internal 1, no-identity 1, unexported-public 36 |
| `packages/catalog/host` | 22 | 0 | 0 | 57 | 17 | 19 | 21 | 0 | 0 | exported-internal 4, internal-type-import 1, no-identity 1 |
| `packages/catalog/web` | 33 | 1 | 0 | 225 | 46 | 38 | 141 | 0 | 0 | exported-internal 9, undenied-internal 1, index-key 1, barrel 1, internal-type-import 6, internal-name 7, no-identity 1 |
| `packages/client` | 7 | 5 | 0 | 63 | 34 | 0 | 29 | 0 | 0 | no-identity 1 |
| `packages/drivers/better-auth` | 9 | 0 | 0 | 27 | 8 | 3 | 16 | 0 | 0 | internal-type-import 1 |
| `packages/drivers/d1` | 5 | 0 | 0 | 18 | 4 | 1 | 13 | 0 | 0 | — |
| `packages/drivers/openrouter` | 6 | 0 | 0 | 12 | 6 | 3 | 3 | 0 | 0 | reexported-internal 1, internal-type-import 2, unexported-public 1 |
| `packages/foundation/browser/browser` | 3 | 2 | 0 | 14 | 6 | 1 | 7 | 0 | 0 | undenied-internal 1, stray-wildcard 2 |
| `packages/foundation/modeling/csv` | 8 | 0 | 0 | 22 | 7 | 9 | 6 | 0 | 0 | internal-type-import 3 |
| `packages/foundation/modeling/identity` | 14 | 0 | 0 | 25 | 0 | 0 | 10 | 14 | 1 | index-key 2, barrel 1, internal-type-import 1, internal-name 1, no-identity 1 |
| `packages/foundation/modeling/schema` | 13 | 0 | 0 | 24 | 1 | 0 | 8 | 15 | 0 | index-key 3, barrel 2, internal-name 1, nested-internal 2, no-identity 1, unexported-public 2 |
| `packages/foundation/modeling/utils` | 28 | 0 | 0 | 42 | 0 | 0 | 15 | 27 | 0 | index-key 2, barrel 13, reexported-internal 1, internal-type-import 2, internal-name 1, no-identity 1 |
| `packages/foundation/modeling/vocabulary` | 5 | 0 | 0 | 10 | 4 | 1 | 5 | 0 | 0 | — |
| `packages/foundation/modeling/xlsx` | 10 | 0 | 0 | 28 | 9 | 11 | 8 | 0 | 0 | internal-type-import 2 |
| `packages/foundation/primitive/observability` | 6 | 0 | 0 | 12 | 5 | 1 | 6 | 0 | 0 | — |
| `packages/foundation/primitive/types` | 7 | 0 | 0 | 6 | 0 | 0 | 1 | 5 | 0 | index-key 2, barrel 1, no-identity 1 |
| `packages/foundation/testing/test-throw` | 2 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | no-identity 1 |
| `packages/foundation/typing/unsafe-assert` | 2 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | no-identity 1 |
| `packages/foundation/ui-system/form` | 6 | 5 | 0 | 17 | 12 | 1 | 4 | 0 | 0 | undenied-internal 1 |
| `packages/foundation/ui-system/ui` | 122 | 6 | 0 | 187 | 50 | 0 | 25 | 112 | 0 | self-import 254, no-identity 1 |
| `packages/infra` | 10 | 0 | 0 | 27 | 10 | 3 | 14 | 0 | 0 | internal-name 2, unexported-public 1 |
| `packages/kernel` | 17 | 0 | 0 | 25 | 16 | 1 | 8 | 0 | 0 | — |
| `packages/ontology` | 1 | 0 | 0 | 40 | 19 | 3 | 18 | 0 | 0 | internal-name 1, unexported-public 19 |
| `packages/patches` | none | 0 | 0 | 37 | 0 | 0 | 37 | 0 | 0 | no-exports 1 |
| `packages/review` | 9 | 8 | 0 | 175 | 148 | 1 | 26 | 0 | 0 | undenied-internal 1 |
| `packages/tooling/tool/cli` | 2 | 0 | 0 | 420 | 225 | 44 | 151 | 0 | 0 | internal-type-import 46, nested-internal 1, no-identity 1, unexported-public 223 |
| `packages/usage/contract` | 4 | 3 | 0 | 8 | 4 | 1 | 3 | 0 | 0 | undenied-internal 1 |
| `packages/usage/domain` | 10 | 9 | 0 | 25 | 14 | 0 | 11 | 0 | 0 | no-identity 1, unexported-public 4 |

No workspace has a `null` key. The breaks of a vendored file are counted here and marked `(vendored)` in the law's
output.

## The breaks, rule by rule

| Rule | Standard | Places | Of them vendored |
| --- | --- | ---: | ---: |
| `no-exports` | PS-1 | 2 | 0 |
| `exported-internal` | PS-2 | 15 | 0 |
| `reachable-internal` | PS-3 | 0 | 0 |
| `undenied-internal` | PS-3 | 11 | 0 |
| `dead-key` | PS-4 | 0 | 0 |
| `stray-wildcard` | PS-4 | 2 | 0 |
| `index-key` | PS-5 | 10 | 9 |
| `barrel` | PS-5 | 18 | 17 |
| `reexported-internal` | PS-6 | 5 | 1 |
| `internal-type-import` | PS-7 | 68 | 3 |
| `internal-cycle` | PS-8 | 0 | 0 |
| `unexported-import` | PS-9 | 0 | 0 |
| `self-import` | PS-10 | 254 | 254 |
| `internal-name` | PS-12 | 16 | 3 |
| `nested-internal` | PS-13 | 4 | 2 |
| `no-identity` | PS-14 | 16 | 4 |
| `unexported-public` | candidate | 286 | 2 |

### PS-1, no `exports` field (2)

`apps/inventory` and `packages/patches`. `packages/patches` has no `src/`: its 37 files are tests.

### PS-2, a key opens a file under `internal/` (15)

Who reads each key, counted as files that import it:

| Key | Target | Its own tests | Other packages |
| --- | --- | ---: | --- |
| `@inventory/access-host/AuthOptions` | `internal/authOptions.ts` | 3 | `apps/model` 2, `apps/inventory` 4 |
| `@inventory/access-host/TestAccounts` | `internal/TestAccounts.ts` | 2 | `apps/inventory` 7 |
| `@inventory/catalog-host/ItemRow` | `internal/itemRow.ts` | 1 | none |
| `@inventory/catalog-host/AuditLine` | `internal/auditLine.ts` | 0 | none |
| `@inventory/catalog-host/ImportRows` | `internal/importRows.ts` | 5 | none |
| `@inventory/catalog-host/Pieces` | `internal/pieces.ts` | 2 | none |
| `@inventory/catalog-web/ImportWords` | `internal/format.tsx` | 3 | none |
| `@inventory/catalog-web/ItemText` | `internal/itemText.ts` | 1 | none |
| `@inventory/catalog-web/CellDrafts` | `internal/cellDrafts.ts` | 4 | none |
| `@inventory/catalog-web/Spreadsheet` | `internal/spreadsheet/index.ts` | 4 | `apps/inventory` 1 (a test) |
| `@inventory/catalog-web/SpreadsheetCsv` | `internal/spreadsheet/csv.ts` | 1 | `apps/inventory` 1 |
| `@inventory/catalog-web/SpreadsheetXlsx` | `internal/spreadsheet/xlsx.ts` | 1 | `apps/inventory` 1 |
| `@inventory/catalog-web/TableViewState` | `internal/view.ts` | 4 | none |
| `@inventory/catalog-web/Route` | `internal/route.ts` | 1 | `apps/inventory` 2 |
| `@inventory/catalog-web/AnsweredByWords` | `internal/answeredBy.ts` | 1 | `apps/inventory` 1 |

Seven keys are read by the package's own tests and by nothing else: catalog-host's `./ItemRow`, `./ImportRows` and
`./Pieces`, and catalog-web's `./ImportWords`, `./ItemText`, `./CellDrafts` and `./TableViewState`. An eighth,
catalog-host's `./AuditLine`, is read by nothing, as the scout said. The scout counted six test-only keys;
`./ItemText` and `./CellDrafts` are test-only too. The six host keys are step 6's. The nine of
catalog-web move with ui-grammar's step 12.

### PS-3, a pattern key and `internal/` (0 reached, 11 folders reachable)

No file under `internal/` is opened by a pattern key today: no internal file has a name a pattern key's target
fits. Eleven `internal/` folders in ten packages could be reached, because the package has a pattern key whose
target starts above the folder and no `null` key closes it: `access-contract`, `access-domain`, `access-web`,
`catalog-contract`, `catalog-domain` (two: `src/internal/` and `src/Review/internal/`), `catalog-web`,
`@beep/browser`, `@inventory/form`, `@inventory/review`, `usage-contract`. A file named `x.value.ts` put into any of
them would be public at once. Example: `packages/catalog/domain` exports `"./*.value": "./src/*.value.ts"`, so
`src/Review/internal/Row.value.ts` would resolve as `@inventory/catalog-domain/Review/internal/Row.value`.

Either check of question 2 closes all eleven. A `null` key for each folder is 11 lines of `package.json`. A refusal
of a kind ending inside `internal/` would today refuse 3 files outside the UI packages (below, PS-12) and needs no
key; but it holds only while every pattern key ends in a kind, and `@inventory/review`'s
`"./fixtures/*": "./test/fixtures/*.ts"` shows a pattern key need not.

### PS-4, keys by the family's rule (2)

`@beep/browser`'s `./*.browser` and `./*.runtime`: a foundation package of the kind `browser`, whose pattern keys no
law reads. `laws pattern-keys` reads the UI packages and `laws boundaries` a domain and a contract; this package is
neither to them. No exact key names a missing file anywhere.

### PS-5, `./index` keys and barrels (10 keys, 18 places)

Nine of the ten keys are vendored: `.` and `./index` of `@beep/identity`, `@beep/utils` and `@beep/types` (each
opens `src/index.ts`), and `@beep/schema`'s `./SchemaUtils/index`, `./SchemaUtils` and `./LiteralKit`, the last two
named keys onto a folder's index file. The tenth is catalog-web's `./Spreadsheet`, already counted under PS-2. The
scout's "four `./index` keys" counted only the keys spelled `index`.

Of the 18 barrel places, 17 are vendored: five index files (`identity`, `types`, `utils`, and `schema`'s
`LiteralKit/index.ts` and `SchemaUtils/index.ts`) and twelve `export * from "effect/…"` lines in `@beep/utils`
(`Array.ts`, `Bool.ts`, `Data.ts`, `DateTime.ts`, `Equal.ts`, `Number.ts`, `Option.ts`, `Predicate.ts`, `Record.ts`,
`Str.ts`, `Struct.ts`, `Utils.ts`), each a module that passes on an Effect module whole and adds to it. The one
that is ours is `packages/catalog/web/src/internal/spreadsheet/index.ts`, which ui-grammar's step 12 moves.

### PS-6, a public file re-exports from `internal/` (5 lines in 4 files)

- `apps/model/src/HostedModel.schema.ts:51`, from `./internal/ApiSegment.schema.ts`.
- `packages/access/domain/src/Access.memory.ts:23` and `:24`, from `./internal/memory.ts`.
- `packages/drivers/openrouter/src/OpenRouter.service.ts:39`, from `./internal/plan.ts` (types only).
- `packages/foundation/modeling/utils/src/Struct.ts:40`, from `./internal/StructPath.ts` (vendored).

### PS-7, internal types in public signatures

The law lists 68 statements in public files that import a type from `internal/`, 84 names in all (the scout's 44
were statements that are `import type` as a whole; the law also counts a name marked `type` inside an ordinary
import). By package: the CLI 46, catalog-web 6, access-domain 3, csv 3, openrouter 2, xlsx 2, `@beep/utils` 2
(vendored), catalog-domain 1, catalog-host 1, better-auth 1, `@beep/identity` 1 (vendored).

Each was read. A name counts as leaked when an exported declaration's own signature names it.

| Package | Export | Internal type it names | Note |
| --- | --- | --- | --- |
| `@beep/better-auth` | `makeBetterAuthClient` (`BetterAuthClient.service.ts:68`) | `BrowserClient` of `internal/browserClient.ts` | The scout's one confirmed leak |
| `@beep/openrouter` | `OpenRouterShape` (`OpenRouter.service.ts:61`) | `AnswerSchema`, `ModelAnswer` of `internal/plan.ts` | The same file re-exports both types (PS-6) |
| `@inventory/access-domain` | `AccessSeedInput` (`Access.memory.ts:41`) | `MemoryMembership` of `internal/memory.ts` | The same file re-exports it (PS-6) |
| `@beep/csv` | `recordsFromString` (`Csv.ts:494`) | `HeaderRow` of `internal/header.ts` | |
| `@inventory/catalog-web` | `liveReviewLines` (`LiveReview.atoms.ts:185`), `rowsOf` (`Upload.state.ts:83`), `Entry` (`Conversation.state.ts:47`) | `LineShown`, `ReaderProgress`, `ViewState` | A UI package: these move with ui-grammar's step 12 |
| `@beep/utils` (vendored) | `PathLookup` (`Struct.ts:127`), and `PathInput` re-exported | `internal/StructPath.ts` | For the upstream note |

A third reader then emitted the declarations of every workspace but the CLI, `apps/inventory` and `patches`, and
searched the public ones for `internal/`. That finds what the 68 cannot: a type that arrives through an ordinary
import. Seven more exports, outside the CLI, the UI packages and the vendored ones:

| Package | Export | Internal type it names |
| --- | --- | --- |
| `apps/model` | `ModelAddressParts` (`HostedModel.schema.ts:71`), `ServedApis` (`Model.route.ts:30`) | `ApiSegment` of `internal/ApiSegment.schema.ts` |
| `@inventory/access-domain` | `accessMemory` (`Access.memory.ts:58`), and the `memory` layers of `MemberDirectory.port.ts:79`, `PeopleStore.port.ts:173`, `AuditTrailStore.port.ts:48` | `AccessMemoryRef` of `internal/memory.ts` |
| `@inventory/catalog-domain` | `CatalogState` (`Catalog.memory.ts:79`) | The eight `Mem…` row types of `internal/memoryRows.ts` |

`AccessSeedInput` above also names `SeedAccount` and `MemoryAccount` of the same file. In all: 11 exports that name
17 internal types. Some of the types are re-exported by the public file that names them (`ApiSegment`,
`AccessMemoryRef`, `MemoryAccount`, `MemoryMembership`), so a consumer can name them; each is still declared under
`internal/`. The emit failed on some declarations of catalog's contract, domain and host (TS2527, TS7056); those
were read by hand, not exhaustively.

Not leaks, though the import is there: in `access-domain` (`Said`, `AccessMemoryState`), `catalog-domain`
(`Context`, `FileRow` in `Review.rules.ts`), `catalog-host` (`StorageFailure`), csv (`Step`, `Decoded`, `Prepared`,
`Ran`) and xlsx (`ReadRow`, `Opened`, `SheetEntry`) the type is named only by a `const` the file does not export.

The CLI is a case of its own. Its 46 statements name internal types in exported signatures
(`ListedSpec` in 19 exported `…Spec` values, `UiPackage`, `Node`, `ListedException`, `DefaultsKind`, `Silencing`,
`ModuleImport`). But the CLI exports two keys, `./package.json` and one other, so none of its `*.check.ts` files is
public to another package: they are public only by sitting outside `internal/`. Whether such a file's signature
counts is the question the candidate rule below asks.

What this reading cannot see:

- **A type that arrives through a namespace.** `@beep/identity`'s `Id.ts:907` exports
  `AnnotatedSchema = SchemaStatics.Preserved<Schema>`, where `SchemaStatics` is `import * as` of
  `internal/schemaStatics.ts`. It is vendored, and it is not among the 68.
- **A type that arrives through a value.** A public file that imports a class or a schema from `internal/` as a
  value and names it in a signature, or exports a value whose inferred type is internal, is not in the 68. Public
  files import several hundred names from `internal/` as values (the scout counted 611); nobody has read them.
- **fallow's `private-type-leaks` measures something else.** Run here with `node_modules`
  (`fallow dead-code --private-type-leaks`, fallow 3.52.0) it gives 662 findings: 567 in public files, 47 in
  internal files, 48 in tests. Each is an export whose signature names a type its own file does not export. A type
  under `internal/` is exported from its file, so fallow's rule passes every case in the table above. Turning it on
  would not check PS-7; it would ask that 662 file-local types be exported, which is another rule.

So the check of PS-7 has to be the law's, on types the type-checker resolves, or it stays a review question in
`docs/reviewing/`. That choice is Benjamin's (question 11 below).

### PS-8 and PS-9, cycles and unexported imports (0 and 0)

No internal file imports a public file that imports it back, counting imports that load a module. Sixteen pairs do
so with `import type` alone, which loads nothing (`catalog-host`'s `internal/importConfirm.ts` and
`ImportStore.adapter.ts`). `fallow architecture` with `node_modules` present
reports 0 circular dependencies, 0 re-export cycles and 0 package cycles (1769 entry points), which settles the
scout's worry that it under-counted without them. No import anywhere names a path of a workspace that its `exports`
does not open, tests included.

### PS-10, a package imported by its own name (254)

All 254 are in `@inventory/ui`'s `src/components` and `src/hooks`, the vendored shadcn files, which
[imports.md](../../../docs/standards/imports.md) IM-5 already exempts ("keep the aliases `components.json` writes").
No file of the kit that is ours, and no file of any other package's `src/`, imports its package by name. The scout's
290 counted lines, not statements. So question 9 has its answer in IM-5: the law should not count the vendored
folders, and nothing is left to ask.

### PS-12, names under `internal/` (16 are not camelCase, 3 of them vendored)

| Form | Files |
| --- | --- |
| PascalCase (10, 3 of them vendored) | `access-host` `TestAccounts.ts`; `catalog-contract` `Described.ts`; `catalog-web` `CellForms.tsx`, `SheetButton.tsx`, `SheetChooser.tsx`, `WhyFlagged.tsx`; `infra` `Secret.ts`; vendored `Segment.ts`, `SchemaId.ts`, `StructPath.ts` |
| A kind ending (6) | `apps/model` `ApiSegment.schema.ts`; `catalog-web` `QueuedReviewAct.schema.ts`, `dataTable.adapter.ts`, `reader.worker.ts`; `infra` `Deployment.config.ts`; `ontology` `ProcessResult.schema.ts` |

Of the 167 internal files that are ours, 13 are not one camelCase word and one is an index file (PS-5); the other 153
are camelCase. The seven of catalog-web move with ui-grammar's step 12. Outside the UI packages and the vendored ones,
six files are not camelCase: `TestAccounts.ts`, `Described.ts`, `Secret.ts`, `ApiSegment.schema.ts`,
`Deployment.config.ts`, `ProcessResult.schema.ts`. The scout's "nine files with kind endings" included three of
`access-web` that ui-grammar's step 11 has since moved.

### PS-13, nested `internal/` (4)

| Folder | Its module |
| --- | --- |
| `packages/catalog/domain/src/Review/internal` (3 files) | A folder: `Review/Review.rules.ts` and others are inside `Review/`, none beside it |
| `packages/tooling/tool/cli/src/commands/Laws/internal` (44 files) | A folder: `Laws/Laws.command.ts` is inside `Laws/` |
| `@beep/schema` `src/LiteralKit/internal` (vendored) | A folder: `LiteralKit/LiteralKit.schema.ts` |
| `@beep/schema` `src/SchemaUtils/internal` (vendored) | No file named for it at all; `SchemaUtils/index.ts` is its barrel |

None has Effect's form, `X.ts` beside `X/internal/`. Ours all sit inside a module folder, which is how every module
here is laid out (`Review/Review.rules.ts`).

### PS-14, `identity.ts` (16 workspaces have none)

`apps/inventory`, `apps/model`, `catalog-contract`, `catalog-domain`, `catalog-host`, `catalog-web`, the client,
`test-throw`, `unsafe-assert`, the kit, the CLI, `usage-domain`, and the four vendored packages. The scout's 17
counted `packages/patches`, which has no `src/`.

### The candidate rule: a file outside `internal/` that no key opens (286)

Counted outside the UI packages and the apps, where the standard already says private means "not exported".

| Package | Files | What they are |
| --- | ---: | --- |
| The CLI | 223 | Every command, check and schema: the package exports two keys and is run as `bun run beep` |
| `catalog-domain` | 36 | Files of kinds the registry closes for a domain: transitions, projections, queries, sagas, policies, decisions, unions, ids |
| `ontology` | 19 | Its rules, commands and data: the package exports one key and is run by a script (`bun src/bin.main.ts reason`) |
| `usage-domain` | 4 | Closed kinds again (`Allowance.state.ts`, `Allowance.transition.ts`, a rules file, a value) |
| `@beep/schema` (vendored) | 2 | `LiteralKit.schema.ts` and `LiteralKit.errors.ts`, reached through the folder's barrel |
| `@beep/openrouter` | 1 | `OpenRouter.metrics.ts` |
| `infra` | 1 | `InventoryLocal.stack.ts` |

So "what a package does not export lives under `internal/`" would move 40 files of the two domains whose privacy
the registry of kinds already states, and 242 files of two tools that export almost nothing. Only two files,
`OpenRouter.metrics.ts` and `InventoryLocal.stack.ts`, are plainly private files of an exact-key package sitting
outside `internal/`, and the second has a reader outside its package: the root's `package.json` runs it by its
path.

### What a pattern key leaves public (question 8)

A pattern key opens every file of its kind. Counted as files a pattern key opens, and of those the files no other
package imports:

| Package | Opened | Read by no other package | Of those, imported by its own tests |
| --- | ---: | ---: | ---: |
| `@inventory/review` | 146 | 99 | 63 |
| `catalog-domain` | 240 | 68 | 59 |
| `access-web` | 28 | 15 | 10 |
| The client | 34 | 10 | 8 |
| The kit (house files) | 37 | 10 | 4 |
| `access-domain` | 22 | 5 | 4 |
| `catalog-contract` | 95 | 4 | 3 |
| `@inventory/form` | 9 | 3 | 3 |
| `catalog-web` | 3 | 0 | 0 |
| `@beep/browser`, `access-contract`, the usage packages | 34 | 0 | 0 |

`@inventory/review`'s 146 counts the three files of `test/fixtures` that `./fixtures/*` opens; in `src/` alone it
is the scout's 98 of 143. Nearly every file in the last column is also read by its own package's `src/` through a
relative path, so it is in use, only not from outside. The same holds outside the UI packages:
`catalog-domain` opens 68 files nothing outside it reads.

### `apps/model`'s nine keys (question 7)

| Key | Read by |
| --- | --- |
| `./Worker` | `packages/infra` 1, its own tests 2 |
| `./HostedModel` | `apps/inventory` 4, its own tests 6 |
| `./Models` | `apps/inventory` 5, its own tests 6 |
| `./CatalogHost` | `apps/inventory` 3, its own tests 1 |
| `./TraceSampling` | `apps/inventory` 1, its own tests 2 |
| `./Session` | its own tests 1 |
| `./UsageHost` | its own tests 2 |
| `./ModelRoutes` | nothing |
| `./package.json` | tooling |

Five keys have readers in another workspace, so "an app's `src` exports nothing" is not true of `apps/model` as the
code stands. Two are read only by its own tests and one by nothing.

## The vendored packages

For step 11's upstream note: 9 index keys, 17 barrel places, 1 re-export from `internal/` (`Struct.ts:40`), 3 type
imports from `internal/` of which one is a leak (`PathLookup`, `PathInput`) beside the namespace leak of `Id.ts:907`,
3 PascalCase internal files, 2 nested `internal/` folders, 4 packages without `identity.ts` and 2 unexported public
files. The 254 self-imports of the kit's vendored folders are IM-5's exemption and not a break.

Not every one of these is beep-effect's to change. Read at beep-effect `27cb31276e3`, the commit the four packages
are vendored from, and at its head `48cf5852175`:

- **Upstream writes Effect's template, and our sync expands it.** `@beep/identity`, `@beep/utils` and `@beep/types`
  export `"."`, `"./*": "./src/*.ts"` and `"./internal/*": null` upstream. `bun run beep vendor sync` writes an exact
  key for each vendored module (`exportsMapOf` in `VendorSync.task.ts`), so the three `./index` keys here are what
  `./*` gives for `src/index.ts`. Upstream has no `"./index": null`, at either commit: `@beep/utils/index` resolves
  there too. One line upstream removes each key here at the next sync.
- **`@beep/schema`'s nested `internal/` is open upstream.** It exports `"./SchemaUtils/*": "./src/SchemaUtils/*.ts"`
  with no `null` for `./SchemaUtils/internal/*`, so `@beep/schema/SchemaUtils/internal/staticDescriptors` resolves,
  and its own test imports it by that name. (`LiteralKit/internal/` is closed by `"./LiteralKit/*": null`.)
- `identity.ts` is this repository's generator's file, not a rule of beep-effect: the four `no-identity` places are
  nothing to send.

## The questions, with their counts

The plan's ten, and the two this census adds. Questions 1 and 10 are answered; question 9 answers itself above.

| # | Question | Count | One example |
| --- | --- | --- | --- |
| 2 | The check that closes `internal/` to a pattern key: a `null` key for each folder, or a refusal of a kind ending inside `internal/` | 11 folders in 10 packages; 0 files reached today | `catalog-domain`'s `./*.value` would open `src/Review/internal/Row.value.ts` |
| 3 | Names inside `internal/` | 153 of our 167 internal files are camelCase; 6 that are not are outside the UI packages | `packages/infra/src/internal/Deployment.config.ts` |
| 4 | Keys that exist for a package's own tests | 7 of the 15 keys into `internal/` (3 in `catalog-host`, 4 in `catalog-web`); an eighth, `./AuditLine`, is read by nothing | `@inventory/catalog-host/ImportRows`, read by 5 of its own tests |
| 5 | `identity.ts` in every package | 16 workspaces have none, 4 of them vendored | `packages/catalog/domain` |
| 6 | Nested `internal/` | 4 folders, 2 vendored; none beside a file `X.ts` | `catalog-domain`'s `src/Review/internal` (3 files) |
| 7 | `apps/model`'s keys | 9 keys; 5 read by another workspace, 2 by its own tests only, 1 by nothing | `@inventory/model-app/Models`, read by `apps/inventory` |
| 8 | What a pattern key leaves public | 99 of 146 files in `@inventory/review`; 214 of 648 over every pattern-key package | `@inventory/review`: 99 files nothing outside it imports |
| 9 | The kit's self-imports | 254, all in the vendored folders IM-5 exempts | nothing to ask |
| 11 | New. The check of PS-7: the law grows a type-level reading, or PS-7 is a review question | 11 exports that name 17 internal types, outside the CLI, the UI and the vendored packages; 7 of the 11 take the type through an ordinary import, which the law's rule does not list; fallow's rule cannot check it | `makeBetterAuthClient` takes `BrowserClient` |
| 12 | New. Is "what a package does not export lives under `internal/`" a rule outside the UI packages | 286 files: the CLI 223, `catalog-domain` 36, `ontology` 19, 8 others | `packages/drivers/openrouter/src/OpenRouter.metrics.ts` |
| 13 | New. Does every public export state its type (the other half of Effect's rule), proposed as declined | not measured | — |

## What the law does not read

- **A file outside `src/`, `test/` and an app's `cli/`.** Three such files name a package's file by its path:
  `apps/inventory/vite.config.ts:192` names `packages/catalog/web/src/internal/reader.worker.ts`; the root's
  `alchemy.run.ts:9` re-exports `./packages/infra/src/Inventory.stack.ts`, though `@beep/infra/Inventory` opens it;
  and the root's `package.json` runs `packages/infra/src/InventoryLocal.stack.ts`, which no key opens.
- **A module named in `new URL(…, import.meta.url)`.** `packages/catalog/web/src/Upload.atoms.ts:255` loads
  `./internal/reader.worker.ts` that way.
- **A generated file's name.** `@beep/identity`'s `internal/generated/Registry.data.ts` is PascalCase with a kind
  ending; the law leaves generated files out of PS-12.

`packages/ontology/src/Reason.service.ts` imports ten documents of `explorations/` by a relative path with `?raw`.
That is IM-6's stated exception (a document no package owns, read as text) and no break.

## Not checked

- Imports whose specifier is built from strings at run time.
- A type that leaks through a value import from `internal/`, beyond what the emitted declarations showed: the
  CLI, `apps/inventory` and the declarations whose emit failed were not read that way.
- The classes of non-code files (styles, JSON, samples) are by folder only.
