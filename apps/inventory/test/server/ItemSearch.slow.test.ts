/**
 * The search triggers on the database the migrations build: an item written, renamed and removed is found, found
 * under its new name only, and no longer found, through `itemRowSearch` by the item's own rowid. This says the three
 * triggers are there and do their work, that the rebuild of `confirmPlan` made its generation trigger again, and that
 * the change log has its three.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { TestDatabase } from "./support/app.ts"
import { itemRowStored } from "./support/itemRows.ts"

/** The one item of this test, by the key the model gives it. */
const washer = "org_prairie/SRC-4821"

/** The items the search finds for `words`, in the organization of the test: each indexed row and its item. */
const found = ({ sql, words }: { readonly sql: SqlClient.SqlClient; readonly words: string }) =>
  SqlSchema.findAll({
    Request: S.String,
    Result: S.Struct({ rowid: S.Int, item: S.String }),
    execute: (match) => sql`SELECT rowid, item FROM itemRowSearch
      WHERE itemRowSearch MATCH ${match} AND organizationId = 'org_prairie'`
  })(words)

/** Takes the item away again, however the run ended. */
const removeItem = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM itemRow WHERE organizationId = 'org_prairie' AND item = ${washer}`
}).pipe(Effect.orDie)

layer(TestDatabase, { timeout: "60 seconds" })("the search triggers on the migrated item rows", (it) => {
  it.effect(
    "are, with the three of the change log and the plan's generation trigger, all a migrated database holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const triggers = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () => sql`SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name`
      })(undefined)
      expect(A.map(triggers, (trigger) => trigger.name)).toEqual([
        "confirmPlanGeneration",
        "itemRow_change_delete",
        "itemRow_change_insert",
        "itemRow_change_update",
        "itemRow_search_delete",
        "itemRow_search_insert",
        "itemRow_search_update"
      ])
    })
  )

  it.effect(
    "find an item written, only under its new name once renamed, and no more once removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      yield* itemRowStored({
        organizationId: "org_prairie",
        importId: "imp_search",
        member: "mem_dana",
        sku: "SRC-4821",
        name: "Quartzite washer",
        category: "Supplies",
        unitCost: "0.40",
        version: "v1",
        sourcePart: 0,
        at: "2026-12-04T00:00:00.000Z"
      })
      const stored = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ rowid: S.Int }),
        execute: () => sql`SELECT rowid FROM itemRow WHERE organizationId = 'org_prairie' AND item = ${washer}`
      })(undefined)
      expect(stored).toHaveLength(1)
      const indexed = A.map(stored, ({ rowid }) => ({ rowid, item: washer }))
      const written = yield* found({ sql, words: "Quartzite" })
      expect(written).toEqual(indexed)

      yield* sql`UPDATE itemRow SET fields = json_set(fields, '$.name', 'Basalt washer') WHERE organizationId = 'org_prairie' AND item = ${washer}`
      const oldName = yield* found({ sql, words: "Quartzite" })
      const newName = yield* found({ sql, words: "Basalt" })
      expect(oldName).toEqual([])
      expect(newName).toEqual(indexed)

      yield* sql`DELETE FROM itemRow WHERE organizationId = 'org_prairie' AND item = ${washer}`
      const removed = yield* found({ sql, words: "Basalt" })
      expect(removed).toEqual([])
    }, Effect.ensuring(removeItem))
  )
})
