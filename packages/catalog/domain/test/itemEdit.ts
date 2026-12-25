/**
 * Member saves against the same projection the Items page reads. A captured version lets a test hold an
 * open tab across a competing edit or removal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import type { memberEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import { seededEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { LegacyMemory } from "@inventory/catalog-domain/Item/LegacyMemory.port"
import { ItemBeforeTheModel } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { EveryoneStillIn, sessionAs } from "./session.ts"

/**
 * Give the seed the fixture's imported records and mirror each projected edit into the same import twin. A test of what
 * one organization may read names a second organization's items in `beside`.
 */
export const editsOverTwin = Effect.fn("test.editsOverTwin")(function* (input: {
  readonly who: Member
  readonly stored: ReadonlyArray<StoredItem>
  readonly beside?: { readonly organizationId: OrganizationId; readonly stored: ReadonlyArray<StoredItem> }
}): Effect.fn.Return<
  ReturnType<typeof memberEdits> & { readonly rows: ItemRowsMemory["Service"]; readonly pages: ItemPagesShape },
  never,
  LegacyMemory | Scope.Scope
> {
  const legacy = yield* Effect.context<LegacyMemory>()
  const rows = yield* HeldItemsMemory.pipe(
    Layer.provideMerge(itemRowsMemory),
    Layer.provide(Layer.succeedContext(legacy)),
    Layer.build
  )
  const held = [
    { organizationId: input.who.organizationId, stored: input.stored },
    ...A.fromOption(O.fromUndefinedOr(input.beside))
  ]
  const storedIn = (organizationId: string) =>
    A.flatMap(held, (one) => (one.organizationId === organizationId ? one.stored : []))
  const source = ItemsBeforeTheModel.of({
    organizations: Effect.succeed(A.map(held, (one) => one.organizationId)),
    ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")((organizationId) =>
      Effect.succeed(
        A.map(storedIn(organizationId), (item, index) =>
          ItemBeforeTheModel.make({
            item,
            importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
            confirm: "fixture",
            row: index + 2,
            part: 0,
            createdById: input.who.id
          })
        )
      )
    ),
    seededGone: Effect.succeed([])
  })
  const edits = yield* seededEdits({
    organizationId: input.who.organizationId,
    lookup: EveryoneStillIn,
    session: sessionAs(
      Actor.make({
        memberId: input.who.id,
        organizationId: input.who.organizationId,
        name: input.who.name,
        role: input.who.role,
        agent: O.none()
      })
    )
  }).pipe(Effect.provideContext(Context.add(rows, ItemsBeforeTheModel, source)), Effect.orDie)
  return { ...edits, rows: Context.get(rows, ItemRowsMemory), pages: Context.get(rows, ItemPages) }
})
