import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { planOf, plansOf } from "./support/plan.ts"

// The statements whose speed depends on an index, asked of SQLite's own planner on the real migrations, in D1 itself.
// A page of items in its default order is read off `itemRow_org_sku` in both directions, with no sort. The lists of
// imports are asked about as the app sends them: the open imports are found by their standing, the changed values by
// the import, and the past list reads the organization's confirms, one row each, and finds everything else by the
// import.

const listed = Layer.merge(ImportListStoreD1, ImportStoreD1).pipe(Layer.provideMerge(TestDatabase))

layer(listed, { timeout: "60 seconds" })("the planner on the migrations", (it) => {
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
    "the open imports are found by their standing, in the organization that asks",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const organizationId = OrganizationId.make("org")
      const open = yield* plansOf(store.listOpen(ImportListQuery.make({ organizationId, limit: 5 })))
      expect(open.length).toBeGreaterThan(0)
      for (const plan of open) {
        expect(plan).toContain("importDraft USING INDEX importDraft_standing (organizationId=? AND draftStanding=?)")
        expect(plan).not.toContain("SCAN")
      }
      expect(A.join(open, " ")).toContain(
        "itemRow USING COVERING INDEX itemRow_import (organizationId=? AND importId=?)"
      )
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

      // The list and its count: the organization's confirms, and for each its import and that import's last confirm.
      const past = yield* plansOf(lists.past(PastImportListQuery.make({ organizationId, limit: O.some(50) })))
      expect(past).toHaveLength(2)
      for (const plan of past) {
        expect(plan).toContain("laterPress USING INDEX importBatchRow_import (organizationId=? AND importId=?)")
        expect(plan).toContain("importDraft USING INDEX sqlite_autoindex_importDraft_1 (organizationId=? AND id=?)")
        expect(plan).not.toContain("SCAN")
        expect(plan).not.toContain("importChangeRow")
      }
    })
  )
})
