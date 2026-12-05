/**
 * Stored rows of the catalog, under their database column names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { D1Instant } from "@beep/d1/D1Instant"
import { SourceHash } from "@beep/locale/Entry"
import { LocaleTag } from "@beep/locale/LocaleTag"

import { Change, ChangeHow } from "@inventory/catalog-contract/Import/values/Change.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ExpiringConfirmPlan } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { BatchLine } from "@inventory/catalog-domain/Draft/values/BatchLine.value"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DraftStanding } from "@inventory/catalog-domain/Draft/values/DraftStanding.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { StoredOutcome } from "../ImportBatchStore.adapter.ts"
import { storedChange } from "./changeInsert.ts"
import { PieceKind, piecePayloads } from "./confirmPlanPieces.ts"
import { JournalEntry } from "./draftJournal.ts"
import { copyFields, heldItemRows } from "./heldItemRows.ts"
import { $I } from "./identity.ts"
import { ListName, batchReadFields, listCodecs } from "./importKit.ts"
import { currentOutcomeFields, earlierOutcomeFields } from "./importRows.ts"
import { itemReadFields } from "./itemRow.ts"
import { suggestionRows } from "./storedSuggestion.ts"

/** A row of `importUploadChunk` under its stored names. */
class ImportUploadChunkRecord extends S.Opaque<ImportUploadChunkRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    uploadId: S.String.pipe(S.annotateKey({ description: "Upload that received this chunk" })),
    seq: S.Int.pipe(S.annotateKey({ description: "Sequence number within the stream or list" })),
    rowCount: S.Natural.pipe(S.annotateKey({ description: "Number of file rows in this chunk" })),
    rowsJson: StagedRow.pipe(
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "File rows in their stored order" })
    )
  }).pipe($I.annotate("ImportUploadChunkRecord", { description: "The stored row of importUploadChunk" }))
) {}

/** A row of `importChunk` under its stored names. */
class ImportChunkRecord extends S.Opaque<ImportChunkRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    seq: S.Int.pipe(S.annotateKey({ description: "Sequence number within the stream or list" })),
    rowsJson: StagedRow.pipe(
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "File rows in their stored order" })
    )
  }).pipe($I.annotate("ImportChunkRecord", { description: "The stored row of importChunk" }))
) {}

/** A row of `importChange` under its stored names. */
class ImportChangeRecord extends S.Opaque<ImportChangeRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    batchId: S.String.pipe(S.annotateKey({ description: "Confirm that wrote this row" })),
    rowNumber: S.Int.pipe(S.annotateKey({ description: "Row number in the source file" })),
    part: S.Int.pipe(S.annotateKey({ description: "Part within the source row" })),
    sku: S.String.pipe(S.annotateKey({ description: "SKU read from the file" })),
    field: storedChange.field,
    fromValue: storedChange.from,
    toValue: storedChange.to,
    source: storedChange.source,
    decidedBy: storedChange.decidedBy,
    decidedByName: S.String.pipe(
      S.annotateKey({ description: "Name recorded for the person who settled the change" }),
      S.OptionFromNullOr
    ),
    how: storedChange.how,
    basis: storedChange.basis,
    basisFormat: S.NullOr(S.Literal("Case")),
    confidence: storedChange.confidence,
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the change was recorded" }))
  }).pipe($I.annotate("ImportChangeRecord", { description: "The stored row of importChange" }))
) {}

/** A row of `importWriteList` under its stored names. */
const writeListMember = <Name extends ListName>(name: Name) =>
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    writeId: S.String.pipe(S.annotateKey({ description: "Write whose batch consumes the list" })),
    list: S.tag(name).annotateKey({ description: "Which list the batch reads" }),
    seq: S.Int.pipe(S.annotateKey({ description: "Sequence number within the stream or list" })),
    piece: listCodecs[name].annotateKey({ description: "Values bound together as one JSON array" })
  })
class DecisionSets extends S.Opaque<DecisionSets, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Sets).pipe(
    $I.annotate("DecisionSets", { description: "A stored batch of row decisions to write." })
  )
) {}
class DecisionClears extends S.Opaque<DecisionClears, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Clears).pipe(
    $I.annotate("DecisionClears", { description: "A stored batch of row decisions to clear." })
  )
) {}
class ItemKeys extends S.Opaque<ItemKeys, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Keys).pipe(
    $I.annotate("ItemKeys", { description: "A stored batch of item keys needed by an import write." })
  )
) {}
class ReadItems extends S.Opaque<ReadItems, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Items).pipe(
    $I.annotate("ReadItems", { description: "A stored batch of item records read for an import write." })
  )
) {}
class CreatedRows extends S.Opaque<CreatedRows, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Created).pipe(
    $I.annotate("CreatedRows", { description: "A stored batch of rows whose items the import created." })
  )
) {}
class ReadSuggestions extends S.Opaque<ReadSuggestions, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.Suggestions).pipe(
    $I.annotate("ReadSuggestions", { description: "A stored batch of suggestions read for an import write." })
  )
) {}
const listMembers = {
  Sets: DecisionSets,
  Clears: DecisionClears,
  Keys: ItemKeys,
  Items: ReadItems,
  Created: CreatedRows,
  Suggestions: ReadSuggestions
} satisfies { readonly [K in ListName]: S.Top & { readonly Type: { readonly list: K } } }
const ImportWriteListRecord = ListName.mapMembers((members) =>
  A.map(members, (member) => listMembers[member.literal])
).pipe(
  $I.annotate("ImportWriteListRecord", {
    description: "One stored piece of an import write list, distinguished by what the list holds."
  }),
  S.toTaggedUnion("list")
)

/** A row of `importReplaced` under its stored names. */
class ImportReplacedRecord extends S.Opaque<ImportReplacedRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    batchId: S.String.pipe(S.annotateKey({ description: "Confirm that wrote this row" })),
    itemId: S.String.pipe(S.annotateKey({ description: "Item whose earlier version was saved" })),
    sourceRow: S.Int.pipe(S.annotateKey({ description: "Source row that replaced the item" })),
    sourcePart: S.Int.pipe(S.annotateKey({ description: "Part of the source row that replaced the item" })),
    name: ItemFields.fields.name,
    description: ItemFields.fields.description,
    category: ItemFields.fields.category,
    uom: ItemFields.fields.uom,
    unitCost: ItemFields.fields.unitCost,
    quantityOnHand: ItemFields.fields.quantityOnHand,
    reorderPoint: ItemFields.fields.reorderPoint,
    isActive: S.BooleanFromBit.pipe(S.annotateKey({ description: "Whether the earlier item was active" })),
    lotTracked: S.BooleanFromBit.pipe(S.annotateKey({ description: "Whether the earlier item was tracked by lot" })),
    tags: ItemFields.fields.tags.pipe(S.fromJsonString),
    firstReceivedOn: ItemFields.fields.firstReceivedOn,
    discontinuedOn: IsoDate.pipe(
      S.annotateKey({ description: "Recorded discontinuation date of the earlier item" }),
      S.OptionFromNullOr
    ),
    dimensions: Dimensions.pipe(
      S.fromJsonString,
      S.OptionFromNullOr,
      S.annotateKey({ description: "Dimensions saved before the replacement" })
    ),
    vendors: Vendor.pipe(
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "Vendors saved before the replacement" })
    ),
    revision: S.Int.pipe(S.annotateKey({ description: "Revision saved before the replacement" })),
    updatedById: MemberId.pipe(
      S.annotateKey({ description: "Member who last updated the earlier item" }),
      S.OptionFromNullOr
    ),
    updatedBy: S.String.pipe(S.annotateKey({ description: "Name recorded for the last update" }), S.OptionFromNullOr),
    updatedAt: D1Instant.pipe(S.annotateKey({ description: "Time of the earlier update" }), S.OptionFromNullOr),
    revisionAfter: S.Int.pipe(S.annotateKey({ description: "Revision the replacement wrote" })),
    restored: S.BooleanFromBit.pipe(S.annotateKey({ description: "Whether the copy has been put back" }))
  }).pipe($I.annotate("ImportReplacedRecord", { description: "The stored row of importReplaced" }))
) {}

/** A row of `projectionMarker` under its stored names. */
class ProjectionMarkerRecord extends S.Opaque<ProjectionMarkerRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    projection: S.String.pipe(S.annotateKey({ description: "Projection that consumed the event" })),
    stream: S.String.pipe(S.annotateKey({ description: "Event stream containing the projected input" })),
    seq: S.Int.pipe(S.annotateKey({ description: "Sequence number within the stream or list" })),
    importId: S.String.pipe(
      S.annotateKey({ description: "Item key for ItemRows, import ID for DraftRows and ImportBatches" })
    )
  }).pipe($I.annotate("ProjectionMarkerRecord", { description: "The stored row of projectionMarker" }))
) {}

/** A row of `importDecisionHistory` under its stored names. */
class ImportDecisionHistoryRecord extends S.Opaque<ImportDecisionHistoryRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    position: S.Int.pipe(S.annotateKey({ description: "Position within the import history" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Member whose decision is recorded" })),
    changeNumber: S.Int.pipe(S.annotateKey({ description: "Change that recorded the decision" })),
    latestChange: S.Int.pipe(S.annotateKey({ description: "Most recent change to the decision" })),
    payload: S.fromJsonString(DecisionHistory).pipe(S.annotateKey({ description: "Value kept by the projection" }))
  }).pipe($I.annotate("ImportDecisionHistoryRecord", { description: "The stored row of importDecisionHistory" }))
) {}

/** A row of `importDraftTakenBack` under its stored names. */
class ImportDraftTakenBackRecord extends S.Opaque<ImportDraftTakenBackRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    payload: S.fromJsonString(TakenBack).pipe(S.annotateKey({ description: "Value kept by the projection" }))
  }).pipe($I.annotate("ImportDraftTakenBackRecord", { description: "The stored row of importDraftTakenBack" }))
) {}

/** A row of `confirmPlanPiece` under its stored names. */
const planPieceMember = <K extends PieceKind>(kind: K) =>
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the plan" }),
    commandId: ConfirmId.annotateKey({ description: "Command that staged the plan" }),
    kind: S.tag(kind).annotateKey({ description: "Which list of the plan this piece holds" }),
    position: S.Natural.annotateKey({ description: "Position within that list" }),
    payload: piecePayloads[kind].annotateKey({ description: "Ordered entries of this plan piece" })
  })
class PlanRows extends S.Opaque<PlanRows, { readonly brand: unique symbol }>()(
  planPieceMember(PieceKind.Enum.Rows).pipe(
    $I.annotate("PlanRows", { description: "A stored piece of the rows in a confirm plan." })
  )
) {}
class PlanReplacements extends S.Opaque<PlanReplacements, { readonly brand: unique symbol }>()(
  planPieceMember(PieceKind.Enum.Replacements).pipe(
    $I.annotate("PlanReplacements", { description: "A stored piece of the replacements in a confirm plan." })
  )
) {}
const kindMembers = {
  Rows: PlanRows,
  Replacements: PlanReplacements
} satisfies { readonly [K in PieceKind]: S.Top & { readonly Type: { readonly kind: K } } }
const ConfirmPlanPieceRecord = PieceKind.mapMembers((members) =>
  A.map(members, (member) => kindMembers[member.literal])
).pipe(
  $I.annotate("ConfirmPlanPieceRecord", {
    description: "One stored piece of a confirm plan, distinguished by what it holds."
  }),
  S.toTaggedUnion("kind")
)

/** A row of `importFileRow` under its stored names. */
class ImportFileRowRecord extends S.Opaque<ImportFileRowRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    fileName: S.String.pipe(S.annotateKey({ description: "Name supplied when the file was staged" }))
  }).pipe($I.annotate("ImportFileRowRecord", { description: "The stored row of importFileRow" }))
) {}

/** A row of `importBatchRow` under its stored names. */
class ImportBatchRowFields extends S.Opaque<ImportBatchRowFields, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    id: S.String.pipe(S.annotateKey({ description: "Command id of the confirm" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    confirmedById: MemberId.pipe(S.annotateKey({ description: "Member who confirmed the import" })),
    confirmedByName: S.String.pipe(S.annotateKey({ description: "Name of the member at confirm" })),
    confirmedAt: D1Instant.pipe(S.annotateKey({ description: "When the member confirmed" })),
    created: S.Natural.pipe(
      S.annotateKey({ description: "Number of items created after writing completes" }),
      S.OptionFromNullOr
    ),
    updated: S.Natural.pipe(
      S.annotateKey({ description: "Number of items replaced after writing completes" }),
      S.OptionFromNullOr
    ),
    already: S.Natural.pipe(S.annotateKey({ description: "Number of rows already in stock" }), S.OptionFromNullOr),
    notImported: S.Natural.pipe(S.annotateKey({ description: "Number of rows left out" }), S.OptionFromNullOr),
    takeBackId: S.String.pipe(S.annotateKey({ description: "Command id of the take-back" }), S.OptionFromNullOr),
    takeBackChange: S.Int.pipe(
      S.annotateKey({ description: "Change that recorded the take-back" }),
      S.OptionFromNullOr
    ),
    takenBackById: MemberId.pipe(
      S.annotateKey({ description: "Member who took back the confirm" }),
      S.OptionFromNullOr
    ),
    takenBackByName: S.String.pipe(S.annotateKey({ description: "Name recorded at take-back" }), S.OptionFromNullOr),
    takenBackAt: D1Instant.pipe(S.annotateKey({ description: "When the take-back was recorded" }), S.OptionFromNullOr),
    removed: S.Natural.pipe(
      S.annotateKey({ description: "Number of items removed by the take-back" }),
      S.OptionFromNullOr
    ),
    restored: S.Natural.pipe(
      S.annotateKey({ description: "Number of earlier items restored by the take-back" }),
      S.OptionFromNullOr
    ),
    kept: S.Natural.pipe(S.annotateKey({ description: "Number of items kept by the take-back" }), S.OptionFromNullOr)
  }).pipe($I.annotate("ImportBatchRowFields", { description: "A row of `importBatchRow` under its stored names." }))
) {}
type ImportBatchRowValues = S.Struct.Type<typeof ImportBatchRowFields.fields>
const GeneratedImportBatchRow = S.declare<ImportBatchRowValues>(S.is(ImportBatchRowFields), {
  description: "A projected batch with complete confirmation and take-back groups",
  toCodecArbitrary: () =>
    S.link<ImportBatchRowValues>()(ImportBatchRowFields, {
      decode: SchemaGetter.transform((row: ImportBatchRowValues) => {
        const confirmed = O.isSome(O.all([row.created, row.updated, row.already, row.notImported]))
        const takenBack = O.isSome(O.all([row.takeBackId, row.takenBackAt, row.takeBackChange]))
        const counted = takenBack && O.isSome(O.all([row.removed, row.restored, row.kept]))
        return {
          ...row,
          ...(!confirmed && { created: O.none(), updated: O.none(), already: O.none(), notImported: O.none() }),
          ...(!takenBack && { takeBackId: O.none(), takenBackAt: O.none(), takeBackChange: O.none() }),
          ...(!counted && { removed: O.none(), restored: O.none(), kept: O.none() })
        }
      }),
      encode: SchemaGetter.forbiddenEncoding
    })
})
class ImportBatchRowRecord extends S.Opaque<ImportBatchRowRecord, { readonly brand: unique symbol }>()(
  ImportBatchRowFields.pipe(S.decodeTo(GeneratedImportBatchRow))
    .check(
      S.makeFilter(
        (row) =>
          O.isSome(row.created) === O.isSome(row.updated) &&
          O.isSome(row.created) === O.isSome(row.already) &&
          O.isSome(row.created) === O.isSome(row.notImported),
        { expected: "all confirmation counts together" }
      ),
      S.makeFilter(
        (row) =>
          O.isSome(row.takeBackId) === O.isSome(row.takenBackAt) &&
          O.isSome(row.takeBackId) === O.isSome(row.takeBackChange),
        { expected: "a complete take-back stamp" }
      ),
      S.makeFilter(
        (row) =>
          O.isSome(row.removed) === O.isSome(row.restored) &&
          O.isSome(row.removed) === O.isSome(row.kept) &&
          (O.isSome(row.takeBackId) || O.isNone(row.removed)),
        { expected: "all take-back counts together after a take-back" }
      )
    )
    .pipe($I.annotate("ImportBatchRowRecord", { description: "The stored row of importBatchRow" }))
) {}

/** A row of `importChangeRow` under its stored names. */
class ImportChangeRowFields extends S.Opaque<ImportChangeRowFields, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    batch: S.String.pipe(S.annotateKey({ description: "Confirm that produced the change" })),
    rowNumber: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "Row number in the source file" })),
    part: S.Natural.pipe(S.annotateKey({ description: "Part within the source row" })),
    sku: S.String.pipe(S.annotateKey({ description: "SKU read from the file" })),
    field: Field.pipe(S.annotateKey({ description: "Field changed from the file" })),
    how: ChangeHow.pipe(S.annotateKey({ description: "How the final value was chosen" })),
    change: S.fromJsonString(Change).pipe(
      S.annotateKey({ description: "Original and final values with their source" })
    ),
    decidedByName: S.String.pipe(
      S.annotateKey({ description: "Name recorded for the person who settled the change" }),
      S.OptionFromNullOr
    ),
    at: D1Instant.pipe(S.annotateKey({ description: "When the change was written" }))
  }).pipe($I.annotate("ImportChangeRowFields", { description: "A row of `importChangeRow` under its stored names." }))
) {}
type ImportChangeRowValues = S.Struct.Type<typeof ImportChangeRowFields.fields>
const GeneratedImportChangeRow = S.declare<ImportChangeRowValues>(S.is(ImportChangeRowFields), {
  description: "A projected change indexed by its own field and method",
  toCodecArbitrary: () =>
    S.link<ImportChangeRowValues>()(ImportChangeRowFields, {
      decode: SchemaGetter.transform((row: ImportChangeRowValues) => ({
        ...row,
        field: row.change.field,
        how: row.change.how
      })),
      encode: SchemaGetter.forbiddenEncoding
    })
})
class ImportChangeRowRecord extends S.Opaque<ImportChangeRowRecord, { readonly brand: unique symbol }>()(
  ImportChangeRowFields.pipe(S.decodeTo(GeneratedImportChangeRow))
    .check(
      S.makeFilter((row) => row.field === row.change.field && row.how === row.change.how, {
        expected: "field and how matching the stored change"
      })
    )
    .pipe($I.annotate("ImportChangeRowRecord", { description: "The stored row of importChangeRow" }))
) {}

/** A row of `importLineRow` under its stored names. */
class ImportLineRowRecord extends S.Opaque<ImportLineRowRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: BatchLine.fields.organizationId,
    id: BatchLine.fields.id,
    actorId: BatchLine.fields.by,
    actorName: BatchLine.fields.byName,
    action: S.Union([BatchLine.fields.action, S.Literals(["Imported", "TookBack"])]),
    fact: ActivityFact.pipe(S.fromJsonString, S.NullOr),
    detail: BatchLine.fields.detail,
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the change was recorded" }))
  }).pipe($I.annotate("ImportLineRowRecord", { description: "The stored row of importLineRow" }))
) {}

const scope = {
  organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
  importId: ImportId.annotateKey({ description: "Import to which the row belongs" })
}
const journalPlace = {
  ...scope,
  stream: S.String.annotateKey({ description: "Journal stream that produced the row" }),
  seq: S.Int.annotateKey({ description: "Sequence within the stream" }),
  position: S.Int.annotateKey({ description: "Position within the recorded input" })
}
const nullableMember = S.OptionFromNullOr(MemberId)

/** All stored columns of `importUpload`, including those omitted from the reader. */
class ImportUploadStorageRow extends S.Opaque<ImportUploadStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Upload.fields,
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
    actorId: MemberId.annotateKey({ description: "Member who staged the upload" }),
    actorName: S.String.annotateKey({ description: "Name recorded for the member who staged the upload" }),
    requestKey: S.String.annotateKey({ description: "Browser key identifying a retried upload" }),
    createdAt: D1Instant.annotateKey({ description: "When the row was created" })
  }).pipe($I.annotate("ImportUploadStorageRow", { description: "The complete stored row of importUpload" }))
) {}

/** All stored columns of `importDraft`, including those omitted from the reader. */
class ImportDraftStorageRow extends S.Opaque<ImportDraftStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(Draft.fields, ["head", "moves", "takenBack", "confirmed", "modelStaged"]),
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
    actorId: MemberId.annotateKey({ description: "Member who staged the upload" }),
    headJson: Draft.fields.head,
    movesJson: Draft.fields.moves,
    takenBackJson: Draft.fields.takenBack,
    importedBy: S.OptionFromNullOr(S.String).annotateKey({ description: "Name recorded at import" }),
    importedAt: S.OptionFromNullOr(D1Instant).annotateKey({ description: "When the draft was imported" }),
    saves: S.Int.annotateKey({ description: "Number of saves recorded on the draft" }),
    draftUploadJson: DraftStart.fields.activity.pipe(S.fromJsonString, S.OptionFromNullOr).annotateKey({
      description: "Activity recorded when the projection staged the upload"
    }),
    draftChange: S.Int.annotateKey({ description: "Change last applied by the draft projection" }),
    draftStanding: DraftStanding.annotateKey({ description: "Standing stored by the draft projection" })
  }).pipe($I.annotate("ImportDraftStorageRow", { description: "The complete stored row of importDraft" }))
) {}

/** All stored columns of `confirmPlan`, including those omitted from the reader. */
class ConfirmPlanStorageRow extends S.Opaque<ConfirmPlanStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ExpiringConfirmPlan.fields,
    generation: S.OptionFromNullOr(ExpiringConfirmPlan.fields.generation),
    ...Struct.pick(StagedConfirmPlan.fields, ["seen", "shown", "planAt", "digest"]),
    kept: S.BooleanFromBit.annotateKey({ description: "Whether this confirm plan was kept" })
  }).pipe($I.annotate("ConfirmPlanStorageRow", { description: "The complete stored row of confirmPlan" }))
) {}

/** All stored columns of `importDraftFact`, including those omitted from the reader. */
const ImportDraftFactStorageRow = S.Union([
  S.Struct({ ...journalPlace, ...JournalEntry.cases.Fact.fields }),
  S.Struct({ ...journalPlace, ...JournalEntry.cases.Act.fields })
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ImportDraftFactStorageRow", { description: "The complete stored row of importDraftFact" })
)

/** All stored columns of `itemRowCopy`, including those omitted from the reader. */
class ItemRowCopyStorageRow extends S.Opaque<ItemRowCopyStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...copyFields,
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
    stream: S.String.annotateKey({ description: "Journal stream that produced the row" }),
    seq: S.Int.annotateKey({ description: "Sequence within the stream" }),
    restored: S.BooleanFromBit.annotateKey({ description: "Whether this stored copy has been restored" })
  }).pipe($I.annotate("ItemRowCopyStorageRow", { description: "The complete stored row of itemRowCopy" }))
) {}

/** All stored columns of `importOutcome`, including those omitted from the reader. */
const ImportOutcomeStorageRow = S.Union([
  S.Struct({ ...currentOutcomeFields, ...scope }),
  S.Struct({ ...earlierOutcomeFields, ...scope })
]).pipe(
  S.toTaggedUnion("reasonFormat"),
  $I.annotate("ImportOutcomeStorageRow", { description: "The complete stored row of importOutcome" })
)

/** All stored columns of `importOutcomeRow`, including those omitted from the reader. */
const batchOutcomeScope = {
  organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" })
}
const ImportOutcomeRowStorageRow = S.Union([
  S.Struct({ ...StoredOutcome.members[0].fields, ...batchOutcomeScope }),
  S.Struct({ ...StoredOutcome.members[1].fields, ...batchOutcomeScope })
]).pipe(
  S.toTaggedUnion("reasonFormat"),
  $I.annotate("ImportOutcomeRowStorageRow", { description: "The complete stored row of importOutcomeRow" })
)

const suggestionScope = {
  ...scope,
  askedById: MemberId.annotateKey({ description: "Member who requested the suggestion" }),
  createdAt: D1Instant.annotateKey({ description: "When the row was created" })
}
/** All stored columns of a new or earlier suggestion. */
const ImportSuggestionStorageRow = S.Union([
  S.Struct({ ...suggestionRows.current, ...suggestionScope }).pipe(S.encodeKeys(suggestionRows.storedNames)),
  S.Struct({ ...suggestionRows.earlier, ...suggestionScope }).pipe(S.encodeKeys(suggestionRows.storedNames))
]).pipe(
  S.toTaggedUnion("basisFormat"),
  $I.annotate("ImportSuggestionStorageRow", { description: "The complete stored row of importSuggestion" })
)

/** All stored columns of `item`, including those omitted from the reader. */
class ItemStorageRow extends S.Opaque<ItemStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...itemReadFields,
    ...scope,
    skuKey: S.String.annotateKey({ description: "Normalized stock code used for lookup" }),
    batchId: S.String.annotateKey({ description: "Confirm that produced the item" }),
    sourceRow: S.Int.annotateKey({ description: "Row number in the imported file" }),
    sourcePart: S.Int.annotateKey({ description: "Part of the source row" }),
    createdById: MemberId.annotateKey({ description: "Member who created the item" }),
    updatedById: nullableMember.annotateKey({ description: "Member who last updated the item" }),
    updatedBy: S.OptionFromNullOr(S.String).annotateKey({ description: "Name recorded at the last item update" }),
    updatedAt: S.OptionFromNullOr(D1Instant).annotateKey({ description: "When the row was last updated" })
  }).pipe($I.annotate("ItemStorageRow", { description: "The complete stored row of item" }))
) {}

/** All stored columns of `importBatch`, including those omitted from the reader. */
class ImportBatchStorageRow extends S.Opaque<ImportBatchStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...batchReadFields,
    locale: LocaleTag.pipe(
      S.annotateKey({ description: "The reader language on this Confirm, absent on earlier rows" }),
      S.OptionFromNullOr
    ),
    catalogHash: SourceHash.pipe(
      S.annotateKey({ description: "The edition of the catalogs at Confirm" }),
      S.OptionFromNullOr
    ),
    ...scope,
    confirmedById: MemberId.annotateKey({ description: "Member who confirmed the import" }),
    takenBackById: nullableMember.annotateKey({ description: "Member who took back the import" })
  }).pipe(
    $I.annotate("ImportBatchStorageRow", {
      description: "The complete stored row of importBatch"
    })
  )
) {}

/** All stored columns of `importDecision`, including those omitted from the reader. */
class ImportDecisionStorageRow extends S.Opaque<ImportDecisionStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...scope,
    rowId: S.String.annotateKey({ description: "Row the decision settles" }),
    decisionJson: S.fromJsonString(RowDecision).annotateKey({ description: "Stored row decision as JSON" }),
    decidedById: MemberId.annotateKey({ description: "Member who settled the decision" }),
    decidedByName: S.String.annotateKey({ description: "Name recorded when the decision was settled" }),
    updatedAt: D1Instant.annotateKey({ description: "When the row was last updated" }),
    savedRevision: S.Int.annotateKey({ description: "Revision at which the decision was saved" }),
    lastSavedById: nullableMember.annotateKey({ description: "Member who last saved the decision" }),
    lastSavedRevision: S.Int.annotateKey({ description: "Revision of the most recent save" }),
    draftHolds: S.OptionFromNullOr(S.Int).annotateKey({ description: "Change number recorded by the draft projection" })
  }).pipe($I.annotate("ImportDecisionStorageRow", { description: "The complete stored row of importDecision" }))
) {}

/**
 * Row codecs by stored table name.
 *
 * @category constants
 */
export const catalogRows = {
  importUpload: ImportUploadStorageRow,
  importDraft: ImportDraftStorageRow,
  confirmPlan: ConfirmPlanStorageRow,
  importDraftFact: ImportDraftFactStorageRow,
  itemRow: heldItemRows.created,
  itemRowCopy: ItemRowCopyStorageRow,
  importOutcome: ImportOutcomeStorageRow,
  importOutcomeRow: ImportOutcomeRowStorageRow,
  importSuggestion: ImportSuggestionStorageRow,
  item: ItemStorageRow,
  importBatch: ImportBatchStorageRow,
  importDecision: ImportDecisionStorageRow,
  importUploadChunk: ImportUploadChunkRecord,
  importChunk: ImportChunkRecord,
  importChange: ImportChangeRecord,
  importWriteList: ImportWriteListRecord,
  importReplaced: ImportReplacedRecord,
  projectionMarker: ProjectionMarkerRecord,
  importDecisionHistory: ImportDecisionHistoryRecord,
  importDraftTakenBack: ImportDraftTakenBackRecord,
  confirmPlanPiece: ConfirmPlanPieceRecord,
  importFileRow: ImportFileRowRecord,
  importBatchRow: ImportBatchRowRecord,
  importChangeRow: ImportChangeRowRecord,
  importLineRow: ImportLineRowRecord
}
