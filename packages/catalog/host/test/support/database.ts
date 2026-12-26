import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { importedEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemPagesD1 } from "@inventory/catalog-host/ItemPagesD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

import { StoredItemFromRow } from "../../src/internal/itemRow.ts"
import { itemSelection } from "../../src/internal/itemSelection.ts"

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
export const stores = Layer.mergeAll(ImportListStoreD1, ImportStoreD1, HeldItemsD1, ItemPagesD1, ItemRowStoreD1).pipe(
  Layer.provideMerge(databaseServices)
)

/** The seeded editor who owns the catalog fixtures. */
export const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** What the former `item` table holds of the editor's organization, which only the former confirm and take-back write. */
export const formerItems = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const find = SqlSchema.findAll({
    Request: OrganizationId,
    Result: StoredItemFromRow,
    execute: (id) =>
      sql`SELECT ${sql.literal(A.join(R.keys(itemSelection), ", "))} FROM item WHERE organizationId = ${id} ORDER BY sku`
  })
  return yield* find(editor.organizationId)
}).pipe(Effect.orDie)

/** The items D1 stores that the model holds no row of, each with the confirm that stored it. */
const importedAlone = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const { organizationId } = editor
  const find = SqlSchema.findAll({
    Request: OrganizationId,
    Result: S.Struct({
      id: ItemId,
      importId: ImportId,
      confirm: S.String,
      row: S.Int,
      part: S.Int,
      createdById: MemberId
    }),
    execute: (id) => sql`SELECT id, importId, batchId AS confirm, sourceRow AS row, sourcePart AS part, createdById
      FROM item WHERE organizationId = ${id} AND NOT EXISTS (SELECT 1 FROM itemRow
        WHERE itemRow.organizationId = item.organizationId AND itemRow.item = item.organizationId || '/' || item.skuKey)
      ORDER BY skuKey`
  })
  const confirmed = yield* find(organizationId)
  const stored = yield* formerItems
  return A.flatMap(confirmed, ({ id, ...source }) =>
    A.map(
      A.filter(stored, (item) => item.id === id),
      (item) => ({ ...source, item, organizationId })
    )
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
 * Marcus editing the imported fixtures through the model and its D1 projections. The model holds what D1 stores when
 * this is built. A test that stores an item later calls `follow`, as the import's confirm would create it there.
 */
export const edits = Effect.gen(function* () {
  const imported = yield* importedAlone
  const held = yield* importedEdits({ organizationId: editor.organizationId, session, lookup, imported })
  const follow = importedAlone.pipe(Effect.flatMap(held.create), Effect.orDie)
  return { ...held, follow }
}).pipe(Effect.orDie)
