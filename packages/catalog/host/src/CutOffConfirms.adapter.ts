/**
 * `CutOffConfirms` on D1. The model's own record of a confirm (`importBatchRow`) and its staged plan (`confirmPlan`) are
 * compared with the record today's confirm writes (`importBatch`), all three under the press's id. The one thing not to
 * break: a press whose failure line is in the trail, whose id is the press's, was told to the person as failed with
 * nothing written, so it is never read here as one to finish.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, desc, eq, isNull, lte, sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CutOffConfirmsShape } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirm } from "@inventory/catalog-domain/Confirm/values/CutOffConfirm.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { confirmPlan } from "./ConfirmPlan.table.ts"
import { importBatch } from "./ImportBatch.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importDraft } from "./ImportDraft.table.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

class CutOffAsked extends S.Opaque<CutOffAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: ImportId }).pipe(
    $I.annotate("CutOffAsked", { description: "One organization's import whose confirm is looked for" })
  )
) {}

class PressWaiting extends S.Opaque<PressWaiting, { readonly brand: unique symbol }>()(
  S.Struct({ confirm: ConfirmId }).pipe(
    $I.annotate("PressWaiting", { description: "One press staged for the model and settled neither way" })
  )
) {}

/** The most cut-off confirms one run of the schedule is given: the next run is given the rest. */
const mostFound = 100

// True while today's tables hold neither the press's confirm nor the line saying it failed.
const settledNeitherWay = (press: {
  readonly organizationId: typeof importBatchRow.organizationId | typeof confirmPlan.organizationId
  readonly id: typeof importBatchRow.id | typeof confirmPlan.commandId
}): SQL => sql`NOT EXISTS (SELECT 1 FROM ${importBatch}
  WHERE ${importBatch.organizationId} = ${press.organizationId} AND ${importBatch.id} = ${press.id})
  AND NOT EXISTS (SELECT 1 FROM ${activity}
  WHERE ${activity.organizationId} = ${press.organizationId} AND ${activity.id} = ${press.id})`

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
                settledNeitherWay({ organizationId: confirmPlan.organizationId, id: confirmPlan.commandId })
              )
            )
        )
    })

    // The cut-off confirms among the ones `asked` narrows to, newest first: the model holds the import imported by this
    // confirm and not taken back, and today's draft is still open.
    const cutOffAmong = (asked: SQL | undefined) =>
      query((db) =>
        db
          .select({
            organizationId: importBatchRow.organizationId,
            importId: importBatchRow.importId,
            confirm: importBatchRow.id,
            confirmedById: importBatchRow.confirmedById,
            confirmedByName: importBatchRow.confirmedByName,
            confirmedOperator: importBatchRow.confirmedOperator,
            confirmedAt: importBatchRow.confirmedAt,
            fileName: importDraft.fileName,
            revision: importDraft.revision
          })
          .from(importDraft)
          .innerJoin(
            importBatchRow,
            and(
              eq(importBatchRow.organizationId, importDraft.organizationId),
              eq(importBatchRow.importId, importDraft.id)
            )
          )
          .where(
            and(
              asked,
              eq(importDraft.status, "Open"),
              eq(importDraft.draftStanding, "Imported"),
              isNull(importBatchRow.takeBackId),
              settledNeitherWay({ organizationId: importBatchRow.organizationId, id: importBatchRow.id })
            )
          )
          .orderBy(desc(importBatchRow.confirmedAt), importBatchRow.id)
          .limit(mostFound)
      )

    const findOfImport = SqlSchema.findOneOption({
      Request: CutOffAsked,
      Result: CutOffConfirm,
      execute: ({ organizationId, importId }) =>
        cutOffAmong(and(eq(importDraft.organizationId, organizationId), eq(importDraft.id, importId)))
    })

    const findBefore = SqlSchema.findAll({
      Request: CutOffConfirm.fields.confirmedAt,
      Result: CutOffConfirm,
      execute: (at) => cutOffAmong(lte(importBatchRow.confirmedAt, at))
    })

    const waiting: CutOffConfirmsShape["waiting"] = Effect.fn("CutOffConfirms.waiting")(
      function* (asked): Effect.fn.Return<ReadonlyArray<ConfirmId>, S.SchemaError | D1Error> {
        const presses = yield* findWaiting(CutOffAsked.make(asked))
        return A.map(presses, (press) => press.confirm)
      },
      storageRefused({ step: "CutOffConfirms.waiting", during: "Read" })
    )

    const ofImport: CutOffConfirmsShape["ofImport"] = Effect.fn("CutOffConfirms.ofImport")(
      function* (asked): Effect.fn.Return<O.Option<CutOffConfirm>, S.SchemaError | D1Error> {
        return yield* findOfImport(CutOffAsked.make(asked))
      },
      storageRefused({ step: "CutOffConfirms.ofImport", during: "Read" })
    )

    const before: CutOffConfirmsShape["before"] = Effect.fn("CutOffConfirms.before")(
      function* (at: DateTime.Utc): Effect.fn.Return<ReadonlyArray<CutOffConfirm>, S.SchemaError | D1Error> {
        return yield* findBefore(at)
      },
      storageRefused({ step: "CutOffConfirms.before", during: "Read" })
    )

    return CutOffConfirms.of({ waiting, ofImport, before })
  })
).pipe(Layer.provide(Drizzle.layer))
