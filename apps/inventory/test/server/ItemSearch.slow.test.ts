/**
 * The search triggers on the database the migrations build: an item written, renamed and removed is found, found
 * under its new name only, and no longer found, through `itemSearch` by the item's own rowid. The items rebuild drops
 * `item` and makes its three triggers again; this says they are there and do their work, and that the rebuild of
 * `confirmPlan` made its generation trigger again.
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

// The rows an item points at: a seeded member of a seeded organization, and one import and its confirm.
const parents = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT OR IGNORE INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson, rowCount,
      status, createdAt)
    VALUES ('imp_search', 'org_prairie', 'mem_dana', 'Dana Whitfield', 'search.csv', '{}', 1, 'Imported',
      '2026-12-04T00:00:00.000Z')`
  yield* sql`INSERT OR IGNORE INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName,
      confirmedAt)
    VALUES ('bat_search', 'org_prairie', 'imp_search', 'mem_dana', 'Dana Whitfield', '2026-12-04T00:00:00.000Z')`
  return sql
})

/** The items the search finds for `words`, in the organization of the test: each indexed row and its item. */
const found = ({ sql, words }: { readonly sql: SqlClient.SqlClient; readonly words: string }) =>
  SqlSchema.findAll({
    Request: S.String,
    Result: S.Struct({ rowid: S.Int, itemId: S.String }),
    execute: (match) => sql`SELECT rowid, itemId FROM itemSearch
      WHERE itemSearch MATCH ${match} AND organizationId = 'org_prairie'`
  })(words)

/** Takes the item away again, however the run ended. */
const removeItem = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM item WHERE organizationId = 'org_prairie' AND id = 'itm_search'`
}).pipe(Effect.orDie)

layer(TestDatabase, { timeout: "60 seconds" })("the search triggers on the migrated item table", (it) => {
  it.effect(
    "are the three each search index needs and the plan's generation trigger, all a migrated database holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const triggers = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () => sql`SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name`
      })(undefined)
      expect(A.map(triggers, (trigger) => trigger.name)).toEqual([
        "confirmPlanGeneration",
        "itemRow_search_delete",
        "itemRow_search_insert",
        "itemRow_search_update",
        "item_search_delete",
        "item_search_insert",
        "item_search_update"
      ])
    })
  )

  it.effect(
    "find an item written, only under its new name once renamed, and no more once removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* parents
      yield* sql`INSERT INTO item (id, organizationId, sku, skuKey, name, category, uom, unitCost, importId,
            batchId, sourceRow, createdById, createdBy, createdAt)
          VALUES ('itm_search', 'org_prairie', 'SRC-4821', 'SRC-4821', 'Quartzite washer', 'Supplies', 'EA', '0.40',
            'imp_search', 'bat_search', 1, 'mem_dana', 'Dana Whitfield', '2026-12-04T00:00:00.000Z')`
      const stored = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ rowid: S.Int }),
        execute: () => sql`SELECT rowid FROM item WHERE organizationId = 'org_prairie' AND id = 'itm_search'`
      })(undefined)
      expect(stored).toHaveLength(1)
      const indexed = A.map(stored, ({ rowid }) => ({ rowid, itemId: "itm_search" }))
      const written = yield* found({ sql, words: "Quartzite" })
      expect(written).toEqual(indexed)

      yield* sql`UPDATE item SET name = 'Basalt washer' WHERE organizationId = 'org_prairie' AND id = 'itm_search'`
      const oldName = yield* found({ sql, words: "Quartzite" })
      const newName = yield* found({ sql, words: "Basalt" })
      expect(oldName).toEqual([])
      expect(newName).toEqual(indexed)

      yield* sql`DELETE FROM item WHERE organizationId = 'org_prairie' AND id = 'itm_search'`
      const removed = yield* found({ sql, words: "Basalt" })
      expect(removed).toEqual([])
    }, Effect.ensuring(removeItem))
  )
})
