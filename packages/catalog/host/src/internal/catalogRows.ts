/**
 * Stored rows of the catalog, under their database column names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { D1Instant } from "@beep/d1/D1Instant"

import { Change, ChangeHow } from "@inventory/catalog-contract/Import/values/Change.value"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { BatchLine } from "@inventory/catalog-domain/Draft/values/BatchLine.value"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { storedChange } from "./changeInsert.ts"
import { PieceKind, piecePayloads } from "./confirmPlanPieces.ts"
import { ListName, listCodecs } from "./importKit.ts"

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
  }).annotate({ description: "The stored row of importUploadChunk" })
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
  }).annotate({ description: "The stored row of importChunk" })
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
    confidence: storedChange.confidence,
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the change was recorded" }))
  }).annotate({ description: "The stored row of importChange" })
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
  writeListMember(ListName.Enum.sets)
) {}
class DecisionClears extends S.Opaque<DecisionClears, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.clears)
) {}
class ItemKeys extends S.Opaque<ItemKeys, { readonly brand: unique symbol }>()(writeListMember(ListName.Enum.keys)) {}
class ReadItems extends S.Opaque<ReadItems, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.items)
) {}
class CreatedRows extends S.Opaque<CreatedRows, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.created)
) {}
class ReadSuggestions extends S.Opaque<ReadSuggestions, { readonly brand: unique symbol }>()(
  writeListMember(ListName.Enum.suggestions)
) {}
const listMembers = {
  sets: DecisionSets,
  clears: DecisionClears,
  keys: ItemKeys,
  items: ReadItems,
  created: CreatedRows,
  suggestions: ReadSuggestions
} satisfies { readonly [K in ListName]: S.Top & { readonly Type: { readonly list: K } } }
const ImportWriteListRecord = ListName.mapMembers((members) =>
  A.map(members, (member) => listMembers[member.literal])
).pipe(S.toTaggedUnion("list"))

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
  }).annotate({ description: "The stored row of importReplaced" })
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
  }).annotate({ description: "The stored row of projectionMarker" })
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
  }).annotate({ description: "The stored row of importDecisionHistory" })
) {}

/** A row of `importDraftTakenBack` under its stored names. */
class ImportDraftTakenBackRecord extends S.Opaque<ImportDraftTakenBackRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    payload: S.fromJsonString(TakenBack).pipe(S.annotateKey({ description: "Value kept by the projection" }))
  }).annotate({ description: "The stored row of importDraftTakenBack" })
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
class PlanRows extends S.Opaque<PlanRows, { readonly brand: unique symbol }>()(planPieceMember(PieceKind.Enum.rows)) {}
class PlanReplacements extends S.Opaque<PlanReplacements, { readonly brand: unique symbol }>()(
  planPieceMember(PieceKind.Enum.replacements)
) {}
const kindMembers = {
  rows: PlanRows,
  replacements: PlanReplacements
} satisfies { readonly [K in PieceKind]: S.Top & { readonly Type: { readonly kind: K } } }
const ConfirmPlanPieceRecord = PieceKind.mapMembers((members) =>
  A.map(members, (member) => kindMembers[member.literal])
).pipe(S.toTaggedUnion("kind"))

/** A row of `importFileRow` under its stored names. */
class ImportFileRowRecord extends S.Opaque<ImportFileRowRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    importId: S.String.pipe(S.annotateKey({ description: "Import this row belongs to" })),
    fileName: S.String.pipe(S.annotateKey({ description: "Name supplied when the file was staged" }))
  }).annotate({ description: "The stored row of importFileRow" })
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
  })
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
    .annotate({ description: "The stored row of importBatchRow" })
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
  })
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
    .annotate({ description: "The stored row of importChangeRow" })
) {}

/** A row of `importLineRow` under its stored names. */
class ImportLineRowRecord extends S.Opaque<ImportLineRowRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: BatchLine.fields.organizationId,
    id: BatchLine.fields.id,
    actorId: BatchLine.fields.by,
    actorName: BatchLine.fields.byName,
    action: BatchLine.fields.action,
    detail: BatchLine.fields.detail,
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the change was recorded" }))
  }).annotate({ description: "The stored row of importLineRow" })
) {}

/** Row codecs by stored table name. */
export const catalogRows = {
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
