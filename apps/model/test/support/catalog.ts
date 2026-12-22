/** The memory model and a stored item for catalog tests.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemBeforeTheModel } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins, PeopleStillIn } from "./binding.ts"

export const hostedOn = (platform: typeof Domain.InMemory) =>
  modelsOn({
    platform,
    sessions: PeopleStillIn,
    catalogStores: CatalogTwins,
    accessStores: AccessModelStoresMemory,
    knowledgeStores: KnowledgeModelStoresMemory,
    receipts: processReceiptKey
  })

export const Hosted = hostedOn(Domain.InMemory)

// A bolt as the Items page stored it before the model held items, with the confirm that stored it.
export const bolt = Effect.gen(function* () {
  const item = yield* S.decodeEffect(StoredItem)({
    id: "00000000-0000-4000-8000-000000000001",
    sku: "BLT-0001",
    name: "Steel bolt",
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "3.25",
    quantityOnHand: 12,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: [],
    aisleLabel: null,
    createdAt: "2026-01-05T09:00:00.000Z",
    createdBy: "Dana Whitfield",
    revision: 1
  })
  return yield* S.decodeEffect(ItemBeforeTheModel)({
    item: yield* StoredItem.encodeEffect(item),
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
    confirm: "batch-1",
    row: 2,
    part: 0,
    createdById: "mem_dana"
  })
}).pipe(Effect.orDie)
