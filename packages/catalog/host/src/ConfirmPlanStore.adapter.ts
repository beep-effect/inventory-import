/**
 * Confirm plans on D1. The first batch for an organization and command id writes the ordered pieces, then seals
 * them with the header. D1 commits the batch atomically. A retry sees the seal, writes nothing and reads the winner.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"

import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ConfirmPlanStoreShape } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import {
  ConfirmPlanExpiryPage,
  ExpiringConfirmPlan
} from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { jsonPieces, piece } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

const PieceKind = LiteralKit(["rows", "replacements"])
type PieceKind = typeof PieceKind.Type

// The plan pieces store each row's optional author in its JSON representation.
const changes = S.Array(S.Struct({ ...PlannedChange.fields, change: StoredJsonChange }))
const rowCodec = S.Union([
  S.Struct({ ...PlannedRow.cases.ready.fields, changes }),
  S.Struct({ ...PlannedRow.cases.update.fields, changes }),
  PlannedRow.cases.already,
  PlannedRow.cases.notImported
]).pipe(S.toTaggedUnion("status"), S.decodeTo(S.toType(PlannedRow)), S.toCodecJson)
const replacementCodec = S.revealCodec(StagedReplacement)
type PieceSchemas = {
  readonly [PieceKind.Enum.rows]: typeof rowCodec
  readonly [PieceKind.Enum.replacements]: typeof replacementCodec
}
const pieceSchemas: {
  readonly [K in PieceKind]: S.Codec<PieceSchemas[K]["Type"], PieceSchemas[K]["Encoded"]>
} = {
  [PieceKind.Enum.rows]: rowCodec,
  [PieceKind.Enum.replacements]: replacementCodec
}

class PlanKey extends S.Opaque<PlanKey, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.annotateKey({ description: "Organization that owns the plan" }),
    commandId: ConfirmId
  }).annotate({ description: "A confirm plan's tenant and command id" })
) {}

class PlanHeader extends S.Opaque<PlanHeader, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PlanKey.fields,
    importId: ImportId,
    seen: StagedConfirmPlan.fields.seen,
    shown: StagedConfirmPlan.fields.shown,
    planAt: StagedConfirmPlan.fields.planAt,
    digest: StagedConfirmPlan.fields.digest
  }).annotate({ description: "A staged confirm plan without its ordered row and replacement pieces" })
) {}

/** First-write-wins confirm plans over the D1 binding. */
export const ConfirmPlanStoreD1: Layer.Layer<ConfirmPlanStore, never, D1 | SqlClient.SqlClient> = Layer.effect(
  ConfirmPlanStore,
  Effect.gen(function* () {
    const { batch } = yield* D1
    const sql = yield* SqlClient.SqlClient

    const readHeader = D1.statement({
      Request: PlanKey,
      Result: S.Array(PlanHeader),
      execute: ({ organizationId, commandId }) => sql`
        SELECT organizationId, commandId, importId, seen, shown, planAt, digest
        FROM confirmPlan WHERE organizationId = ${organizationId} AND commandId = ${commandId}`
    })
    const piecesFor = <K extends PieceKind>(kind: K) => {
      const of = pieceSchemas[kind]
      const payload = piece(of)
      const read = D1.statement({
        Request: PlanKey,
        Result: S.Array(S.Struct({ payload })),
        execute: ({ organizationId, commandId }) => sql`
          SELECT payload FROM confirmPlanPiece
          WHERE organizationId = ${organizationId} AND commandId = ${commandId} AND kind = ${kind}
          ORDER BY position`
      })
      type Values = ReadonlyArray<A.NonEmptyReadonlyArray<PieceSchemas[K]["Type"]>>
      const write: {
        (values: Values): (key: PlanKey) => ReadonlyArray<Pending<NoRows>>
        (key: PlanKey, values: Values): ReadonlyArray<Pending<NoRows>>
      } = dual(2, (key: PlanKey, values: Values): ReadonlyArray<Pending<NoRows>> =>
        A.map(values, (value, position) =>
          D1.statement({
            Request: payload,
            Result: NoRows,
            execute: (text) => sql`
              INSERT INTO confirmPlanPiece (organizationId, commandId, kind, position, payload)
              SELECT ${key.organizationId}, ${key.commandId}, ${kind}, ${position}, ${text}
              WHERE NOT EXISTS (SELECT 1 FROM confirmPlan WHERE organizationId = ${key.organizationId}
                AND commandId = ${key.commandId})`
          })(value)
        )
      )
      return { read, cut: jsonPieces({ of, most: 500 }), write }
    }
    const rowPieces = piecesFor(PieceKind.Enum.rows)
    const replacementPieces = piecesFor(PieceKind.Enum.replacements)

    const seal = D1.statement({
      Request: S.Struct({
        ...PlanHeader.fields,
        stagedAt: S.Natural.pipe(
          S.decodeTo(S.DateTimeUtcFromMillis),
          S.annotateKey({ description: "Unix milliseconds when the first plan was staged" })
        )
      }),
      Result: NoRows,
      execute: (header) => sql`
        INSERT INTO confirmPlan (organizationId, commandId, importId, stagedAt, seen, shown, planAt, digest)
        VALUES (${header.organizationId}, ${header.commandId}, ${header.importId}, ${header.stagedAt},
          ${header.seen}, ${header.shown}, ${header.planAt}, ${header.digest})
        ON CONFLICT (organizationId, commandId) DO NOTHING`
    })

    const listOld = D1.statement({
      Request: ConfirmPlanExpiryPage,
      Result: S.Array(ExpiringConfirmPlan),
      execute: ({ before, after, take }) => {
        const cursor = O.match(O.fromUndefinedOr(after), {
          onNone: () => sql``,
          onSome: ({ organizationId, stagedAt, commandId }) =>
            sql`AND (organizationId, stagedAt, commandId) > (${organizationId}, ${stagedAt}, ${commandId})`
        })
        return sql`SELECT organizationId, commandId, importId, stagedAt, generation
          FROM confirmPlan WHERE kept = 0 AND stagedAt < ${before} ${cursor}
          ORDER BY organizationId, stagedAt, commandId LIMIT ${take}`
      }
    })
    const keepGeneration = D1.statement({
      Request: ExpiringConfirmPlan,
      Result: NoRows,
      execute: ({ organizationId, commandId, importId, stagedAt, generation }) => sql`
        UPDATE confirmPlan SET kept = 1 WHERE organizationId = ${organizationId} AND commandId = ${commandId}
          AND importId = ${importId} AND stagedAt = ${stagedAt} AND generation = ${generation}`
    })
    const removeGeneration = D1.statement({
      Request: ExpiringConfirmPlan,
      Result: NoRows,
      execute: ({ organizationId, commandId, importId, stagedAt, generation }) => sql`
        DELETE FROM confirmPlan WHERE kept = 0 AND organizationId = ${organizationId} AND commandId = ${commandId}
          AND importId = ${importId} AND stagedAt = ${stagedAt} AND generation = ${generation}`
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
      storageRefused({ step: "ConfirmPlanStore.get", during: "read" })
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
          seal({ ...key, importId: plan.draft, stagedAt, seen, shown, planAt, digest })
        ])
        const saved = yield* get(key)
        return yield* O.match(saved, {
          onNone: () => Effect.die(Invariant.make({ message: "A staged confirm plan must have a header" })),
          onSome: Effect.succeed
        })
      },
      storageRefused({ step: "ConfirmPlanStore.stage", during: "write" })
    )

    const expired: ConfirmPlanStoreShape["expired"] = Effect.fn("ConfirmPlanStore.expired")(
      function* (page): Effect.fn.Return<ReadonlyArray<ExpiringConfirmPlan>, D1Error> {
        const [rows] = yield* batch([listOld(page)])
        return rows
      },
      storageRefused({ step: "ConfirmPlanStore.expired", during: "read" })
    )
    const keepAccepted: ConfirmPlanStoreShape["keepAccepted"] = Effect.fn("ConfirmPlanStore.keepAccepted")(
      function* (candidate): Effect.fn.Return<void, D1Error> {
        yield* batch([keepGeneration(candidate)])
      },
      storageRefused({ step: "ConfirmPlanStore.keepAccepted", during: "write" })
    )
    const removeExpired: ConfirmPlanStoreShape["removeExpired"] = Effect.fn("ConfirmPlanStore.removeExpired")(
      function* (candidate): Effect.fn.Return<void, D1Error> {
        yield* batch([removeGeneration(candidate)])
      },
      storageRefused({ step: "ConfirmPlanStore.removeExpired", during: "write" })
    )
    return ConfirmPlanStore.of({ stage, get, expired, keepAccepted, removeExpired })
  })
)
