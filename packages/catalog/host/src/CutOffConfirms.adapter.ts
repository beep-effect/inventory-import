/**
 * `CutOffConfirms` on D1: the plans staged for an import (`confirmPlan`), without those whose confirm was taken back
 * (`importBatchRow`) and those whose failure the trail tells, all three under the press's id. The one thing not to
 * break: a press whose failure line is in the trail was told to the person as failed with nothing written, so it is
 * never among them.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CutOffConfirmsShape } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { OrganizationId } from "@inventory/kernel/Ids"

import { confirmPlan } from "./ConfirmPlan.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

class CutOffAsked extends S.Opaque<CutOffAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: ImportId }).pipe(
    $I.annotate("CutOffAsked", { description: "One organization's import whose presses are looked for" })
  )
) {}

class PressWaiting extends S.Opaque<PressWaiting, { readonly brand: unique symbol }>()(
  S.Struct({ confirm: ConfirmId }).pipe(
    $I.annotate("PressWaiting", { description: "One press staged for the model and settled neither way" })
  )
) {}

const taken = alias(importBatchRow, "taken")

// True until the press ended: its confirm was taken back, or a line says it failed. A stored confirm does not end it,
// since the draft may not show the press yet.
const settledNeitherWay: SQL = sql`NOT EXISTS (SELECT 1 FROM ${importBatchRow} AS ${taken}
  WHERE ${taken.organizationId} = ${confirmPlan.organizationId} AND ${taken.id} = ${confirmPlan.commandId}
    AND ${taken.takeBackId} IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM ${activity}
  WHERE ${activity.organizationId} = ${confirmPlan.organizationId} AND ${activity.id} = ${confirmPlan.commandId})`

/**
 * `CutOffConfirms` on D1.
 *
 * @category layers
 */
export const CutOffConfirmsD1: Layer.Layer<CutOffConfirms, never, D1Client.D1Client | D1> = Layer.effect(
  CutOffConfirms,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findWaiting = SqlSchema.findAll({
      Request: CutOffAsked,
      Result: PressWaiting,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({ confirm: confirmPlan.commandId })
            .from(confirmPlan)
            .where(
              and(
                eq(confirmPlan.organizationId, organizationId),
                // Written as the partial index states it, so the index is used.
                sql`${confirmPlan.kept} = 0`,
                eq(confirmPlan.importId, importId),
                settledNeitherWay
              )
            )
        )
    })

    const waiting: CutOffConfirmsShape["waiting"] = Effect.fn("CutOffConfirms.waiting")(
      function* (asked): Effect.fn.Return<ReadonlyArray<ConfirmId>, S.SchemaError | D1Error> {
        const presses = yield* findWaiting(CutOffAsked.make(asked))
        return A.map(presses, (press) => press.confirm)
      },
      storageRefused({ step: "CutOffConfirms.waiting", during: "Read" })
    )

    return CutOffConfirms.of({ waiting })
  })
).pipe(Layer.provide(Drizzle.layer))
