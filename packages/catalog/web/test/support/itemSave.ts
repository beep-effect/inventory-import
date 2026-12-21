/** A versioned row and the command receipt used by the Items screen tests. */
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ItemSave } from "@inventory/catalog-web/Items/values/ItemSave.value"
import { OrganizationId, RequestId } from "@inventory/kernel/Ids"

import { itemEditForm } from "../../src/Items/ItemEdit.form.ts"

const item = ItemPageRow.make({
  version: "initial",
  id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
  sku: "HXB-0616",
  name: "Hex bolt M6",
  description: O.none(),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.make(19n, 2),
  quantityOnHand: 500,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: [],
  createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  createdBy: "Dana Whitfield",
  revision: 3
})
const typed = itemEditForm.blank({
  name: "Hex bolt M6 × 16",
  unitCost: "0.21",
  category: item.category,
  uom: item.uom,
  quantityOnHand: `${item.quantityOnHand}`,
  isActive: true,
  lotTracked: item.lotTracked,
  description: "",
  reorderPoint: "",
  firstReceivedOn: "",
  discontinuedOn: ""
})
const edit = ItemEdit.make(Struct.assign(item, { name: typed.name, unitCost: BigDecimal.make(21n, 2) }))
const opened = { ...typed, name: item.name, unitCost: "0.19" }
const organizationId = OrganizationId.make("org_prairie")
const commandId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
export const save = ItemSave.make({ base: item, commandId, organizationId, expect: item.version, edit, opened, typed })
const commit = { stream: "Item/bolt", version: 4 }
export const receipt = { ...commit, commits: [commit], reply: { version: "edit/saved", wrote: true } }
