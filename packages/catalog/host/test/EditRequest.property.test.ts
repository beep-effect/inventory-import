/**
 * The full SQL binding for editable item fields.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { active, discontinued, inactive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { EditRequest } from "@inventory/catalog-host/ItemStoreD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

const asserts = new TestSchema.Asserts(EditRequest)
const at = "2026-11-30T12:00:00.000Z"
const request = {
  org: OrganizationId.make("org_prairie"),
  actor: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  id: "item",
  activity: "edit",
  operator: null
}
const columns = {
  name: "Oak Shelf",
  description: "Fits wall brackets",
  category: "Components",
  uom: "EA",
  unitCost: "2",
  quantityOnHand: 12,
  reorderPoint: 5,
  firstReceivedOn: "2026-10-01",
  aisleLabel: "Aisle 4"
} as const

it("generates valid edit requests", () => {
  asserts.arbitrary().verifyGeneration()
})

it.effect("round-trips the editable columns", () => asserts.verifyRoundTripEffect())

it.effect.each([
  { stocking: active, lotTracked: false, activeBit: 1, lotBit: 0, date: null },
  { stocking: inactive, lotTracked: true, activeBit: 0, lotBit: 1, date: null },
  {
    stocking: discontinued(DateTime.makeUnsafe("2026-10-15")),
    lotTracked: false,
    activeBit: 0,
    lotBit: 0,
    date: "2026-10-15"
  }
] as const)(
  "binds a $stocking.kind item with all editable columns",
  ({ stocking, lotTracked, activeBit, lotBit, date }) =>
    asserts.encoding().succeedEffect(
      EditRequest.make({
        ...request,
        operator: O.none(),
        at: DateTime.makeUnsafe(at),
        edit: ItemEdit.make({
          ...columns,
          description: O.some(columns.description),
          unitCost: BigDecimal.fromStringUnsafe(columns.unitCost),
          reorderPoint: O.some(columns.reorderPoint),
          firstReceivedOn: O.some(DateTime.makeUnsafe(columns.firstReceivedOn)),
          aisleLabel: O.some(columns.aisleLabel),
          revision: 3,
          sku: "ABC-0001",
          stocking,
          lotTracked
        })
      }),
      {
        ...request,
        at,
        edit: {
          revision: 3,
          sku: "ABC-0001",
          columns: { ...columns, isActive: activeBit, lotTracked: lotBit, discontinuedOn: date }
        }
      }
    )
)
