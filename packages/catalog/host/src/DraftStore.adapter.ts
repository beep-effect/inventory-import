/**
 * The DraftRows projection on D1. The writes of one call are one batch, each guarded by its own event's marker.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, desc, eq, exists, isNotNull, lt, notExists, or, sql } from "drizzle-orm"
import type { SQLiteColumn } from "drizzle-orm/sqlite-core"

import type { D1Query, Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { organization } from "@inventory/access-host/Organization.table"
import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import type { DraftCompared, DraftStoreShape, NamedItems } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import type { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { latestChange } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import type { DraftActivity } from "@inventory/catalog-domain/Draft/values/DraftActivity.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import type { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import { DraftWrite, DraftWriteKind } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import type { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { keysUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { Change } from "@inventory/catalog-domain/values/Change.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importChunk } from "./ImportChunk.table.ts"
import { importDecision } from "./ImportDecision.table.ts"
import { importDecisionHistory } from "./ImportDecisionHistory.table.ts"
import { importDraft } from "./ImportDraft.table.ts"
import { importDraftFact } from "./ImportDraftFact.table.ts"
import { importDraftTakenBack } from "./ImportDraftTakenBack.table.ts"
import { ImportStoreD1 } from "./ImportStore.adapter.ts"
import { importSuggestion } from "./ImportSuggestion.table.ts"
import { importUpload } from "./ImportUpload.table.ts"
import { importUploadChunk } from "./ImportUploadChunk.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { projectionMarker } from "./ProjectionMarker.table.ts"
import { SuggestionStoreD1 } from "./SuggestionStore.adapter.ts"
import { VersionedItemsD1 } from "./VersionedItems.adapter.ts"
import { actingOperatorName, auditColumns } from "./internal/auditLine.ts"
import { JournalEntry, JournalKind } from "./internal/draftJournal.ts"
import { $I } from "./internal/identity.ts"
import { memberNameOf } from "./internal/memberName.ts"
import { fieldsFromJson, jsonPieces, piece } from "./internal/pieces.ts"
import { marking, unmarked } from "./internal/projectionMarkers.ts"
import { storageRefused } from "./internal/storage.ts"

type ImportKey = Parameters<DraftStoreShape["read"]>[0]
type ScopeError = S.SchemaError | D1Error

const uploadJson = S.fromJsonString(DraftStart.fields.activity)
const factJson = S.fromJsonString(DraftFact)
const stepJson = S.fromJsonString(DecisionHistory)
const partJson = S.fromJsonString(TakenBack)

class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: S.String }).pipe(
    $I.annotate("DraftScope", {
      description: "An import scoped to its organization"
    })
  )
) {}

declare namespace Scope {
  /** `Scope` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly importId: string
  }
}

class UploadAsked extends S.Opaque<UploadAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: S.String, by: S.String }).pipe(
    $I.annotate("UploadAsked", { description: "An unfinished upload of an import, by the member sending it" })
  )
) {}
declare namespace UploadAsked {
  /** `UploadAsked` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly importId: string
    readonly by: string
  }
}

class ExpiredAt extends S.Opaque<ExpiredAt, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String,
    uploadId: S.String,
    place: InputPlace
  }).pipe(
    $I.annotate("ExpiredAt", {
      description: "Where the delete of an expired upload is: its organization, its upload, and the event it comes from"
    })
  )
) {}
declare namespace ExpiredAt {
  /** `ExpiredAt` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: string
    readonly uploadId: string
    readonly place: InputPlace.Encoded
  }
}

class DraftAt extends S.Opaque<DraftAt, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String,
    importId: S.String,
    place: InputPlace,
    gate: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("DraftAt", {
      description:
        "Where a write of the projection is: its organization, its import, the event it comes from, and the member whose upload a staging must find"
    })
  )
) {}
declare namespace DraftAt {
  /** `DraftAt` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly place: InputPlace.Encoded
    readonly gate: string | null
  }
}

class OwnerRow extends S.Opaque<OwnerRow, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId }).pipe(
    $I.annotate("DraftOwnerRow", { description: "The organization that owns an import" })
  )
) {}

class DecisionColumns extends S.Opaque<DecisionColumns, { readonly brand: unique symbol }>()(
  S.Struct({ ...DecisionRow.fields, decision: S.fromJsonString(DecisionRow.fields.decision) }).pipe(
    $I.annotate("DecisionColumns", {
      description: "A row's decision, with the decision itself as the JSON importDecision stores"
    })
  )
) {}
declare namespace DecisionColumns {
  /** `DecisionColumns` as a statement reads or binds it. */
  export interface Encoded {
    readonly row: string
    readonly decision: string
    readonly holds: number
    readonly by: string
  }
}
const storedDecision = DecisionColumns.pipe(
  S.decodeTo(S.toType(DecisionRow), {
    decode: SchemaGetter.transform((row) => DecisionRow.make(row, { disableChecks: true })),
    encode: SchemaGetter.transform((row) => DecisionColumns.make(row))
  })
)

// The lists an act on a group writes, a value to a row of the file: each travels in pieces of `chunkRows` values, and a
// piece is one statement, so an act over a whole file is a hundred statements and not one for each of its rows.
const decisionPieces = jsonPieces({ of: storedDecision, most: chunkRows })
const clearedPieces = jsonPieces({ of: S.String, most: chunkRows })
const partPieces = jsonPieces({ of: partJson, most: chunkRows })

/** One step of the review history as its row is written: the step itself, beside the columns it is found by. */
class HistoryStep extends S.Opaque<HistoryStep, { readonly brand: unique symbol }>()(
  S.Struct({ position: S.Int, by: S.String, change: S.Int, latest: S.Int, payload: stepJson }).pipe(
    $I.annotate("HistoryStep", { description: "One step of the review history, with the columns it is found by" })
  )
) {}
declare namespace HistoryStep {
  /** `HistoryStep` as a statement binds it. */
  export interface Encoded {
    readonly position: number
    readonly by: string
    readonly change: number
    readonly latest: number
    readonly payload: string
  }
}
const stepPieces = jsonPieces({ of: HistoryStep, most: chunkRows })

class FactRow extends S.Opaque<FactRow, { readonly brand: unique symbol }>()(
  S.Struct({ payload: factJson }).pipe(
    $I.annotate("FactRow", { description: "One stored fact from a projection input" })
  )
) {}

class StepRow extends S.Opaque<StepRow, { readonly brand: unique symbol }>()(
  S.Struct({ payload: stepJson }).pipe(
    $I.annotate("StepRow", { description: "One step in the draft's decision history snapshot" })
  )
) {}

class PartRow extends S.Opaque<PartRow, { readonly brand: unique symbol }>()(
  S.Struct({ payload: partJson }).pipe($I.annotate("PartRow", { description: "One part taken back by a match" }))
) {}

class UploadPiece extends S.Opaque<UploadPiece, { readonly brand: unique symbol }>()(
  S.Struct({ rowsJson: StagedRow.pipe(S.Array, S.fromJsonString) }).pipe(
    $I.annotate("UploadPiece", {
      description: "The staged rows in one pending upload chunk"
    })
  )
) {}

const asStaged = DraftPlace.make({ change: 0, standing: "Open" })
const noFile: DraftCompared = {
  table: O.none(),
  storedItems: [],
  versioned: [],
  takenKeys: [],
  createdIds: [],
  suggestions: []
}
const byRow = Order.mapInput(Order.String, (row: DecisionRow): string => row.row)
const projection = "DraftRows"
/** The projection whose marker guards the delete of an expired upload's rows. */
const expiry = "UploadPieces"
/** The tables a removal clears of the import's rows, each keyed by its organization and import. */
const removedChildren = [
  importSuggestion,
  importDecision,
  importChunk,
  importDraftFact,
  importDecisionHistory,
  importDraftTakenBack
] as const
type ImportChild = (typeof removedChildren)[number]

/**
 * DraftStore over the D1 binding, with the staged-file, item and suggestion readers.
 *
 * @category layers
 */
export const DraftStoreD1 = Layer.effect(
  DraftStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1
    const random = yield* SecureRandom.SecureRandom
    const imports = yield* ImportStore
    const suggestions = yield* SuggestionStore
    const versionedItems = yield* VersionedItems

    // The port supplies only the import key. Resolve it once, then use the composite key for every data read.
    // The marker also routes redeliveries of a removed draft. Refuse an ambiguous key rather than choosing a tenant.
    const findOwners = SqlSchema.findAll({
      Request: S.String,
      Result: OwnerRow,
      execute: (id) =>
        query((db) =>
          db
            .select({ organizationId: organization.id })
            .from(organization)
            .where(
              or(
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(importDraft)
                    .where(and(eq(importDraft.organizationId, organization.id), eq(importDraft.id, id)))
                ),
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(projectionMarker)
                    .where(
                      and(
                        eq(projectionMarker.organizationId, organization.id),
                        eq(projectionMarker.projection, projection),
                        eq(projectionMarker.importId, id)
                      )
                    )
                )
              )
            )
            .limit(2)
        )
    })
    const findScope = Effect.fn("DraftStore.findScope")(function* (
      importId: ImportKey
    ): Effect.fn.Return<O.Option<Scope>, ScopeError> {
      const owners = yield* findOwners(importId)
      return owners.length === 1
        ? O.map(A.head(owners), ({ organizationId }) => Scope.make({ organizationId, importId }))
        : O.none()
    })
    const draftOf = (r: Scope.Encoded) =>
      and(eq(importDraft.organizationId, r.organizationId), eq(importDraft.id, r.importId))
    const startRow = yield* Drizzle.statement({
      Request: Scope,
      Result: S.Array(
        S.Struct({ ...DraftStart.fields, organizationId: OrganizationId, activity: uploadJson }).pipe(
          S.decodeTo(S.toType(DraftStart), {
            decode: SchemaGetter.transform((row) => DraftStart.make(row, { disableChecks: true })),
            encode: SchemaGetter.forbiddenEncoding
          })
        )
      ),
      build: ({ request: r, db }) =>
        db
          .select({
            organizationId: importDraft.organizationId,
            fileName: importDraft.fileName,
            needsAtStart: importDraft.needsAtStart,
            activity: sql`${importDraft.draftUploadJson}`.as("activity")
          })
          .from(importDraft)
          .where(and(draftOf(r), isNotNull(importDraft.draftUploadJson)))
    })
    const decisions = yield* Drizzle.statement({
      Request: Scope,
      Result: S.Array(storedDecision),
      build: ({ request: r, db }) =>
        db
          .select({
            row: sql`${importDecision.rowId}`.as("row"),
            decision: sql`${importDecision.decisionJson}`.as("decision"),
            holds: sql`${importDecision.draftHolds}`.as("holds"),
            by: sql`${importDecision.decidedById}`.as("by")
          })
          .from(importDecision)
          .where(
            and(
              eq(importDecision.organizationId, r.organizationId),
              eq(importDecision.importId, r.importId),
              isNotNull(importDecision.draftHolds)
            )
          )
    })
    const parts = yield* Drizzle.statement({
      Request: Scope,
      Result: S.Array(PartRow),
      build: ({ request: r, db }) =>
        db
          .select({ payload: importDraftTakenBack.payload })
          .from(importDraftTakenBack)
          .where(
            and(
              eq(importDraftTakenBack.organizationId, r.organizationId),
              eq(importDraftTakenBack.importId, r.importId)
            )
          )
          // The order the parts were written in: no declared column holds it.
          .orderBy(sql`rowid`)
    })
    const currentPlace = yield* Drizzle.statement({
      Request: Scope,
      Result: S.Array(DraftPlace),
      build: ({ request: r, db }) =>
        db
          .select({
            change: sql`${importDraft.draftChange}`.as("change"),
            standing: sql`${importDraft.draftStanding}`.as("standing")
          })
          .from(importDraft)
          .where(draftOf(r))
    })
    const findFacts = SqlSchema.findAll({
      Request: Scope,
      Result: FactRow,
      execute: (r) =>
        query((db) =>
          db
            .select({ payload: importDraftFact.payload })
            .from(importDraftFact)
            .where(
              and(
                eq(importDraftFact.organizationId, r.organizationId),
                eq(importDraftFact.importId, r.importId),
                eq(importDraftFact.kind, JournalKind.Enum.Fact)
              )
            )
            .orderBy(sql`rowid`)
        )
    })

    const organizationOf: DraftStoreShape["organizationOf"] = Effect.fn("DraftStore.organizationOf")(
      function* (importId: ImportKey): Effect.fn.Return<O.Option<string>, ScopeError> {
        const scope = yield* findScope(importId)
        if (O.isNone(scope)) return O.none()
        const [rows] = yield* batch([startRow(scope.value)])
        return O.map(A.head(rows), (row) => row.organizationId)
      },
      storageRefused({ step: "DraftStore.organizationOf", during: "Read" })
    )

    const facts: DraftStoreShape["facts"] = Effect.fn("DraftStore.facts")(
      function* (importId: ImportKey): Effect.fn.Return<ReadonlyArray<DraftFact>, ScopeError> {
        const scope = yield* findScope(importId)
        if (O.isNone(scope)) return []
        const rows = yield* findFacts(scope.value)
        return A.map(rows, (row) => row.payload)
      },
      storageRefused({ step: "DraftStore.facts", during: "Read" })
    )

    const read: DraftStoreShape["read"] = Effect.fn("DraftStore.read")(
      function* (importId: ImportKey): Effect.fn.Return<DraftRead, ScopeError> {
        const scope = yield* findScope(importId)
        if (O.isNone(scope)) return DraftRead.make({ start: O.none(), decisions: [], takenBack: [], place: asStaged })
        const r = scope.value
        const [starts, rows, takenBack, places] = yield* batch([startRow(r), decisions(r), parts(r), currentPlace(r)])
        return DraftRead.make({
          start: A.head(starts),
          decisions: A.sort(rows, byRow),
          takenBack: A.map(takenBack, (part) => part.payload),
          place: O.match(A.head(places), { onNone: () => asStaged, onSome: (place) => place })
        })
      },
      storageRefused({ step: "DraftStore.read", during: "Read" })
    )

    const uploadBy = (r: UploadAsked.Encoded) =>
      and(
        eq(importUpload.organizationId, r.organizationId),
        eq(importUpload.id, r.importId),
        eq(importUpload.actorId, r.by)
      )
    const upload = yield* Drizzle.statement({
      Request: UploadAsked,
      Result: S.Array(S.Struct({ ...Upload.fields, headJson: StagedHeadJson })),
      build: ({ request: r, db }) =>
        db
          .select({
            id: importUpload.id,
            fileName: importUpload.fileName,
            headJson: importUpload.headJson,
            rowCount: importUpload.rowCount,
            chunkCount: importUpload.chunkCount
          })
          .from(importUpload)
          .where(uploadBy(r))
    })
    const uploadPieces = yield* Drizzle.statement({
      Request: UploadAsked,
      Result: S.Array(UploadPiece),
      build: ({ request: r, db }) =>
        db
          .select({ rowsJson: importUploadChunk.rowsJson })
          .from(importUploadChunk)
          .innerJoin(
            importUpload,
            and(
              eq(importUpload.organizationId, importUploadChunk.organizationId),
              eq(importUpload.id, importUploadChunk.uploadId)
            )
          )
          .where(
            and(
              eq(importUploadChunk.organizationId, r.organizationId),
              eq(importUploadChunk.uploadId, r.importId),
              eq(importUpload.actorId, r.by)
            )
          )
          .orderBy(importUploadChunk.seq)
    })

    const pendingTable = Effect.fn("DraftStore.pendingTable")(function* (input: {
      readonly scope: Scope
      readonly by: string
    }): Effect.fn.Return<O.Option<StagedTable>, D1Error> {
      const asked = UploadAsked.make(Struct.assign(input.scope, { by: input.by }))
      const [uploads, chunks] = yield* batch([upload(asked), uploadPieces(asked)])
      const pending = A.head(uploads)
      if (O.isNone(pending)) return O.none()
      return O.some(
        DecodedTable.make(
          Struct.assign(pending.value.headJson, { rows: A.flatMap(chunks, ({ rowsJson }) => rowsJson) })
        )
      )
    })

    const findStoredKeys = SqlSchema.findAll({
      Request: OrganizationId,
      Result: S.Struct({ item: ItemInstance }),
      execute: (org) =>
        query((db) =>
          db.select({ item: itemRow.item }).from(itemRow).where(eq(itemRow.organizationId, org)).orderBy(itemRow.item)
        )
    })
    /** The SKU key of every item of the organization, in order: an item's instance after its organization's id. */
    const storedKeys = Effect.fn("DraftStore.storedKeys")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<string>, ScopeError> {
      const found = yield* findStoredKeys(organizationId)
      return A.map(found, ({ item }) => Str.slice(organizationId.length + 1)(item))
    })

    /** The import's scope: the staging's own when it is staged, else the one organization that owns the import. */
    const scopeOf = Effect.fnUntraced(function* (input: {
      readonly importId: ImportKey
      readonly staged: O.Option<{ readonly organizationId: string }>
    }): Effect.fn.Return<O.Option<Scope>, ScopeError> {
      const { importId, staged } = input
      return O.isNone(staged)
        ? yield* findScope(importId)
        : O.some(Scope.make({ organizationId: OrganizationId.make(staged.value.organizationId), importId }))
    })

    /**
     * The import's file with the SKU keys its cells name and the others: what a review and its pages of items both
     * start from. None when the store holds no file.
     */
    const fileOf = Effect.fn("DraftStore.fileOf")(function* ({
      importId,
      staging
    }: Parameters<DraftStoreShape["compared"]>[0]): Effect.fn.Return<
      O.Option<{
        readonly organizationId: OrganizationId
        readonly table: O.Option<StagedTable>
        readonly under: ReadonlyArray<string>
        readonly others: ReadonlyArray<string>
      }>,
      ScopeError | D1Error | StorageUnavailable
    > {
      const staged = O.flatten(O.fromUndefinedOr(staging))
      const scope = yield* scopeOf({ importId, staged })
      if (O.isNone(scope)) return O.none()
      const { organizationId } = scope.value
      const draft = yield* imports.find(importId, organizationId)
      const pending =
        O.isNone(staged) || O.isSome(draft)
          ? O.none()
          : yield* pendingTable({ scope: scope.value, by: staged.value.by })
      if (O.isNone(pending) && (O.isNone(draft) || O.isNone(draft.value.head))) return O.none()
      const table = yield* O.match(pending, {
        onSome: Effect.succeedSome,
        onNone: () =>
          O.match(draft, {
            onSome: (one) => Effect.asSome(imports.table(one, organizationId)),
            onNone: () => Effect.succeedNone
          })
      })
      // An incoming match or SKU edit can introduce a key before its facts are written. So the keys under every
      // column's cells are told from the others, whichever act the review is asked about.
      const keys = yield* storedKeys(organizationId)
      return O.some({ organizationId, table, ...keysUnderFile({ table, keys }) })
    })

    const compared: DraftStoreShape["compared"] = Effect.fn("DraftStore.compared")(
      function* (
        asked: Parameters<DraftStoreShape["compared"]>[0]
      ): Effect.fn.Return<DraftCompared, ScopeError | D1Error | StorageUnavailable> {
        const { importId } = asked
        const file = yield* fileOf(asked)
        if (O.isNone(file)) return noFile
        const { organizationId, others, table, under } = file.value
        const versioned = yield* versionedItems.among({ organizationId, keys: under })
        const created = yield* imports.createdRows(importId, organizationId)
        const storedSuggestions = yield* suggestions.list(importId, organizationId)
        return {
          table,
          storedItems: A.map(versioned, ({ stored }) => fieldsOf(stored)),
          versioned,
          takenKeys: others,
          createdIds: A.map(created, (row) => rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })),
          suggestions: storedSuggestions
        }
      },
      storageRefused({ step: "DraftStore.compared", during: "Read" })
    )

    const itemsNamed: DraftStoreShape["itemsNamed"] = Effect.fn("DraftStore.itemsNamed")(
      function* (
        asked: Parameters<DraftStoreShape["itemsNamed"]>[0]
      ): Effect.fn.Return<O.Option<NamedItems>, ScopeError | D1Error | StorageUnavailable> {
        const file = yield* fileOf(asked)
        return O.map(file, ({ organizationId, under }) => ({
          keys: under,
          read: (keys: ReadonlyArray<string>) =>
            Effect.map(versionedItems.among({ organizationId, keys }), (found) =>
              A.map(found, ({ stored }) => fieldsOf(stored))
            )
        }))
      },
      storageRefused({ step: "DraftStore.itemsNamed", during: "Read" })
    )

    const historyOf = (r: { readonly organizationId: string; readonly importId: string; readonly by: string }) =>
      and(
        eq(importDecisionHistory.organizationId, r.organizationId),
        eq(importDecisionHistory.importId, r.importId),
        eq(importDecisionHistory.memberId, r.by)
      )
    // The steps of one member's history the conditions `also` narrow, in the order `order` names, as `StepRow` reads
    // them.
    const stepsOf = (r: {
      readonly organizationId: string
      readonly importId: string
      readonly by: string
      readonly also: ReadonlyArray<SQL>
      readonly order: ReadonlyArray<SQL | SQLiteColumn>
    }) =>
      SqlSchema.findAll({
        Request: S.Struct({ limit: S.Int }),
        Result: StepRow,
        execute: ({ limit }) =>
          query((db) =>
            db
              .select({ payload: importDecisionHistory.payload })
              .from(importDecisionHistory)
              .where(and(historyOf(r), ...r.also))
              .orderBy(...r.order)
              .limit(limit)
          )
      })

    const mySteps: DraftStoreShape["mySteps"] = dual(
      4,
      Effect.fn("DraftStore.mySteps")(
        function* (
          self: ImportKey,
          by: string,
          before: number,
          take: number
        ): Effect.fn.Return<ReadonlyArray<DecisionStep>, ScopeError> {
          if (!(take >= 1) || Number.isNaN(before) || before === -Infinity) return []
          const scope = yield* findScope(self)
          if (O.isNone(scope)) return []
          const { organizationId } = scope.value
          const cursor = before === Infinity ? [] : [lt(importDecisionHistory.latestChange, before)]
          const limit = take === Infinity ? -1 : Math.min(Math.floor(take), Number.MAX_SAFE_INTEGER)
          const rows = yield* stepsOf({
            organizationId,
            importId: self,
            by,
            also: cursor,
            order: [desc(importDecisionHistory.latestChange), importDecisionHistory.position]
          })({ limit })
          return A.map(rows, (row) => row.payload.entry)
        },
        storageRefused({ step: "DraftStore.mySteps", during: "Read" })
      )
    )

    const undoLevel: DraftStoreShape["undoLevel"] = dual(
      3,
      Effect.fn("DraftStore.undoLevel")(
        function* (self: ImportKey, by: string, change: Change): Effect.fn.Return<O.Option<UndoLevel>, ScopeError> {
          const scope = yield* findScope(self)
          if (O.isNone(scope)) return O.none<UndoLevel>()
          const { organizationId } = scope.value
          const found = yield* stepsOf({
            organizationId,
            importId: self,
            by,
            also: [eq(importDecisionHistory.changeNumber, change)],
            order: [importDecisionHistory.position]
          })({ limit: 1 })
          return O.flatMap(A.head(found), (row) => row.payload.under)
        },
        storageRefused({ step: "DraftStore.undoLevel", during: "Read" })
      )
    )

    // Not written yet: no marker of this projection for the event. Every statement of a write is guarded by it, so an
    // event handed twice writes once.
    const fresh = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: DraftAt.Encoded }): SQL =>
      unmarked({ db, projection, at })
    // Not written yet, and the import's draft is there to hold what is added. A group's rows can come after the
    // removal of their import: nothing is kept of them but the marker, or D1 would refuse the write for ever.
    const freshChild = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: DraftAt.Encoded }) =>
      and(
        fresh({ db, at }),
        exists(
          db
            .select({ one: sql`1` })
            .from(importDraft)
            .where(draftOf(at))
        )
      )
    // The upload a member is still sending for this import.
    const uploading = ({
      db,
      at,
      by
    }: {
      readonly db: DrizzleBuilders
      readonly at: DraftAt.Encoded
      readonly by: string
    }) =>
      exists(
        db
          .select({ one: sql`1` })
          .from(importUpload)
          .where(uploadBy({ organizationId: at.organizationId, importId: at.importId, by }))
      )
    // A staging that must consume an unfinished upload is written only while the upload is there.
    // Any other write is under no such condition: true.
    const staging = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: DraftAt.Encoded }): SQL =>
      O.match(O.fromNullOr(at.gate), {
        onNone: () => sql`1`,
        onSome: (by) => uploading({ db, at, by })
      })
    const ofImport = <T extends ImportChild>({ table, at }: { readonly table: T; readonly at: DraftAt.Encoded }) =>
      and(eq(table.organizationId, at.organizationId), eq(table.importId, at.importId))

    const startDraft = yield* Drizzle.statement({
      Request: S.Struct({
        at: DraftAt,
        now: D1Instant,
        by: S.String,
        fileName: DraftStart.fields.fileName,
        needsAtStart: DraftStart.fields.needsAtStart,
        activity: uploadJson
      }),
      Result: NoRows,
      build: ({ request: r, db }) => {
        const { at, by } = r
        const fromUpload = uploadBy({ organizationId: at.organizationId, importId: at.importId, by })
        return db
          .insert(importDraft)
          .select(
            db
              .select({
                organizationId: sql`${at.organizationId}`.as("organizationId"),
                id: sql`${at.importId}`.as("id"),
                actorId: sql`${by}`.as("actorId"),
                actorName: sql`${memberNameOf({ db, organizationId: at.organizationId, by })}`.as("actorName"),
                fileName: sql`${r.fileName}`.as("fileName"),
                headJson: sql`COALESCE((${db
                  .select({ headJson: importUpload.headJson })
                  .from(importUpload)
                  .where(fromUpload)}), '')`.as("headJson"),
                rowCount: sql`COALESCE((${db
                  .select({ rowCount: importUpload.rowCount })
                  .from(importUpload)
                  .where(fromUpload)}), 0)`.as("rowCount"),
                createdAt: sql`${r.now}`.as("createdAt"),
                needsAtStart: sql`${r.needsAtStart}`.as("needsAtStart"),
                draftUploadJson: sql`${r.activity}`.as("draftUploadJson")
              })
              .from(sql`(SELECT 1)`)
              .where(and(fresh({ db, at }), staging({ db, at })))
          )
          .onConflictDoUpdate({
            target: [importDraft.organizationId, importDraft.id],
            set: {
              fileName: sql`excluded.fileName`,
              needsAtStart: sql`excluded.needsAtStart`,
              draftUploadJson: sql`excluded.draftUploadJson`
            }
          })
      }
    })
    const moveChunks = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, by: S.String }),
      Result: NoRows,
      build: ({ request: { at, by }, db }) =>
        db.insert(importChunk).select(
          db
            .select({
              organizationId: importUploadChunk.organizationId,
              importId: importUploadChunk.uploadId,
              seq: importUploadChunk.seq,
              rowsJson: importUploadChunk.rowsJson
            })
            .from(importUploadChunk)
            .where(
              and(
                eq(importUploadChunk.organizationId, at.organizationId),
                eq(importUploadChunk.uploadId, at.importId),
                uploading({ db, at, by }),
                fresh({ db, at })
              )
            )
        )
    })
    const dropChunks = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, by: S.String }),
      Result: NoRows,
      build: ({ request: { at, by }, db }) =>
        db
          .delete(importUploadChunk)
          .where(
            and(
              eq(importUploadChunk.organizationId, at.organizationId),
              eq(importUploadChunk.uploadId, at.importId),
              uploading({ db, at, by }),
              fresh({ db, at })
            )
          )
    })
    const dropUpload = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, by: S.String }),
      Result: NoRows,
      build: ({ request: { at, by }, db }) =>
        db
          .delete(importUpload)
          .where(and(uploadBy({ organizationId: at.organizationId, importId: at.importId, by }), fresh({ db, at })))
    })
    const auditFields = {
      now: D1Instant,
      action: S.String,
      detail: S.String,
      fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr),
      operator: S.OptionFromNullOr(S.String)
    }
    const insertLine = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, id: S.String, by: S.String, ...auditFields }),
      Result: NoRows,
      build: ({ request: r, db }) =>
        db.insert(activity).select(
          db
            .select({
              organizationId: sql`${r.at.organizationId}`.as("organizationId"),
              id: sql`${r.id}`.as("id"),
              actorId: sql`${r.by}`.as("actorId"),
              actorName: sql`${memberNameOf({ db, organizationId: r.at.organizationId, by: r.by })}`.as("actorName"),
              operator: sql`${r.operator}`.as("operator"),
              action: sql`${r.action}`.as("action"),
              detail: sql`${r.detail}`.as("detail"),
              createdAt: sql`${r.now}`.as("createdAt"),
              fact: sql`${r.fact}`.as("fact")
            })
            .from(sql`(SELECT 1)`)
            .where(and(fresh({ db, at: r.at }), staging({ db, at: r.at })))
        )
    })
    // A match's line is keyed by the match itself (`matchedLineId`) and kept by that key alone, not by this write's
    // marker: a line handed again, in this write or another, is the same row and adds nothing. Its name comes named:
    // the one the match recorded at the press, else the member record's when DraftRows wrote it, or "A former member".
    const insertMatchedLine = yield* Drizzle.statement({
      Request: S.Struct({ organizationId: S.String, id: S.String, by: S.String, byName: S.String, ...auditFields }),
      Result: NoRows,
      build: ({ request: r, db }) =>
        db
          .insert(activity)
          .values({
            organizationId: r.organizationId,
            id: r.id,
            actorId: r.by,
            actorName: r.byName,
            operator: r.operator,
            action: r.action,
            detail: r.detail,
            createdAt: r.now,
            fact: r.fact
          })
          .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
    })
    const writeDecisions = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, now: D1Instant, rows: piece(storedDecision) }),
      Result: NoRows,
      build: ({ request: r, db }) =>
        db
          .insert(importDecision)
          .select(
            db
              .select({
                organizationId: sql`${r.at.organizationId}`.as("organizationId"),
                importId: sql`${r.at.importId}`.as("importId"),
                ...fieldsFromJson({
                  of: "value",
                  keys: { rowId: "row", decisionJson: "decision", decidedById: "by" }
                }),
                decidedByName: sql`${memberNameOf({
                  db,
                  organizationId: r.at.organizationId,
                  by: sql`json_extract(value, '$.by')`
                })}`.as("decidedByName"),
                updatedAt: sql`${r.now}`.as("updatedAt"),
                ...fieldsFromJson({ of: "value", keys: { draftHolds: "holds" } })
              })
              .from(sql`json_each(${r.rows})`)
              .where(freshChild({ db, at: r.at }))
          )
          .onConflictDoUpdate({
            target: [importDecision.organizationId, importDecision.importId, importDecision.rowId],
            set: {
              decisionJson: sql`excluded.decisionJson`,
              decidedById: sql`excluded.decidedById`,
              decidedByName: sql`excluded.decidedByName`,
              updatedAt: sql`excluded.updatedAt`,
              draftHolds: sql`excluded.draftHolds`
            }
          })
    })
    const journal = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, position: S.Int, entry: JournalEntry }),
      Result: NoRows,
      build: ({ request: { at, position, entry }, db }) =>
        db.insert(importDraftFact).select(
          db
            .select({
              organizationId: sql`${at.organizationId}`.as("organizationId"),
              importId: sql`${at.importId}`.as("importId"),
              kind: sql`${entry.kind}`.as("kind"),
              stream: sql`${at.place.stream}`.as("stream"),
              seq: sql`${at.place.seq}`.as("seq"),
              position: sql`${position}`.as("position"),
              payload: sql`${entry.payload}`.as("payload")
            })
            .from(sql`(SELECT 1)`)
            .where(and(freshChild({ db, at }), staging({ db, at })))
        )
    })
    const insertParts = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, parts: piece(partJson) }),
      Result: NoRows,
      build: ({ request: { at, parts }, db }) =>
        db
          .insert(importDraftTakenBack)
          .select(
            db
              .select({
                organizationId: sql`${at.organizationId}`.as("organizationId"),
                importId: sql`${at.importId}`.as("importId"),
                // Each value is a part's own JSON, held as a string: read back as the text it is stored as.
                payload: sql`value`.as("payload")
              })
              .from(sql`json_each(${parts})`)
              .where(freshChild({ db, at }))
              // The parts are read back in the order they were written in.
              .orderBy(sql`key`)
          )
          .onConflictDoNothing({
            target: [importDraftTakenBack.organizationId, importDraftTakenBack.importId, importDraftTakenBack.payload]
          })
    })
    const erase = (table: ImportChild) =>
      Drizzle.statement({
        Request: DraftAt,
        Result: NoRows,
        build: ({ request: at, db }) => db.delete(table).where(and(ofImport({ table, at }), fresh({ db, at })))
      })
    const eraseHistory = yield* erase(importDecisionHistory)
    const eraseChildren = yield* Effect.forEach(removedChildren, erase, { concurrency: 1 })
    const clearDecisions = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, rows: piece(S.String) }),
      Result: NoRows,
      build: ({ request: { at, rows }, db }) =>
        db
          .delete(importDecision)
          .where(
            and(
              ofImport({ table: importDecision, at }),
              sql`${importDecision.rowId} IN (SELECT value FROM json_each(${rows}))`,
              isNotNull(importDecision.draftHolds),
              fresh({ db, at })
            )
          )
    })
    const insertSteps = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, steps: piece(HistoryStep) }),
      Result: NoRows,
      build: ({ request: { at, steps }, db }) =>
        db.insert(importDecisionHistory).select(
          db
            .select({
              organizationId: sql`${at.organizationId}`.as("organizationId"),
              importId: sql`${at.importId}`.as("importId"),
              ...fieldsFromJson({
                of: "value",
                keys: {
                  position: "position",
                  memberId: "by",
                  changeNumber: "change",
                  latestChange: "latest",
                  payload: "payload"
                }
              })
            })
            .from(sql`json_each(${steps})`)
            .where(freshChild({ db, at }))
        )
    })
    // The import's draft row, while the event is not written yet.
    const freshDraft = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: DraftAt.Encoded }) =>
      and(eq(importDraft.organizationId, at.organizationId), eq(importDraft.id, at.importId), fresh({ db, at }))
    const placeDraft = yield* Drizzle.statement({
      Request: S.Struct({ at: DraftAt, standing: DraftPlace }),
      Result: NoRows,
      build: ({ request: { at, standing }, db }) =>
        db
          .update(importDraft)
          .set({ draftChange: standing.change, draftStanding: standing.standing })
          .where(freshDraft({ db, at }))
    })
    const removeDraft = yield* Drizzle.statement({
      Request: DraftAt,
      Result: NoRows,
      build: ({ request: at, db }) => db.delete(importDraft).where(freshDraft({ db, at }))
    })
    const mark = yield* Drizzle.statement({
      Request: DraftAt,
      Result: NoRows,
      build: ({ request: at, db }) => marking({ db, projection, at, key: at.importId })
    })

    // An expired upload's rows, each delete only while its `UploadExpired` is not marked: the pieces, then the upload.
    const dropExpiredChunks = yield* Drizzle.statement({
      Request: ExpiredAt,
      Result: NoRows,
      build: ({ request: at, db }) =>
        db
          .delete(importUploadChunk)
          .where(
            and(
              eq(importUploadChunk.organizationId, at.organizationId),
              eq(importUploadChunk.uploadId, at.uploadId),
              unmarked({ db, projection: expiry, at })
            )
          )
    })
    const dropExpiredRow = yield* Drizzle.statement({
      Request: ExpiredAt,
      Result: NoRows,
      build: ({ request: at, db }) =>
        db
          .delete(importUpload)
          .where(
            and(
              eq(importUpload.organizationId, at.organizationId),
              eq(importUpload.id, at.uploadId),
              unmarked({ db, projection: expiry, at })
            )
          )
    })
    const markExpired = yield* Drizzle.statement({
      Request: ExpiredAt,
      Result: NoRows,
      build: ({ request: at, db }) => marking({ db, projection: expiry, at, key: at.uploadId })
    })
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = Effect.fn("DraftStore.dropExpiredUpload")(
      function* (expired: {
        readonly place: InputPlace
        readonly uploadId: ImportKey
        readonly organizationId: string
      }): Effect.fn.Return<void, ScopeError> {
        const at = ExpiredAt.make(expired)
        yield* batch([dropExpiredChunks(at), dropExpiredRow(at), markExpired(at)])
      },
      storageRefused({ step: "DraftStore.dropExpiredUpload", during: "Write" })
    )

    const findUnwritten = SqlSchema.findAll({
      Request: S.Struct({ ...Scope.fields, places: piece(InputPlace) }),
      Result: InputPlace,
      execute: ({ organizationId, places }) =>
        query((db) => {
          const place = db
            .select(fieldsFromJson({ of: "value", keys: { stream: "stream", seq: "seq" } }))
            .from(sql`json_each(${places})`)
            .as("place")
          return db
            .select({ stream: place.stream, seq: place.seq })
            .from(place)
            .where(
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(projectionMarker)
                  .where(
                    and(
                      eq(projectionMarker.organizationId, organizationId),
                      eq(projectionMarker.projection, projection),
                      eq(projectionMarker.stream, place.stream),
                      eq(projectionMarker.seq, place.seq)
                    )
                  )
              )
            )
        })
    })
    const unwritten: DraftStoreShape["unwritten"] = Effect.fn("DraftStore.unwritten")(
      function* ({
        importId,
        places
      }: Parameters<DraftStoreShape["unwritten"]>[0]): Effect.fn.Return<ReadonlyArray<InputPlace>, ScopeError> {
        const scope = yield* findScope(importId)
        if (O.isNone(scope) || !A.isReadonlyArrayNonEmpty(places)) return places
        return yield* findUnwritten({ organizationId: scope.value.organizationId, importId, places })
      },
      storageRefused({ step: "DraftStore.unwritten", during: "Read" })
    )

    // The statements one write is made of, each under the write's own marker, which comes last.
    const statementsOf = Effect.fn("DraftStore.statementsOf")(function* ({
      input,
      organizationId
    }: {
      readonly input: DraftWrite
      readonly organizationId: OrganizationId
    }): Effect.fn.Return<ReadonlyArray<Pending<NoRows>>, S.SchemaError> {
      const { importId, place } = input
      const start = DraftWrite.startOf(input)
      const at = DraftAt.make({
        organizationId,
        importId,
        place,
        gate: DraftWriteKind.match(input.kind, {
          Staged: ({ start: one, fromUpload }) => (fromUpload ? O.some(one.activity.by) : O.none()),
          Acted: () => O.none(),
          Reopened: () => O.none(),
          Removed: () => O.none()
        })
      })
      const now = yield* DateTime.now
      const acting = yield* actingOperatorName
      const line = Effect.fnUntraced(function* (
        entry: DraftUploadActivity | DraftActivity
      ): Effect.fn.Return<D1Query<NoRows>, D1Error> {
        const id = yield* random.uuidV4()
        return yield* insertLine({
          at,
          id,
          by: entry.by,
          now,
          ...auditColumns(entry),
          fact: entry.fact,
          operator: O.orElse(entry.operator, () => acting)
        })
      })
      const draftLines = DraftWrite.linesOf(input)
      const decisionRows = yield* decisionPieces(input.decisions)
      const clearedRows = yield* clearedPieces(input.cleared)
      const partsTakenBack = yield* partPieces(input.takenBack)
      const historySteps = yield* stepPieces(
        input.decisionHistory.pipe(
          A.fromOption,
          A.flatten,
          A.map((payload, position) =>
            HistoryStep.make({
              position,
              by: payload.by,
              change: payload.entry.change,
              latest: latestChange(payload.entry),
              payload
            })
          )
        )
      )
      return [
        ...start.pipe(
          A.fromOption,
          A.map((one) =>
            startDraft({
              at,
              now,
              by: one.activity.by,
              fileName: one.fileName,
              needsAtStart: one.needsAtStart,
              activity: one.activity
            })
          )
        ),
        ...A.map(draftLines, line),
        ...A.map(input.matched, (matched) =>
          insertMatchedLine({
            organizationId,
            id: matched.id,
            by: matched.by,
            byName: matched.byName,
            now,
            ...auditColumns(matched),
            fact: matched.fact,
            operator: O.orElse(matched.operator, () => acting)
          })
        ),
        ...A.map(input.facts, (payload, position) =>
          journal({ at, position, entry: { kind: JournalKind.Enum.Fact, payload } })
        ),
        ...A.map(input.history, (payload, position) =>
          journal({ at, position, entry: { kind: JournalKind.Enum.Act, payload } })
        ),
        ...A.map(decisionRows, (rows) => writeDecisions({ at, now, rows })),
        ...A.map(clearedRows, (rows) => clearDecisions({ at, rows })),
        ...A.map(partsTakenBack, (parts) => insertParts({ at, parts })),
        ...(O.isSome(input.decisionHistory) ? [eraseHistory(at)] : []),
        ...A.map(historySteps, (steps) => insertSteps({ at, steps })),
        placeDraft({ at, standing: input.at }),
        ...(DraftWriteKind.guards.Removed(input.kind)
          ? [...A.map(eraseChildren, (eraseOne) => eraseOne(at)), removeDraft(at)]
          : []),
        ...A.flatMap(A.fromOption(start), (one) => [
          moveChunks({ at, by: one.activity.by }),
          dropChunks({ at, by: one.activity.by }),
          dropUpload({ at, by: one.activity.by })
        ]),
        mark(at)
      ]
    })

    const write: DraftStoreShape["write"] = Effect.fn("DraftStore.write")(
      function* (writes: ReadonlyArray<DraftWrite>): Effect.fn.Return<void, D1Error | ScopeError> {
        const first = A.head(writes)
        if (O.isNone(first)) return
        const { importId } = first.value
        // A staging names its organization; the import's own rows name it for every other write.
        const staged = A.head(A.getSomes(A.map(writes, DraftWrite.startOf)))
        const scope = O.isSome(staged)
          ? O.some(Scope.make({ organizationId: OrganizationId.make(staged.value.organizationId), importId }))
          : yield* findScope(importId)
        if (O.isNone(scope))
          return yield* Effect.die(
            Invariant.make({ message: `DraftRows cannot resolve the organization of ${importId}` })
          )
        const { organizationId } = scope.value
        const statements = yield* Effect.forEach(writes, (input) => statementsOf({ input, organizationId }), {
          concurrency: 1
        })
        // One batch: whoever reads the import sees it before all of these writes or after them.
        yield* batch(A.flatten(statements))
      },
      storageRefused({ step: "DraftStore.write", during: "Write" })
    )

    return DraftStore.of({
      organizationOf,
      facts,
      compared,
      itemsNamed,
      read,
      unwritten,
      write,
      dropExpiredUpload,
      mySteps,
      undoLevel
    })
  })
).pipe(Layer.provide(Layer.mergeAll(ImportStoreD1, SuggestionStoreD1, VersionedItemsD1)), Layer.provide(Drizzle.layer))
