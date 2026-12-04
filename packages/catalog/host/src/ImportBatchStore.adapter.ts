/**
 * The ImportBatches projection on D1. One call writes one event's write as one atomic batch, each statement
 * conditional on the absence of its event's marker and the marker inserted after them, so a write handed twice, whole
 * or in part, writes once (decision 18). It writes `importFileRow`, `importBatchRow`, `importOutcomeRow`,
 * `importChangeRow` and `importLineRow`, its own tables, never today's `importBatch`, `importOutcome`, `importChange` or
 * `activity`, which today's confirm and take-back keep writing (decision of 2026-11-30, "Tables of its own"). Every
 * statement names the import's organization first. What a write comes to is worked out by the same rules the memory
 * twin follows (`confirmWrote`, `afterWalk`, the lines' words and ids in `ImportBatches.rules.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { ImportBatchStoreShape } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import {
  afterWalk,
  batchLineId,
  confirmWrote,
  importedLine,
  takenBackLine
} from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { BatchChange } from "@inventory/catalog-domain/Draft/values/BatchChange.value"
import type { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
import { BatchLine } from "@inventory/catalog-domain/Draft/values/BatchLine.value"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import type { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
import type { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
import type { BatchWalked } from "@inventory/catalog-domain/Draft/values/BatchWalked.value"
import type { BatchWritten } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import { BatchPlan } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import type { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { auditColumns } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"
import { storedFormat } from "./internal/storedFormat.ts"

type LookupError = S.SchemaError | SqlError.SqlError

const projection = "ImportBatches"

class OwnerRow extends S.Opaque<OwnerRow, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String }).pipe(
    $I.annotate("OwnerRow", {
      description: "The organization an import's file or confirms are kept under"
    })
  )
) {}

class FileRow extends S.Opaque<FileRow, { readonly brand: unique symbol }>()(
  S.Struct({ fileName: S.String }).pipe(
    $I.annotate("FileRow", { description: "A staged import's file name, as importFileRow holds it" })
  )
) {}

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String }).pipe(
    $I.annotate("Asked", {
      description: "One organization's import, as a read names it"
    })
  )
) {}

class MarkAsked extends S.Opaque<MarkAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, stream: S.String, seq: S.Int }).pipe(
    $I.annotate("MarkAsked", {
      description: "The place of an event, under the organization its marker is kept"
    })
  )
) {}

class Found extends S.Opaque<Found, { readonly brand: unique symbol }>()(
  S.Struct({ one: S.Int }).pipe($I.annotate("Found", { description: "A row found, whatever it holds" }))
) {}

class BatchAsked extends S.Opaque<BatchAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, id: S.String }).pipe(
    $I.annotate("BatchAsked", {
      description: "One confirm of one organization's import, by its command id"
    })
  )
) {}

class ConfirmerRow extends S.Opaque<ConfirmerRow, { readonly brand: unique symbol }>()(
  S.Struct({ confirmedById: S.String, confirmedByName: S.String }).pipe(
    $I.annotate("ConfirmerRow", {
      description: "Who confirmed, as importBatchRow holds them"
    })
  )
) {}

class ReversedAsked extends S.Opaque<ReversedAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, change: S.Int }).pipe(
    $I.annotate("ReversedAsked", {
      description: "The confirms of one organization's import a take-back recorded at `change` reversed"
    })
  )
) {}

/**
 * An outcome as importOutcomeRow holds it: who left the row out as the JSON of `DecidedBy`.
 *
 * @category models
 */
const outcomeColumns = { ...BatchOutcome.fields, decidedBy: S.fromJsonString(DecidedBy) }
/**
 * The recorded outcome and the original English on earlier rows
 *
 * **Details**
 *
 * An import outcome read from D1 in either the recorded or historical format.
 *
 * @category models
 */
export const StoredOutcome = S.Union([
  S.Struct({ ...outcomeColumns, reasonFormat: storedFormat.current, reason: S.fromJsonString(OutcomeReason) }),
  S.Struct({
    ...outcomeColumns,
    reasonFormat: storedFormat.earlier,
    reason: S.String
  })
]).pipe(
  S.toTaggedUnion("reasonFormat"),
  $I.annotate("StoredOutcome", { description: "The recorded outcome and the original English on earlier rows" })
)
export type StoredOutcome = typeof StoredOutcome.Type
/**
 * The encoded side of `StoredOutcome`.
 *
 * @category models
 */
export declare namespace StoredOutcome {
  export type Encoded =
    | {
        readonly importId: string
        readonly rowNumber: number
        readonly part: number
        readonly sku: string
        readonly name: string
        readonly outcome: BatchOutcome.Encoded["outcome"]
        readonly reason: string
        readonly decidedBy: string
        readonly reasonFormat: "Case"
      }
    | {
        readonly importId: string
        readonly rowNumber: number
        readonly part: number
        readonly sku: string
        readonly name: string
        readonly outcome: BatchOutcome.Encoded["outcome"]
        readonly reason: string
        readonly decidedBy: string
        readonly reasonFormat?: null
      }
}

/** One changed value as a piece carries it to importChangeRow: who decided it, if anyone, as JSON's null. */
class ChangeWire extends S.Opaque<ChangeWire, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.pick(BatchChange.fields, ["rowNumber", "part", "sku"]),
    change: StoredJsonChange,
    decidedByName: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("ChangeWire", {
      description: "One value a confirm wrote that differs from the file, on its way to importChangeRow"
    })
  )
) {}

/** The most rows one statement carries: each piece is one bound value json_each reads. */
const mostInPiece = 500

/**
 * ImportBatchStore over the D1 binding, reading the staged plans through `ConfirmPlanStore`.
 *
 * **Details**
 *
 * The organization of a staging and a confirm is the write's own. Every other write names none, so it is the one the
 * import's file or its confirms are kept under.
 *
 * **Gotchas**
 *
 * A write of an import with neither a staging nor a confirm stored dies: with no organization there is nowhere to keep
 * its marker. An import's stream begins with its staging, so the projection never hands one.
 *
 * @category layers
 */
export const ImportBatchStoreD1: Layer.Layer<ImportBatchStore, never, SqlClient.SqlClient | D1 | ConfirmPlanStore> =
  Layer.effect(
    ImportBatchStore,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const { batch } = yield* D1
      const plans = yield* ConfirmPlanStore

      const findOwners = SqlSchema.findAll({
        Request: S.String,
        Result: OwnerRow,
        execute: (importId) => sql`SELECT organizationId FROM importFileRow WHERE importId = ${importId}
          UNION SELECT organizationId FROM importBatchRow WHERE importId = ${importId}
          LIMIT 2`
      })
      const findFile = SqlSchema.findAll({
        Request: Asked,
        Result: FileRow,
        execute: ({ organizationId, importId }) => sql`SELECT fileName FROM importFileRow
          WHERE organizationId = ${organizationId} AND importId = ${importId}`
      })
      const findMark = SqlSchema.findAll({
        Request: MarkAsked,
        Result: Found,
        execute: ({ organizationId, stream, seq }) => sql`SELECT 1 AS one FROM projectionMarker
          WHERE organizationId = ${organizationId} AND projection = ${projection} AND stream = ${stream}
            AND seq = ${seq}`
      })
      const findConfirmer = SqlSchema.findAll({
        Request: BatchAsked,
        Result: ConfirmerRow,
        execute: ({ organizationId, importId, id }) => sql`SELECT confirmedById, confirmedByName FROM importBatchRow
          WHERE organizationId = ${organizationId} AND id = ${id} AND importId = ${importId}`
      })
      const findReversed = SqlSchema.findAll({
        Request: ReversedAsked,
        Result: Found,
        execute: ({ organizationId, importId, change }) => sql`SELECT 1 AS one FROM importBatchRow
          WHERE organizationId = ${organizationId} AND importId = ${importId} AND takeBackChange = ${change}
          LIMIT 1`
      })
      const findOutcomes = SqlSchema.findAll({
        Request: Asked,
        Result: S.Unknown,
        execute: ({
          organizationId,
          importId
        }) => sql`SELECT importId, rowNumber, part, sku, name, outcome, reason, reasonFormat,
            decidedBy
          FROM importOutcomeRow WHERE organizationId = ${organizationId} AND importId = ${importId}
          ORDER BY rowNumber, part`
      })
      const decodeOutcomes = decodeStoredRows({ row: StoredOutcome, step: "ImportBatchStore.walked" })

      // The organization an import's file or confirms are kept under; two cannot be told apart, so neither is chosen.
      const organizationOf = Effect.fn("ImportBatchStore.organizationOf")(function* (
        importId: string
      ): Effect.fn.Return<string, LookupError> {
        const owners = yield* findOwners(importId)
        const owner = O.filter(A.head(owners), () => O.isNone(A.get(owners, 1)))
        if (O.isNone(owner)) {
          return yield* Effect.die(
            Invariant.make({ message: `ImportBatches cannot resolve the organization of ${importId}` })
          )
        }
        return owner.value.organizationId
      })

      /** The condition every statement of a write is under: its event's marker is not there. */
      const freshOf: {
        (place: InputPlace): (organizationId: string) => Statement.Fragment
        (organizationId: string, place: InputPlace): Statement.Fragment
      } = dual(
        2,
        (organizationId: string, place: InputPlace): Statement.Fragment =>
          sql`NOT EXISTS (SELECT 1 FROM projectionMarker WHERE organizationId = ${organizationId}
          AND projection = ${projection} AND stream = ${place.stream} AND seq = ${place.seq})`
      )

      /** The statements of one write, each conditional on its event's marker, then the marker. */
      const marked = (input: {
        readonly organizationId: string
        readonly importId: string
        readonly place: InputPlace
        readonly made: (fresh: Statement.Fragment) => ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
      }): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> => {
        const { organizationId, importId, place } = input
        return [
          ...input.made(freshOf(organizationId, place)),
          D1.statement({
            Request: S.Void,
            Result: NoRows,
            execute: () => sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
              VALUES (${organizationId}, ${projection}, ${place.stream}, ${place.seq}, ${importId})
              ON CONFLICT (organizationId, projection, stream, seq) DO NOTHING`
          })(undefined)
        ]
      }

      /** The outcomes, as many statements as their pieces, each row put in place of the one it replaces. */
      const outcomeRows = Effect.fn("ImportBatchStore.outcomeRows")(function* (input: {
        readonly organizationId: string
        readonly importId: string
        readonly fresh: Statement.Fragment
        readonly outcomes: ReadonlyArray<BatchOutcome>
      }): Effect.fn.Return<ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>, S.SchemaError> {
        const { organizationId, importId, fresh } = input
        const pieces = yield* jsonPieces(input.outcomes, { of: BatchOutcome, most: mostInPiece })
        return A.map(pieces, (rows) =>
          D1.statement({
            Request: piece(BatchOutcome),
            Result: NoRows,
            execute: (rows) => sql`INSERT INTO importOutcomeRow
                (organizationId, importId, rowNumber, part, sku, name, outcome, reason, reasonFormat, decidedBy)
              SELECT ${organizationId}, ${importId}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'),
                json_extract(value, '$.sku'), json_extract(value, '$.name'), json_extract(value, '$.outcome'),
                json_extract(value, '$.reason'), CASE WHEN json_type(value, '$.reason') = 'object' THEN 'Case' ELSE NULL END,
                json_extract(value, '$.decidedBy')
              FROM json_each(${rows}) WHERE ${fresh}
              ON CONFLICT (organizationId, importId, rowNumber, part) DO UPDATE SET
                sku = excluded.sku, name = excluded.name, outcome = excluded.outcome, reason = excluded.reason, reasonFormat = excluded.reasonFormat,
                decidedBy = excluded.decidedBy`
          })(rows)
        )
      })

      /** The changed values of one confirm, as many statements as their pieces; a value already kept adds nothing. */
      const changeRows = Effect.fn("ImportBatchStore.changeRows")(function* (input: {
        readonly organizationId: string
        readonly importId: string
        readonly batch: string
        readonly at: BatchWritten["at"]
        readonly fresh: Statement.Fragment
        readonly changes: ReadonlyArray<BatchChange>
      }): Effect.fn.Return<ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>, S.SchemaError> {
        const { organizationId, importId, fresh } = input
        const wires = A.map(input.changes, (one) =>
          ChangeWire.make(Struct.pick(one, ["rowNumber", "part", "sku", "change", "decidedByName"]))
        )
        const pieces = yield* jsonPieces(wires, { of: ChangeWire, most: mostInPiece })
        return A.map(pieces, (rows) =>
          D1.statement({
            Request: S.Struct({ rows: piece(ChangeWire), batch: S.String, at: D1Instant }),
            Result: NoRows,
            execute: (r) => sql`INSERT INTO importChangeRow
                (organizationId, importId, batch, rowNumber, part, sku, field, how, change, decidedByName, at)
              SELECT ${organizationId}, ${importId}, ${r.batch}, json_extract(value, '$.rowNumber'),
                json_extract(value, '$.part'), json_extract(value, '$.sku'), json_extract(value, '$.change.field'),
                json_extract(value, '$.change.how'), json_extract(value, '$.change'),
                json_extract(value, '$.decidedByName'), ${r.at}
              FROM json_each(${r.rows}) WHERE ${fresh}
              ON CONFLICT (organizationId, batch, rowNumber, part, field) DO NOTHING`
          })({ rows, batch: input.batch, at: input.at })
        )
      })

      /** A confirm's or a take-back's line; one already kept under its id adds nothing. */
      const lineRow = (input: {
        readonly fresh: Statement.Fragment
        readonly line: O.Option<BatchLine>
      }): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> =>
        A.map(A.fromOption(input.line), (line) =>
          D1.statement({
            Request: S.Struct({
              ...BatchLine.fields,
              action: S.String,
              fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr),
              at: D1Instant
            }),
            Result: NoRows,
            execute: (l) => sql`INSERT INTO importLineRow
                (organizationId, id, actorId, actorName, action, detail, createdAt, fact)
              SELECT ${l.organizationId}, ${l.id}, ${l.by}, ${l.byName}, ${l.action}, ${l.detail}, ${l.at}, ${l.fact}
              WHERE ${input.fresh}
              ON CONFLICT (organizationId, id) DO NOTHING`
          })({ ...line, ...auditColumns(line) })
        )

      const staged: ImportBatchStoreShape["staged"] = Effect.fn("ImportBatchStore.staged")(
        function* (write: BatchStaged): Effect.fn.Return<void, D1Error> {
          const { organizationId, importId } = write
          yield* batch(
            marked({
              organizationId,
              importId,
              place: write.place,
              made: (fresh) => [
                D1.statement({
                  Request: S.String,
                  Result: NoRows,
                  execute: (fileName) => sql`INSERT INTO importFileRow (organizationId, importId, fileName)
                  SELECT ${organizationId}, ${importId}, ${fileName} WHERE ${fresh}
                  ON CONFLICT (organizationId, importId) DO UPDATE SET fileName = excluded.fileName`
                })(write.fileName)
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.staged", during: "Write" })
      )

      const confirmed: ImportBatchStoreShape["confirmed"] = Effect.fn("ImportBatchStore.confirmed")(
        function* (write: BatchConfirmed): Effect.fn.Return<void, D1Error> {
          const { organizationId, importId } = write
          yield* batch(
            marked({
              organizationId,
              importId,
              place: write.place,
              made: (fresh) => [
                D1.statement({
                  Request: S.Struct({ plan: S.String, by: S.String, byName: S.String, at: D1Instant }),
                  Result: NoRows,
                  execute: (r) => sql`INSERT INTO importBatchRow
                    (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt)
                  SELECT ${organizationId}, ${r.plan}, ${importId}, ${r.by}, ${r.byName}, ${r.at} WHERE ${fresh}
                  ON CONFLICT (organizationId, id) DO NOTHING`
                })({ plan: write.plan, by: write.by, byName: write.byName, at: write.at })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.confirmed", during: "Write" })
      )

      const written: ImportBatchStoreShape["written"] = Effect.fn("ImportBatchStore.written")(
        function* (write: BatchWritten): Effect.fn.Return<void, D1Error | LookupError | StorageUnavailable> {
          const { importId, place } = write
          const organizationId = yield* organizationOf(importId)
          const onlyMark = Effect.asVoid(batch(marked({ organizationId, importId, place, made: () => [] })))
          // Written before: only the mark, as the marker is all such a batch writes, and the plan, which a sweep may have
          // removed since, is not read again.
          const mark = yield* findMark(MarkAsked.make({ organizationId, stream: place.stream, seq: place.seq }))
          if (A.isReadonlyArrayNonEmpty(mark)) return yield* onlyMark
          const confirmers = yield* findConfirmer(BatchAsked.make({ organizationId, importId, id: write.plan.id }))
          const files = yield* findFile(Asked.make({ organizationId, importId }))
          const confirmer = A.head(confirmers)
          const file = A.head(files)
          // A plan id that is not a confirm's id was never staged (a story's own ids), and a confirm or a staging not
          // recorded has nothing to count against: only the mark, as the twin writes.
          const plan = write.plan
          if (O.isNone(confirmer) || O.isNone(file) || BatchPlan.guards.Story(plan)) return yield* onlyMark
          const staged = yield* plans.get({ organizationId, commandId: plan.id })
          if (O.isNone(staged)) {
            return yield* Effect.die(Invariant.make({ message: "a confirm's plan is not staged under its key" }))
          }
          const wrote = confirmWrote({
            importId,
            batch: plan.id,
            plan: staged.value.plan,
            done: write.done,
            at: write.at
          })
          const { counts } = wrote
          const line = O.map(batchLineId(place), (id) =>
            BatchLine.make({
              id,
              organizationId,
              by: confirmer.value.confirmedById,
              byName: confirmer.value.confirmedByName,
              ...importedLine({ created: counts.created, updated: counts.updated, fileName: file.value.fileName }),
              at: write.at
            })
          )
          const fresh = freshOf(organizationId, place)
          const outcomes = yield* outcomeRows({ organizationId, importId, fresh, outcomes: wrote.outcomes })
          const changes = yield* changeRows({
            organizationId,
            importId,
            batch: plan.id,
            at: write.at,
            fresh,
            changes: wrote.changes
          })
          yield* batch(
            marked({
              organizationId,
              importId,
              place,
              made: (guard) => [
                ...outcomes,
                ...changes,
                D1.statement({
                  Request: S.Struct({ ...BatchCounts.fields, plan: S.String }),
                  Result: NoRows,
                  execute: (c) => sql`UPDATE importBatchRow SET created = ${c.created}, updated = ${c.updated},
                    already = ${c.already}, notImported = ${c.notImported}
                  WHERE organizationId = ${organizationId} AND id = ${c.plan} AND ${guard}`
                })({ ...counts, plan: plan.id }),
                ...lineRow({ fresh: guard, line })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.written", during: "Write" })
      )

      const tookBack: ImportBatchStoreShape["tookBack"] = Effect.fn("ImportBatchStore.tookBack")(
        function* (write: BatchTookBack): Effect.fn.Return<void, D1Error | LookupError> {
          const { importId } = write
          const organizationId = yield* organizationOf(importId)
          yield* batch(
            marked({
              organizationId,
              importId,
              place: write.place,
              made: (fresh) => [
                D1.statement({
                  Request: S.Struct({
                    takeBack: S.String,
                    change: S.Int,
                    by: S.String,
                    byName: S.String,
                    at: D1Instant
                  }),
                  Result: NoRows,
                  execute: (r) => sql`UPDATE importBatchRow SET takeBackId = ${r.takeBack},
                    takeBackChange = ${r.change}, takenBackById = ${r.by}, takenBackByName = ${r.byName},
                    takenBackAt = ${r.at}
                  WHERE organizationId = ${organizationId} AND importId = ${importId} AND takeBackId IS NULL
                    AND ${fresh}`
                })({ takeBack: write.takeBack, change: write.change, by: write.by, byName: write.byName, at: write.at })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.tookBack", during: "Write" })
      )

      const walked: ImportBatchStoreShape["walked"] = Effect.fn("ImportBatchStore.walked")(
        function* (write: BatchWalked): Effect.fn.Return<void, D1Error | LookupError | StorageUnavailable> {
          const { importId, place, walk } = write
          const organizationId = yield* organizationOf(importId)
          const onlyMark = Effect.asVoid(batch(marked({ organizationId, importId, place, made: () => [] })))
          // No read of the marker first: the walk reads nothing a sweep removes, so its marker condition alone keeps a
          // walk handed again, after a later confirm, from taking that confirm's rows back.
          const reversed = yield* findReversed(ReversedAsked.make({ organizationId, importId, change: write.change }))
          const files = yield* findFile(Asked.make({ organizationId, importId }))
          const file = A.head(files)
          // No confirm this take-back reversed, or no staging: only the mark, as the twin writes.
          if (A.isReadonlyArrayEmpty(reversed) || O.isNone(file)) return yield* onlyMark
          const counts = TakeBackCounts.make({
            removed: walk.removed,
            restored: walk.restored,
            kept: walk.kept + walk.keptReplaced
          })
          const stored = yield* decodeOutcomes(findOutcomes(Asked.make({ organizationId, importId })))
          const after = A.map(stored, (row) => afterWalk(BatchOutcome.make({ ...row }), walk))
          const line = O.map(batchLineId(place), (id) =>
            BatchLine.make({
              id,
              organizationId,
              by: write.by,
              byName: write.byName,
              ...takenBackLine({ ...counts, fileName: file.value.fileName }),
              at: write.at
            })
          )
          const fresh = freshOf(organizationId, place)
          const outcomes = yield* outcomeRows({ organizationId, importId, fresh, outcomes: after })
          yield* batch(
            marked({
              organizationId,
              importId,
              place,
              made: (guard) => [
                D1.statement({
                  Request: S.Struct({ ...TakeBackCounts.fields, change: S.Int }),
                  Result: NoRows,
                  execute: (c) => sql`UPDATE importBatchRow SET removed = ${c.removed}, restored = ${c.restored},
                    kept = ${c.kept}
                  WHERE organizationId = ${organizationId} AND importId = ${importId}
                    AND takeBackChange = ${c.change} AND ${guard}`
                })({ ...counts, change: write.change }),
                ...outcomes,
                ...lineRow({ fresh: guard, line })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.walked", during: "Write" })
      )

      return ImportBatchStore.of({ staged, confirmed, written, tookBack, walked })
    })
  )
