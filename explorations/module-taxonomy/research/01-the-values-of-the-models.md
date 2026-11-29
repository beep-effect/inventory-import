---
type: Research
title: "The values of the models and contracts"
description: "A count of every value schema the three contexts' model and contract packages declare, where each sits today, who reads it, and what one value to a file ending .value.ts would move, made after decision 22 by four readers each checked by a second."
from: explorations/module-taxonomy
---

# The values of the models and contracts

Made on 2026-11-28 at `d0b81873`, after decision 22 ("Yes, models only": a value of a model or a contract is one to a
file ending `.value.ts`). Four readers each listed every value schema of one group of packages, and a second agent
re-read each list against the files and tried to prove it wrong. Nothing was changed in a package.

A value here is an Effect Schema for one thing with no identity of its own: a checked or branded primitive, a small
struct or opaque class used as a field's type, a set of literals. Not an event, command, rejection, state, view,
port, context, or the struct an endpoint takes or answers with.

## The count

Decision 22 was asked with "4 of the 44 `.schema.ts` files are in a model". That counted files by their ending. Read
by what they declare, the same packages hold **153 values in 39 files**, and the checkers named thirteen more entries, some of them several schemas.

| Packages | Values | Files that declare them | Read only by their own file | Read by more than one module | Missed, by the checker |
| --- | --- | --- | --- | --- | --- |
| catalog model | 62 | 17 | 21 | 17 | 6 |
| catalog contract | 80 | 16 | 38 | 9 | 3 |
| access (model and contract) | 8 | 3 | 4 | 0 | 4 |
| usage (model and contract) | 3 | 3 | 1 | 1 | 0 |
| all | 153 | 39 | 64 | 27 | 13 |

By what each is: 78 value, 51 literal-set, 12 record-of-fields, 8 branded-id, 4 other.

Where they sit today, by the ending of the file:

| Packages | Endings |
| --- | --- |
| catalog model | `.rules` 31, `.schema` 14, `.port` 9, `.state` 5, `.context` 2, `.rejection` 1 |
| catalog contract | `.read` 46, `.payload` 23, `.id` 7, `internal` 3, `.rejection` 1 |
| access (model and contract) | `.read` 3, `.rules` 3, `.payload` 2 |
| usage (model and contract) | `.schema` 1, `.payload` 1, `.port` 1 |

So the values are not in `.schema.ts` files. Half of the catalog model's sit in `.rules.ts` files (the cells and
tables of a read spreadsheet, the plan of a confirm), and the catalog contract's sit in `.read.ts` and `.payload.ts`
beside the structs that use them.

## What one value to a file would meet

- **A value only its own file reads.** 64 of the 153. Moved out, each becomes a file whose one importer is the file it
  left (`AllowanceAnswerKind` and its port, `Status` and `Import.state.ts`, which would then import its state's type
  back). The catalog-model experiment had already kept such a schema in its block's file ("A schema only its block
  uses sits in that block's file").
- **Export keys.** A contract's values are reached through keys that name the file they sit in (`./Ids`, `./Staged`,
  `./Answer`, `./SessionState`): 17 keys of the catalog contract alone, and 24 test files import `ImportId` through
  `./Ids`. Decision 5 leaves keys as they are, so each emptied file needs a key per value or stays as a file that
  only re-exports.
- **Branded ids.** 8 of the values. The registry has `.id.ts` for them and six already sit in one
  (`Catalog.id.ts`, beside `Uuid`, a plain value the four uuid ids are made from); decision 22 left open whether an id is a `.value.ts`.
- **Records of fields.** 12 are plain objects of field schemas that an event and a state spread (`GroupState.act`,
  `decision`, `whose`), not schemas. Whether one is a value is not decided.
- **Values that are several schemas.** `SignUpRule` with its two cases, `PlannedRow` with four, `ItemsAsRead` with
  two: one file each holds a union and its members, or the count grows again.
- **The laws.** The registry has no `value` row, so `block-files` refuses every `.value.ts` today; its `schema` row
  says "value schemas", which the new row would repeat; the count of decision 8 knows `commands/` and `events/` and
  no `values/`, and nothing in it knows a folder at a model's root. The Defaults law names
  `Reading/Spreadsheet.rules.ts` by path for `Cell`.
- **Inputs and pointers.** The models' `turbo.json` inputs list endings and have none for `.value.ts`. The ontology's
  enrolment names three contract files by path and export (`ModelCall.payload.ts#ModelCallPurpose`,
  `SessionState.read.ts#OrganizationChoice`, `#Membership`). Two `.mjs` scripts of the app import `SpreadsheetTable`
  through its key.
- **Schema identifiers.** A contract's value is annotated from a string that names its file's subject
  (`"Allowance/ModelCall"`); written again from the new file's name, the identifier the HTTP document and the
  ontology read changes.

## What holds

- **No lock names a value's file.** Three locked rules of the catalog call `seal`, `CUT` and `MOST_BELOW` by bare
  name, so those three stay named imports wherever `Level` and `Below` go. Usage's lock names only the constant
  `dailyModelCalls`.
- **Mutants are anchored on text**, and the six that name `Row/Row.state.ts` sit on helpers that stay there.
- **No service key moves**: no value is a `Context.Service`.
- **No import cycle is made** in the models. Two records of fields of the catalog contract (`headFields`,
  `resultFields`) would make one if moved apart from the structs they describe.

## Named twice

`IdText` is declared four times (usage's model, catalog's `Actor.context.ts`, the kernel, the Better Auth driver).
The catalog model's `ImportKey` and `RowKey` carry the contract's brands on purpose, bounded for the prover. The
catalog contract has `ViewOperator` and `FilterOperator` (twelve literals in common), `ColumnType` and
`FilterVariant`, `Confidence` and `suggestionConfidence`. Access's `signUpOfferOf` returns a hand-written union of
the contract's `SignUpOffer`. Usage writes `day: S.Int` inline five times.

## Every value listed

Importers are files under `src`; tests are not counted (with them `ImportId` has 46, not 22).


### catalog model

| Value | Declared in | What it is | Kind | Importers | Modules |
| --- | --- | --- | --- | --- | --- |
| `ImportKey` | `Review/Change.schema.ts` | S.String minLength 1, maxLength 64, S.brand("ImportId") | branded-id | 16 | Group, Import, Review, Row |
| `RowKey` | `Review/Change.schema.ts` | S.String minLength 1, maxLength 64, S.brand("RowId") | branded-id | 3 | Import, Review |
| `Step` | `Review/Change.schema.ts` | S.String minLength 1, maxLength 64 | value | 9 | Group, Import, Review, Row |
| `Change` | `Review/Change.schema.ts` | S.Int (a change number, 0 for none) | value | 25 | Group, Import, Review, Row |
| `Columns` | `Review/Change.schema.ts` | S.String maxLength 10_000 | value | 5 | Import |
| `Digest` | `Review/Change.schema.ts` | S.String maxLength 200 | value | 1 | Import |
| `Flags` | `Review/Change.schema.ts` | S.String maxLength 600_000 | value | 2 | Review, Row |
| `Rows` | `Review/Change.schema.ts` | S.String minLength 1, maxLength 1_000_000 | value | 2 | Group, Review |
| `Patch` | `Review/Change.schema.ts` | S.String maxLength 10_000 | value | 2 | Group, Review |
| `Label` | `Review/Change.schema.ts` | S.String maxLength 200 | value | 6 | Group, Import, Review, Row |
| `Size` | `Group/Size.schema.ts` | S.Int >= 1 | value | 2 | Group, Review |
| `decision` | `Row/Level.schema.ts` | const record of fields {change: Change, by, step, flags: S.String, madeOn: S.Int, label: S.String} spread by Level and Row.state's Decided | record-of-fields | 1 | Row |
| `Level` | `Row/Level.schema.ts` | S.Opaque of S.Struct {...decision, bySize, stepSize, flagsSize, labelSize: S.Int} | value | 4 | Review, Row |
| `Below` | `Row/Level.schema.ts` | S.String maxLength MOST_BELOW (1_000_000) | value | 1 | Review |
| `Undone` | `Row/Row.state.ts` | S.Opaque of S.Struct {change: Change, step: S.String, by: S.String} | value | 1 | Row |
| `reached` | `Row/Row.state.ts` | file-local const record of fields {importId: ImportKey, organizationId: S.String} spread by the row's state cases | record-of-fields | 0 (own file only) | none |
| `act` | `Group/Group.state.ts` | const record of fields {importId, organizationId, change, by, step, patch, rows, count: Size, madeOn, label} spread by GroupDecided's event and the Decided case | record-of-fields | 1 | Group |
| `staged` | `Import/Import.state.ts` | file-local const record of fields {organizationId, rows: S.Natural, confirms, matching: S.Int, columns: Columns, changes/confirmedAt/lastGroup/topGroup: Change, inForce/replaced/standing: S.Natural} spread by the import's state cases | record-of-fields | 0 (own file only) | none |
| `Status` | `Import/Import.state.ts` | S.Literals of the five State status tags | literal-set | 0 (own file only) | none |
| `whose` | `Review/Review.rejection.ts` | const record of fields {by: S.String, change: Change} spread by GroupedSince/UndoneSince and DecideRow's DecidedSince/PutBackSince | record-of-fields | 1 | Review |
| `Actor` | `Actor/Actor.context.ts` | S.Struct {organizationId: IdText, memberId: IdText, role: kernel Role}, the value of the CurrentActor request context | value | 0 | none |
| `IdText` | `Actor/Actor.context.ts` | file-local S.String maxLength 64 | value | 0 (own file only) | none |
| `FileKind` | `Reading/Spreadsheet.rules.ts` | S.Literals [csv, xlsx] | literal-set | 0 (own file only) | none |
| `CellType` | `Reading/Spreadsheet.rules.ts` | LiteralKit [text, number, date, boolean, empty, error] | literal-set | 1 | Reading |
| `Cell` | `Reading/Spreadsheet.rules.ts` | S.Struct {type: CellType, text: S.String, shown?, formula?: S.String} | value | 3 | Reading |
| `Column` | `Reading/Spreadsheet.rules.ts` | S.Struct {index: S.Int, letter, header, label: S.String} | value | 1 | Reading |
| `ExtraCell` | `Reading/Spreadsheet.rules.ts` | S.Struct {letter: S.String, cell: Cell} | value | 1 | Reading |
| `Row` | `Reading/Spreadsheet.rules.ts` | S.Struct {rowNumber: S.Int, cells: Cell[], extra: ExtraCell[] (emptyWhenLeftOut), hidden: S.Boolean (emptyWhenLeftOut)} | value | 1 | Reading |
| `SheetSummary` | `Reading/Spreadsheet.rules.ts` | S.Struct {name, position: S.Int, visibility: S.Literals [visible, hidden, veryHidden], rowCount: S.Int} | value | 4 | Reading |
| `SheetChoiceReason` | `Reading/Spreadsheet.rules.ts` | LiteralKit [onlySheetWithData, mostData, chosenByPerson, onlyHiddenSheetsHaveData] | literal-set | 1 | Reading |
| `SheetChoice` | `Reading/Spreadsheet.rules.ts` | S.Struct {name, position, sheetCount: S.Int, reason: SheetChoiceReason, explanation: S.String} | value | 3 | none |
| `CsvFormat` | `Reading/Spreadsheet.rules.ts` | S.TaggedStruct csv {delimiter: S.Literals [, ; tab \|], encoding: S.Literals [utf-8, windows-1252]} | value | 1 | Reading |
| `WorkbookFormat` | `Reading/Spreadsheet.rules.ts` | S.TaggedStruct xlsx {sheets: SheetSummary[], chosen: SheetChoice} | value | 1 | Reading |
| `NoteKind` | `Reading/Spreadsheet.rules.ts` | S.Literals of 27 note kinds (rowsAboveHeader ... notesNotKept) | literal-set | 1 | Reading |
| `Note` | `Reading/Spreadsheet.rules.ts` | S.Struct {kind: NoteKind, level: S.Literals [info, warning], message: S.String, rows: S.Int[]} | value | 4 | Reading |
| `SpreadsheetTable` | `Reading/Spreadsheet.rules.ts` | S.Struct {fileName, kind: FileKind, format: CsvFormat \| WorkbookFormat, headerRowNumber: S.Int, columns: Column[], rows: Row[], notes: Note[]} | value | 4 | Reading, Staging |
| `RowStatus` | `Review/Review.rules.ts` | LiteralKit [ready, needs, out, already] | literal-set | 1 | Confirm |
| `DateField` | `Review/CellRules.rules.ts` | contract Field.pick [firstReceivedOn, discontinuedOn] | literal-set | 1 | Review |
| `DimensionsCell` | `Review/CellReading.rules.ts` | file-local S.fromJsonString(S.Struct {length, width, height: OptionFromOptionalKey(S.Finite), unit: OptionFromOptionalKey(S.String)}) | value | 0 (own file only) | none |
| `VendorCell` | `Review/CellReading.rules.ts` | file-local S.Struct {vendor_name, vendor_sku (NullOr), unit_cost (Finite \| String), lead_time_days (NullOr Finite), is_preferred: OptionFromOptionalKey} | value | 0 (own file only) | none |
| `VendorsCell` | `Review/CellReading.rules.ts` | file-local VendorCell.pipe(S.Array, S.fromJsonString) | value | 0 (own file only) | none |
| `PlannedChange` | `Confirm/Confirm.rules.ts` | S.Opaque of S.Struct {change: contract Change, decidedByName: S.Option(S.String)} | value | 0 (own file only) | none |
| `PlannedStatus` | `Confirm/Confirm.rules.ts` | LiteralKit [ready, update, already, notImported] | literal-set | 0 (own file only) | none |
| `place` | `Confirm/Confirm.rules.ts` | file-local const record of fields {rowNumber: contract RowNumber, part: S.Int between 0 and maxPart, sku, name: S.String} | record-of-fields | 0 (own file only) | none |
| `written` | `Confirm/Confirm.rules.ts` | file-local const record of fields {...place, item: contract ItemFields, changes: PlannedChange[]} | record-of-fields | 0 (own file only) | none |
| `Sentence` | `Confirm/Confirm.rules.ts` | file-local S.String minLength 1, pattern /\S/ | value | 0 (own file only) | none |
| `reason` | `Confirm/Confirm.rules.ts` | file-local Sentence maxLength maxReason (contract), as a key schema of the already and notImported cases | value | 0 (own file only) | none |
| `PlannedRow` | `Confirm/Confirm.rules.ts` | PlannedStatus.mapMembers over four file-local S.Opaque cases (PlannedReady, PlannedUpdate, PlannedAlready, PlannedNotImported), S.toTaggedUnion("status") | value | 5 | (src root), Import |
| `ConfirmPlan` | `Confirm/Confirm.rules.ts` | S.Opaque of S.Struct {draft: contract ImportId, rows: PlannedRow[]} | value | 1 | Import |
| `ItemAsRead` | `Import/Rematch.rules.ts` | file-local S.Struct {id: contract ItemId, revision: S.Int} | value | 0 (own file only) | none |
| `CreatedAsRead` | `Import/Rematch.rules.ts` | file-local S.Struct {rowNumber: S.Int, part: S.Int} | value | 0 (own file only) | none |
| `ItemsAsRead` | `Import/Rematch.rules.ts` | S.Opaque of S.Struct {asked: S.Boolean, keys: S.String[], items: ItemAsRead[], created: CreatedAsRead[], suggestions: contract SuggestionId[]} | value | 4 | (src root), Import |
| `ColumnsAsked` | `Import/Rematch.rules.ts` | file-local S.Struct {reads: S.Int Option[], moves: ColumnMove.mapFields(pick field, was, column)[]} | value | 0 (own file only) | none |
| `DraftStatus` | `Import/ImportStore.port.ts` | LiteralKit [open, imported, takenBack] | literal-set | 2 | (src root), Import |
| `ConfirmedKind` | `Import/ImportStore.port.ts` | LiteralKit [confirmed, closed, moved, itemsChanged], the tags of the port's Confirmed answer | literal-set | 0 (own file only) | none |
| `TookBackKind` | `Import/ImportStore.port.ts` | LiteralKit [tookBack, nothingInForce], the tags of the port's TookBack answer | literal-set | 0 (own file only) | none |
| `DecidedKind` | `Import/ImportStore.port.ts` | LiteralKit [saved, closed, rematched, moved, itemsChanged], the tags of the port's Decided answer | literal-set | 0 (own file only) | none |
| `StoredDecisions` | `Import/ImportStore.port.ts` | S.Struct {decisions: contract SavedDecisions, authors/deciders/lastSavedBy: Record<String,String>, savedAt/lastSavedOn: Record<String,Finite>, saves: S.Int default 0} | value | 3 | (src root), Import |
| `ChoicesSaved` | `Import/ImportStore.port.ts` | LiteralKit [saved, same, closed, busy] | literal-set | 3 | (src root), Import |
| `ModelAvailability` | `Answer/Answerer.port.ts` | LiteralKit [on, off] | literal-set | 3 | Assistant, Suggestion |
| `CatalogModelPurpose` | `Answer/ModelAllowance.port.ts` | LiteralKit [view, suggest] | literal-set | 1 | none |
| `AllowanceAnswerKind` | `Answer/ModelAllowance.port.ts` | LiteralKit [taken, usedUp], the tags of the port's AllowanceAnswer | literal-set | 0 (own file only) | none |

Missed by the reader, named by the checker:

- `SheetSummary.visibility literal set (visible, hidden, veryHidden)` in `Reading/Spreadsheet.rules.ts`: An unnamed S.Literals literal set inline in SheetSummary at line 113. The census mentions it only inside SheetSummary's 'what', not as a row. Under one value per file it either stays inline or becomes its own value; the census does not say which.
- `Note.level literal set (info, warning)` in `Reading/Spreadsheet.rules.ts`: An unnamed inline S.Literals in Note at line 202. It is a literal set, but no census row decides it.
- `CsvFormat.delimiter and CsvFormat.encoding literal sets` in `Reading/Spreadsheet.rules.ts`: Two unnamed inline S.Literals in CsvFormat at line 154. Both are literal sets with no census row.
- `Field.pick([quantityOnHand, reorderPoint]) and Field.pick([isActive, lotTracked])` in `Review/CellRules.rules.ts`: Inline literal sets inside isCountField and isBooleanField at lines 104 and 106. They are the same sort as DateField, which got a row. The census left them out in a note, not as rows.
- `place.part (S.Int between 0 and maxPart)` in `Confirm/Confirm.rules.ts`: A checked primitive declared inline inside the file-local place record at line 42. It is folded into PlannedRow.value.ts with no row of its own.
- `SuggestAnswer` in `Suggestion/Suggest.rules.ts`: An exported S.Struct with no identity: arrays of small {rowNumber, name}, {rowNumber, category} and {field, heading} structs. It has 1 src importer (Suggestions.handler.ts). The census dropped it as a judgment call, but it is not a port message, an HTTP payload or an event. It is what the model's answer decodes to, so it fits the given definition of a value at least as well as CellType does.

### catalog contract

| Value | Declared in | What it is | Kind | Importers | Modules |
| --- | --- | --- | --- | --- | --- |
| `Uuid` | `Catalog.id.ts` | S.String.check(S.isUUID()), the base of the four uuid ids | value | 0 (own file only) | none |
| `ImportId` | `Catalog.id.ts` | Uuid branded "ImportId" | branded-id | 22 | (root), Import |
| `ItemId` | `Catalog.id.ts` | Uuid branded "ItemId" | branded-id | 8 | (root), Item |
| `ConfirmId` | `Catalog.id.ts` | Uuid branded "ConfirmId" | branded-id | 6 | (root), Import |
| `SuggestionId` | `Catalog.id.ts` | Uuid branded "SuggestionId" | branded-id | 4 | Suggestion |
| `UploadKey` | `Catalog.id.ts` | S.String length 1..64 branded "UploadKey" (the brand is a key, not an ...Id) | branded-id | 6 | Staging |
| `RowId` | `Catalog.id.ts` | S.String.check(S.isPattern(rowIdPattern)) branded "RowId" (row-7, row-8.2) | branded-id | 6 | Import, Suggestion |
| `instant` | `internal/Described.ts` | factory: S.String annotated format date-time plus a key description (not a schema constant) | other | 0 (own file only) | none |
| `personName` | `internal/Described.ts` | factory: S.String with a key description (member's name as it was then) | other | 2 | Import, Item |
| `reasonForPerson` | `internal/Described.ts` | S.String annotated: the sentence every error carries | value | 2 | (root), Import |
| `AiTrouble` | `Answer/AiUnavailable.rejection.ts` | S.Literals(aiTroubles): noKey, refused, busy, badAnswer, down | literal-set | 1 | none |
| `AiProvider` | `Answer/AnsweredBy.read.ts` | S.Literals(["openrouter"]) | literal-set | 1 | none |
| `AnsweredBy` | `Answer/AnsweredBy.read.ts` | S.TaggedUnion Model{provider, model, fallback} \| Rules{reason}, a field type of every AI-helped result | value | 11 | Assistant, Import |
| `ColumnId` | `Assistant/View.read.ts` | S.String length 1..64 | value | 0 (own file only) | none |
| `ColumnType` | `Assistant/View.read.ts` | S.Literals text, number, boolean, select | literal-set | 0 (own file only) | none |
| `ViewOperator` | `Assistant/View.read.ts` | S.Literals of 12 comparisons (iLike .. isNotEmpty) | literal-set | 1 | none |
| `CatalogColumn` | `Assistant/View.read.ts` | S.Struct {id: ColumnId, label 1..80, type: ColumnType, sortable, hideable, operators <= 12, values <= 100} | value | 3 | none |
| `ColumnCatalog` | `Assistant/View.read.ts` | S.Array(CatalogColumn) length 1..40 | value | 5 | Assistant |
| `ViewChangeKind` | `Assistant/View.read.ts` | LiteralKit sort, filter, search, show, hide, clear (tags of ViewChange) | literal-set | 0 (own file only) | none |
| `Confidence` | `Import/Change.read.ts` | S.Literals high, medium, low | literal-set | 2 | none |
| `ChangeSource` | `Import/Change.read.ts` | LiteralKit rule, model, person | literal-set | 1 | none |
| `ChangeHow` | `Import/Change.read.ts` | LiteralKit appliedByRule, acceptedProposal, typed (tags of Change) | literal-set | 0 (own file only) | none |
| `changed` | `Import/Change.read.ts` | file-local const {field: Field, from: S.String, to: S.String} spread by the three Change cases | record-of-fields | 0 (own file only) | none |
| `ColumnIndex` | `Import/Mapping.read.ts` | file-local S.Int >= 0 | value | 0 (own file only) | none |
| `ColumnPick` | `Import/Mapping.read.ts` | S.Struct {index: S.Int >= 0, header: S.String, examples: S.Array(S.String) <= 5} | value | 1 | none |
| `MatchHow` | `Import/Mapping.read.ts` | LiteralKit heading, person, none (tags of ColumnMatch) | literal-set | 1 | none |
| `fieldName` | `Import/Decision.payload.ts` | file-local S.String.check(S.isPattern(^(fields joined)$)): a Field as text | value | 0 (own file only) | none |
| `fieldList` | `Import/Decision.payload.ts` | file-local S.Array(fieldName) unique, <= fields.length | value | 0 (own file only) | none |
| `editsByField` | `Import/Decision.payload.ts` | file-local S.Record(fieldName, S.String <= 32767) <= fields.length properties | value | 0 (own file only) | none |
| `StoredFlag` | `Import/Decision.payload.ts` | file-local S.Literals keep, replace (the stored `stored` flag) | literal-set | 0 (own file only) | none |
| `StoredFlagRead` | `Import/Decision.payload.ts` | file-local S.Literals undecided, keep, replace (decoded side of storedFlag) | literal-set | 0 (own file only) | none |
| `rowKey` | `Import/Decision.payload.ts` | file-local S.String.check(S.isPattern(rowIdPattern)): a row id as unbranded text | value | 0 (own file only) | none |
| `Revision` | `Import/Decision.payload.ts` | file-local S.Int >= 0: a draft's revision | value | 0 (own file only) | none |
| `RowPlaceKind` | `Import/Decision.payload.ts` | LiteralKit open, kept, leftOut (tags of RowPlace) | literal-set | 0 (own file only) | none |
| `RowPlace` | `Import/Decision.payload.ts` | tagged union by kind of S.Opaque PlaceOpen \| PlaceKept \| PlaceLeftOut{wasKept}, a field of RowDecision | value | 0 (own file only) | none |
| `StoredChoiceKind` | `Import/Decision.payload.ts` | LiteralKit undecided, keep, replace (tags of StoredChoice) | literal-set | 0 (own file only) | none |
| `StoredChoice` | `Import/Decision.payload.ts` | tagged union by kind of S.Opaque StoredUndecided \| StoredKeep \| StoredReplace, a field of RowDecision | value | 5 | none |
| `TakenBackKind` | `Import/Decision.payload.ts` | LiteralKit accept, stored, twin, undo | literal-set | 6 | Import |
| `DecidedByKind` | `Import/Import.read.ts` | LiteralKit person, nobody (tags of DecidedBy) | literal-set | 0 (own file only) | none |
| `DecidedBy` | `Import/Import.read.ts` | tagged union by kind of S.Opaque DecidedByPerson{name: Option DisplayName} \| DecidedByNobody | value | 3 | none |
| `OutcomeKind` | `Import/Import.read.ts` | LiteralKit created, updated, already, notImported, takenBack (tags of RowOutcome) | literal-set | 1 | none |
| `outcomeRow` | `Import/Import.read.ts` | file-local const {rowNumber: RowNumber, part: Int 1..maxPart absent-as-none, sku, name} spread by the five RowOutcome cases | record-of-fields | 0 (own file only) | none |
| `outcomeReason` | `Import/Import.read.ts` | file-local S.String <= maxReason (4000) with key description | value | 0 (own file only) | none |
| `RowCount` | `Import/Import.read.ts` | file-local S.Natural | value | 0 (own file only) | none |
| `resultFields` | `Import/Import.read.ts` | file-local const {importedBy: personName, importedAt: Instant, rows: Array(RowOutcome)} read by ImportResultWire and ImportResultSource | record-of-fields | 0 (own file only) | none |
| `Category` | `Item/Item.read.ts` | S.Literals(categories): raw-materials, components, finished-goods, packaging, supplies | literal-set | 6 | Item, Suggestion |
| `Uom` | `Item/Item.read.ts` | S.Literals(uoms): EA, BX, KG, M, L | literal-set | 5 | Item |
| `Cost` | `Item/Item.read.ts` | file-local S.declare BigDecimal matching decimalPattern, arbitrary from file-local CostParts struct (isCost, CostParts are its local helpers) | value | 0 (own file only) | none |
| `UnitCost` | `Item/Item.read.ts` | S.String.check(isPattern(decimalPattern)) decodeTo Cost (BigDecimal), named on both sides | value | 3 | Item |
| `Count` | `Item/Item.read.ts` | file-local S.Int 0..maxCount | value | 0 (own file only) | none |
| `IsoDate` | `Item/Item.read.ts` | file-local S.String.check(isPattern(calendarDayPattern)): a calendar day yyyy-mm-dd | value | 0 (own file only) | none |
| `Measure` | `Item/Item.read.ts` | file-local S.Finite > 0 | value | 0 (own file only) | none |
| `Dimensions` | `Item/Item.read.ts` | S.Struct {length, width, height: Measure, unit: cm \| in} | value | 2 | none |
| `Vendor` | `Item/Item.read.ts` | S.Struct {vendorName: NonEmptyString, vendorSku nullable, unitCost: UnitCost, leadTimeDays: Count nullable, isPreferred} | value | 3 | none |
| `StockingKind` | `Item/Item.read.ts` | LiteralKit active, inactive, discontinued (tags of Stocking) | literal-set | 0 (own file only) | none |
| `Stocking` | `Item/Item.read.ts` | tagged union by kind of S.Opaque Active \| Inactive \| Discontinued{on: IsoDate} | value | 2 | none |
| `ItemSortColumn` | `Item/ItemQuery.payload.ts` | LiteralKit(itemSortColumns): 9 sortable column ids | literal-set | 2 | none |
| `ItemFilterColumn` | `Item/ItemQuery.payload.ts` | LiteralKit of 9 filterable column ids | literal-set | 2 | none |
| `FilterOperator` | `Item/ItemQuery.payload.ts` | LiteralKit of 13 comparisons (iLike .. isBetween) | literal-set | 2 | none |
| `FilterVariant` | `Item/ItemQuery.payload.ts` | LiteralKit text, number, date, boolean, select | literal-set | 0 (own file only) | none |
| `ItemFilterVariant` | `Item/ItemQuery.payload.ts` | FilterVariant.pick text, select, number | literal-set | 1 | none |
| `FilterText` | `Item/ItemQuery.payload.ts` | file-local S.String <= 200 | value | 0 (own file only) | none |
| `TypedNumberText` | `Item/ItemQuery.payload.ts` | S.Trim annotated: a number typed into a filter box | value | 1 | none |
| `itemCount` | `Item/ItemQuery.payload.ts` | file-local S.Int 1..maxCount with key description (a facet's count) | value | 0 (own file only) | none |
| `costEnd` | `Item/ItemQuery.payload.ts` | file-local S.Finite 0..1e12 (a unit cost range end in dollars) | value | 0 (own file only) | none |
| `quantityEnd` | `Item/ItemQuery.payload.ts` | file-local S.Int 0..maxCount (a quantity range end) | value | 0 (own file only) | none |
| `ItemSearchText` | `Item/ItemSearch.read.ts` | S.String <= maxSearch (200) | value | 1 | Item |
| `FileProblemKind` | `Staging/FileProblem.read.ts` | S.Literals wrongType, empty, noHeaderRow, tooLarge, unreadable, incomplete | literal-set | 0 (own file only) | none |
| `Field` | `Staging/Staged.read.ts` | S.Literals(fields): the 15 item fields a column can fill | literal-set | 21 | (root), Import, Suggestion |
| `RowNumber` | `Staging/Staged.read.ts` | S.Int 1..maxRowNumber (9,999,999) | value | 2 | Import |
| `StagedCell` | `Staging/Staged.read.ts` | S.Struct {text: String <= 32767, shown: String <= 32767 absent-as-none} | value | 1 | none |
| `StagedColumn` | `Staging/Staged.read.ts` | S.Struct {index: Int 0..lastColumnIndex, letter: ^[A-Z]{1,3}$, label <= 32767} | value | 3 | Import |
| `StagedNote` | `Staging/Staged.read.ts` | S.Struct {kind: camelCase word <= 40, level: info \| warning, message 1..4000, rows: Array(RowNumber)} | value | 1 | none |
| `headFields` | `Staging/Staged.read.ts` | file-local record: StagedTable.fields without rows, spread by StagedHead and UploadHead | record-of-fields | 0 (own file only) | none |
| `UploadDiscardKind` | `Staging/Upload.payload.ts` | LiteralKit discarded, nothingToDiscard (tags of UploadDiscard) | literal-set | 0 (own file only) | none |
| `SuggestionByKind` | `Suggestion/Suggestion.read.ts` | LiteralKit model, rule (tags of SuggestionBy) | literal-set | 3 | none |
| `SuggestionBy` | `Suggestion/Suggestion.read.ts` | tagged union by kind of S.Opaque SuggestedByModel{model 1..200} \| SuggestedByRule | value | 1 | none |
| `SuggestionKind` | `Suggestion/Suggestion.read.ts` | LiteralKit name, category, column (tags of Suggestion) | literal-set | 2 | none |
| `suggestionConfidence` | `Suggestion/Suggestion.read.ts` | file-local LiteralKit medium, low with key description | literal-set | 0 (own file only) | none |
| `rowSuggestion` | `Suggestion/Suggestion.read.ts` | file-local const {id, rowId, rowNumber, from, to, by: SuggestionBy, confidence, basis} spread by NameSuggestion and CategorySuggestion | record-of-fields | 0 (own file only) | none |

Missed by the reader, named by the checker:

- `RowOutcome` in `Import/Import.read.ts`: a tagged union by `outcome` of five opaque cases, used as a field's type.
- `UploadDiscard` in `Staging/Upload.payload.ts`: a tagged union of `UploadDiscarded` and `NothingToDiscard`.
- `FileProblem` in `Staging/FileProblem.read.ts`: a tagged class used as a field's type through `StagingOutcome`.

### access (model and contract)

| Value | Declared in | What it is | Kind | Importers | Modules |
| --- | --- | --- | --- | --- | --- |
| `AccountEmail` | `contract: Session/SessionState.read.ts` | S.String.check(S.isMaxLength(254), S.isPattern(/^[^\s@]+@[^\s@]+$/)) branded "AccountEmail" (brand on a value, not an id) | value | 11 | People |
| `SignUpOffer` | `contract: Session/SessionState.read.ts` | LiteralKit(["open","invited","closed"]), used as SignInFeatures.signUp | literal-set | 0 (own file only) | none |
| `SessionStatus` | `contract: Session/SessionState.read.ts` | LiteralKit(["signed-out","no-organization","ready"]), the discriminator SessionState maps onto its three cases | literal-set | 0 (own file only) | none |
| `EmailToFind` | `contract: People/People.payload.ts` | S.Trim -> toLowerCase -> decodeTo(AccountEmail): the lower-cased lookup key | value | 2 | none |
| `AddPersonProblemKind` | `contract: People/People.payload.ts` | LiteralKit(["noAccount","alreadyMember"]), the kind field of AddPersonProblem | literal-set | 0 (own file only) | none |
| `SignUpEmail` | `model: Session/SignUp.rules.ts` | S.Trim -> toLowerCase, checked isTrimmed + isLowercased, branded "SignUpEmail" | value | 1 | none |
| `SignUpRule` | `model: Session/SignUp.rules.ts` | LiteralKit(["open","invited"]).mapMembers -> S.toTaggedUnion("kind") over SignUpOpen {kind} and SignUpInvited {kind, emails: Array<String maxLength 254>} | other | 0 (own file only) | none |
| `SignUpSetting` | `model: Session/SignUp.rules.ts` | codec from the SIGN_UP setting text (via file-local SignUpWords: S.Trim -> lower case -> split on spaces/commas) to SignUpRule | other | 1 | none |

Missed by the reader, named by the checker:

- `SignUpWords` in `Session/SignUp.rules.ts`: A named, annotated codec ($I.annoteSchema("SignUpWords"), S.Trim -> lower case -> Array<String>) declared at line 50. That makes it a value in its own right, not a helper. The census folds it into SignUpSetting.value.ts as 'worked out of it', so that file would hold two values, which breaks the one-value-per-file rule. Counting it also takes model Session to 4+ value files.
- `SignUpOpen / SignUpInvited` in `Session/SignUp.rules.ts`: Exported opaque classes (lines 20, 25) that are the members' types of SignUpRule, and packages/access/host/src/Auth.config.ts imports them by name. The census puts them inside SignUpRule.value.ts, three schemas in one file. If they count as values (an opaque class used as a field or member type), model Session holds SignUpEmail, SignUpRule, SignUpSetting, SignUpOpen, SignUpInvited and SignUpWords: 6 value files, more than five, so they would go to Session/values/. That contradicts the note 'No module needs values/'. If they are union cases and not values, that has to be said explicitly. It is not decided either way.
- `Membership, TestAccount, TestAccountsOffer, SignInFeatures, OrganizationChoice` in `Session/SessionState.read.ts`: The task's definition counts 'a small struct or opaque class used as a field's type'. Each of these five is exactly that: Membership is a field of TestAccount, TestAccount of TestAccountsOffer, TestAccountsOffer of SignInFeatures, SignInFeatures of SignedOut/NoOrganization/Ready, and OrganizationChoice is the element of `organizations`. They are also read far outside the HTTP read. OrganizationChoice is used by model MemberDirectory.port and Session.rules, host MemberDirectory.adapter and web Session.atoms.ts. SignInFeatures is used by model Session.handler and Session.rules, host SessionIdentity.adapter, and web Session.atoms.ts and SignIn.screen.tsx. The census leaves all five out as 'nested read structs' with no rule from the definition behind that. I report this as a probable miss; the exclusion needs a decision.
- `inline invited-email element (S.String.check(S.isMaxLength(254)) in SignUpInvited.emails)` in `Session/SignUp.rules.ts`: An inline email value that is separate from, and weaker than, AccountEmail and SignUpEmail. It has no pattern and no lower-case check, even though its key annotation says 'in lower case'. It is not declared under its own name, but a value split should either name it or say it is reused. Inline TestAccountsOffer.password (S.String min 1 max 128) and the memory.ts emailKey refinement are similar unnamed inline values.

### usage (model and contract)

| Value | Declared in | What it is | Kind | Importers | Modules |
| --- | --- | --- | --- | --- | --- |
| `IdText` | `model: Actor/Id.schema.ts` | S.String.check(S.isMinLength(1), S.isMaxLength(64)), identifier "IdText" (the text of a kernel OrganizationId/MemberId, unbranded) | value | 2 | Actor, Allowance |
| `ModelCallPurpose` | `contract: Allowance/ModelCall.payload.ts` | LiteralKit(["view","check","suggest"]) annotated via $I ("Allowance/ModelCall") with aboutScheme("inv:ModelCallPurposeScheme") | literal-set | 4 | Allowance |
| `AllowanceAnswerKind` | `contract: Allowance/ModelAllowance.port.ts` | LiteralKit(["taken","usedUp"]) annotated via $I ("Allowance/ModelAllowance"); exists to build the port's AllowanceAnswer tagged union (mapMembers) | literal-set | 0 (own file only) | none |

## Not checked

- The rows the checkers confirmed are 117 of the 153; the rest stand as the reader wrote them but for two importer
  counts corrected above (`ImportKey` 16, `Level` 4). The list is a first reading, not a plan of renames.
- `packages/kernel`, the hosts and the web packages were not read: decision 22 names models and contracts.
