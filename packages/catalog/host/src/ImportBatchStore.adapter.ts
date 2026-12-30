/**
 * Writes each ImportBatches event as one atomic D1 batch. Each statement checks for the event marker before
 * writing, and the batch inserts the marker last so replaying the event writes its rows just once. The projection
 * owns `importFileRow`, `importBatchRow`, `importOutcomeRow`, `importChangeRow` and `importLineRow`, the
 * tables every screen reads an import's confirms and take-backs from. Each statement scopes its rows to the import's organization.
 * The D1 and memory stores share the rules for outcomes, activity text and line identifiers.
 *
 * **Details**
 *
 * decision: 2026-11-30-import-batches-writes-tables-of-its-own
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, isNull, sql } from "drizzle-orm"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import type { SpanAttributes } from "@beep/observability/Keys"
import * as Span from "@beep/observability/Span"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { ImportBatchStoreShape } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import {
  afterWalk,
  confirmLines,
  confirmWrote,
  takeBackLine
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
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importChangeRow } from "./ImportChangeRow.table.ts"
import { importFileRow } from "./ImportFileRow.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { importOutcomeRow } from "./ImportOutcomeRow.table.ts"
import { projectionMarker } from "./ProjectionMarker.table.ts"
import { auditColumns } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import { outcomeRowsOf } from "./internal/outcomeRows.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { marking, unmarked } from "./internal/projectionMarkers.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"
import { currentStoredOutcome, earlierStoredOutcome } from "./internal/storedOutcome.ts"

type LookupError = S.SchemaError | D1Error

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

class MarkedAt extends S.Opaque<MarkedAt, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, place: InputPlace }).pipe(
    $I.annotate("MarkedAt", {
      description: "Where a write of the projection is: its organization, its import and the event it comes from"
    })
  )
) {}
declare namespace MarkedAt {
  /** `MarkedAt` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly place: InputPlace.Encoded
  }
}

class Found extends S.Opaque<Found, { readonly brand: unique symbol }>()(
  S.Struct({ one: S.Int }).pipe($I.annotate("Found", { description: "A row found, whatever it holds" }))
) {}

class Reversed extends S.Opaque<Reversed, { readonly brand: unique symbol }>()(
  S.Struct({
    takeBackId: S.String.pipe(S.annotateKey({ description: "The take-back's command id, the press its line says" })),
    takenBackOperator: DisplayName.pipe(
      S.annotateKey({ description: "The operator signed in as the member who took the import back" }),
      S.OptionFromNullOr
    ),
    takenBackAt: D1Instant.pipe(S.annotateKey({ description: "When Take back was pressed" }))
  }).pipe($I.annotate("Reversed", { description: "A confirm a take-back reversed, by the take-back's command id" }))
) {}

class BatchAsked extends S.Opaque<BatchAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, id: S.String }).pipe(
    $I.annotate("BatchAsked", {
      description: "One confirm of one organization's import, by its command id"
    })
  )
) {}

class ConfirmerRow extends S.Opaque<ConfirmerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    confirmedById: S.String,
    confirmedByName: S.String,
    confirmedOperator: S.OptionFromNullOr(DisplayName),
    confirmedAt: D1Instant
  }).pipe(
    $I.annotate("ConfirmerRow", {
      description: "Who confirmed and when, as importBatchRow holds them"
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
 * A stored import outcome, discriminated on `reasonFormat`
 *
 * **Details**
 *
 * An import outcome read from D1 in either the recorded or historical format.
 *
 * @see {@link StoredOutcome.Encoded} for input fields such as `importId` and `rowNumber`
 * @category models
 */
export const StoredOutcome = S.Union([S.Struct(currentStoredOutcome()), S.Struct(earlierStoredOutcome())]).pipe(
  S.toTaggedUnion("reasonFormat"),
  $I.annotate("StoredOutcome", { description: "A stored import outcome, discriminated on `reasonFormat`" })
)
export type StoredOutcome = typeof StoredOutcome.Type
export declare namespace StoredOutcome {
  /**
   * The columns read for one import outcome, including its row number and split part.
   *
   * @see {@link StoredOutcome} for the schema that checks input fields such as `importId` and `rowNumber`
   * @category models
   */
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

// What a batch stored, on its span and as one log line: the line a question "did my import go in?" is answered from.
// By ids and counts alone, never a word of the file.
const said = (line: { readonly message: string; readonly stored: SpanAttributes }): Effect.Effect<void> =>
  Effect.andThen(Span.note(line.stored), Span.line(line.message, line.stored))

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
export const ImportBatchStoreD1: Layer.Layer<ImportBatchStore, never, D1Client.D1Client | D1 | ConfirmPlanStore> =
  Layer.effect(
    ImportBatchStore,
    Effect.gen(function* () {
      const query = yield* drizzleReads
      const { batch } = yield* D1
      const plans = yield* ConfirmPlanStore

      const findOwners = SqlSchema.findAll({
        Request: S.String,
        Result: OwnerRow,
        execute: (importId) =>
          query((db) =>
            db
              .select({ organizationId: importFileRow.organizationId })
              .from(importFileRow)
              .where(eq(importFileRow.importId, importId))
              .union(
                db
                  .select({ organizationId: importBatchRow.organizationId })
                  .from(importBatchRow)
                  .where(eq(importBatchRow.importId, importId))
              )
              .limit(2)
          )
      })
      const findFile = SqlSchema.findAll({
        Request: Asked,
        Result: FileRow,
        execute: ({ organizationId, importId }) =>
          query((db) =>
            db
              .select({ fileName: importFileRow.fileName })
              .from(importFileRow)
              .where(and(eq(importFileRow.organizationId, organizationId), eq(importFileRow.importId, importId)))
          )
      })
      const findMark = SqlSchema.findAll({
        Request: MarkAsked,
        Result: Found,
        execute: ({ organizationId, stream, seq }) =>
          query((db) =>
            db
              .select({ one: sql<number>`1` })
              .from(projectionMarker)
              .where(
                and(
                  eq(projectionMarker.organizationId, organizationId),
                  eq(projectionMarker.projection, projection),
                  eq(projectionMarker.stream, stream),
                  eq(projectionMarker.seq, seq)
                )
              )
          )
      })
      const findConfirmer = SqlSchema.findAll({
        Request: BatchAsked,
        Result: ConfirmerRow,
        execute: ({ organizationId, importId, id }) =>
          query((db) =>
            db
              .select({
                confirmedById: importBatchRow.confirmedById,
                confirmedByName: importBatchRow.confirmedByName,
                confirmedOperator: importBatchRow.confirmedOperator,
                confirmedAt: importBatchRow.confirmedAt
              })
              .from(importBatchRow)
              .where(
                and(
                  eq(importBatchRow.organizationId, organizationId),
                  eq(importBatchRow.id, id),
                  eq(importBatchRow.importId, importId)
                )
              )
          )
      })
      const findReversed = SqlSchema.findAll({
        Request: ReversedAsked,
        Result: Reversed,
        execute: ({ organizationId, importId, change }) =>
          query((db) =>
            db
              .select({
                takeBackId: importBatchRow.takeBackId,
                takenBackOperator: importBatchRow.takenBackOperator,
                takenBackAt: importBatchRow.takenBackAt
              })
              .from(importBatchRow)
              .where(
                and(
                  eq(importBatchRow.organizationId, organizationId),
                  eq(importBatchRow.importId, importId),
                  eq(importBatchRow.takeBackChange, change)
                )
              )
          )
      })
      const findOutcomes = SqlSchema.findAll({
        Request: Asked,
        Result: S.Unknown,
        execute: (asked) => query(outcomeRowsOf(asked))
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
      const fresh = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: MarkedAt.Encoded }): SQL =>
        unmarked({ db, projection, at })

      const mark = yield* Drizzle.statement({
        Request: MarkedAt,
        Result: NoRows,
        build: ({ request: at, db }) => marking({ db, projection, at, key: at.importId })
      })

      /** The statements of one write, each conditional on its event's marker, then the marker. */
      const marked = (input: {
        readonly at: MarkedAt
        readonly made: ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
      }): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> => [...input.made, mark(input.at)]

      // A write's marker place under the organization its import is kept in, and the batch that writes the marker
      // alone, for a write that has nothing else to write.
      const markedOf = Effect.fnUntraced(function* (write: {
        readonly importId: string
        readonly place: InputPlace
      }): Effect.fn.Return<
        { readonly organizationId: string; readonly at: MarkedAt; readonly onlyMark: Effect.Effect<void, D1Error> },
        LookupError
      > {
        const organizationId = yield* organizationOf(write.importId)
        const at = MarkedAt.make({ organizationId, importId: write.importId, place: write.place })
        return { organizationId, at, onlyMark: Effect.asVoid(batch(marked({ at, made: [] }))) }
      })

      const outcomeInsert = yield* Drizzle.statement({
        Request: S.Struct({ at: MarkedAt, rows: piece(BatchOutcome) }),
        Result: NoRows,
        build: ({ request: { at, rows }, db }) =>
          db
            .insert(importOutcomeRow)
            .select(
              db
                .select({
                  organizationId: sql`${at.organizationId}`.as("organizationId"),
                  importId: sql`${at.importId}`.as("importId"),
                  rowNumber: sql`json_extract(value, '$.rowNumber')`.as("rowNumber"),
                  part: sql`json_extract(value, '$.part')`.as("part"),
                  sku: sql`json_extract(value, '$.sku')`.as("sku"),
                  name: sql`json_extract(value, '$.name')`.as("name"),
                  outcome: sql`json_extract(value, '$.outcome')`.as("outcome"),
                  reason: sql`json_extract(value, '$.reason')`.as("reason"),
                  reasonFormat: sql`CASE WHEN json_type(value, '$.reason') = 'object' THEN 'Case' ELSE NULL END`.as(
                    "reasonFormat"
                  ),
                  decidedBy: sql`json_extract(value, '$.decidedBy')`.as("decidedBy")
                })
                .from(sql`json_each(${rows})`)
                .where(fresh({ db, at }))
            )
            .onConflictDoUpdate({
              target: [
                importOutcomeRow.organizationId,
                importOutcomeRow.importId,
                importOutcomeRow.rowNumber,
                importOutcomeRow.part
              ],
              set: {
                sku: sql`excluded.sku`,
                name: sql`excluded.name`,
                outcome: sql`excluded.outcome`,
                reason: sql`excluded.reason`,
                reasonFormat: sql`excluded.reasonFormat`,
                decidedBy: sql`excluded.decidedBy`
              }
            })
      })

      /** The outcomes, as many statements as their pieces, each row put in place of the one it replaces. */
      const outcomeRows = Effect.fn("ImportBatchStore.outcomeRows")(function* (input: {
        readonly at: MarkedAt
        readonly outcomes: ReadonlyArray<BatchOutcome>
      }): Effect.fn.Return<ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>, S.SchemaError> {
        const pieces = yield* jsonPieces(input.outcomes, { of: BatchOutcome, most: mostInPiece })
        return A.map(pieces, (rows) => outcomeInsert({ at: input.at, rows }))
      })

      const changeInsert = yield* Drizzle.statement({
        Request: S.Struct({ marked: MarkedAt, rows: piece(ChangeWire), batch: S.String, at: D1Instant }),
        Result: NoRows,
        build: ({ request: r, db }) =>
          db
            .insert(importChangeRow)
            .select(
              db
                .select({
                  organizationId: sql`${r.marked.organizationId}`.as("organizationId"),
                  importId: sql`${r.marked.importId}`.as("importId"),
                  batch: sql`${r.batch}`.as("batch"),
                  rowNumber: sql`json_extract(value, '$.rowNumber')`.as("rowNumber"),
                  part: sql`json_extract(value, '$.part')`.as("part"),
                  sku: sql`json_extract(value, '$.sku')`.as("sku"),
                  field: sql`json_extract(value, '$.change.field')`.as("field"),
                  how: sql`json_extract(value, '$.change.how')`.as("how"),
                  change: sql`json_extract(value, '$.change')`.as("change"),
                  decidedByName: sql`json_extract(value, '$.decidedByName')`.as("decidedByName"),
                  at: sql`${r.at}`.as("at")
                })
                .from(sql`json_each(${r.rows})`)
                .where(fresh({ db, at: r.marked }))
            )
            .onConflictDoNothing({
              target: [
                importChangeRow.organizationId,
                importChangeRow.batch,
                importChangeRow.rowNumber,
                importChangeRow.part,
                importChangeRow.field
              ]
            })
      })

      /** The changed values of one confirm, as many statements as their pieces; a value already kept adds nothing. */
      const changeRows = Effect.fn("ImportBatchStore.changeRows")(function* (input: {
        readonly at: MarkedAt
        readonly batch: string
        readonly when: BatchWritten["at"]
        readonly changes: ReadonlyArray<BatchChange>
      }): Effect.fn.Return<ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>, S.SchemaError> {
        const wires = A.map(input.changes, (one) =>
          ChangeWire.make(Struct.pick(one, ["rowNumber", "part", "sku", "change", "decidedByName"]))
        )
        const pieces = yield* jsonPieces(wires, { of: ChangeWire, most: mostInPiece })
        return A.map(pieces, (rows) => changeInsert({ marked: input.at, rows, batch: input.batch, at: input.when }))
      })

      const lineInsert = yield* Drizzle.statement({
        Request: S.Struct({
          marked: MarkedAt,
          line: S.Struct({
            ...BatchLine.fields,
            action: S.String,
            fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr),
            at: D1Instant,
            operator: S.OptionFromNullOr(DisplayName)
          })
        }),
        Result: NoRows,
        build: ({ request: { marked: at, line: l }, db }) =>
          db
            .insert(importLineRow)
            .select(
              db
                .select({
                  organizationId: sql`${l.organizationId}`.as("organizationId"),
                  id: sql`${l.id}`.as("id"),
                  actorId: sql`${l.by}`.as("actorId"),
                  actorName: sql`${l.byName}`.as("actorName"),
                  operator: sql`${l.operator}`.as("operator"),
                  action: sql`${l.action}`.as("action"),
                  detail: sql`${l.detail}`.as("detail"),
                  createdAt: sql`${l.at}`.as("createdAt"),
                  fact: sql`${l.fact}`.as("fact"),
                  pressId: sql`${l.press}`.as("pressId")
                })
                .from(sql`(SELECT 1)`)
                .where(fresh({ db, at }))
            )
            .onConflictDoNothing({ target: [importLineRow.organizationId, importLineRow.id] })
      })

      /** The lines a confirm or a take-back writes; one already kept under its id adds nothing. */
      const lineRows = (input: {
        readonly at: MarkedAt
        readonly lines: ReadonlyArray<BatchLine>
      }): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> =>
        A.map(input.lines, (line) => lineInsert({ marked: input.at, line: Struct.assign(line, auditColumns(line)) }))

      const fileInsert = yield* Drizzle.statement({
        Request: S.Struct({ marked: MarkedAt, fileName: S.String }),
        Result: NoRows,
        build: ({ request: { marked: at, fileName }, db }) =>
          db
            .insert(importFileRow)
            .select(
              db
                .select({
                  organizationId: sql`${at.organizationId}`.as("organizationId"),
                  importId: sql`${at.importId}`.as("importId"),
                  fileName: sql`${fileName}`.as("fileName")
                })
                .from(sql`(SELECT 1)`)
                .where(fresh({ db, at }))
            )
            .onConflictDoUpdate({
              target: [importFileRow.organizationId, importFileRow.importId],
              set: { fileName: sql`excluded.fileName` }
            })
      })
      const confirmInsert = yield* Drizzle.statement({
        Request: S.Struct({
          marked: MarkedAt,
          plan: S.String,
          by: S.String,
          byName: S.String,
          operator: S.OptionFromNullOr(DisplayName),
          at: D1Instant
        }),
        Result: NoRows,
        build: ({ request: r, db }) =>
          db
            .insert(importBatchRow)
            .select(
              db
                .select({
                  organizationId: sql`${r.marked.organizationId}`.as("organizationId"),
                  id: sql`${r.plan}`.as("id"),
                  importId: sql`${r.marked.importId}`.as("importId"),
                  confirmedById: sql`${r.by}`.as("confirmedById"),
                  confirmedByName: sql`${r.byName}`.as("confirmedByName"),
                  confirmedOperator: sql`${r.operator}`.as("confirmedOperator"),
                  confirmedAt: sql`${r.at}`.as("confirmedAt")
                })
                .from(sql`(SELECT 1)`)
                .where(fresh({ db, at: r.marked }))
            )
            .onConflictDoNothing({ target: [importBatchRow.organizationId, importBatchRow.id] })
      })
      const countsUpdate = yield* Drizzle.statement({
        Request: S.Struct({ ...BatchCounts.fields, marked: MarkedAt, plan: S.String }),
        Result: NoRows,
        build: ({ request: c, db }) =>
          db
            .update(importBatchRow)
            .set({ created: c.created, updated: c.updated, already: c.already, notImported: c.notImported })
            .where(
              and(
                eq(importBatchRow.organizationId, c.marked.organizationId),
                eq(importBatchRow.id, c.plan),
                fresh({ db, at: c.marked })
              )
            )
      })
      const takeBackUpdate = yield* Drizzle.statement({
        Request: S.Struct({
          marked: MarkedAt,
          takeBack: S.String,
          change: S.Int,
          by: S.String,
          byName: S.String,
          operator: S.OptionFromNullOr(DisplayName),
          at: D1Instant
        }),
        Result: NoRows,
        build: ({ request: r, db }) =>
          db
            .update(importBatchRow)
            .set({
              takeBackId: r.takeBack,
              takeBackChange: r.change,
              takenBackById: r.by,
              takenBackByName: r.byName,
              takenBackOperator: r.operator,
              takenBackAt: r.at
            })
            .where(
              and(
                eq(importBatchRow.organizationId, r.marked.organizationId),
                eq(importBatchRow.importId, r.marked.importId),
                isNull(importBatchRow.takeBackId),
                fresh({ db, at: r.marked })
              )
            )
      })
      const walkUpdate = yield* Drizzle.statement({
        Request: S.Struct({ ...TakeBackCounts.fields, marked: MarkedAt, change: S.Int }),
        Result: NoRows,
        build: ({ request: c, db }) =>
          db
            .update(importBatchRow)
            .set({ removed: c.removed, restored: c.restored, kept: c.kept })
            .where(
              and(
                eq(importBatchRow.organizationId, c.marked.organizationId),
                eq(importBatchRow.importId, c.marked.importId),
                eq(importBatchRow.takeBackChange, c.change),
                fresh({ db, at: c.marked })
              )
            )
      })

      const staged: ImportBatchStoreShape["staged"] = Effect.fn("ImportBatchStore.staged")(
        function* (write: BatchStaged): Effect.fn.Return<void, D1Error> {
          const at = MarkedAt.make({
            organizationId: write.organizationId,
            importId: write.importId,
            place: write.place
          })
          yield* batch(marked({ at, made: [fileInsert({ marked: at, fileName: write.fileName })] }))
        },
        storageRefused({ step: "ImportBatchStore.staged", during: "Write" })
      )

      const confirmed: ImportBatchStoreShape["confirmed"] = Effect.fn("ImportBatchStore.confirmed")(
        function* (write: BatchConfirmed): Effect.fn.Return<void, D1Error> {
          const at = MarkedAt.make({
            organizationId: write.organizationId,
            importId: write.importId,
            place: write.place
          })
          yield* batch(
            marked({
              at,
              made: [
                confirmInsert({
                  marked: at,
                  plan: write.plan,
                  by: write.by,
                  byName: write.byName,
                  operator: write.operator,
                  at: write.at
                })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.confirmed", during: "Write" })
      )

      const written: ImportBatchStoreShape["written"] = Effect.fn("ImportBatchStore.written")(
        function* (write: BatchWritten): Effect.fn.Return<void, D1Error | LookupError | StorageUnavailable> {
          const { importId, place } = write
          const { organizationId, at, onlyMark } = yield* markedOf(write)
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
          const lines = A.map(
            confirmLines({
              place,
              created: counts.created,
              updated: counts.updated,
              fileName: file.value.fileName,
              pressedAt: confirmer.value.confirmedAt,
              at: write.at
            }),
            (words) =>
              BatchLine.make({
                ...words,
                organizationId,
                by: confirmer.value.confirmedById,
                byName: confirmer.value.confirmedByName,
                press: plan.id,
                at: write.at,
                operator: confirmer.value.confirmedOperator
              })
          )
          const outcomes = yield* outcomeRows({ at, outcomes: wrote.outcomes })
          const changes = yield* changeRows({ at, batch: plan.id, when: write.at, changes: wrote.changes })
          yield* batch(
            marked({
              at,
              made: [
                ...outcomes,
                ...changes,
                countsUpdate(Struct.assign(counts, { marked: at, plan: plan.id })),
                ...lineRows({ at, lines })
              ]
            })
          )
          yield* said({
            message: "Confirm wrote the import",
            stored: {
              "import.id": importId,
              "import.rows": wrote.outcomes.length,
              "import.rows.created": counts.created,
              "import.rows.updated": counts.updated,
              "import.rows.already_there": counts.already,
              "import.rows.not_imported": counts.notImported
            }
          })
        },
        storageRefused({ step: "ImportBatchStore.written", during: "Write" })
      )

      const tookBack: ImportBatchStoreShape["tookBack"] = Effect.fn("ImportBatchStore.tookBack")(
        function* (write: BatchTookBack): Effect.fn.Return<void, D1Error | LookupError> {
          const { importId } = write
          const organizationId = yield* organizationOf(importId)
          const at = MarkedAt.make({ organizationId, importId, place: write.place })
          yield* batch(
            marked({
              at,
              made: [
                takeBackUpdate({
                  marked: at,
                  takeBack: write.takeBack,
                  change: write.change,
                  by: write.by,
                  byName: write.byName,
                  operator: write.operator,
                  at: write.at
                })
              ]
            })
          )
        },
        storageRefused({ step: "ImportBatchStore.tookBack", during: "Write" })
      )

      const walked: ImportBatchStoreShape["walked"] = Effect.fn("ImportBatchStore.walked")(
        function* (write: BatchWalked): Effect.fn.Return<void, D1Error | LookupError | StorageUnavailable> {
          const { importId, place, walk } = write
          const { organizationId, at, onlyMark } = yield* markedOf(write)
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
          const after = afterWalk(
            A.map(stored, (row) => BatchOutcome.make({ ...row })),
            walk
          )
          // Every confirm the take-back reversed holds its command id: the press its line says.
          const line = O.flatMap(A.head(reversed), ({ takeBackId, takenBackOperator, takenBackAt }) =>
            O.map(
              takeBackLine({
                place,
                removed: counts.removed,
                restored: counts.restored,
                kept: counts.kept,
                fileName: file.value.fileName,
                pressedAt: takenBackAt,
                at: write.at
              }),
              (words) =>
                BatchLine.make({
                  ...words,
                  organizationId,
                  by: write.by,
                  byName: write.byName,
                  press: takeBackId,
                  at: write.at,
                  operator: takenBackOperator
                })
            )
          )
          const outcomes = yield* outcomeRows({ at, outcomes: after })
          yield* batch(
            marked({
              at,
              made: [
                walkUpdate(Struct.assign(counts, { marked: at, change: write.change })),
                ...outcomes,
                ...lineRows({ at, lines: A.fromOption(line) })
              ]
            })
          )
          yield* said({
            message: "Took back the import",
            stored: {
              "import.id": importId,
              "import.take_back.confirms": reversed.length,
              "import.take_back.kept": counts.kept
            }
          })
        },
        storageRefused({ step: "ImportBatchStore.walked", during: "Write" })
      )

      return ImportBatchStore.of({ staged, confirmed, written, tookBack, walked })
    })
  ).pipe(Layer.provide(Drizzle.layer))
