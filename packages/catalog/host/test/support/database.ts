import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { importedEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemPagesD1 } from "@inventory/catalog-host/ItemPagesD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { UploadAttemptsD1 } from "@inventory/catalog-host/UploadAttemptsD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

/** The production migrations and the same seed as the app's D1 tests. */
const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [new URL("../../../../../apps/inventory/seeds/organizations.sql", import.meta.url)]
  })
)

/** D1 and its UUID source for the host adapters. */
export const databaseServices = Layer.merge(database, SecureRandom.layerWebCrypto)

/** Host adapters served by one fresh D1 database. */
export const stores = Layer.mergeAll(
  ImportListStoreD1,
  ImportStoreD1,
  HeldItemsD1,
  ItemPagesD1,
  ItemRowStoreD1,
  UploadAttemptsD1
).pipe(Layer.provideMerge(databaseServices))

/** The seeded editor who owns the catalog fixtures. */
export const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** `items` as the editor's import `importId` made them, one to a row of its file from row 2. */
export const importedItems = Effect.fnUntraced(function* (input: {
  readonly importId: ImportId
  readonly items: ReadonlyArray<ItemFields>
}): Effect.fn.Return<Parameters<typeof importedEdits>[0]["imported"], never, SecureRandom.SecureRandom> {
  const { importId, items } = input
  const random = yield* SecureRandom.SecureRandom
  const createdAt = yield* DateTime.now
  const confirm = yield* random.uuidV4()
  return yield* Effect.forEach(
    items,
    Effect.fnUntraced(function* (fields, index): Effect.fn.Return<
      Parameters<typeof importedEdits>[0]["imported"][number]
    > {
      const id = yield* random.uuidV4()
      const item = StoredItem.make(
        Struct.assign(fields, { id: ItemId.make(id), createdAt, createdBy: editor.name, revision: 1 })
      )
      return {
        item,
        organizationId: editor.organizationId,
        importId,
        confirm,
        row: index + 2,
        part: 0,
        createdById: editor.id
      }
    }),
    { concurrency: 1 }
  )
})

const session = Layer.succeedContext(
  Context.make(Session, (effect) =>
    Effect.provideService(
      effect,
      CurrentActor,
      Actor.make({
        memberId: editor.id,
        organizationId: editor.organizationId,
        name: editor.name,
        role: editor.role,
        agent: O.none()
      })
    )
  )
)

const lookup = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(({ id, organizationId }) =>
    Effect.succeed(id === editor.id && organizationId === editor.organizationId ? O.some(editor) : O.none())
  )
  return SessionLookup.of({ verdictOf, operatorOf, memberNow })
})

/**
 * Marcus editing `imported` through the model and its D1 projections, which hold those items when this is built. A test
 * that imports an item later hands it to `create`, as the import's confirm would.
 */
export const editsOf = (imported: Parameters<typeof importedEdits>[0]["imported"]) =>
  importedEdits({ organizationId: editor.organizationId, session, lookup, imported }).pipe(Effect.orDie)
