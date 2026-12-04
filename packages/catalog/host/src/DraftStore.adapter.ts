/**
 * The DraftRows projection on D1. Each input writes one batch, guarded by the event's marker.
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
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import type { DraftCompared, DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import type { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { latestChange } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import type { DraftActivity } from "@inventory/catalog-domain/Draft/values/DraftActivity.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import type { DraftMatchActivity } from "@inventory/catalog-domain/Draft/values/DraftMatchActivity.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import type { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import { DraftWrite, DraftWriteKind } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import type { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { Change } from "@inventory/catalog-domain/values/Change.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ImportStoreD1 } from "./ImportStore.adapter.ts"
import { SuggestionStoreD1 } from "./SuggestionStore.adapter.ts"
import { auditColumns } from "./internal/auditLine.ts"
import { JournalEntry, JournalKind } from "./internal/draftJournal.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

type ImportKey = Parameters<DraftStoreShape["read"]>[0]
type ScopeError = S.SchemaError | SqlError.SqlError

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

class OwnerRow extends S.Opaque<OwnerRow, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId }).pipe(
    $I.annotate("DraftOwnerRow", { description: "The organization that owns an import" })
  )
) {}

const decisionColumns = { ...DecisionRow.fields, decision: S.fromJsonString(DecisionRow.fields.decision) }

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
  createdIds: [],
  suggestions: []
}
const byRow = Order.mapInput(Order.String, (row: DecisionRow): string => row.row)
const projection = "DraftRows"
const removedChildren = [
  "importSuggestion",
  "importDecision",
  "importChunk",
  "importChange",
  "importOutcome",
  "importReplaced",
  "importBatch",
  "importDraftFact",
  "importDecisionHistory",
  "importDraftTakenBack"
]

/**
 * DraftStore over the D1 binding and today's staged-file, item and suggestion readers.
 *
 * @category layers
 */
export const DraftStoreD1 = Layer.effect(
  DraftStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const { batch } = yield* D1
    const random = yield* SecureRandom.SecureRandom
    const imports = yield* ImportStore
    const suggestions = yield* SuggestionStore

    // The port supplies only the import key. Resolve it once, then use the composite key for every data read.
    // The marker also routes redeliveries of a removed draft. Refuse an ambiguous key rather than choosing a tenant.
    const findOwners = SqlSchema.findAll({
      Request: S.String,
      Result: OwnerRow,
      execute: (id) => sql`SELECT o.id AS organizationId FROM organization o
        WHERE EXISTS (SELECT 1 FROM importDraft d WHERE d.organizationId = o.id AND d.id = ${id})
           OR EXISTS (SELECT 1 FROM projectionMarker m WHERE m.organizationId = o.id
                        AND m.projection = ${projection} AND m.importId = ${id})
        LIMIT 2`
    })
    const findScope = Effect.fn("DraftStore.findScope")(function* (
      importId: ImportKey
    ): Effect.fn.Return<O.Option<Scope>, ScopeError> {
      const owners = yield* findOwners(importId)
      return owners.length === 1
        ? O.map(A.head(owners), ({ organizationId }) => Scope.make({ organizationId, importId }))
        : O.none()
    })
    const startRow = D1.statement({
      Request: Scope,
      Result: S.Array(
        S.Struct({ ...DraftStart.fields, organizationId: OrganizationId, activity: uploadJson }).pipe(
          S.decodeTo(S.toType(DraftStart), {
            decode: SchemaGetter.transform((row) => DraftStart.make(row, { disableChecks: true })),
            encode: SchemaGetter.forbiddenEncoding
          })
        )
      ),
      execute: (r) => sql`SELECT organizationId, fileName, needsAtStart, draftUploadJson AS activity
        FROM importDraft WHERE organizationId = ${r.organizationId} AND id = ${r.importId}
          AND draftUploadJson IS NOT NULL`
    })
    const decisions = D1.statement({
      Request: Scope,
      Result: S.Array(
        S.Struct(decisionColumns).pipe(
          S.decodeTo(S.toType(DecisionRow), {
            decode: SchemaGetter.transform((row) => DecisionRow.make(row, { disableChecks: true })),
            encode: SchemaGetter.forbiddenEncoding
          })
        )
      ),
      execute: (r) => sql`SELECT rowId AS row, decisionJson AS decision, draftHolds AS holds, decidedById AS "by"
        FROM importDecision WHERE organizationId = ${r.organizationId} AND importId = ${r.importId}
          AND draftHolds IS NOT NULL`
    })
    const parts = D1.statement({
      Request: Scope,
      Result: S.Array(PartRow),
      execute: (r) => sql`SELECT payload FROM importDraftTakenBack
        WHERE organizationId = ${r.organizationId} AND importId = ${r.importId} ORDER BY rowid`
    })
    const currentPlace = D1.statement({
      Request: Scope,
      Result: S.Array(DraftPlace),
      execute: (r) => sql`SELECT draftChange AS change, draftStanding AS standing FROM importDraft
        WHERE organizationId = ${r.organizationId} AND id = ${r.importId}`
    })
    const findFacts = SqlSchema.findAll({
      Request: Scope,
      Result: FactRow,
      execute: (r) => sql`SELECT payload FROM importDraftFact
        WHERE organizationId = ${r.organizationId} AND importId = ${r.importId} AND kind = ${JournalKind.Enum.Fact} ORDER BY rowid`
    })

    const organizationOf: DraftStoreShape["organizationOf"] = Effect.fn("DraftStore.organizationOf")(
      function* (importId: ImportKey): Effect.fn.Return<O.Option<string>, ScopeError | D1Error> {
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
      function* (importId: ImportKey): Effect.fn.Return<DraftRead, ScopeError | D1Error> {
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

    const pendingTable = Effect.fn("DraftStore.pendingTable")(function* (input: {
      readonly scope: Scope
      readonly by: string
    }): Effect.fn.Return<O.Option<StagedTable>, D1Error> {
      const {
        scope: { organizationId, importId },
        by
      } = input
      const upload = D1.statement({
        Request: S.Void,
        Result: S.Array(S.Struct({ ...Upload.fields, headJson: StagedHeadJson })),
        execute: () => sql`SELECT id, fileName, headJson, rowCount, chunkCount FROM importUpload
          WHERE organizationId = ${organizationId} AND id = ${importId} AND actorId = ${by}`
      })
      const pieces = D1.statement({
        Request: S.Void,
        Result: S.Array(UploadPiece),
        execute: () => sql`SELECT c.rowsJson FROM importUploadChunk c
          JOIN importUpload u ON u.organizationId = c.organizationId AND u.id = c.uploadId
          WHERE c.organizationId = ${organizationId} AND c.uploadId = ${importId} AND u.actorId = ${by}
          ORDER BY c.seq`
      })
      const [uploads, chunks] = yield* batch([upload(undefined), pieces(undefined)])
      const pending = A.head(uploads)
      if (O.isNone(pending)) return O.none()
      return O.some(
        StagedTable.make({ ...pending.value.headJson, rows: A.flatMap(chunks, ({ rowsJson }) => rowsJson) })
      )
    })

    const compared: DraftStoreShape["compared"] = Effect.fn("DraftStore.compared")(
      function* ({
        importId,
        staging
      }: Parameters<DraftStoreShape["compared"]>[0]): Effect.fn.Return<
        DraftCompared,
        ScopeError | D1Error | StorageUnavailable
      > {
        const staged = O.flatten(O.fromUndefinedOr(staging))
        const scope = O.isNone(staged)
          ? yield* findScope(importId)
          : O.some(Scope.make({ organizationId: OrganizationId.make(staged.value.organizationId), importId }))
        if (O.isNone(scope)) return noFile
        const { organizationId } = scope.value
        const draft = yield* imports.find(importId, organizationId)
        const pending =
          O.isNone(staged) || O.isSome(draft)
            ? O.none()
            : yield* pendingTable({ scope: scope.value, by: staged.value.by })
        if (O.isNone(pending) && (O.isNone(draft) || O.isNone(draft.value.head))) return noFile
        const table = yield* O.match(pending, {
          onSome: Effect.succeedSome,
          onNone: () =>
            O.match(draft, {
              onSome: (one) => Effect.asSome(imports.table(one, organizationId)),
              onNone: () => Effect.succeedNone
            })
        })
        // An incoming match or SKU edit can introduce a key before its facts are written. Keep the organization's
        // catalog available to the review so it can compare all matchings and the pending acts against the same items.
        const storedItems = yield* imports.items(organizationId)
        const created = yield* imports.createdRows(importId, organizationId)
        const storedSuggestions = yield* suggestions.list(importId, organizationId)
        return {
          table,
          storedItems: A.map(storedItems, fieldsOf),
          createdIds: A.map(created, (row) => rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })),
          suggestions: storedSuggestions
        }
      },
      storageRefused({ step: "DraftStore.compared", during: "Read" })
    )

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
          const cursor = before === Infinity ? sql`` : sql`AND latestChange < ${before}`
          const limit = take === Infinity ? -1 : Math.min(Math.floor(take), Number.MAX_SAFE_INTEGER)
          const rows = yield* SqlSchema.findAll({
            Request: S.Void,
            Result: StepRow,
            execute: () => sql`SELECT payload FROM importDecisionHistory
            WHERE organizationId = ${organizationId} AND importId = ${self} AND memberId = ${by}
              ${cursor} ORDER BY latestChange DESC, position LIMIT ${limit}`
          })(undefined)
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
          const found = yield* SqlSchema.findOneOption({
            Request: S.Void,
            Result: StepRow,
            execute: () => sql`SELECT payload FROM importDecisionHistory
            WHERE organizationId = ${organizationId} AND importId = ${self} AND memberId = ${by}
              AND changeNumber = ${change} ORDER BY position LIMIT 1`
          })(undefined)
          return O.flatMap(found, (row) => row.payload.under)
        },
        storageRefused({ step: "DraftStore.undoLevel", during: "Read" })
      )
    )

    const writeOne = Effect.fn("DraftStore.writeOne")(function* (
      input: DraftWrite
    ): Effect.fn.Return<void, D1Error | ScopeError> {
      const { importId, place } = input
      const start = DraftWrite.startOf(input)
      const scope = O.isSome(start)
        ? O.some(Scope.make({ organizationId: OrganizationId.make(start.value.organizationId), importId }))
        : yield* findScope(importId)
      if (O.isNone(scope))
        return yield* Effect.die(
          Invariant.make({ message: `DraftRows cannot resolve the organization of ${importId}` })
        )
      const { organizationId } = scope.value
      const fresh = sql`NOT EXISTS (SELECT 1 FROM projectionMarker WHERE organizationId = ${organizationId}
                          AND projection = ${projection} AND stream = ${place.stream} AND seq = ${place.seq})`
      const at = yield* DateTime.now
      const pending = (query: Statement.Statement<unknown>) =>
        D1.statement({ Request: S.Void, Result: NoRows, execute: () => query })(undefined)
      const memberName = (by: string) =>
        sql`(SELECT name FROM member WHERE organizationId = ${organizationId} AND id = ${by})`
      const uploading = (by: string) => sql`SELECT 1 FROM importUpload
        WHERE organizationId = ${organizationId} AND id = ${importId} AND actorId = ${by}`
      // A staging that must consume an unfinished upload is written only while the upload is there.
      const stageGate = DraftWriteKind.match(input.kind, {
        Staged: ({ start: one, fromUpload }) => (fromUpload ? sql`AND EXISTS (${uploading(one.activity.by)})` : sql``),
        Acted: () => sql``,
        Reopened: () => sql``,
        Removed: () => sql``
      })
      const startDraft = (start: DraftStart) =>
        D1.statement({
          Request: S.Struct({ at: D1Instant, activity: uploadJson }),
          Result: NoRows,
          execute: ({ at, activity }) => sql`INSERT INTO importDraft
          (organizationId, id, actorId, actorName, fileName, headJson, rowCount, status, createdAt, needsAtStart, draftUploadJson)
          SELECT ${organizationId}, ${importId}, ${start.activity.by}, ${memberName(start.activity.by)}, ${start.fileName},
            COALESCE((SELECT u.headJson FROM importUpload u WHERE u.organizationId = ${organizationId}
              AND u.id = ${importId} AND u.actorId = ${start.activity.by}), ''),
            COALESCE((SELECT u.rowCount FROM importUpload u WHERE u.organizationId = ${organizationId}
              AND u.id = ${importId} AND u.actorId = ${start.activity.by}), 0),
            'Open', ${at}, ${start.needsAtStart}, ${activity}
          WHERE ${fresh} ${stageGate}
          ON CONFLICT (organizationId, id) DO UPDATE SET
            fileName = excluded.fileName, needsAtStart = excluded.needsAtStart, draftUploadJson = excluded.draftUploadJson`
        })({ at, activity: start.activity })
      const moveUpload = (start: DraftStart) => {
        const pendingUpload = sql`EXISTS (${uploading(start.activity.by)})`
        return [
          pending(sql`INSERT INTO importChunk (organizationId, importId, seq, rowsJson)
            SELECT organizationId, uploadId, seq, rowsJson FROM importUploadChunk
            WHERE organizationId = ${organizationId} AND uploadId = ${importId} AND ${pendingUpload} AND ${fresh}`),
          pending(sql`DELETE FROM importUploadChunk WHERE organizationId = ${organizationId}
            AND uploadId = ${importId} AND ${pendingUpload} AND ${fresh}`),
          pending(sql`DELETE FROM importUpload WHERE organizationId = ${organizationId}
            AND id = ${importId} AND actorId = ${start.activity.by} AND ${fresh}`)
        ]
      }
      const auditFields = {
        at: D1Instant,
        action: S.String,
        detail: S.String,
        fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr)
      }
      const line = Effect.fnUntraced(function* (
        activity: DraftUploadActivity | DraftActivity
      ): Effect.fn.Return<D1Query<NoRows>, D1Error> {
        const id = yield* random.uuidV4()
        return yield* D1.statement({
          Request: S.Struct(auditFields),
          Result: NoRows,
          execute: ({ at, action, detail, fact }) => sql`INSERT INTO activity
          (organizationId, id, actorId, actorName, action, detail, createdAt, fact)
          SELECT ${organizationId}, ${id}, ${activity.by}, ${memberName(activity.by)}, ${action}, ${detail}, ${at}, ${fact}
          WHERE ${fresh} ${stageGate}`
        })({ at, ...auditColumns(activity), fact: activity.fact })
      })
      // A match's line is keyed by the match itself (`matchedLineId`) and kept by that key alone, not by this write's
      // marker: a line handed again, in this write or another, is the same row and adds nothing. Its name comes named:
      // the one the match recorded at the press, else the member record's when DraftRows wrote it, or "A former member".
      const matchedLine = (line: DraftMatchActivity) =>
        D1.statement({
          Request: S.Struct(auditFields),
          Result: NoRows,
          execute: ({ at, action, detail, fact }) => sql`INSERT INTO activity
          (organizationId, id, actorId, actorName, action, detail, createdAt, fact)
          VALUES (${organizationId}, ${line.id}, ${line.by},
            ${line.byName},
            ${action}, ${detail}, ${at}, ${fact})
          ON CONFLICT (organizationId, id) DO NOTHING`
        })({ at, ...auditColumns(line), fact: line.fact })
      const writeDecision = D1.statement({
        Request: S.Struct({ ...decisionColumns, at: D1Instant }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importDecision
          (organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt, draftHolds)
          SELECT ${organizationId}, ${importId}, ${r.row}, ${r.decision}, ${r.by}, ${memberName(r.by)}, ${r.at}, ${r.holds}
          WHERE ${fresh}
          ON CONFLICT (organizationId, importId, rowId) DO UPDATE SET
            decisionJson = excluded.decisionJson, decidedById = excluded.decidedById,
            decidedByName = excluded.decidedByName, updatedAt = excluded.updatedAt, draftHolds = excluded.draftHolds`
      })
      const journal = (position: number) =>
        D1.statement({
          Request: JournalEntry,
          Result: NoRows,
          execute: ({ kind, payload }) => sql`INSERT INTO importDraftFact
        (organizationId, importId, kind, stream, seq, position, payload)
        SELECT ${organizationId}, ${importId}, ${kind}, ${place.stream}, ${place.seq}, ${position}, ${payload}
        WHERE ${fresh} ${stageGate}`
        })
      const insertPart = D1.statement({
        Request: partJson,
        Result: NoRows,
        execute: (payload) => sql`INSERT INTO importDraftTakenBack (organizationId, importId, payload)
          SELECT ${organizationId}, ${importId}, ${payload} WHERE ${fresh}
          ON CONFLICT (organizationId, importId, payload) DO NOTHING`
      })
      const erase = (table: string) =>
        pending(sql`DELETE FROM ${sql(table)}
        WHERE organizationId = ${organizationId} AND importId = ${importId} AND ${fresh}`)
      const draftLines = DraftWrite.linesOf(input)
      yield* batch([
        ...A.map(A.fromOption(start), startDraft),
        ...A.map(draftLines, line),
        ...A.map(input.matched, matchedLine),
        ...A.map(input.facts, (payload, position) => journal(position)({ kind: JournalKind.Enum.Fact, payload })),
        ...A.map(input.history, (payload, position) => journal(position)({ kind: JournalKind.Enum.Act, payload })),
        ...A.map(input.decisions, (row) => writeDecision({ ...row, at })),
        ...A.map(input.cleared, (row) =>
          pending(sql`DELETE FROM importDecision
          WHERE organizationId = ${organizationId} AND importId = ${importId} AND rowId = ${row}
            AND draftHolds IS NOT NULL AND ${fresh}`)
        ),
        ...A.map(input.takenBack, insertPart),
        erase("importDecisionHistory"),
        ...A.map(input.decisionHistory, (entry, position) =>
          D1.statement({
            Request: stepJson,
            Result: NoRows,
            execute: (payload) => sql`INSERT INTO importDecisionHistory
            (organizationId, importId, position, memberId, changeNumber, latestChange, payload)
            SELECT ${organizationId}, ${importId}, ${position}, ${entry.by}, ${entry.entry.change},
              ${latestChange(entry.entry)}, ${payload} WHERE ${fresh}`
          })(entry)
        ),
        pending(sql`UPDATE importDraft SET draftChange = ${input.at.change}, draftStanding = ${input.at.standing}
          WHERE organizationId = ${organizationId} AND id = ${importId} AND ${fresh}`),
        ...(DraftWriteKind.guards.Removed(input.kind)
          ? [
              ...A.map(removedChildren, erase),
              pending(sql`DELETE FROM importDraft
                WHERE organizationId = ${organizationId} AND id = ${importId} AND ${fresh}`)
            ]
          : []),
        ...A.flatMap(A.fromOption(start), moveUpload),
        pending(sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
          VALUES (${organizationId}, ${projection}, ${place.stream}, ${place.seq}, ${importId})
          ON CONFLICT (organizationId, projection, stream, seq) DO NOTHING`)
      ])
    })

    const write: DraftStoreShape["write"] = Effect.fn("DraftStore.write")(
      function* (writes: ReadonlyArray<DraftWrite>): Effect.fn.Return<void, D1Error | ScopeError> {
        yield* Effect.forEach(writes, writeOne, { concurrency: 1, discard: true })
      },
      storageRefused({ step: "DraftStore.write", during: "Write" })
    )

    return DraftStore.of({ organizationOf, facts, compared, read, write, mySteps, undoLevel })
  })
).pipe(Layer.provide(Layer.merge(ImportStoreD1, SuggestionStoreD1)))
