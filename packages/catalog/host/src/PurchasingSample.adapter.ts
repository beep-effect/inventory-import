/**
 * Opens the food supplier exercise from a single, completed confirmation.
 * The read names the signed-in member's organization. No person, uploaded text or other inventory leaves this host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, isNull } from "drizzle-orm"

import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importFileRow } from "./ImportFileRow.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import type { StorageFailure } from "./internal/storage.ts"
import { storageRefused } from "./internal/storage.ts"

class SampleAsked extends S.Opaque<SampleAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    batchId: ConfirmId
  }).pipe(
    $I.annotate("SampleAsked", { description: "The member's organization and the exact import and confirmation" })
  )
) {}

class SampleRow extends S.Opaque<SampleRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance,
    fields: ItemFields.FromJson,
    revision: S.Int,
    at: D1Instant
  }).pipe($I.annotate("SampleRow", { description: "A saved item as the confirmed file created it" }))
) {}

const exercise = [
  {
    sku: "ALM-0114",
    name: "Blanched almond flour",
    offers: [
      { sku: "FR-114", name: "Flint Ridge Mills" },
      { sku: "PM-114", name: "Prairie Mill Co." }
    ]
  },
  { sku: "SUG-0223", name: "Cane sugar", offers: [{ sku: "FR-223", name: "Flint Ridge Mills" }] },
  { sku: "HAZ-0116", name: "Hazelnut meal", offers: [{ sku: "AV-116", name: "Aspen Valley Foods" }] }
]

// A file name alone never authorizes a handoff. Keep the real confirmed prices, terms and identifiers.
// Reject substitutes and extra vendors before making the projection available to another service.
const isSample = (rows: ReadonlyArray<SampleRow>) =>
  rows.length === exercise.length &&
  A.every(exercise, (expected) =>
    A.some(
      rows,
      ({ fields }) =>
        fields.sku === expected.sku &&
        fields.name === expected.name &&
        Uom.is.KG(fields.uom) &&
        Stocking.guards.Active(fields.stocking) &&
        fields.vendors.length === expected.offers.length &&
        A.every(expected.offers, (offer) =>
          A.some(
            fields.vendors,
            (vendor) => O.contains(vendor.vendorSku, offer.sku) && vendor.vendorName === offer.name
          )
        )
    )
  )

type SavedItem = Pick<ItemFields.Encoded, "sku" | "name" | "uom" | "unitCost" | "stocking" | "vendors"> & {
  readonly id: string
  readonly revision: number
}

type ConfirmedSample = S.Struct.Type<typeof SampleAsked.fields> & {
  readonly at: string
  readonly items: ReadonlyArray<SavedItem>
}

const projectItem = Effect.fnUntraced(function* (row: SampleRow): Effect.fn.Return<SavedItem, S.SchemaError> {
  const { sku, name, uom, unitCost, stocking, vendors } = yield* ItemFields.encodeEffect(row.fields)
  return { id: itemIdOf(row.item), sku, name, uom, unitCost, stocking, vendors, revision: row.revision }
})

/**
 * A single D1 snapshot of the three saved items and four mapped offers. A missing, pending, changed or
 * taken-back batch yields no sample. A subsequent confirmation has its own key.
 *
 * @category constructors
 */
const sampleQuery = Effect.gen(function* () {
  const query = yield* drizzleReads
  return SqlSchema.findAll({
    Request: SampleAsked,
    Result: SampleRow,
    execute: ({ organizationId, importId, batchId }) =>
      query((db) =>
        db
          .select({
            item: itemRow.item,
            fields: itemRow.fields,
            revision: itemRow.revision,
            at: importBatchRow.confirmedAt
          })
          .from(importBatchRow)
          .innerJoin(
            importFileRow,
            and(
              eq(importFileRow.organizationId, importBatchRow.organizationId),
              eq(importFileRow.importId, importBatchRow.importId)
            )
          )
          .innerJoin(
            itemRow,
            and(
              eq(itemRow.organizationId, importBatchRow.organizationId),
              eq(itemRow.importId, importBatchRow.importId),
              eq(itemRow.confirm, importBatchRow.id)
            )
          )
          .where(
            and(
              eq(importBatchRow.organizationId, organizationId),
              eq(importBatchRow.importId, importId),
              eq(importBatchRow.id, batchId),
              eq(importFileRow.fileName, "food_suppliers.csv"),
              eq(importBatchRow.created, 3),
              eq(importBatchRow.updated, 0),
              eq(importBatchRow.already, 0),
              eq(importBatchRow.notImported, 0),
              isNull(importBatchRow.takeBackId),
              eq(itemRow.revision, 1)
            )
          )
          .orderBy(itemRow.item)
          .limit(4)
      )
  })
})

/**
 * A read scoped to the signed-in organization and the exact import confirmation.
 *
 * @category services
 */
export interface PurchasingSampleShape {
  /** Returns no sample if the stored items have changed or the batch was taken back. */
  readonly read: (
    asked: S.Struct.Type<typeof SampleAsked.fields>
  ) => Effect.Effect<O.Option<ConfirmedSample>, StorageUnavailable>
}

/**
 * The read-only projection of a saved food supplier sample for the purchasing handoff.
 *
 * @category services
 */
export class PurchasingSample extends Context.Service<PurchasingSample, PurchasingSampleShape>()(
  $I.id("PurchasingSample")
) {
  /** Read the saved offers in the same D1 database as the confirmed items. */
  static readonly layer = Layer.effect(
    PurchasingSample,
    Effect.gen(function* () {
      const find = yield* sampleQuery
      const read: PurchasingSampleShape["read"] = Effect.fn("PurchasingSample.read")(
        function* (
          asked: S.Struct.Type<typeof SampleAsked.fields>
        ): Effect.fn.Return<O.Option<ConfirmedSample>, StorageFailure> {
          const rows = yield* find(SampleAsked.make(asked))
          if (!A.isReadonlyArrayNonEmpty(rows) || !isSample(rows)) return O.none()
          const items = yield* Effect.forEach(rows, projectItem, { concurrency: 1 })
          return O.some({ ...asked, at: DateTime.formatIso(A.headNonEmpty(rows).at), items })
        },
        storageRefused({ step: "PurchasingSample.read", during: "Read" })
      )
      return PurchasingSample.of({ read })
    })
  ).pipe(Layer.provide(Drizzle.layer))
}
