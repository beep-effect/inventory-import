import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { planOf } from "./support/plan.ts"

// The statements whose speed depends on an index, asked of SQLite's own planner on the real migrations, in D1 itself.
// A page of items in its default order is read off `item_org_sku` in both directions, with no sort; removing an
// import finds its changes by `importChange_import`; and the item index changes no other plan, since without
// statistics SQLite may pick any index that starts with organizationId for a scan it does not suit. The two lists of
// confirmed imports are asked about as the app sends them: an import's rows in the model's tables are found by the
// import, never by reading every row the organization has there.

const columns = "id, sku, name, category, uom, unitCost, quantityOnHand, createdAt, createdBy, revision"

/** The plan of each statement `read` sends to D1, asked after it ran with the values it bound. */
const plansOf = Effect.fnUntraced(function* (
  read: Effect.Effect<unknown, StorageUnavailable>
): Effect.fn.Return<
  ReadonlyArray<string>,
  StorageUnavailable | S.SchemaError | SqlError.SqlError,
  SqlClient.SqlClient
> {
  // The test database has a transformer of its own, which keeps its socket alive: it still runs.
  const installed = yield* Statement.CurrentTransformer
  const before = O.fromUndefinedOr(installed)
  const sent = yield* Ref.make<ReadonlyArray<ReturnType<Statement.Statement<unknown>["compile"]>>>([])
  const recorded: Statement.Transformer = (statement, sql, fiber, span) =>
    Ref.update(sent, A.append(statement.compile())).pipe(
      Effect.andThen(
        O.match(before, {
          onNone: () => Effect.succeed(statement),
          onSome: (transform) => transform(statement, sql, fiber, span)
        })
      )
    )
  yield* read.pipe(Effect.provideService(Statement.CurrentTransformer, recorded))
  const statements = yield* Ref.get(sent)
  return yield* Effect.forEach(statements, ([query, params]) => planOf(query, params), { concurrency: 1 })
})

const listed = ImportListStoreD1.pipe(Layer.provideMerge(TestDatabase))

layer(listed, { timeout: "60 seconds" })("the planner on the migrations", (it) => {
  it.effect(
    "a page by SKU, either way, and an import's changes are read off an index",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
      for (const direction of ["ASC", "DESC"]) {
        const page = yield* planOf(
          `SELECT ${columns} FROM item WHERE organizationId = 'org' ORDER BY sku COLLATE NOCASE ${direction}, id ${direction} LIMIT 10 OFFSET 20`,
          []
        )
        expect(page, direction).toContain("USING INDEX item_org_sku")
        expect(page, direction).not.toContain("TEMP B-TREE")
      }
      const changes = yield* planOf("DELETE FROM importChange WHERE organizationId = 'org' AND importId = 'imp'", [])
      expect(changes).toContain("importChange_import (organizationId=? AND importId=?)")

      // The scans that read every item of the organization keep the index they had.
      for (const scan of [
        "SELECT COUNT(*) AS n FROM item WHERE organizationId = 'org'",
        "SELECT uom AS value, COUNT(*) AS n FROM item WHERE organizationId = 'org' GROUP BY uom ORDER BY uom",
        "SELECT COUNT(*), MIN(quantityOnHand), MAX(quantityOnHand), MIN(CAST(unitCost AS REAL)), MAX(CAST(unitCost AS REAL)) FROM item WHERE organizationId = 'org'",
        `SELECT ${columns} FROM item WHERE organizationId = 'org' ORDER BY name COLLATE NOCASE ASC, id ASC LIMIT 10`
      ]) {
        const plan = yield* planOf(scan, [])
        expect(plan, scan).not.toContain("item_org_sku")
      }
    })
  )

  it.effect(
    "the model's item rows are read by SKU off itemRow_org_sku, either way, with no sort",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
      const sku = "json_extract(fields, '$.sku')"
      // The Items page in its default order, both ways, as `ItemPagesD1` asks it of the model's rows.
      for (const direction of ["ASC", "DESC"]) {
        const page = yield* planOf(
          `SELECT item, fields FROM itemRow WHERE organizationId = 'org' ORDER BY ${sku} COLLATE NOCASE ${direction}, item ${direction} LIMIT 10 OFFSET 20`,
          []
        )
        expect(page, direction).toContain("USING INDEX itemRow_org_sku")
        expect(page, direction).not.toContain("TEMP B-TREE")
      }
      // `ItemsBySku`: the next page after a SKU, walked off the same index.
      const next = yield* planOf(
        `SELECT item, fields FROM itemRow WHERE organizationId = 'org' AND (NULL IS NULL OR ${sku} COLLATE NOCASE > 'BLT-0042') ORDER BY ${sku} COLLATE NOCASE, item LIMIT 51`,
        []
      )
      expect(next).toContain("USING INDEX itemRow_org_sku")
      expect(next).not.toContain("TEMP B-TREE")
    })
  )

  it.effect(
    "what an import created and replaced is found by the import, never by reading every item stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
      // As `TakeBackPreviewStoreD1` asks for them on every view of a confirmed import.
      const created = yield* planOf("SELECT item, version FROM itemRow WHERE organizationId = ? AND importId = ?", [
        "org",
        "imp"
      ])
      expect(created).toContain("itemRow USING INDEX itemRow_import (organizationId=? AND importId=?)")
      const rows = yield* planOf(
        "SELECT sourceRow, sourcePart FROM itemRow WHERE organizationId = ? AND importId = ? ORDER BY sourceRow, sourcePart",
        ["org", "imp"]
      )
      expect(rows).toContain("itemRow USING INDEX itemRow_import (organizationId=? AND importId=?)")
      const replaced = yield* planOf(
        "SELECT itemRow.item, itemRowCopy.version FROM itemRowCopy INNER JOIN itemRow ON itemRow.organizationId = itemRowCopy.organizationId AND itemRow.item = itemRowCopy.item WHERE itemRowCopy.organizationId = ? AND itemRowCopy.importId = ? AND itemRowCopy.restored = ? ORDER BY itemRowCopy.rowid",
        ["org", "imp", 0]
      )
      expect(replaced).toContain(
        "itemRowCopy USING INDEX itemRowCopy_import (organizationId=? AND importId=? AND restored=?)"
      )
      expect(replaced).not.toContain("SCAN")
    })
  )

  it.effect(
    "the changed values and the past imports find an import's rows in the model's tables by the import",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportListStore | SqlClient.SqlClient
    > {
      const lists = yield* ImportListStore
      const organizationId = OrganizationId.make("org")

      const changes = yield* plansOf(lists.changes(organizationId))
      expect(changes).toHaveLength(1)
      for (const plan of changes) {
        expect(plan).toContain("importChangeRow USING INDEX importChangeRow_import (organizationId=? AND importId=?)")
      }

      // The list and its count.
      const past = yield* plansOf(lists.past(PastImportListQuery.make({ organizationId, limit: O.some(50) })))
      expect(past).toHaveLength(2)
      for (const plan of past) {
        expect(plan).toContain("importBatchRow USING INDEX importBatchRow_import (organizationId=? AND importId=?)")
        expect(plan).not.toContain("importChangeRow")
      }
    })
  )
})
