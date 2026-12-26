/**
 * The writes one stored item's events make, for the tests that hand them to `ItemRowStore` on D1 and to its twin.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { WritePlace } from "@inventory/kernel/EventPlace"

/**
 * The import that creates an item, where a test names no other.
 *
 * @category constants
 */
export const firstImport = ImportId.make("00000000-0000-4000-8000-000000000001")

/**
 * The import that replaces an item the first one created.
 *
 * @category constants
 */
export const secondImport = ImportId.make("00000000-0000-4000-8000-000000000002")

/**
 * The record an item is created with.
 *
 * @category constants
 */
export const asFirst = '{"sku":"BLT-0042","name":"Steel Bolt","unitCost":"3"}'

/**
 * The record a replace gives an item.
 *
 * @category constants
 */
export const asSecond = '{"sku":"BLT-0042","name":"Steel Bolt M8","unitCost":"3.25"}'

/** The row a create stores: the first record, on version `v1`. */
const firstRow = (of: Pick<ItemRow, "item" | "organizationId" | "importId" | "row">) =>
  ItemRow.make({ ...of, createdBy: "mem_dana", confirm: "confirm-1", part: 0, fields: asFirst, version: "v1" })

/**
 * One item of one organization, and the writes its events make. A test gives a SKU no other case uses.
 *
 * @category constructors
 */
export const itemOf = (of: { readonly organizationId: string; readonly sku: string }) => {
  const item = `${of.organizationId}/${of.sku}`
  const at = (seq: number) => WritePlace.make({ stream: `Item/${item}`, seq })
  const createdFrom = (c: { readonly seq: number; readonly importId: ImportId; readonly row: number }) =>
    ItemRowWrite.cases.Created.make({
      place: at(c.seq),
      at: DateTime.makeUnsafe("2026-12-15T00:00:00Z"),
      row: firstRow({ item, organizationId: of.organizationId, importId: c.importId, row: c.row })
    })
  const created = (seq: number) => createdFrom({ seq, importId: firstImport, row: 2 })
  const replaced = (r: {
    readonly seq: number
    readonly importId: ImportId
    readonly was: string
    readonly wasVersion: string
    readonly fields: string
    readonly version: string
  }) =>
    ItemRowWrite.cases.Replaced.make({
      place: at(r.seq),
      at: DateTime.makeUnsafe("2026-12-18T09:00:00Z"),
      fields: r.fields,
      version: r.version,
      copy: ReplacedCopy.make({
        item,
        importId: r.importId,
        confirm: `confirm-of-${r.importId}`,
        by: "mem_marcus",
        fields: r.was,
        version: r.wasVersion,
        replacedBy: r.version,
        restored: false
      })
    })
  const restored = (r: {
    readonly seq: number
    readonly importId: ImportId
    readonly fields: string
    readonly version: string
  }) => ItemRowWrite.cases.Restored.make({ ...r, place: at(r.seq), item })
  const removed = (seq: number) => ItemRowWrite.cases.Removed.make({ place: at(seq), item })
  const edited = (e: {
    readonly seq: number
    readonly fields: string
    readonly aisle: string
    readonly version: string
  }) =>
    ItemRowWrite.cases.Edited.make({
      ...e,
      place: at(e.seq),
      item,
      by: "mem_dana",
      at: DateTime.makeUnsafe("2026-12-19T13:00:00Z"),
      audit: O.some(EditAudit.make({ operator: "Casey" }))
    })
  const secondOverFirst = { importId: secondImport, was: asFirst, wasVersion: "v1", fields: asSecond, version: "v2" }
  return { item, created, createdFrom, replaced, restored, removed, edited, secondOverFirst }
}
