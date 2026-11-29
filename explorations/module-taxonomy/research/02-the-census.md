---
type: Research
title: "The census: every code file by layer and kind"
description: "Every code file of the workspace's 31 packages counted by layer and kind at 760ef4d8, the 74 .rules.ts files read one by one for what each declares, each ending the registry does not know with the kind it is or the row it asks for, and each file with no ending outside a library with the kind it would take. Also, for decision 25, what each kind outside a model must declare and the tests that pick a block by name. Step 3 of module-kinds-everywhere; step 4 puts its proposals to Benjamin."
from: explorations/module-taxonomy
---

# The census: every code file by layer and kind

Made on 2026-11-29 at `760ef4d8`, as step 3 of [module-kinds-everywhere](../../../goals/module-kinds-everywhere/PLAN.md).
Nothing in a package was changed. It replaces the first count in that goal's SPEC, which was made with a shell loop
over file names.

How it was made, so each number can be weighed:

- **The counts** are a script over `git ls-files` (not kept): every `.ts`, `.tsx`, `.mts` and `.cts` file that is not
  a declaration, given to the package whose `package.json` is nearest above it, with its ending read by the
  registry's own pattern (`endingOf` in `Kinds.schema.ts`) and looked up in the registry's 51 rows.
- **The 74 `.rules.ts` files** were each read in full by a second model (Codex, `gpt-6.2-sol`), which wrote what every
  export is. The agent read the result against the files for the fourteen it quotes below and against a count of
  exports for the rest; it did not re-read all 74.
- **A file with a known ending** was held to one mechanical mark of its kind (a `.context.ts` names
  `Domain.RequestContext`, a `.config.ts` names `Config.`). That finds a file that plainly holds another thing; it
  does not prove the rest hold what their ending says.
- **A file with no ending, or an ending the registry does not know**, was read by its opening comment and its
  exports only. The kind proposed for it is a first reading; the step that renames it reads it whole.

## The count

| Family | Packages | Code files under `src` | Under `internal/` | With no ending | An ending the registry does not know | `.rules.ts` | Test files | Other code files |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The contexts (catalog, access, usage) | 10 | 223 | 40 | 0 | 0 | 24 | 110 | 26 |
| Kernel, drivers, client, review, infra, ontology | 8 | 105 | 27 | 12 | 20 | 8 | 51 | 21 |
| The CLI | 1 | 92 | 17 | 2 | 6 | 41 | 48 | 6 |
| The two apps | 2 | 54 | 0 | 54 | 0 | 0 | 59 | 11 |
| Foundation | 8 | 98 | 24 | 48 | 11 | 1 | 47 | 11 |
| `ui` | 1 | 135 | 1 | 116 | 15 | 0 | 0 | 1 |
| `packages/patches` | 1 | 0 | 0 | 0 | 0 | 0 | 5 | 15 |
| All | 31 | 707 | 109 | 232 | 52 | 74 | 320 | 91 |

`scratchpad/` is a workspace too and is left out: its experiments are not packages of the app.

Against the SPEC's first count: the contexts, the CLI, foundation and `ui` are as it said; the second family has 105
files, not 106, and the apps 54, not 55 (one file each left since `e3673012`). Three things it did not show:

- **109 files sit under `internal/`** (15 of every 100), where the registry asks nothing: 23 of `packages/catalog/web`,
  17 of the CLI, 15 of `packages/review`, 11 of `xlsx`. The appendix lists each.
- **52 files have an ending the registry does not know**, in 19 endings, not "about twenty endings used by one or two
  files each": `.component` has 10, `.errors` 8, `.service` 7, `.types` 5.
- **320 test files and 91 other code files** (a `vitest.config.ts`, a script, a stack file at a package's root) are
  outside `src`. The laws read none of them today.

## What the registry would refuse today

Its four layers are a context's. Asked of every package as it is, it holds all 183 files of the contexts outside
`internal/`, and of the 375 outside them and outside `internal/`:

| Family | Held by an ending it knows | No ending | Unknown ending |
| --- | --- | --- | --- |
| Kernel, drivers, client, review, infra, ontology | 46 | 12 | 20 |
| The CLI | 67 | 2 | 6 |
| The two apps | 0 | 54 | 0 |
| Foundation | 15 | 48 | 11 |
| `ui` | 3 | 116 | 15 |

A known ending outside a context is only known by name: every row's `heldBy` lists layers of a context, so step 5
must say, for each new layer, which rows it holds.

## The `.rules.ts` files

74, none under a test folder: 41 in the CLI, 17 in catalog's model, 5 in access's, 3 each in infra and the ontology,
2 in review (one under `internal/`), and 1 each in catalog's contract, usage's model and the vocabulary library. The
registry's row says "pure functions". Read by what they declare, they fall in three groups.

**Group A: a check of the CLI (26).** The 19 files of `commands/Laws/` and seven beside other commands
(`Docs/Okf`, `Infra/PlanCheck`, `Patches/PatchesCheck`, `Patches/PatchesInstalled`, `Quality/Ceilings`,
`Quality/Strict`, `Vendor/VendorCheck`). Each has one shape: a schema of what it finds (`KeysFinding`), an Effect
over the `Repo` service that reads the repository and returns a report (`keys()`), and the sentence the report is
printed with (`keysSentence`). None is a pure function: every one runs an Effect that reads files or runs a tool.
Example: `commands/Laws/Keys.rules.ts`, 71 lines. Two can also write what they find wrong
(`EffectImports`, behind `imports:fix`; `Defaults`' ledger).

**Group B: what a command of the CLI does (14).** Thirteen files that plan and then change something
(`ConfigSync`, `Deps`, `DatabaseDump`, `InfraSetup`, `Mutants`, `PatchesBuild`, `PatchesCarry`, `PatchesProve`,
`Release`, `Scratch`, `VendorSync`, `VersionSync`, `CheckSummary`) and `Patches/PatchesRead.rules.ts`, which six of
them read for its Effects. Each sits beside the `.command.ts` that declares its flags. The same three exports as a
check, with more beside them: `InfraSetup.rules.ts` is 1,958 lines and exports 57 names. `Check/CheckRunner.ts`, which
has no ending, is a fifteenth of the kind. Example: `commands/Patches/PatchesBuild.rules.ts`, 75 lines.

**Group C: functions that ask for no service (34).** The 23 of the three models, catalog's contract's
`SkuKey.rules.ts`, infra's three, the ontology's three, review's two, the vocabulary's `Rules.rules.ts` and the CLI's
`Sync.rules.ts`. These are what the row says, with three things beside the functions:

- **Values.** Eleven of the models' files declare schemas a second file reads (`Reading/Spreadsheet.rules.ts` has 14
  and two accessors; `Confirm/Confirm.rules.ts` has 4 exported and 6 of its own). Decisions 22 and 23 move those to
  `.value.ts` at step 14. `Spreadsheet.rules.ts` then holds `shownOf` and `formulaOf`, which are worked out of `Cell`
  and move with it, and two size limits: nothing of it is left.
- **Tagged errors.** Infra's `StagePlan.rules.ts` declares six (`UnknownStage`, `MissingPreviewPassword`) and
  `TurboCache.rules.ts` one, each returned by a function beside it.
- **An Effect with no service.** Five functions of three files return an Effect and need nothing provided:
  `planMatch` and `noComparison` of `Import/Rematch.rules.ts` (the caller passes the comparison as a callback),
  `describeCsv`, `describeSheets` and `describeWorkbook` of `Reading/SheetLayout.rules.ts` (they fail with a file
  problem), and `decodeJsonc` of the CLI's `Sync.rules.ts`.

One name stutters: `packages/foundation/modeling/vocabulary/src/Rules.rules.ts`.

No file is a transition, a fold or a state by the registry's rows. The second model called access's
`Session/SignUp.rules.ts` a state; it declares the two cases of a setting (`SignUpOpen`, `SignUpInvited`), which
research 01 already lists as a value.

What each group asks of step 4 is under "What step 4 asks". Every file, in path order (the last three columns as the
second model counted them):

| File | Lines | Group | What it declares | Exports (schemas / functions / Effects / constants) | Read by (`src` / tests) | Export key |
| --- | --- | --- | --- | --- | --- | --- |
| `access/model/src/People/AddPerson.rules.ts` | 52 | C | Checks whether adding a person found an account, duplicated a membership, or repeated the same request. | 0 / 3 / 0 / 0 | 1 / 0 | `./AddPersonRules` |
| `access/model/src/People/LastAdmin.rules.ts` | 55 | C | Checks that removing or demoting a person leaves an administrator and supplies messages for a refused change. | 0 / 2 / 0 / 1 | 2 / 1 | `./LastAdmin` |
| `access/model/src/Session/Session.rules.ts` | 58 | C | Turns session facts into the state shown to the browser and supplies messages for an unauthenticated request. | 0 / 2 / 0 / 1 | 1 / 2 | `./SessionRules` |
| `access/model/src/Session/SignUp.rules.ts` | 111 | C | Defines the open and invited sign-up states, decodes the sign-up setting and checks whether an email may register. | 5 / 2 / 0 / 1 | 4 / 1 | `./SignUp` |
| `access/model/src/Session/StagePassword.rules.ts` | 51 | C | Chooses which password an authentication attempt should verify when a stage provides its own test-account password. | 0 / 1 / 0 / 0 | 1 / 2 | `./StagePassword` |
| `catalog/contract/src/Item/SkuKey.rules.ts` | 14 | C | Normalizes a SKU to the key used to compare inventory items. | 0 / 1 / 0 / 0 | 5 / 2 | `./SkuKey` |
| `catalog/model/src/Assistant/TableView.rules.ts` | 292 | C | Checks proposed table changes against the column catalog and interprets common requests to sort, filter, group or reset a table. | 0 / 2 / 0 / 1 | 2 / 1 | `./TableViewRules` |
| `catalog/model/src/Confirm/Confirm.rules.ts` | 210 | C | Defines the rows and values of a confirmation plan and turns the review into the proposed writes, unchanged items and rows left out. | 4 / 3 / 0 / 1 | 5 / 5 | `./Confirm` |
| `catalog/model/src/Import/Rematch.rules.ts` | 886 | C | Tracks which row decisions survive a column rematch and plans a new match using an Effect callback to recheck stored-item comparisons. | 1 / 17 / 2 / 2 | 5 / 7 | `./Rematch` |
| `catalog/model/src/Import/Waited.rules.ts` | 385 | C | Compares a delayed save with decisions already stored and with later column matches to decide what can still be written. | 0 / 2 / 0 / 0 | 1 / 0 | none |
| `catalog/model/src/Item/ItemEdit.rules.ts` | 161 | C | Defines the item editor form and its result cases and parses typed field values into an edit or per-field errors. | 0 / 1 / 0 / 0 | 1 / 2 | `./ItemEdit` |
| `catalog/model/src/Item/ItemSearch.rules.ts` | 124 | C | Defines ways a search word can match and turns typed text into a plan for checking inventory items. | 0 / 8 / 0 / 0 | 3 / 1 | `./ItemSearch` |
| `catalog/model/src/Reading/SheetLayout.rules.ts` | 751 | C | Finds headers, tables and sheet choices in a spreadsheet grid and returns the sheet layout or a file problem through Effect. | 0 / 4 / 3 / 2 | 2 / 2 | `./SheetLayout` |
| `catalog/model/src/Reading/Spreadsheet.rules.ts` | 244 | C | Defines the cells, rows, formats, sheet choices and notes returned by the spreadsheet reader and provides two cell accessors. | 14 / 2 / 0 / 2 | 9 / 6 | `./Spreadsheet` |
| `catalog/model/src/Review/CellReading.rules.ts` | 418 | C | Defines schemas for structured cell contents and reads costs, counts, dates, dimensions, vendors and tags from individual cells. | 0 / 21 / 0 / 4 | 7 / 4 | `./CellReading` |
| `catalog/model/src/Review/CellRules.rules.ts` | 260 | C | Defines a date-field schema and provides cell accessors, comparisons and rules for proposing spelling and format fixes. | 1 / 18 / 0 / 0 | 6 / 0 | `./CellRules` |
| `catalog/model/src/Review/Mapping.rules.ts` | 120 | C | Matches file headings to inventory fields, keeps the person's choices and identifies total rows. | 0 / 3 / 0 / 1 | 3 / 0 | `./Mapping` |
| `catalog/model/src/Review/NotImported.rules.ts` | 44 | C | Writes the rows left out of an import as CSV with their reasons. | 0 / 1 / 0 / 0 | 1 / 0 | `./NotImported` |
| `catalog/model/src/Review/Review.rules.ts` | 1537 | C | Defines the review status schema and turns a staged table, column choices and saved decisions into reviewed rows, problems, proposals and totals. | 1 / 8 / 0 / 5 | 11 / 13 | `./Review` |
| `catalog/model/src/Staging/Staging.rules.ts` | 120 | C | Turns the reader's table into a staged table, checks its size and extracts warnings for the person importing it. | 0 / 3 / 0 / 0 | 3 / 6 | `./Staging` |
| `catalog/model/src/Staging/Upload.rules.ts` | 84 | C | Calculates upload progress, splits staged rows into chunks and checks whether an arriving chunk can be accepted. | 0 / 4 / 0 / 2 | 6 / 4 | `./Upload` |
| `catalog/model/src/Suggestion/Suggest.rules.ts` | 333 | C | Defines the suggestion answer schema and prepares, answers and checks questions about missing values and categories. | 1 / 6 / 0 / 1 | 2 / 2 | `./Suggest` |
| `catalog/model/src/Words.rules.ts` | 14 | C | Chooses the singular or plural wording for a count. | 0 / 1 / 0 / 0 | 5 / 0 | none |
| `foundation/modeling/vocabulary/src/Rules.rules.ts` | 833 | C | Checks relationships, cycles, identity and retirement across a decoded vocabulary and defines the resulting findings. | 5 / 2 / 0 / 0 | 0 / 4 | `./Rules` |
| `infra/src/OpReferences.rules.ts` | 87 | C | Defines how to read a secret reference and determines which names a stage needs from 1Password. | 0 / 2 / 0 / 2 | 3 / 1 | `./OpReferences` |
| `infra/src/StagePlan.rules.ts` | 536 | C | Chooses the stage plan and interprets supplied settings for passwords, access, sign-up, telemetry and the model key, with typed errors for missing or invalid settings. | 7 / 11 / 0 / 7 | 4 / 3 | `./StagePlan` |
| `infra/src/TurboCache.rules.ts` | 124 | C | Defines the GitHub settings for the shared Turbo cache and checks that the address and both tokens are present. | 1 / 1 / 0 / 6 | 1 / 1 | `./TurboCache` |
| `ontology/src/Constructs.rules.ts` | 352 | C | Compares committed ontology output to projected text and triples and reports constructs that the generated files may not contain. | 5 / 4 / 0 / 0 | 1 / 2 | none |
| `ontology/src/Fixture.rules.ts` | 56 | C | Checks which handwritten triples overlap the generated fixture and which claimed fixture properties have no evidence. | 0 / 2 / 0 / 0 | 0 / 1 | none |
| `ontology/src/Pointers.rules.ts` | 809 | C | Defines record enrolment and findings and checks that source schema pointers and placements agree with the decoded ontology. | 9 / 2 / 0 / 0 | 0 / 2 | none |
| `review/src/ReviewDraft.rules.ts` | 1585 | C | Defines review actions and applies them to draft decisions and history while building the row views, queues and summaries used by the review region. | 4 / 45 / 0 / 1 | 12 / 12 | `./ReviewDraft` |
| `review/src/internal/ReviewText.rules.ts` (under `internal/`) | 33 | C | Defines four text normalization schemas and exposes their synchronous results through comparison, word, capital and facet functions. | 0 / 0 / 0 / 0 | 5 / 2 | none |
| `tooling/tool/cli/src/Sync.rules.ts` | 308 | C | Decodes JSON with comments through an Effect Schema and locates or renders the exact text spans that sync commands edit. | 0 / 15 / 1 / 1 | 11 / 2 | none |
| `tooling/tool/cli/src/commands/Check/CheckSummary.rules.ts` | 151 | B | Reads Turbo run summaries and task logs and turns failed tasks into a report with diagnostics. | 0 / 1 / 2 / 0 | 2 / 1 | none |
| `tooling/tool/cli/src/commands/ConfigSync/ConfigSync.rules.ts` | 754 | B | Derives repeated workspace configuration from package manifests and reports or applies the needed edits. | 3 / 0 / 2 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Deps/Deps.rules.ts` | 670 | B | Plans dependency upgrades, preserves held versions, updates package files and verifies the result through the dependency command. | 2 / 9 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Docs/Okf.rules.ts` | 170 | A | Runs the Open Knowledge Format validator for the three repository bundles and reports bundle problems or missing tools. | 1 / 1 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Infra/DatabaseDump.rules.ts` | 317 | B | Plans and performs a stage database export and checks the dump for statements too large to restore. | 3 / 3 / 1 / 4 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Infra/InfraSetup.rules.ts` | 1958 | B | Plans and performs workstation setup for test, staging or production and interprets account, reference and command results. | 10 / 23 / 1 / 14 | 2 / 1 | none |
| `tooling/tool/cli/src/commands/Infra/PlanCheck.rules.ts` | 177 | A | Reads an Alchemy dry-run plan and reports changes that could discard database rows or model records. | 2 / 2 / 1 / 2 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Assertions.rules.ts` | 504 | A | Checks the type-assertion lint configuration, counts retained exceptions and checks that retired unsafe assertions stay gone. | 1 / 4 / 1 / 4 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/BlockFiles.rules.ts` | 705 | A | Checks that context files use registered endings and that model blocks occupy the files and folders assigned to them. | 1 / 1 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Boundaries.rules.ts` | 485 | A | Checks workspace imports against declared dependencies, package families and the permitted direction between context layers. | 1 / 2 / 1 / 3 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Laws/Defaults.rules.ts` | 830 | A | Finds fallback values and cleanups written away from schema boundaries and checks their exceptions against a baseline. | 2 / 1 / 1 / 2 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/DeprecatedApis.rules.ts` | 299 | A | Runs the typed deprecation lint rule, checks its profile and reports the deprecated uses it finds. | 1 / 1 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Laws/Diagnostics.rules.ts` | 199 | A | Finds directives that suppress Effect diagnostics and checks their exception ledger. | 1 / 2 / 1 / 2 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/EffectImports.rules.ts` | 191 | A | Checks Effect import paths and names and can rewrite invalid imports to the required form. | 0 / 0 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Exports.rules.ts` | 103 | A | Checks that UI components and hooks each have one matching package export and that every listed export exists. | 1 / 1 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Laws/FastRefresh.rules.ts` | 271 | A | Checks that screen modules export only components and checks the remaining Fast Refresh exceptions. | 1 / 1 / 1 / 4 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Keys.rules.ts` | 71 | A | Scans files Git could commit for credential-shaped strings and reports their locations. | 1 / 1 / 1 / 0 | 1 / 3 | none |
| `tooling/tool/cli/src/commands/Laws/ModelInputs.rules.ts` | 567 | A | Follows model imports and reports source files missing from the Turbo inputs of the tasks that read them. | 2 / 2 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/OntologyTerms.rules.ts` | 585 | A | Checks source-level vocabulary construction and pointer annotations against enrolment and the permitted ontology helpers. | 1 / 1 / 1 / 1 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/PrivatePaths.rules.ts` | 92 | A | Scans scratchpad files for absolute home paths and private tool locations and reports where they appear. | 1 / 1 / 1 / 1 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Promises.rules.ts` | 424 | A | Checks for Promise use in source and typed lint output and validates the recorded exceptions. | 1 / 1 / 1 / 4 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/RefCallbacks.rules.ts` | 213 | A | Checks JSX ref expressions for DOM refs or stable callbacks and reports expressions that can change across renders. | 1 / 2 / 1 / 0 | 1 / 3 | none |
| `tooling/tool/cli/src/commands/Laws/Screens.rules.ts` | 188 | A | Checks that the screen packages the app mounts are listed in both places Tailwind scans for class names. | 1 / 1 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Laws/Shapes.rules.ts` | 84 | A | Defines and runs the ledger-backed checks for dual helpers and readonly properties and renders both findings. | 0 / 2 / 2 / 3 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Laws/Tags.rules.ts` | 207 | A | Checks for tagged values constructed or distinguished by hand and reports the schema or tag helper to use. | 1 / 1 / 1 / 0 | 1 / 3 | none |
| `tooling/tool/cli/src/commands/Laws/Try.rules.ts` | 204 | A | Finds try statements and checks their permitted exceptions against a ledger. | 1 / 1 / 1 / 1 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Mutants/Mutants.rules.ts` | 996 | B | Applies each recorded mutation in a package copy, runs its proof and stories and reports whether they still catch it. | 2 / 8 / 2 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesBuild.rules.ts` | 75 | B | Combines each package's ordered patches into the single file Bun reads. | 1 / 1 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesCarry.rules.ts` | 171 | B | Carries patches forward when a vendored package archive is repinned and reports the affected files. | 1 / 1 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesCheck.rules.ts` | 406 | A | Checks patch headers, installed resolutions, proof tests, build output and task prerequisites. | 1 / 2 / 1 / 1 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesInstalled.rules.ts` | 111 | A | Checks that installed dependency files contain the changes made by the registered patches. | 1 / 2 / 1 / 0 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesProve.rules.ts` | 298 | B | Builds copies of dependencies with individual patches omitted and checks that their proof tests fail. | 1 / 1 / 3 / 1 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Patches/PatchesRead.rules.ts` | 259 | B | Reads patch sets and headers, opens temporary package copies and applies or checks their patches for other commands. | 0 / 6 / 6 / 0 | 6 / 1 | none |
| `tooling/tool/cli/src/commands/Quality/Ceilings.rules.ts` | 112 | A | Reads strictness ceilings across screen packages and checks their total against the recorded cap. | 1 / 1 / 1 / 1 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Quality/Strict.rules.ts` | 286 | A | Checks a screen package's Effect plugin options and enforces its diagnostic ceiling and recorded exceptions. | 2 / 3 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Release/Release.rules.ts` | 1079 | B | Plans and cuts releases, writes their versions and notes and verifies that a tag or branch head may deploy. | 4 / 10 / 3 / 5 | 1 / 1 | none |
| `tooling/tool/cli/src/commands/Scratch/Scratch.rules.ts` | 1165 | B | Creates, lists, checks, tests and closes scratchpad experiments and defines the records those commands read and write. | 6 / 11 / 9 / 6 | 2 / 2 | none |
| `tooling/tool/cli/src/commands/Vendor/VendorCheck.rules.ts` | 257 | A | Checks vendored files against recorded provenance and hashes and optionally verifies them against the upstream source. | 1 / 1 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/Vendor/VendorSync.rules.ts` | 509 | B | Copies the used upstream package files and tests at a pinned commit and records their provenance and hashes. | 1 / 3 / 1 / 0 | 1 / 2 | none |
| `tooling/tool/cli/src/commands/VersionSync/VersionSync.rules.ts` | 725 | B | Finds repeated version and date declarations, compares them to their sources and reports or applies the necessary edits. | 2 / 4 / 2 / 0 | 2 / 1 | none |
| `usage/model/src/Allowance/AllowanceLeft.rules.ts` | 24 | C | Converts a supplied time to a UTC day and calculates how many model calls an organization has left. | 0 / 2 / 0 / 0 | 0 / 2 | `./AllowanceLeft` |

## The endings the registry does not know

52 files, 19 endings. "Library" is foundation and `ui`, where decision 15 lets a file be named for its module.

| Ending | Files | Where | One example | What the files declare | Proposal |
| --- | --- | --- | --- | --- | --- |
| `.component` | 10 | `ui` 9, review 1 | `packages/ui/src/StatusPill.component.tsx` | One or a few React components that are not a screen | **New row `component`**: "React components that are no screen". The apps have eight more with no ending |
| `.errors` | 8 | drivers 3, kernel 1, CLI 1, foundation 3 (one vendored) | `packages/drivers/d1/src/D1.errors.ts` | The tagged errors a package fails with (`S.TaggedError`, `S.TaggedErrorClass`) | **New row `errors`**. The nearest row is `rejection`, "a failure several callers handle": the three contracts' `.rejection.ts` files are `S.TaggedError` classes too, so renaming these to `.rejection.ts` is the other way |
| `.service` | 7 | drivers 4, CLI 3 | `packages/drivers/d1/src/D1.service.ts` | One `Context.Service` with the Layer that makes it. `BetterAuthClient.service.ts` declares no service: an interface and its maker | **New row `service`**: "one Context.Service and its Layer". A `port` is the declaration alone, with its Layer in a host |
| `.types` | 5 | foundation 4 (all vendored), review 1 | `packages/review/src/ReviewRegion.types.ts` | Review's file declares 26 schemas and their types: it is a `.schema.ts`. Foundation's four are type-only and vendored from beep-effect under these names | **Rename** review's to `ReviewRegion.schema.ts`. The vendored four cannot be renamed here: see "Vendored files" |
| `.codec` | 3 | `csv`, `xlsx`, `ui` | `packages/foundation/modeling/csv/src/Csv.codec.ts` | A format read and written through Schema | **Rename** to the module's name, as a library may: `Csv.ts`, `Xlsx.ts`, `Json.ts` |
| `.stack` | 3 | infra | `packages/infra/src/Inventory.stack.ts` | One Alchemy stack | **New row `stack`** |
| `.browser` | 2 | client 1, `ui` 1 | `packages/client/src/Storage.browser.ts` | A browser API as calls that answer an Option or an Effect | **New row `browser`** for the client's; `ui`'s `SaveFile.browser.ts` may take it or its module's name. `client/src/Early.runtime.ts` (a page's early requests, no atom runtime) is a third |
| `.vocab` | 2 | kernel 1, vocabulary 1 | `packages/kernel/src/Terms.vocab.ts` | A vocabulary as one registry value. `laws ontology-terms` names the kernel's by path | **New row `vocab`** for the kernel's; the library's `Rdf.vocab.ts` keeps it |
| `.words` | 2 | review 1, `ui` 1 | `packages/review/src/ReviewWords.words.ts` | The words a person reads, as constants (11 lines; `ui`'s also has a schema and four functions) | **Rename**: review's to `ReviewWords.data.ts` if `data` is a row, `ui`'s to `ProposalSource.ts` |
| `.hook` | 1 | review | `packages/review/src/SavedProgress.hook.ts` | One React hook (`useSavedProgress`) and the IndexedDB calls under it | **New row `hook`**: "a function a framework calls back", with the next line's file |
| `.hooks` | 1 | better-auth | `packages/drivers/better-auth/src/BetterAuth.hooks.ts` | A Better Auth hook written as an Effect, and the error it refuses with | **Rename** to `BetterAuth.hook.ts` under the row above |
| `.mark` | 1 | vocabulary | `packages/foundation/modeling/vocabulary/src/Pointer.mark.ts` | The marks a record schema carries to name a vocabulary's term | **Rename** to `Pointer.ts`, its module's name and its export key (`./Pointer`); `laws ontology-terms` names it by path |
| `.pointer` | 1 | kernel | `packages/kernel/src/Terms.pointer.ts` | Five typed helpers bound to the kernel's vocabulary (`aboutClass`) | **Rename** to `TermMarks.rules.ts`: pure functions. The law names it by path |
| `.secrets` | 1 | infra | `packages/infra/src/OpReferences.secrets.ts` | A stack's `secrets` entry: a Layer over Alchemy's 1Password provider, and its error | **Rename** to `Secrets.stack.ts` under `stack`, or `.layer.ts` if the apps' `layer` row is taken |
| `.templates` | 1 | CLI | `commands/Scratch/Scratch.templates.ts` | The files `scratch new` writes, as constants, with their schema | **Rename** to `ScratchTemplates.data.ts` under the row below |
| `.data` | 1 | CLI | `commands/Vendor/VendorSubset.data.ts` | What is vendored, as constants | **New row `data`**: "a table of constants". `Scratch.config.ts` (a list of files, no `Config`) is a third |
| `.format` | 1 | `ui` | `packages/ui/src/Dates.format.ts` | Three functions that write a date as a person reads it | **Rename** to `Dates.ts` |
| `.measure` | 1 | `ui` | `packages/ui/src/TextWidth.measure.ts` | One function: how wide a text is drawn | **Rename** to `TextWidth.ts` |
| `.provider` | 1 | `ui` | `packages/ui/src/Theme.provider.tsx` | The theme's atoms, `ThemeProvider` and `useTheme` | **Rename** to `Theme.tsx` |

Eight new rows (`component`, `errors`, `service`, `stack`, `browser`, `vocab`, `data`, `hook`) and eleven endings
renamed away. A rename to a module's name in a library changes no export key: `ui`'s and the
vocabulary's keys already name the module.

## The files with no ending

232 outside `internal/`. 164 are a library's, named for their module as decision 15 allows (116 of `ui`, 48 of
foundation). The other 68 are in packages that take endings.

**Six are barrels nothing imports.** `src/index.ts` of the kernel, the three drivers, `csv` and `xlsx`, each behind a
`"."` export key. No file of the repository imports any of the six packages by its bare name (`git grep`, 0 each);
every import names a key. Proposal: remove the six files and their `"."` keys, as module-kinds dropped access's
`./Adapters` when nothing was left to import it.

**Eight of the ontology.** `Lift.ts`, `Project.ts`, `Thread.ts` and `Write.ts` are functions that ask for no service:
`.rules.ts`. `Turtle.ts` is a parser with its schemas: `.rules.ts` with `.schema.ts`, or one file as it is.
`Reason.ts` runs Java through a service and declares its errors: `.service.ts` if that is a row. `Enrolled.ts` and
`Generated.ts` are tables of values: `.data.ts` if that is a row.

**Two of the CLI.** `bin.ts`, the process's entry, and `commands/Check/CheckRunner.ts`, of group B.

**54 of the two apps.** By what each opens with and exports:

| Proposed kind | Files | Which |
| --- | --- | --- |
| `layer` (new): one Layer that provides what others ask for, named for what it provides | 13 | `server/App.ts`, `Model.ts`, `Observability.ts`, `SameOrigin.ts`, `Telemetry.ts`; `web/lib/devtools.ts`, `otlp.ts`, `telemetry.ts`, `traceContext.ts`; the model app's `Database.ts`, `Session.ts`, `SignIn.ts`, `Telemetry.ts` |
| `component` (new) | 8 | `web/App.tsx`, `Root.tsx`, `Workspace.tsx`; `web/components/app/AppShell.tsx`, `AppSidebar.tsx`, `BrandMark.tsx`, `SignedIn.tsx`, `ThemeToggle.tsx` |
| `screen` | 4 | `web/pages/ActivityPage.tsx`, `GridGallery.tsx`, `ReviewGallery.tsx`, `gallery/JobsReview.tsx` |
| `data` (new) | 4 | `api/v1/Version.ts`; the model app's `Address.ts`, `BackfillWait.ts`, `Retention.ts` |
| `service` (new) | 3 | `server/AddressLimit.ts`, `Models.ts`, `RequestTelemetry.ts` |
| `main` (new): a process's entry, which wires Layers and runs | 3 | `server/worker.ts`, `web/main.tsx`, the model app's `ModelWorker.ts`; the CLI's `bin.ts` is a fourth |
| `rules` | 3 | `api/v1/Document.ts`, `server/security.ts`, `web/lib/form.ts` |
| `atoms` | 3 | `web/lib/actor.ts`, `models.ts`, `root.ts` |
| `config` | 2 | `server/Settings.ts`, `web/lib/settings.ts` |
| `route` | 2 | `server/ModelRoute.ts`, the model app's `ModelRoutes.ts` |
| `host` | 2 | the model app's `Models.ts`, and `UsageHost.ts` as `Usage.host.ts` (decision 10a) |
| `runtime` | 2 | `web/lib/api.ts`, `runtime.ts` |
| `contract` | 1 | `api/v1/Api.ts`, which joins the contexts' HTTP groups |
| `handlers` | 1 | `server/handlers.ts` |
| not placed | 3 | `web/lib/ofThisPage.ts`, `web/preload.ts`, the model app's `Bindings.ts`: each needs reading whole |

Twenty-four take a row the registry has, 27 one of four new rows (`layer`, `component`, `service`, `main`, with
`data`), and three are not placed. Two folders of the app are named for a kind already (`web/pages/`,
`web/components/app/`); `web/lib/` is not.

## Vendored files

56 of foundation's 98 files open "Vendored from beep-effect ... Do not edit", and `bun run beep vendor check` holds
each to its upstream text and name. Fifty-one of them have no ending or `.schema`, which a library's rule holds. Five
have an ending the registry lacks and cannot be renamed here: `TArray.types.ts`, `TString.types.ts`,
`TUnsafe.types.ts`, `TUtils.types.ts` and `LiteralKit/LiteralKit.errors.ts`. Either the registry does not ask a
vendored file, as it does not ask one under `internal/`, or it has `types` and `errors` rows for them. `ui` has no
vendored file.

## A known ending that holds another thing

From the mechanical mark only; each is a file to read before its step, not a finding.

| Ending | Files | What the row says | What the files hold |
| --- | --- | --- | --- |
| `.command` | 15, all the CLI's | one `Domain.Command` | An `effect` CLI command: its flags and the Effect it runs. The CLI has no `Domain.Command` |
| `.rejection` | 3, the contracts' | `Domain.Rejection` (the row's block) | `S.TaggedError` classes: `packages/catalog/contract/src/Import/Import.rejection.ts` has eight |
| `.context` | 3: kernel's `Actor` and `Agent`, infra's `InfraStage` | one `Domain.RequestContext` | A `Context.Service` |
| `.middleware` | 2, kernel's | one `RpcMiddleware.Service` | An `HttpApiMiddleware` |
| `.config` | 3: `BetterAuth.config.ts`, `OpenRouter.config.ts`, the CLI's `Scratch.config.ts` | settings read through Effect Config | The drivers' are settings schemas with no `Config`; the CLI's is a list of files |
| `.machine` | 2, `catalog/web` | a state machine | `Upload.machine.ts` is a tagged union of states with the functions over it: the registry's `state` |
| `.runtime` | 2 of client | the context's atom runtime | `Early.runtime.ts` holds a page's early requests; `ApiRuntime.runtime.ts` a call's retry and its type |
| `.controller` | 1, `client/src/SayError.controller.ts` | a screen's controller | Schemas and functions that turn a failure into words, 404 lines |

The seven `.handler.ts`, two `.handlers.ts` and two `.http.ts` files of the contexts are the endpoint handlers
module-kinds left for the uptake goal.

## Each kind outside a model: what its files must declare

Added on 2026-11-29 for decision 25e, counted at `cd64167d`. A kind earns its row when its files must declare
something a law could check. "The parser finds it" means `block-files` already reads that declarer in a model
(`Context.Service`, a `Domain.*` block) or could by the same reading of a file's top-level statements.

| Kind | Layer | Files | What a file must declare | Can a law check it |
| --- | --- | --- | --- | --- |
| `read` | contract | 13 | Schemas of what an endpoint answers | In part: every export is a schema or its type |
| `payload` | contract | 6 | Schemas of what an endpoint takes | In part, the same |
| `contract` | contract | 2 | The context's `HttpApiGroup`s | Yes: the parser finds `HttpApiGroup.make` |
| `handler`, `handlers` | model | 7, 2 | What a group of endpoints does | They go with the uptake goal; not read here |
| `memory`, `ports` | model | 2, 2 | The ports' in-memory twins; the ports as one type | Yes: a Layer for each port; one exported type |
| `port` | contract, model | 11 | One `Context.Service` | Yes, and it is checked today |
| `reference` | model | 1 | One `Context.Reference` | Yes: the parser finds it |
| `adapter` | host | 11 | A `Layer` of one port over a driver | Yes: exports a `Layer` whose first type is a port |
| `http` | host | 2 | The context's endpoints, served | Yes: `HttpApiBuilder` |
| `host` | host | 2 | The model's merged Layer on a platform | In part: exports one `Layer` |
| `test-layer` | host, driver | 5 | A `Layer` for tests | In part: exports a `Layer` |
| `route` | host | 1 | One `HttpRouter` route | Yes |
| `config` | host | 1 | Settings through Effect `Config` | Yes: names `Config.` |
| `cron`, `singleton`, `cli`, `toolkit`, `mcp` | host | 0 each | Decisions 10 and 11 placed them before any file | Nothing to read yet |
| `screen` | web | 14 | One React component the router shows | In part: a `.tsx` with one exported component |
| `atoms` | web, client, review | 17 | Atoms | Yes: every exported value is made by `Atom.` or a helper over it |
| `state` | model, web | 5 | One tagged union of states, with functions over it | Yes: exports one `S.TaggedUnion` |
| `runtime` | web, client | 5 | In a web package, the context's client: one `Context.Service` and the api atoms bound to it | Yes for the two of the web packages; the client's three are helpers and a Layer |
| `machine` | web | 3 | "A state machine" | **No.** Nothing a `state` file does not declare |
| `controller` | web, client | 3 | "A screen's controller" | **No.** The three hold three different things |
| `keys` | web | 2 | One record of reactivity keys | **No** more than a table of constants |

Three kinds have nothing of their own to check, and decision 25e asks a merge or a rename of each:

- **`machine` (3) is `state`.** `Upload.machine.ts` exports the tagged union `UploadState` and the functions over
  it (136 lines); `Conversation.machine.ts` a conversation's schemas and the functions over them (142);
  `Draft.machine.ts` the review's draft as tagged unions and the steps over them (2,257). None uses a state-machine
  library. Proposal: the three are renamed `.state.ts` and the `machine` row goes. Example:
  `packages/catalog/web/src/Upload.machine.ts`.
- **`controller` (3) is three things.** `Upload.controller.ts` exports atoms (`uploadState`, `startUpload`,
  `cancelUpload`): `.atoms.ts`. `ImportReview.controller.ts` exports functions that turn the server's review into
  the review region's rows and back, with no atom and no Effect: `.rules.ts`. The client's `SayError.controller.ts`
  turns a failure into words: functions, with two tables other packages fill at start-up: `.rules.ts`. Proposal:
  the three are renamed and the `controller` row goes; the web layer then holds `rules`. Example:
  `packages/catalog/web/src/ImportReview.controller.ts`.
- **`keys` (2) is `data`.** `Access.keys.ts` (14 lines) and `Catalog.keys.ts` (32) each export one record of
  constants. Proposal: `.data.ts`, held by the web layer, and the `keys` row goes. Example:
  `packages/access/web/src/Access.keys.ts`.

`runtime` keeps its row for the two web packages. Of the client's three, `Early.runtime.ts` is a `browser` file
(above); `ApiRuntime.runtime.ts` and `Http.runtime.ts` are what the contexts' runtimes are built on and stay.

Of the twelve rows decisions 26 to 31 added, a law can check `service` (one `Context.Service`), `errors` (every
export a tagged error), `layer` (one exported `Layer`), `stack`, `check` (a finding's schema, an Effect and a
sentence), `component` and `hook` in part, and cannot check `data`, `vocab`, `browser`, `main` or `task` beyond the
file's place. None repeats another row.

## Tests that pick a block by name

Added on 2026-11-29 for decision 25f, at `cd64167d`. Every `import { ... } from` of the 379 test files of `apps/`
and `packages/` was read, across lines. Four pick `Event`, `Command`, `decide` or `evolve` by name. Three are text
inside the fixtures of the law's own test (`packages/tooling/tool/cli/test/BlockFiles.test.ts`). The fourth is
`packages/catalog/web/test/Draft.machine.test.ts`, which takes a type named `Command` from its own support file,
no block of a model. No test picks a block's role out of an event's or a command's file, by path or by export key,
so step 20 turns the check on with nothing to rewrite.

## Tests and `packages/patches`

320 test files, by their last two endings: `.test` 277, `.slow.test` 17, `.story.test` 8, `.prove.test` 6,
`.fold.test` 4, `.verify.test` 2, `.live.test` 2 and four used once (the appendix has each package's). Turbo's tasks
read these endings; the registry and `block-files` read no test. `packages/patches` has no `src`: five test files,
and fifteen fixture aggregates and a config under `test/`.

## What step 4 asks

New rows, one batch for each family (decision 17), each with the files that would take it today:

- **Kernel, drivers, client, review, infra, ontology**: `service` (5: the drivers' four and the ontology's
  `Reason`), `errors` (4), `stack` (3, or 4 with the secrets entry), `component` (1), `browser` (2), `hook` (2),
  `vocab` (1), `data` (3). And whether the four barrels go.
- **The CLI**: `service` (3), `errors` (1), `data` (3), `main` (1), and what its 15 `.command.ts` files are: the same
  ending with a second meaning for the CLI's layer, or an ending of their own.
- **The two apps**: `layer` (13), `component` (8), `service` (3), `main` (3), `data` (4).
- **Foundation and `ui`**: no row of their own: `component` (9) and `errors` (2) from the batches above, the rest
  named for their module. And what the registry does with a vendored file.

One rule for each group of `.rules.ts` files (decision 16):

- **Group A (26)**: a check of the CLI is not pure functions. An ending of its own, or `.rules.ts` said to mean a
  check there.
- **Group B (14, and `CheckRunner.ts`)**: the same question for what a command does.
- **Group C (34)**: keeps `.rules.ts`, with the row saying what "pure" allows: an Effect that needs no service (six
  functions of three files), and a tagged error beside the function that returns it (infra's seven).

New on 2026-11-29, for decision 25e, each a merge or a rename:

- **`machine`** (3 files): renamed `.state.ts`, and the row goes.
- **`controller`** (3): one to `.atoms.ts`, two to `.rules.ts`, and the row goes.
- **`keys`** (2): renamed `.data.ts`, and the row goes.

## Not checked

- The second model's reading of the 74 files was held against the files for 14 of them and against export counts
  for the rest. Its count of importers is its own `git grep` and was not re-run.
- Whether each of group A writes nothing: only the shape was read. Two are known to write.
- A file with a known ending was held to one mark; 272 of the 314 outside `internal/` passed it, which is not a
  reading.
- The 109 files under `internal/` are listed and were not read.
- The kind proposed for each of the apps' 54 files is from its opening comment and its exports.
- The tests were read for their imports alone; `scratchpad/` was not counted.
- For decision 25e, each kind's "what a file must declare" was read from two to four of its files, and no law
  was written to try the check.

## Appendix: every code file, by package

A file is listed under its ending, by its path under `src` without the ending. The CLI's `commands/` prefix is kept.

### `packages/access/contract`

Layer: contract. 7 code files under `src`, 1 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.contract` | 1 | `Access` |
| under `internal/`, not asked | 1 | `internal/identity.ts` |
| `.payload` | 1 | `People/People` |
| `.read` | 3 | `Activity/AuditTrail`, `People/Person`, `Session/SessionState` |
| `.rejection` | 1 | `People/People` |

Tests by ending: `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/access/host`

Layer: host. 15 code files under `src`, 6 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.adapter` | 5 | `AuditTrailStore`, `MemberDirectory`, `PeopleStore`, `SessionIdentity`, `SessionLookup` |
| `.config` | 1 | `Auth` |
| `.host` | 1 | `Access` |
| `.http` | 1 | `Access` |
| under `internal/`, not asked | 5 | `internal/TestAccounts.ts`, `internal/auditLine.ts`, `internal/authOptions.ts`, `internal/identity.ts`, `internal/signedIn.ts` |
| `.route` | 1 | `SignIn` |
| `.test-layer` | 1 | `AccessTest` |

Tests by ending: `.test` 4, `.property.test` 2.

Other code files: `vitest.config.ts`.

### `packages/access/model`

Layer: model. 16 code files under `src`, 6 test files, 2 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.handler` | 3 | `Activity/Activity`, `People/People`, `Session/Session` |
| `.handlers` | 1 | `Access` |
| under `internal/`, not asked | 2 | `internal/identity.ts`, `internal/memory.ts` |
| `.memory` | 1 | `Access` |
| `.port` | 3 | `Activity/AuditTrailStore`, `People/PeopleStore`, `Session/MemberDirectory` |
| `.ports` | 1 | `Access` |
| `.rules` | 5 | `People/AddPerson`, `People/LastAdmin`, `Session/Session`, `Session/SignUp`, `Session/StagePassword` |

Tests by ending: `.test` 5, `.property.test` 1.

Other code files: `test/support.ts`, `vitest.config.ts`.

### `packages/access/web`

Layer: web. 9 code files under `src`, 0 test files, 0 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.atoms` | 1 | `Session` |
| under `internal/`, not asked | 3 | `internal/Session.decode.ts`, `internal/authWords.ts`, `internal/identity.ts` |
| `.keys` | 1 | `Access` |
| `.runtime` | 1 | `Access` |
| `.screen` | 3 | `AuditEvents`, `People`, `SignIn` |

### `packages/catalog/contract`

Layer: contract. 20 code files under `src`, 9 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.contract` | 1 | `Catalog` |
| `.id` | 1 | `Catalog` |
| under `internal/`, not asked | 1 | `internal/Described.ts` |
| `.payload` | 4 | `Assistant/View`, `Import/Decision`, `Item/ItemQuery`, `Staging/Upload` |
| `.read` | 10 | `Answer/AnsweredBy`, `Assistant/View`, `Import/Change`, `Import/Import`, `Import/Mapping`, `Item/Item`, `Item/ItemSearch`, `Staging/FileProblem`, `Staging/Staged`, `Suggestion/Suggestion` |
| `.rejection` | 2 | `Answer/AiUnavailable`, `Import/Import` |
| `.rules` | 1 | `Item/SkuKey` |

Tests by ending: `.test` 4, `.property.test` 4, `.arbitrary.test` 1.

Other code files: `vitest.config.ts`.

### `packages/catalog/host`

Layer: host. 13 code files under `src`, 6 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.adapter` | 6 | `Answerer`, `AssistantLog`, `ImportStore`, `ItemStore`, `ModelAllowance`, `SuggestionStore` |
| `.host` | 1 | `Catalog` |
| `.http` | 1 | `Catalog` |
| under `internal/`, not asked | 4 | `internal/auditLine.ts`, `internal/importRows.ts`, `internal/itemRow.ts`, `internal/pieces.ts` |
| `.test-layer` | 1 | `CatalogTest` |

Tests by ending: `.property.test` 5, `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/catalog/model`

Layer: model. 85 code files under `src`, 34 test files, 4 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.aggregate` | 3 | `Group/Group`, `Import/Import`, `Row/Row` |
| `.api` | 1 | `Catalog` |
| `.command` | 11 | `Import/commands/ConfirmImport`, `Import/commands/MatchColumn`, `Import/commands/RecordSuggestion`, `Import/commands/RemoveImport`, `Import/commands/ReopenImport`, `Import/commands/StageImport`, `Import/commands/TakeBackImport`, `Review/DecideGroup`, `Review/DecideRow`, `Review/UndoGroup`, `Review/UndoRowStep` |
| `.context` | 1 | `Actor/Actor` |
| `.decision` | 4 | `Review/Deciding`, `Review/DecidingGroup`, `Review/Undoing`, `Review/UndoingGroup` |
| `.event` | 13 | `Group/GroupDecided`, `Group/GroupUndone`, `Import/events/ActCounted`, `Import/events/ColumnMatched`, `Import/events/GroupCounted`, `Import/events/ImportConfirmed`, `Import/events/ImportRemoved`, `Import/events/ImportReopened`, `Import/events/ImportStaged`, `Import/events/ImportTakenBack`, `Import/events/SuggestionRecorded`, `Row/RowDecided`, `Row/StepUndone` |
| `.handler` | 4 | `Assistant/Assistant`, `Import/Imports`, `Item/Items`, `Suggestion/Suggestions` |
| `.handlers` | 1 | `Catalog` |
| `.memory` | 1 | `Catalog` |
| `.middleware` | 1 | `Actor/Session` |
| `.model` | 1 | `Catalog` |
| `.port` | 6 | `Answer/Answerer`, `Answer/ModelAllowance`, `Assistant/AssistantLog`, `Import/ImportStore`, `Item/ItemStore`, `Suggestion/SuggestionStore` |
| `.ports` | 1 | `Catalog` |
| `.reference` | 1 | `Review/ItemsOfRow` |
| `.rejection` | 2 | `Import/Import`, `Review/Review` |
| `.rules` | 17 | `Assistant/TableView`, `Confirm/Confirm`, `Import/Rematch`, `Import/Waited`, `Item/ItemEdit`, `Item/ItemSearch`, `Reading/SheetLayout`, `Reading/Spreadsheet`, `Review/CellReading`, `Review/CellRules`, `Review/Mapping`, `Review/NotImported`, `Review/Review`, `Staging/Staging`, `Staging/Upload`, `Suggestion/Suggest`, `Words` |
| `.schema` | 3 | `Group/Size`, `Review/Change`, `Row/Level` |
| `.state` | 3 | `Group/Group`, `Import/Import`, `Row/Row` |
| `.transition` | 7 | `Group/Group`, `Import/Import`, `Review/Deciding`, `Review/DecidingGroup`, `Review/Undoing`, `Review/UndoingGroup`, `Row/Row` |
| `.union` | 4 | `Group/GroupEvent`, `Import/commands/ImportCommand`, `Import/events/ImportEvent`, `Row/RowEvent` |

Tests by ending: `.test` 17, `.prove.test` 7, `.property.test` 5, `.story.test` 2, `.explore.test` 1, `.verify.test` 1, `.api.test` 1.

Other code files: `test/proving.ts`, `test/session.ts`, `test/support.ts`, `vitest.config.ts`.

### `packages/catalog/web`

Layer: web. 46 code files under `src`, 40 test files, 12 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.atoms` | 4 | `Draft`, `Imports`, `Notices`, `ReviewDraft` |
| `.controller` | 2 | `ImportReview`, `Upload` |
| under `internal/`, not asked | 23 | `internal/CellForms.tsx`, `internal/SheetButton.tsx`, `internal/SheetChooser.tsx`, `internal/WhyFlagged.tsx`, `internal/answeredBy.ts`, `internal/browser.ts`, `internal/cellDrafts.ts`, `internal/dataTable.adapter.ts`, `internal/dom.adapter.ts`, `internal/format.tsx`, `internal/itemText.ts`, `internal/leftOver.ts`, `internal/notices.ts`, `internal/protocol.ts`, `internal/reader.worker.ts`, `internal/result.ts`, `internal/route.ts`, `internal/spreadsheet/csv.ts`, `internal/spreadsheet/index.ts`, `internal/spreadsheet/read.ts`, `internal/spreadsheet/xlsx.ts`, `internal/storedWaiting.ts`, `internal/view.ts` |
| `.keys` | 1 | `Catalog` |
| `.machine` | 3 | `Conversation`, `Draft`, `Upload` |
| `.runtime` | 1 | `Catalog` |
| `.screen` | 11 | `ImportDecisions`, `ImportPage`, `ItemEditor`, `ItemsPage`, `KeptNotices`, `MatchStep`, `PastImports`, `ResultStep`, `ReviewStep`, `TableAssistant`, `UploadStep` |
| `.state` | 1 | `ItemEditor` |

Tests by ending: `.test` 38, `.machine.test` 1, `.fold.test` 1.

Other code files: `test/csvCorpus.ts`, `test/support/TabIdentity.schema.ts`, `test/support/catalog.ts`, `test/support/cost.ts`, `test/support/draftWorld.ts`, `test/support/files.ts`, `test/support/fixture.ts`, `test/support/session.ts`, `test/support/webLocks.adapter.ts`, `test/xlsxCorpus.ts`, `test/xlsxParityCases.ts`, `vitest.config.ts`.

### `packages/usage/contract`

Layer: contract. 3 code files under `src`, 1 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 1 | `internal/identity.ts` |
| `.payload` | 1 | `Allowance/ModelCall` |
| `.port` | 1 | `Allowance/ModelAllowance` |

Tests by ending: `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/usage/model`

Layer: model. 9 code files under `src`, 7 test files, 3 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.aggregate` | 1 | `Allowance/Allowance` |
| `.api` | 2 | `Usage`, `UsageMember` |
| `.context` | 1 | `Actor/Actor` |
| `.middleware` | 1 | `Actor/Session` |
| `.model` | 1 | `Usage` |
| `.rules` | 1 | `Allowance/AllowanceLeft` |
| `.schema` | 1 | `Actor/Id` |
| `.view` | 1 | `Allowance/AllowanceToday` |

Tests by ending: `.test` 4, `.prove.test` 1, `.story.test` 1, `.verify.test` 1.

Other code files: `test/inProcess.ts`, `test/session.ts`, `vitest.config.ts`.

### `packages/client`

Layer: none in the registry. 13 code files under `src`, 13 test files, 3 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.atoms` | 6 | `Api`, `Connection`, `Member`, `Model`, `Optimistic`, `Tab` |
| `.controller` | 1 | `SayError` |
| under `internal/`, not asked | 2 | `internal/consistencyTimeout.schema.ts`, `internal/unknownError.adapter.ts` |
| `.runtime` | 3 | `ApiRuntime`, `Early`, `Http` |
| `.browser`, not in the registry | 1 | `Storage` |

Tests by ending: `.atoms.test` 11, `.test` 1, `.browser.test` 1.

Other code files: `test/Counting.fixture.ts`, `test/support.ts`, `vitest.config.ts`.

### `packages/drivers/better-auth`

Layer: none in the registry. 11 code files under `src`, 4 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.config` | 1 | `BetterAuth` |
| under `internal/`, not asked | 2 | `internal/browserClient.ts`, `internal/identity.ts` |
| `.schema` | 2 | `BetterAuth`, `BetterAuthClient` |
| `.test-layer` | 1 | `BetterAuth` |
| no ending | 1 | `index.ts` |
| `.errors`, not in the registry | 1 | `BetterAuth` |
| `.hooks`, not in the registry | 1 | `BetterAuth` |
| `.service`, not in the registry | 2 | `BetterAuth`, `BetterAuthClient` |

Tests by ending: `.test` 3, `.property.test` 1.

Other code files: `vitest.config.ts`.

### `packages/drivers/d1`

Layer: none in the registry. 6 code files under `src`, 3 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 1 | `internal/identity.ts` |
| `.schema` | 1 | `D1Instant` |
| `.test-layer` | 1 | `D1` |
| no ending | 1 | `index.ts` |
| `.errors`, not in the registry | 1 | `D1` |
| `.service`, not in the registry | 1 | `D1` |

Tests by ending: `.property.test` 2, `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/drivers/openrouter`

Layer: none in the registry. 8 code files under `src`, 2 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.config` | 1 | `OpenRouter` |
| under `internal/`, not asked | 2 | `internal/identity.ts`, `internal/plan.ts` |
| `.schema` | 1 | `OpenRouter` |
| `.test-layer` | 1 | `OpenRouter` |
| no ending | 1 | `index.ts` |
| `.errors`, not in the registry | 1 | `OpenRouter` |
| `.service`, not in the registry | 1 | `OpenRouter` |

Tests by ending: `.test` 1, `.property.test` 1.

Other code files: `vitest.config.ts`.

### `packages/infra`

Layer: none in the registry. 11 code files under `src`, 6 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.context` | 1 | `InfraStage` |
| under `internal/`, not asked | 2 | `internal/Secret.ts`, `internal/identity.ts` |
| `.rules` | 3 | `OpReferences`, `StagePlan`, `TurboCache` |
| `.schema` | 1 | `Stage` |
| `.secrets`, not in the registry | 1 | `OpReferences` |
| `.stack`, not in the registry | 3 | `GitHub`, `Inventory`, `InventoryDev` |

Tests by ending: `.test` 4, `.property.test` 2.

Other code files: `vitest.config.ts`.

### `packages/kernel`

Layer: none in the registry. 17 code files under `src`, 5 test files, 3 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.context` | 2 | `Actor`, `Agent` |
| `.id` | 1 | `Ids` |
| under `internal/`, not asked | 1 | `internal/identity.ts` |
| `.middleware` | 2 | `Identity`, `SameOrigin` |
| `.port` | 1 | `SessionLookup` |
| `.schema` | 6 | `Activity`, `AgentRun`, `Member`, `Role`, `Text`, `Wire` |
| no ending | 1 | `index.ts` |
| `.errors`, not in the registry | 1 | `AccessError` |
| `.pointer`, not in the registry | 1 | `Terms` |
| `.vocab`, not in the registry | 1 | `Terms` |

Tests by ending: `.test` 3, `.property.test` 2.

Other code files: `test/ActivityMarks.types.ts`, `test/TermsPointer.types.ts`, `vitest.config.ts`.

### `packages/ontology`

Layer: none in the registry. 14 code files under `src`, 8 test files, 7 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 2 | `internal/identity.ts`, `internal/terms.ts` |
| `.rules` | 3 | `Constructs`, `Fixture`, `Pointers` |
| `.schema` | 1 | `Graph` |
| no ending | 8 | `Enrolled.ts`, `Generated.ts`, `Lift.ts`, `Project.ts`, `Reason.ts`, `Thread.ts`, `Turtle.ts`, `Write.ts` |

Tests by ending: `.test` 7, `.property.test` 1.

Other code files: `scripts/reason.ts`, `scripts/write.ts`, `test/support/ask.ts`, `test/support/constructs.ts`, `test/support/coverage.ts`, `test/support/fixtures.ts`, `vitest.config.ts`.

### `packages/review`

Layer: none in the registry. 25 code files under `src`, 10 test files, 4 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.atoms` | 3 | `Density`, `Kept`, `ReviewRegion` |
| under `internal/`, not asked | 15 | `internal/CountStart.schema.ts`, `internal/PhoneDrawer.tsx`, `internal/ReviewGrid.tsx`, `internal/ReviewQueue.tsx`, `internal/ReviewText.rules.ts`, `internal/WorkList.tsx`, `internal/atomContext.adapter.ts`, `internal/browser.ts`, `internal/facetColumn.ts`, `internal/identity.ts`, `internal/keptStore.ts`, `internal/parts.tsx`, `internal/sizing.ts`, `internal/tanstackTable.adapter.ts`, `internal/tanstackVirtual.adapter.ts` |
| `.rules` | 1 | `ReviewDraft` |
| `.schema` | 2 | `ReviewDecision`, `SavedProgress` |
| `.component`, not in the registry | 1 | `ReviewRegion` |
| `.hook`, not in the registry | 1 | `SavedProgress` |
| `.types`, not in the registry | 1 | `ReviewRegion` |
| `.words`, not in the registry | 1 | `ReviewWords` |

Tests by ending: `.test` 6, `.property.test` 3, `.atoms.test` 1.

Other code files: `test/fixtures/cycle.ts`, `test/fixtures/fabrication.ts`, `test/fixtures/jobs.ts`, `vitest.config.ts`.

### `packages/tooling/tool/cli`

Layer: none in the registry. 92 code files under `src`, 48 test files, 6 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.command` | 15 | `Root`, `commands/Check/Check`, `commands/Check/CheckChanged`, `commands/ConfigSync/ConfigSync`, `commands/Deps/Deps`, `commands/Docs/Docs`, `commands/Infra/Infra`, `commands/Laws/Laws`, `commands/Mutants/Mutants`, `commands/Patches/Patches`, `commands/Quality/Quality`, `commands/Release/Release`, `commands/Scratch/Scratch`, `commands/Vendor/Vendor`, `commands/VersionSync/VersionSync` |
| `.config` | 1 | `commands/Scratch/Scratch` |
| under `internal/`, not asked | 17 | `commands/Laws/internal/blocksCode.ts`, `commands/Laws/internal/budget.ts`, `commands/Laws/internal/defaultsCode.ts`, `commands/Laws/internal/directives.ts`, `commands/Laws/internal/effectImportsCode.ts`, `commands/Laws/internal/effectImportsJudge.ts`, `commands/Laws/internal/importsCode.ts`, `commands/Laws/internal/kit.ts`, `commands/Laws/internal/ledger.ts`, `commands/Laws/internal/lines.ts`, `commands/Laws/internal/listed.ts`, `commands/Laws/internal/ontologyTermsCode.ts`, `commands/Laws/internal/promiseCode.ts`, `commands/Laws/internal/refCallbacksCode.ts`, `commands/Laws/internal/shapesCode.ts`, `commands/Laws/internal/tagsCode.ts`, `commands/Laws/internal/tryCode.ts` |
| `.rules` | 41 | `Sync`, `commands/Check/CheckSummary`, `commands/ConfigSync/ConfigSync`, `commands/Deps/Deps`, `commands/Docs/Okf`, `commands/Infra/DatabaseDump`, `commands/Infra/InfraSetup`, `commands/Infra/PlanCheck`, `commands/Laws/Assertions`, `commands/Laws/BlockFiles`, `commands/Laws/Boundaries`, `commands/Laws/Defaults`, `commands/Laws/DeprecatedApis`, `commands/Laws/Diagnostics`, `commands/Laws/EffectImports`, `commands/Laws/Exports`, `commands/Laws/FastRefresh`, `commands/Laws/Keys`, `commands/Laws/ModelInputs`, `commands/Laws/OntologyTerms`, `commands/Laws/PrivatePaths`, `commands/Laws/Promises`, `commands/Laws/RefCallbacks`, `commands/Laws/Screens`, `commands/Laws/Shapes`, `commands/Laws/Tags`, `commands/Laws/Try`, `commands/Mutants/Mutants`, `commands/Patches/PatchesBuild`, `commands/Patches/PatchesCarry`, `commands/Patches/PatchesCheck`, `commands/Patches/PatchesInstalled`, `commands/Patches/PatchesProve`, `commands/Patches/PatchesRead`, `commands/Quality/Ceilings`, `commands/Quality/Strict`, `commands/Release/Release`, `commands/Scratch/Scratch`, `commands/Vendor/VendorCheck`, `commands/Vendor/VendorSync`, `commands/VersionSync/VersionSync` |
| `.schema` | 10 | `Repo`, `Report`, `Sync`, `commands/Check/CheckChanged`, `commands/Check/CheckSummary`, `commands/Laws/EffectImports`, `commands/Laws/Kinds`, `commands/Mutants/Mutants`, `commands/Patches/Patches`, `commands/Vendor/Vendor` |
| no ending | 2 | `bin.ts`, `commands/Check/CheckRunner.ts` |
| `.data`, not in the registry | 1 | `commands/Vendor/VendorSubset` |
| `.errors`, not in the registry | 1 | `Cli` |
| `.service`, not in the registry | 3 | `Repo`, `commands/Infra/Workstation`, `commands/Mutants/Vitest` |
| `.templates`, not in the registry | 1 | `commands/Scratch/Scratch` |

Tests by ending: `.test` 44, `.slow.test` 3, `.property.test` 1.

Other code files: `test/support/rootSources.ts`, `test/support/shapes.ts`, `test/support/sync.ts`, `test/support/tree.ts`, `vitest.config.ts`, `vitest.slow.config.ts`.

### `apps/inventory`

Layer: app (none in the registry). 42 code files under `src`, 51 test files, 8 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| no ending | 42 | `api/v1/Api.ts`, `api/v1/Document.ts`, `api/v1/Version.ts`, `server/AddressLimit.ts`, `server/App.ts`, `server/Model.ts`, `server/ModelRoute.ts`, `server/Models.ts`, `server/Observability.ts`, `server/RequestTelemetry.ts`, `server/SameOrigin.ts`, `server/Settings.ts`, `server/Telemetry.ts`, `server/handlers.ts`, `server/security.ts`, `server/worker.ts`, `web/App.tsx`, `web/Root.tsx`, `web/Workspace.tsx`, `web/components/app/AppShell.tsx`, `web/components/app/AppSidebar.tsx`, `web/components/app/BrandMark.tsx`, `web/components/app/SignedIn.tsx`, `web/components/app/ThemeToggle.tsx`, `web/lib/actor.ts`, `web/lib/api.ts`, `web/lib/devtools.ts`, `web/lib/form.ts`, `web/lib/models.ts`, `web/lib/ofThisPage.ts`, `web/lib/otlp.ts`, `web/lib/root.ts`, `web/lib/runtime.ts`, `web/lib/settings.ts`, `web/lib/telemetry.ts`, `web/lib/traceContext.ts`, `web/main.tsx`, `web/pages/ActivityPage.tsx`, `web/pages/GridGallery.tsx`, `web/pages/ReviewGallery.tsx`, `web/pages/gallery/JobsReview.tsx`, `web/preload.ts` |

Tests by ending: `.slow.test` 25, `.test` 24, `.property.test` 1, `.live.test` 1.

Other code files: `test/server/support/app.ts`, `test/server/support/columns.ts`, `test/server/support/files.ts`, `test/server/support/upload.ts`, `test/support/cost.ts`, `test/web/support/page.ts`, `vite.config.ts`, `vitest.config.ts`.

### `apps/model`

Layer: app (none in the registry). 12 code files under `src`, 8 test files, 3 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| no ending | 12 | `Address.ts`, `BackfillWait.ts`, `Bindings.ts`, `Database.ts`, `ModelRoutes.ts`, `ModelWorker.ts`, `Models.ts`, `Retention.ts`, `Session.ts`, `SignIn.ts`, `Telemetry.ts`, `UsageHost.ts` |

Tests by ending: `.test` 7, `.slow.test` 1.

Other code files: `test/support/binding.ts`, `test/support/signIn.ts`, `vitest.config.ts`.

### `packages/foundation/modeling/csv`

Layer: library (none in the registry). 15 code files under `src`, 4 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 7 | `internal/cellText.ts`, `internal/encoding.ts`, `internal/header.ts`, `internal/identity.ts`, `internal/machine.ts`, `internal/sniff.ts`, `internal/writer.ts` |
| `.schema` | 5 | `CsvDiagnostic`, `CsvOptions`, `CsvPosition`, `CsvRead`, `CsvTable` |
| no ending | 1 | `index.ts` |
| `.codec`, not in the registry | 1 | `Csv` |
| `.errors`, not in the registry | 1 | `CsvError` |

Tests by ending: `.property.test` 3, `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/foundation/modeling/identity`

Layer: library (none in the registry). 10 code files under `src`, 13 test files, 2 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 2 | `internal/generated/SparTerms.ts`, `internal/schemaStatics.ts` |
| no ending | 8 | `Curie.ts`, `Fibered.ts`, `Id.ts`, `IdentityRegistry.ts`, `PnLocal.ts`, `Vocab.ts`, `index.ts`, `packages.ts` |

Tests by ending: `.test` 12, `.equivalence.test` 1.

Other code files: `test/support/fcRuns.ts`, `vitest.config.ts`.

### `packages/foundation/modeling/schema`

Layer: library (none in the registry). 14 code files under `src`, 5 test files, 2 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 2 | `LiteralKit/internal/builders.ts`, `SchemaUtils/internal/staticDescriptors.ts` |
| `.schema` | 1 | `LiteralKit/LiteralKit` |
| no ending | 10 | `LiteralKit/index.ts`, `SchemaUtils/collectAnnotationsAt.ts`, `SchemaUtils/defectDiagnostics.ts`, `SchemaUtils/index.ts`, `SchemaUtils/isCodecDataFirst.ts`, `SchemaUtils/optionalDefect.ts`, `SchemaUtils/toEquivalence.ts`, `SchemaUtils/withKeyDefaults.ts`, `SchemaUtils/withLiteralKitStatics.ts`, `SchemaUtils/withStatics.ts` |
| `.errors`, not in the registry | 1 | `LiteralKit/LiteralKit` |

Tests by ending: `.test` 5.

Other code files: `test/support/fcRuns.ts`, `vitest.config.ts`.

### `packages/foundation/modeling/utils`

Layer: library (none in the registry). 27 code files under `src`, 15 test files, 2 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 1 | `internal/StructPath.ts` |
| no ending | 26 | `Array.ts`, `Bool.ts`, `Data.ts`, `DateTime.ts`, `DrainableWorker.ts`, `Equal.ts`, `Errors.ts`, `FileSystem.ts`, `GlobalValue.ts`, `HostProcess.ts`, `Html.ts`, `NodeUrl.ts`, `Number.ts`, `Option.ts`, `Path.ts`, `Predicate.ts`, `Random.ts`, `Record.ts`, `Schema.ts`, `Str.ts`, `Stream.ts`, `Struct.ts`, `Text.ts`, `Utils.ts`, `index.ts`, `thunk.ts` |

Tests by ending: `.test` 14, `.equivalence.test` 1.

Other code files: `test/support/fcRuns.ts`, `vitest.config.ts`.

### `packages/foundation/modeling/vocabulary`

Layer: library (none in the registry). 5 code files under `src`, 4 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 1 | `internal/identity.ts` |
| `.rules` | 1 | `Rules` |
| `.schema` | 1 | `Model` |
| `.mark`, not in the registry | 1 | `Pointer` |
| `.vocab`, not in the registry | 1 | `Rdf` |

Tests by ending: `.test` 3, `.property.test` 1.

Other code files: `vitest.config.ts`.

### `packages/foundation/modeling/xlsx`

Layer: library (none in the registry). 21 code files under `src`, 5 test files, 2 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| under `internal/`, not asked | 11 | `internal/container.ts`, `internal/formula.ts`, `internal/identity.ts`, `internal/numberFormat.ts`, `internal/ooxml.ts`, `internal/serial.ts`, `internal/sheet.ts`, `internal/text.ts`, `internal/trusted.ts`, `internal/workbookPart.ts`, `internal/writer.ts` |
| `.schema` | 7 | `XlsxAddress`, `XlsxCell`, `XlsxDiagnostic`, `XlsxOptions`, `XlsxRead`, `XlsxSerial`, `XlsxWorkbook` |
| no ending | 1 | `index.ts` |
| `.codec`, not in the registry | 1 | `Xlsx` |
| `.errors`, not in the registry | 1 | `XlsxError` |

Tests by ending: `.property.test` 3, `.read.test` 1, `.test` 1.

Other code files: `test/support/workbooks.ts`, `vitest.config.ts`.

### `packages/foundation/primitive/types`

Layer: library (none in the registry). 5 code files under `src`, 1 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| no ending | 1 | `index.ts` |
| `.types`, not in the registry | 4 | `TArray`, `TString`, `TUnsafe`, `TUtils` |

Tests by ending: `.test` 1.

Other code files: `vitest.config.ts`.

### `packages/foundation/typing/unsafe-assert`

Layer: library (none in the registry). 1 code files under `src`, 0 test files, 0 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| no ending | 1 | `unsafeAssert.ts` |

### `packages/ui`

Layer: library (none in the registry). 135 code files under `src`, 0 test files, 1 other code files.

| Kind | Files | Which |
| --- | --- | --- |
| `.atoms` | 3 | `ContentWidth`, `Route`, `ShellSlots` |
| under `internal/`, not asked | 1 | `internal/browser.ts` |
| no ending | 116 | `components/accordion.tsx`, `components/action-bar.tsx`, `components/alert-dialog.tsx`, `components/alert.tsx`, `components/aspect-ratio.tsx`, `components/attachment.tsx`, `components/avatar.tsx`, `components/badge.tsx`, `components/breadcrumb.tsx`, `components/bubble.tsx`, `components/button-group.tsx`, `components/button.tsx`, `components/calendar.tsx`, `components/card.tsx`, `components/carousel.tsx`, `components/chart.tsx`, `components/checkbox.tsx`, `components/collapsible.tsx`, `components/combobox.tsx`, `components/command.tsx`, `components/context-menu.tsx`, `components/data-grid/data-grid-cell-preview.tsx`, `components/data-grid/data-grid-cell-variants.tsx`, `components/data-grid/data-grid-cell.tsx`, `components/data-grid/data-grid-column-header.tsx`, `components/data-grid/data-grid-context-menu.tsx`, `components/data-grid/data-grid-data-cell.tsx`, `components/data-grid/data-grid-features.ts`, `components/data-grid/data-grid-paste-dialog.tsx`, `components/data-grid/data-grid-row-models.ts`, `components/data-grid/data-grid-row.tsx`, `components/data-grid/data-grid-search.tsx`, `components/data-grid/data-grid-select-column.tsx`, `components/data-grid/data-grid-state.ts`, `components/data-grid/data-grid-types.ts`, `components/data-grid/data-grid-utils.ts`, `components/data-grid/data-grid.tsx`, `components/data-grid/use-badge-overflow.ts`, `components/data-grid/use-data-grid.ts`, `components/data-table/data-table-cards.tsx`, `components/data-table/data-table-column-header.tsx`, `components/data-table/data-table-config.ts`, `components/data-table/data-table-date-filter.tsx`, `components/data-table/data-table-faceted-filter.tsx`, `components/data-table/data-table-features.ts`, `components/data-table/data-table-filter-menu.tsx`, `components/data-table/data-table-filters.ts`, `components/data-table/data-table-frame-skeleton.tsx`, `components/data-table/data-table-pagination.tsx`, `components/data-table/data-table-parsers.ts`, `components/data-table/data-table-range-filter.tsx`, `components/data-table/data-table-records.tsx`, `components/data-table/data-table-skeleton.tsx`, `components/data-table/data-table-slider-filter.tsx`, `components/data-table/data-table-sort-menu.tsx`, `components/data-table/data-table-state.ts`, `components/data-table/data-table-toolbar.tsx`, `components/data-table/data-table-types.ts`, `components/data-table/data-table-utils.ts`, `components/data-table/data-table-view-options.tsx`, `components/data-table/data-table.tsx`, `components/data-table/format.ts`, `components/data-table/id.ts`, `components/dialog.tsx`, `components/direction.tsx`, `components/drawer.tsx`, `components/dropdown-menu.tsx`, `components/empty.tsx`, `components/faceted.tsx`, `components/field.tsx`, `components/file-upload.tsx`, `components/form.tsx`, `components/hover-card.tsx`, `components/input-group.tsx`, `components/input-otp.tsx`, `components/input.tsx`, `components/item.tsx`, `components/kbd.tsx`, `components/label.tsx`, `components/marker.tsx`, `components/menubar.tsx`, `components/message-scroller.tsx`, `components/message.tsx`, `components/native-select.tsx`, `components/navigation-menu.tsx`, `components/pagination.tsx`, `components/popover.tsx`, `components/progress.tsx`, `components/radio-group.tsx`, `components/resizable.tsx`, `components/scroll-area.tsx`, `components/select.tsx`, `components/separator.tsx`, `components/sheet.tsx`, `components/sidebar.tsx`, `components/skeleton.tsx`, `components/slider.tsx`, `components/sonner.tsx`, `components/sortable.tsx`, `components/spinner.tsx`, `components/stepper.tsx`, `components/sticky-table.tsx`, `components/switch.tsx`, `components/table.tsx`, `components/tabs.tsx`, `components/textarea.tsx`, `components/toggle-group.tsx`, `components/toggle.tsx`, `components/tooltip.tsx`, `components/tour.tsx`, `hooks/use-data-table.ts`, `hooks/use-debounced-callback.ts`, `hooks/use-isomorphic-layout-effect.ts`, `hooks/use-mobile.ts`, `hooks/use-ref-with-init.ts`, `hooks/use-value-as-ref.ts` |
| `.browser`, not in the registry | 1 | `SaveFile` |
| `.codec`, not in the registry | 1 | `Json` |
| `.component`, not in the registry | 9 | `AgentRun`, `Code`, `ListTable`, `NotSet`, `PageHeader`, `ProposedValue`, `Skeletons`, `StatusPill`, `TableSearch` |
| `.format`, not in the registry | 1 | `Dates` |
| `.measure`, not in the registry | 1 | `TextWidth` |
| `.provider`, not in the registry | 1 | `Theme` |
| `.words`, not in the registry | 1 | `ProposalSource` |

Other code files: `test/support/Storage.twin.ts`.

### `packages/patches`

Layer: none in the registry. 0 code files under `src`, 5 test files, 15 other code files.

Tests by ending: `.test` 5.

Other code files: `test/alchemy-domain/01-computed-instance-id/Card.aggregate.ts`, `test/alchemy-domain/01-computed-instance-id/WritingCard.decision.ts`, `test/alchemy-domain/03-a-schemas-own-guards/Code.aggregate.ts`, `test/alchemy-domain/03-a-schemas-own-guards/Exact.aggregate.ts`, `test/alchemy-domain/03-a-schemas-own-guards/Ticket.aggregate.ts`, `test/alchemy-domain/03-a-schemas-own-guards/Unread.aggregate.ts`, `test/alchemy-domain/04-a-rule-by-its-name/Loosened.aggregate.ts`, `test/alchemy-domain/04-a-rule-by-its-name/Slipping.aggregate.ts`, `test/alchemy-domain/04-a-rule-by-its-name/Tally.aggregate.ts`, `test/alchemy-domain/04-a-rule-by-its-name/Tally.rules.ts`, `test/alchemy-domain/05-a-structs-defaults/Clocked.aggregate.ts`, `test/alchemy-domain/05-a-structs-defaults/Listed.aggregate.ts`, `test/alchemy-domain/05-a-structs-defaults/Meter.aggregate.ts`, `test/alchemy-domain/06-a-found-sequence-keeps-its-time/Diary.model.ts`, `vitest.config.ts`.

