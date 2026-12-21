/**
 * Items read as a member through the catalog model, or directly from the import store when the test checks
 * the old table or its memory twin. The two stores give an item different ids. Only the model's id names it
 * on the Items page.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { memberEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Models } from "../../../src/server/Models.service.ts"
import { as } from "./app.ts"

/**
 * All of the member's items in SKU order. The client's entries stream follows the cursor until the last page.
 * Wait for the import's write or take-back before asking when the test needs its result.
 *
 * @category programs
 */
export const itemsAs = Effect.fn("test.itemsAs")(function* (
  memberId: string
): Effect.fn.Return<ReadonlyArray<StoredItem>, never, Models | Scope.Scope> {
  const member = yield* (yield* Models).catalogMember
  return yield* member.ItemsBySku.entries({}, { headers: R.singleton(actingAsHeader, memberId), take: 50 }).pipe(
    Stream.runCollect,
    as(memberId),
    Effect.orDie
  )
}, Effect.scoped)

/**
 * Every item in the import store for `organizationId`, for checks of that store itself.
 *
 * @category programs
 */
export const storedItems = Effect.fn("test.storedItems")(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<StoredItem>, StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  return yield* store.items(OrganizationId.make(organizationId))
})

/**
 * The confirmed imports of `organizationId` as the first screen lists them: the newest, last confirmed first, each
 * with its items counted from what is stored.
 *
 * @category programs
 */
export const pastImportsOf = Effect.fn("test.pastImportsOf")(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<PastImport>, StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  const listed = yield* store.listPast(
    PastImportListQuery.make({
      organizationId: OrganizationId.make(organizationId),
      limit: O.some(pastImportsShown)
    })
  )
  return listed.imports
})

/** Marcus reads and saves through the member API with the site's session headers. */
export const editsAsMarcus = Effect.gen(function* () {
  const models = yield* Models
  const member = yield* models.catalogMember
  return memberEdits({ member, organizationId: "org_prairie", headers: R.singleton(actingAsHeader, "mem_marcus") })
})

/** Return the projected row once the edit's commits are visible. */
export const editAsMarcus = (edit: ItemEdit) =>
  editsAsMarcus.pipe(
    Effect.flatMap((items) =>
      Effect.raceFirst(
        items.save(edit).pipe(Effect.orDie),
        TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever)
      )
    ),
    as("mem_marcus"),
    Effect.scoped
  )

/** Reproduce a pre-model rename between the walk and recovery of the D1 take-back. */
export const historicalRename = Effect.fn("test.historicalRename")(function* ({
  item,
  name
}: {
  readonly item: StoredItem
  readonly name: string
}): Effect.fn.Return<number, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* sql`UPDATE item SET name = ${name}, revision = revision + 1,
      updatedById = 'mem_marcus', updatedBy = 'Marcus Oyelaran', updatedAt = createdAt
      WHERE organizationId = 'org_prairie' AND id = ${item.id} AND revision = ${item.revision} RETURNING id`
  return A.length(rows)
}, Effect.orDie)
