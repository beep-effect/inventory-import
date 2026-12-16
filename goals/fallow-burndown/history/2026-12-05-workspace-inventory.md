---
type: History
title: Workspace findings after the review-row cleanup
description: Fallow measurements on merged source, the remaining complexity by package and measured coverage of the review-row builder.
---

# Workspace findings after the review-row cleanup

The [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47502898469) checked out
`9e8896cb90d695f9eb41690611d880636d536f1d` and installed the frozen lockfile. Fallow 3.53.0's doctor found
45 workspaces and passed all seven enabled checks. The reports use the checked-in configuration, including the
first-party Inventory build helpers. The config excludes scratchpad, scratch files, other worktrees and web
assets served by URL. [Full reports and coverage maps](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)

| Measure | Result |
| --- | ---: |
| Dead-code findings | 155 |
| Clone groups / instances / duplicated lines | 253 / 610 / 5,779 |
| Functions above 7 cyclomatic | 482 |
| Functions above 10 cognitive | 282 |
| Distinct functions above either limit | 507 |
| Functions with estimated CRAP at least 30 | 200 |

The 155 comprise two unused-file candidates, six unused exports, 130 namespace members, 13 duplicate export names,
three duplicate export aliases and one unused component prop. The health report covers 51,792 functions.
Of its 513 reported functions, 507 exceed the agreed complexity limits. The six other rows are in the artifact.
The CRAP estimates below come from the scan without coverage. Each row counts functions in the nearest owning
package. A function above both complexity limits contributes once.

| Owner | Over either limit | Estimated CRAP ≥30 | Highest CRAP estimate in the report |
| --- | ---: | ---: | --- |
| `packages/tooling/tool/cli` | 314 | 123 | `read` in `ontologyTermsCode.ts` (733.4) |
| `packages/catalog/domain` | 37 | 10 | `layoutSheet` in `SheetLayout.rules.ts` (892.3) |
| `packages/foundation/modeling/xlsx` | 26 | 11 | `start` in `sheet.ts` (283.7) |
| `packages/catalog/web` | 23 | 7 | `run` in `LiveReview.atoms.ts` (126.5) |
| `packages/review` | 20 | 11 | `RegionBody` in `ReviewRegion.component.tsx` (2580) |
| `apps/inventory` | 19 | 5 | `check` in `Migrations.service.ts` (79.4) |
| `packages/tooling/tool/agent-record` | 19 | 13 | `runErase` in `Erase.command.ts` (1406) |
| `packages/foundation/modeling/csv` | 8 | 4 | `plainStep` in `machine.ts` (71.3) |
| `packages/drivers/agent-record-ingest` | 7 | 3 | `handle("start")` in `erase.ts` (148.4) |
| `packages/catalog/contract` | 6 | 2 | `readGroup` in `ProposalGroup.value.ts` (63.6) |
| `packages/ontology` | 6 | 3 | `<arrow>` in `Constructs.rules.ts` (79.4) |
| `packages/foundation/ui-system/ui` | 5 | 3 | `onKey` in `TableSearch.runtime.ts` (49.5) |
| `packages/access/web` | 4 | 0 | No score reported |
| `packages/access/host` | 2 | 0 | No score reported |
| `packages/client` | 2 | 1 | `run` in `Optimistic.atoms.ts` (148.4) |
| `packages/drivers/d1` | 2 | 2 | `<arrow>` in `sqlText.ts` (79.4) |
| `packages/foundation/modeling/utils` | 2 | 0 | No score reported |
| `apps/taxonomy` | 1 | 0 | No score reported |
| `packages/access/contract` | 1 | 1 | `negotiated` in `ReaderSettings.value.ts` (116.3) |
| `packages/catalog/host` | 1 | 0 | No score reported |
| `packages/foundation/primitive/locale` | 1 | 1 | `checkHook` in `IssueWords.ts` (31.6) |
| `packages/patches` | 1 | 0 | No score reported |

## Review-row results on merged code

The review package's 343 tests passed. Vitest 5.1.2 and its matching V8 provider produced an Istanbul map scoped
to `packages/review/src/Draft/Standing.rules.ts`. The [earlier suite](2026-12-04-first-cleanup.md) had 344 tests
and the same source scope. Both measured complete coverage of `build`.

| Function | Earlier cyclomatic / cognitive | Merged cyclomatic / cognitive | Earlier measured CRAP | Merged measured CRAP |
| --- | --- | --- | ---: | ---: |
| `build` | 46 / 70 | 7 / 6 | 46.0 | 7.0 |
| `viewRows` | 14 / 37 | 14 / 37 | 14.2 | 14.2 |

`viewRows` remains above both complexity limits at 89.2% coverage. It is the only remaining complexity exceedance
in this file. The CSV suite passed 151 tests. The unmodified UTF-8 validator measured 20.0 CRAP, at 20 cyclomatic
and 29 cognitive, establishing the base for its separate batch.

## PR gate verification

[PR 1213](https://github.com/beep-effect/inventory-import/pull/1213) merged at `88ebb4d` after its
[hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47496441999) passed. The
[attribution history](2026-12-05-hosted-attribution.md) records real production violations, and the
[first cleanup](2026-12-04-first-cleanup.md) records both CLI versions at the exact boundaries. The CLI fixtures
run the test-function gate at 7/10 and over each cap independently (8/10 and 7/11). They also exercise inherited
test complexity and advisory CRAP.

## Dead-code traces

The [native traces](https://github.com/beep-effect/inventory-import/actions/runs/47503575527/artifacts/15925991383)
on `4a96c84a8` found no references or re-exports for the catalog's private `instant`, the ontology CLI's
`examples`, or the usage allowance's module-level `cases` and `isAnyOf`. None is exposed by its package export
map. Catalog fields already use the kernel's validated `Instant`. Ontology commands use the singular `example`.
The usage module's `guards` is used by transitions, proofs and commands. The `State` schema still owns its
tagged-union operations.

The trace of the Inventory API's `apiPrefix` names the live import from the server telemetry layer. It stays.
Fallow could not trace `EditBody` as an export because it is private. Source inspection shows that the public
`EditForm` consumes `value` to initialize its provider, and the body reads the editing atom. Passing only
`label`, `size` and `onSave` into the body keeps the public prop and removes the unused private one.

The next scan, on `b1a0e9fa2`, counted 150 findings against 155 on `4a96c84a8`. Unused exports fell from six to two, and the unused component prop disappeared. The catalog contract, usage, ontology CLI command and review test commands passed. [Dead-code report, native traces and consumer tests](https://github.com/beep-effect/inventory-import/actions/runs/47504147634)

The two remaining unused exports were `runsOf` and `removePress` in catalog domain test support. The two unreachable modules were the catalog web tests' `TabIdentity` schema and Web Locks adapter. All four native traces found no consumers or re-exports. Neither package publishes its test directory. The adapter appeared by path in the defaults and Promise laws as an allowed exception, so its two exceptions were removed with it. The public `EditForm` trace found three live consumers. [Four removal traces and live form consumers](https://github.com/beep-effect/inventory-import/actions/runs/47504147634/artifacts/15926710901)

### Encoded types and export aliases

All 130 namespace-member rows in the native report name `Encoded`. Across 85 files, each named parent has both an exported schema value and an exported namespace declaring the reported type. The schema standard requires this encoded type on every exported schema. Keep all 130. The report names the file, parent, member and finding identifier for each one. [Per-symbol report](https://github.com/beep-effect/inventory-import/actions/runs/47504147634/artifacts/15926710901) and [schema type contract](../../../docs/standards/schema-first.md).

For 116 rows, the owning package's generated `Encoded.types.test.ts` also imports the reported module and compares that exact namespace member with the schema's inferred encoded type. The remaining 14 declarations are outside the generator's package-root `src/` selection. They still have the exported-schema contract. The nested inventory CLI owns eight tagged errors and the `Expectation` literal kit. Test support owns `AuthCallFailed`, `SubmitFailed`, `DigestFailed`, `ModuleNotLoaded` and the `Sent` union. [Drift-test file selection](../../../packages/tooling/tool/cli/src/commands/Laws/Encoded.check.ts).

The three duplicate-export aliases each have a module contract. The data-table toolbar imports the named date and slider filter types and loads their modules through the default component export. The UI package publishes both modules. The review package publishes the named `PhoneDrawer` component through its component subpath, and its lazy loader takes the default export. Keep both names in all three modules. [Toolbar](../../../packages/foundation/ui-system/ui/src/components/data-table/data-table-toolbar.tsx), [UI exports](../../../packages/foundation/ui-system/ui/package.json), [drawer loader](../../../packages/review/src/Region/PhoneDrawerLazy.component.tsx) and [review exports](../../../packages/review/package.json).

### Duplicate export names

At `13d64e58b`, the second cleanup left 146 findings: 130 schema namespaces, 13 pairs of export names and three aliases. There were zero unused files, unused exports or unused component props. The catalog domain passed 575 tests, the catalog web package passed 487 and the two changed CLI laws passed 51. Native traces for every location of every pair and alias are in the same artifact. [Second scan and traces](https://github.com/beep-effect/inventory-import/actions/runs/47505501017/artifacts/15926817572) and [consumer checks](https://github.com/beep-effect/inventory-import/actions/runs/47505501017).

| Names | Traced contract and disposition |
| --- | --- |
| `Node`, `children`, `isNode` | The identity reader and try-statement reader had identical implementations. PR 1253 consolidated them. Its hosted scan counted 10 duplicate names after the change, down from 13, and its three identity suites passed 87 tests. [Changed report](https://github.com/beep-effect/inventory-import/actions/runs/47506025130/artifacts/15926344649) |
| `Marked`, `NotMarked` | The tuple guard imports the exact fixture's event and rejection. The unread fixture's five commands use their own local classes. Both unread-fixture exports had zero references or re-exports. Keep the classes in the fixture the prover reads and remove the two export modifiers. |
| `Entry`, `Frontmatter` | The repository service returns directory entries to three CLI readers. Decisions reads a title-bearing entry. The text schema decodes a frontmatter mapping. The corpus schema models the result of looking for frontmatter. Both schemas have traced consumers. |
| `TestFile`, `TurboTask` | The idioms law uses a test path predicate and mutation tests use a mutant test record. The Turbo configuration schema identifies a root or package task. The check summary records the result of running one. |
| `emailMissing`, `emailRefused` | The sign-in form and add-person form give instructions specific to the person using that form. Tests for each form import its own messages. |
| `scriptsCommand`, `sourceOf` | The commands live under different parents and run different checks. The Effect-import reader returns an optional source; the try-statement reader returns an empty string for a missing source. Both contracts have callers. |

## CSV byte decoding

[PR 1249](https://github.com/beep-effect/inventory-import/pull/1249) changed the CSV decoder at `e517e3834`.
Its base was `9e8896cb9`. Both hosted runs passed. The base CSV suite passed 151 tests and the changed suite passed 157. Fallow 3.53.0
reported 100% measured coverage of each function in the table on both revisions. The changed width classifier
measured 6 cyclomatic, 5 cognitive and 6.0 CRAP. Sequence validation at the current offset measured 6/6 and
6.0 CRAP. The extracted encoding detector measured 3/2 and 3.0 CRAP.

| Function | Base cyclomatic / cognitive | Changed cyclomatic / cognitive | Base measured CRAP | Changed measured CRAP |
| --- | --- | --- | ---: | ---: |
| `firstInvalidUtf8` | 20 / 29 | 3 / 3 | 20.0 | 3.0 |
| `bomOf` | 8 / 6 | 3 / 3 | 8.0 | 3.0 |
| `decodeInput` | 7 / 12 | 5 / 8 | 7.0 | 5.0 |

The artifacts include each suite's Istanbul map and Fallow's per-function report.
[Base measurements](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)
and [changed measurements](https://github.com/beep-effect/inventory-import/actions/runs/47503074716/artifacts/15925238191).

## XLSX writer

The XLSX package passed 209 tests at both revisions. Vitest's V8 provider produced the Istanbul maps for the writer. From `4a96c84a8` to `e7b5f2cef`, `escaped` fell from 27 cyclomatic and 27 cognitive to 3 and 2. Its measured CRAP fell from 27.0 to 3.0. The package parts reader `partsOf` fell from 7/12 to 3/2 and from 7.0 to 3.0 measured CRAP. The native audit of PR 1250 also passed against the first parent of the tested merge, with zero introduced findings. [Base report](https://github.com/beep-effect/inventory-import/actions/runs/47503653399/artifacts/15926092242), [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47503653399/artifacts/15925654199) and [first-parent audit](https://github.com/beep-effect/inventory-import/actions/runs/47503689651/artifacts/15925413627).

## Fixture export verification

The workspace dead-code scan on `b016d6bbd` measured 144 findings after both standalone fixture exports were made private. The comparable inventory started at 155. The remaining rows are 130 unused namespace members, 11 duplicate export names and three duplicate aliases. The two fixture suites passed on the same revision. [Native dead-code report](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/artifacts/15926529356) and [fixture suite](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/job/145633379493).

The hosted documentation check counted one remaining noncanonical example tag and one missing category in the catalog's `internal/described.ts` after removal of the unused `instant` helper. Each corresponding ledger entry was reduced from two to one. [Documentation check](https://github.com/beep-effect/inventory-import/actions/runs/47506888311/job/145635177934).

## Web Locks adapter retained after a new consumer landed

The older trace found no consumer of the catalog web tests' lock manager. By `d9b7fda58`, the draft-model
test imported `makeWebLocks` and installed its lock manager on the test navigator. The hosted catalog web
check caught the missing module. The adapter and its existing defaults and Promise law entries were restored
from that main revision. The historical counts above describe the commits named alongside them.
[Draft-model consumer](https://github.com/beep-effect/inventory-import/blob/d9b7fda58529258f1a39a46f3397b7f78b75c8a3/packages/catalog/web/test/Draft/DraftModel.test.ts#L784) · [Hosted failure](https://github.com/beep-effect/inventory-import/actions/runs/47510962981/job/145647807494)
