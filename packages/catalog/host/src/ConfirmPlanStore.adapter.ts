/**
 * Confirm plans on D1. The first batch for an organization and command id writes the ordered pieces, then seals
 * them with the header. D1 commits the batch atomically. A retry sees the seal, writes nothing and reads the winner.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, asc, eq, gte, isNotNull, lt, ne, notExists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ConfirmPlanStoreShape } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import {
  ConfirmPlanExpiryPage,
  ExpiringConfirmPlan
} from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { confirmPlan } from "./ConfirmPlan.table.ts"
import { confirmPlanPiece } from "./ConfirmPlanPiece.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import type { PieceSchemas } from "./internal/confirmPlanPieces.ts"
import { PieceKind, piecePayloads, pieceSchemas } from "./internal/confirmPlanPieces.ts"
import { $I } from "./internal/identity.ts"
import { jsonPieces } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

class PlanKey extends S.Opaque<PlanKey, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.annotateKey({ description: "Organization that owns the plan" }),
    commandId: ConfirmId
  }).pipe($I.annotate("PlanKey", { description: "A confirm plan's tenant and command id" }))
) {}

class PlanHeader extends S.Opaque<PlanHeader, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PlanKey.fields,
    importId: ImportId,
    seen: StagedConfirmPlan.fields.seen,
    shown: StagedConfirmPlan.fields.shown,
    planAt: StagedConfirmPlan.fields.planAt,
    digest: StagedConfirmPlan.fields.digest
  }).pipe(
    $I.annotate("PlanHeader", { description: "A staged confirm plan without its ordered row and replacement pieces" })
  )
) {}

class UnwrittenAsked extends S.Opaque<UnwrittenAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: PlanKey.fields.organizationId,
    except: ImportId.annotateKey({ description: "The import whose own plans are not read" })
  }).pipe($I.annotate("UnwrittenAsked", { description: "One organization and the import that asks about the others" }))
) {}

class WaitingAsked extends S.Opaque<WaitingAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: ImportId }).pipe(
    $I.annotate("WaitingAsked", { description: "One organization's import whose presses are looked for" })
  )
) {}

class PressWaiting extends S.Opaque<PressWaiting, { readonly brand: unique symbol }>()(
  S.Struct({ confirm: ConfirmId }).pipe(
    $I.annotate("PressWaiting", { description: "One press staged for the model and settled neither way" })
  )
) {}

const taken = alias(importBatchRow, "taken")

// True until the press ended: its confirm was taken back, or a line says it failed. Such a press was told as failed
// with nothing written, so it is never waited for. A stored confirm does not end it, since the draft may not show the
// press yet.
const settledNeitherWay: SQL = sql`NOT EXISTS (SELECT 1 FROM ${importBatchRow} AS ${taken}
  WHERE ${taken.organizationId} = ${confirmPlan.organizationId} AND ${taken.id} = ${confirmPlan.commandId}
    AND ${taken.takeBackId} IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM ${activity}
  WHERE ${activity.organizationId} = ${confirmPlan.organizationId} AND ${activity.id} = ${confirmPlan.commandId})`

/**
 * First-write-wins confirm plans over the D1 binding.
 *
 * @category layers
 */
export const ConfirmPlanStoreD1: Layer.Layer<ConfirmPlanStore, never, D1 | D1Client.D1Client> = Layer.effect(
  ConfirmPlanStore,
  Effect.gen(function* () {
    const { batch } = yield* D1
    const query = yield* drizzleReads

    // One plan's row, both keys named.
    const isPlan = ({ organizationId, commandId }: { readonly organizationId: string; readonly commandId: string }) =>
      and(eq(confirmPlan.organizationId, organizationId), eq(confirmPlan.commandId, commandId))

    const readHeader = yield* Drizzle.statement({
      Request: PlanKey,
      Result: S.Array(PlanHeader),
      build: ({ request, db }) =>
        db
          .select({
            organizationId: confirmPlan.organizationId,
            commandId: confirmPlan.commandId,
            importId: confirmPlan.importId,
            seen: confirmPlan.seen,
            shown: confirmPlan.shown,
            planAt: confirmPlan.planAt,
            digest: confirmPlan.digest
          })
          .from(confirmPlan)
          .where(isPlan(request))
    })
    const piecesFor = <K extends PieceKind>(kind: K) => {
      const of = pieceSchemas[kind]
      const payload = piecePayloads[kind]
      const reading = Drizzle.statement({
        Request: PlanKey,
        Result: S.Array(S.Struct({ payload })),
        build: ({ request: { organizationId, commandId }, db }) =>
          db
            .select({ payload: confirmPlanPiece.payload })
            .from(confirmPlanPiece)
            .where(
              and(
                eq(confirmPlanPiece.organizationId, organizationId),
                eq(confirmPlanPiece.commandId, commandId),
                eq(confirmPlanPiece.kind, kind)
              )
            )
            .orderBy(asc(confirmPlanPiece.position))
      })
      // A piece is written only while its plan is not sealed: a second stage of one command writes nothing.
      const inserting = Drizzle.statement({
        Request: S.Struct({ ...PlanKey.fields, position: S.Int, payload: S.String }),
        Result: NoRows,
        build: ({ request: r, db }) =>
          db.insert(confirmPlanPiece).select(
            db
              .select({
                organizationId: sql`${r.organizationId}`.as("organizationId"),
                commandId: sql`${r.commandId}`.as("commandId"),
                kind: sql`${kind}`.as("kind"),
                position: sql`${r.position}`.as("position"),
                payload: sql`${r.payload}`.as("payload")
              })
              // One row to select from: the condition below alone decides whether it is written.
              .from(sql`(SELECT 1)`)
              .where(
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(confirmPlan)
                    .where(isPlan(r))
                )
              )
          )
      })
      return Effect.map(Effect.all({ read: reading, insert: inserting }, { concurrency: 1 }), ({ read, insert }) => {
        const encodePiece = S.encodeEffect(payload)
        type Values = ReadonlyArray<A.NonEmptyReadonlyArray<PieceSchemas[K]["Type"]>>
        const write: {
          (values: Values): (key: PlanKey) => ReadonlyArray<Pending<NoRows>>
          (key: PlanKey, values: Values): ReadonlyArray<Pending<NoRows>>
        } = dual(2, (key: PlanKey, values: Values): ReadonlyArray<Pending<NoRows>> =>
          A.map(values, (value, position) =>
            // The piece's JSON is written before the statement is built, so one it cannot write is refused at encode.
            encodePiece(value).pipe(
              Effect.mapError(D1Error.during("Encode", 0)),
              Effect.flatMap((text) => insert(Struct.assign(key, { position, payload: text })))
            )
          )
        )
        return { read, cut: jsonPieces({ of, most: 500 }), write }
      })
    }
    const rowPieces = yield* piecesFor(PieceKind.Enum.Rows)
    const replacementPieces = yield* piecesFor(PieceKind.Enum.Replacements)

    const seal = yield* Drizzle.statement({
      Request: S.Struct({
        ...PlanHeader.fields,
        stagedAt: ExpiringConfirmPlan.fields.stagedAt
      }),
      Result: NoRows,
      build: ({ request: header, db }) =>
        db
          .insert(confirmPlan)
          .values({
            organizationId: header.organizationId,
            commandId: header.commandId,
            importId: header.importId,
            stagedAt: header.stagedAt,
            seen: header.seen,
            shown: header.shown,
            planAt: header.planAt,
            digest: header.digest
          })
          .onConflictDoNothing({ target: [confirmPlan.organizationId, confirmPlan.commandId] })
    })

    // A plan is kept by the sweep a day after its staging, so the partial index of the plans not kept holds these. The
    // bound on `stagedAt` is true of every plan: it has SQLite read that index and not the primary key, which also
    // starts with the organization and holds every plan it ever staged. A confirm is read from its own row too, for as
    // long as that row has no counts: its plan may be kept by then, and it has no row before the model has written one.
    const findUnwritten = SqlSchema.findAll({
      Request: UnwrittenAsked,
      Result: S.Struct({ importId: ImportId }),
      execute: ({ organizationId, except }) =>
        query((db) =>
          db
            .select({ importId: confirmPlan.importId })
            .from(confirmPlan)
            .where(
              and(
                eq(confirmPlan.organizationId, organizationId),
                // Written out, not bound: SQLite uses a partial index only for its own condition.
                sql`${confirmPlan.kept} = 0`,
                gte(confirmPlan.stagedAt, 0),
                ne(confirmPlan.importId, except),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(importBatchRow)
                    .where(
                      and(
                        eq(importBatchRow.organizationId, confirmPlan.organizationId),
                        eq(importBatchRow.id, confirmPlan.commandId),
                        isNotNull(importBatchRow.created)
                      )
                    )
                )
              )
            )
            .union(
              db
                .select({ importId: importBatchRow.importId })
                .from(importBatchRow)
                .where(
                  and(
                    eq(importBatchRow.organizationId, organizationId),
                    sql`${importBatchRow.created} IS NULL`,
                    ne(importBatchRow.importId, except)
                  )
                )
            )
            .orderBy(asc(confirmPlan.importId))
        )
    })
    const findWaiting = SqlSchema.findAll({
      Request: WaitingAsked,
      Result: PressWaiting,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({ confirm: confirmPlan.commandId })
            .from(confirmPlan)
            .where(
              and(
                eq(confirmPlan.organizationId, organizationId),
                // Written as the partial index states it.
                sql`${confirmPlan.kept} = 0`,
                eq(confirmPlan.importId, importId),
                settledNeitherWay
              )
            )
        )
    })
    const listOld = yield* Drizzle.statement({
      Request: ConfirmPlanExpiryPage,
      Result: S.Array(ExpiringConfirmPlan),
      build: ({ request: { before, after, take }, db }) =>
        db
          .select({
            organizationId: confirmPlan.organizationId,
            commandId: confirmPlan.commandId,
            importId: confirmPlan.importId,
            stagedAt: confirmPlan.stagedAt,
            generation: confirmPlan.generation
          })
          .from(confirmPlan)
          .where(
            and(
              eq(confirmPlan.kept, 0),
              lt(confirmPlan.stagedAt, before),
              // After the last plan of the page before, in the page's order: a row value, which no builder writes.
              ...O.fromUndefinedOr(after).pipe(
                O.map(
                  ({ organizationId, stagedAt, commandId }) =>
                    sql`(${confirmPlan.organizationId}, ${confirmPlan.stagedAt}, ${confirmPlan.commandId}) > (${organizationId}, ${stagedAt}, ${commandId})`
                ),
                A.fromOption
              )
            )
          )
          .orderBy(asc(confirmPlan.organizationId), asc(confirmPlan.stagedAt), asc(confirmPlan.commandId))
          .limit(take)
    })
    // The one generation of a plan the sweep read, every column of it named.
    const isGeneration = ({ organizationId, commandId, importId, stagedAt, generation }: ExpiringConfirmPlan.Encoded) =>
      and(
        eq(confirmPlan.organizationId, organizationId),
        eq(confirmPlan.commandId, commandId),
        eq(confirmPlan.importId, importId),
        eq(confirmPlan.stagedAt, stagedAt),
        eq(confirmPlan.generation, generation)
      )
    const keepGeneration = yield* Drizzle.statement({
      Request: ExpiringConfirmPlan,
      Result: NoRows,
      build: ({ request, db }) => db.update(confirmPlan).set({ kept: 1 }).where(isGeneration(request))
    })
    const removeGeneration = yield* Drizzle.statement({
      Request: ExpiringConfirmPlan,
      Result: NoRows,
      build: ({ request, db }) => db.delete(confirmPlan).where(and(eq(confirmPlan.kept, 0), isGeneration(request)))
    })

    const get: ConfirmPlanStoreShape["get"] = Effect.fn("ConfirmPlanStore.get")(
      function* ({ organizationId, commandId }): Effect.fn.Return<O.Option<StagedConfirmPlan>, D1Error> {
        const key = PlanKey.make({ organizationId, commandId })
        const [headers, rows, replacements] = yield* batch([
          readHeader(key),
          rowPieces.read(key),
          replacementPieces.read(key)
        ])
        return O.map(A.head(headers), ({ importId, seen, shown, planAt, digest }) =>
          StagedConfirmPlan.make({
            commandId,
            seen,
            shown,
            planAt,
            digest,
            plan: ConfirmPlan.make({ draft: importId, rows: A.flatMap(rows, ({ payload }) => payload) }),
            replacements: A.flatMap(replacements, ({ payload }) => payload)
          })
        )
      },
      storageRefused({ step: "ConfirmPlanStore.get", during: "Read" })
    )

    const stage: ConfirmPlanStoreShape["stage"] = Effect.fn("ConfirmPlanStore.stage")(
      function* ({
        organizationId,
        plan: { commandId, seen, shown, planAt, digest, plan, replacements }
      }): Effect.fn.Return<StagedConfirmPlan, D1Error | S.SchemaError | StorageUnavailable> {
        const key = PlanKey.make({ organizationId, commandId })
        const rows = yield* rowPieces.cut(plan.rows)
        const compared = yield* replacementPieces.cut(replacements)
        const stagedAt = yield* DateTime.now
        yield* batch([
          ...rowPieces.write(key, rows),
          ...replacementPieces.write(key, compared),
          seal(Struct.assign(key, { importId: plan.draft, stagedAt, seen, shown, planAt, digest }))
        ])
        const saved = yield* get(key)
        return yield* O.match(saved, {
          onNone: () => Effect.die(Invariant.make({ message: "A staged confirm plan must have a header" })),
          onSome: Effect.succeed
        })
      },
      storageRefused({ step: "ConfirmPlanStore.stage", during: "Write" })
    )

    const unwritten: ConfirmPlanStoreShape["unwritten"] = Effect.fn("ConfirmPlanStore.unwritten")(
      function* ({ organizationId, except }): Effect.fn.Return<ReadonlyArray<ImportId>, D1Error | S.SchemaError> {
        const rows = yield* findUnwritten(UnwrittenAsked.make({ organizationId, except }))
        return A.map(rows, (row) => row.importId)
      },
      storageRefused({ step: "ConfirmPlanStore.unwritten", during: "Read" })
    )

    const waiting: ConfirmPlanStoreShape["waiting"] = Effect.fn("ConfirmPlanStore.waiting")(
      function* (asked): Effect.fn.Return<ReadonlyArray<ConfirmId>, D1Error | S.SchemaError> {
        const presses = yield* findWaiting(WaitingAsked.make(asked))
        return A.map(presses, (press) => press.confirm)
      },
      storageRefused({ step: "ConfirmPlanStore.waiting", during: "Read" })
    )

    const expired: ConfirmPlanStoreShape["expired"] = Effect.fn("ConfirmPlanStore.expired")(
      function* (page): Effect.fn.Return<ReadonlyArray<ExpiringConfirmPlan>, D1Error> {
        const [rows] = yield* batch([listOld(page)])
        return rows
      },
      storageRefused({ step: "ConfirmPlanStore.expired", during: "Read" })
    )
    const keepAccepted: ConfirmPlanStoreShape["keepAccepted"] = Effect.fn("ConfirmPlanStore.keepAccepted")(
      function* (candidate): Effect.fn.Return<void, D1Error> {
        yield* batch([keepGeneration(candidate)])
      },
      storageRefused({ step: "ConfirmPlanStore.keepAccepted", during: "Write" })
    )
    const removeExpired: ConfirmPlanStoreShape["removeExpired"] = Effect.fn("ConfirmPlanStore.removeExpired")(
      function* (candidate): Effect.fn.Return<void, D1Error> {
        yield* batch([removeGeneration(candidate)])
      },
      storageRefused({ step: "ConfirmPlanStore.removeExpired", during: "Write" })
    )
    return ConfirmPlanStore.of({ stage, get, unwritten, waiting, expired, keepAccepted, removeExpired })
  })
).pipe(Layer.provide(Drizzle.layer))
