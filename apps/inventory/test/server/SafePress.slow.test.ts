/**
 * What a press of Confirm reads on fresh local D1: the items it compares with, each with its version, and the imports
 * whose items may still be being written. Each read is also asked for its plan, on the real migrations.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanExpiryPage } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { VersionedItemsD1 } from "@inventory/catalog-host/VersionedItemsD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { planOf, plansOf } from "./support/plan.ts"

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const at = "2026-12-15T00:00:00.000Z"
const idOf = (last: string) => `0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1d${last}`

const database = Layer.merge(VersionedItemsD1, ConfirmPlanStoreD1).pipe(Layer.provideMerge(TestDatabase))

/** One organization's import, with the member who confirmed it. */
type Importing = { readonly organizationId: OrganizationId; readonly importId: string; readonly member: string }

/** The import's draft and its confirm, which every stored item names. */
const imported = Effect.fnUntraced(function* ({
  organizationId,
  importId,
  member
}: Importing): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importDraft (id,organizationId,actorId,actorName,fileName,headJson,rowCount,status,createdAt)
  VALUES (${importId},${organizationId},${member},'Member','items.csv','{}',1,'Imported',${at})`
  yield* sql`INSERT INTO importBatch (id,organizationId,importId,confirmedById,confirmedByName,confirmedAt)
  VALUES (${`confirm-${importId}`},${organizationId},${importId},${member},'Member',${at})`
})

/** One stored item, with the row the model holds of it when `version` names one. */
const stored = Effect.fnUntraced(function* (
  input: Importing & { readonly sku: string; readonly version: O.Option<string> }
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const { organizationId, importId, member, sku, version } = input
  const sql = yield* SqlClient.SqlClient
  const confirm = `confirm-${importId}`
  yield* sql`INSERT INTO item (id,organizationId,sku,skuKey,name,category,uom,unitCost,importId,batchId,sourceRow,createdById,createdBy,createdAt)
  VALUES (${`${organizationId}-${sku}`},${organizationId},${sku},${sku},'Steel Bolt','Components','EA','3',${importId},${confirm},2,${member},'Member',${at})`
  const rows = O.toArray(version)
  yield* Effect.forEach(
    rows,
    (held) =>
      sql`INSERT INTO itemRow (organizationId,item,createdBy,importId,confirm,sourceRow,sourcePart,fields,version,createdAt)
    VALUES (${organizationId},${`${organizationId}/${sku}`},${member},${importId},${confirm},2,0,'{}',${held},${at})`,
    { concurrency: 1, discard: true }
  )
})

/** An empty plan of the import, staged under the id its confirm would be sent with. */
const staged = (input: { readonly importId: ImportId; readonly commandId: ConfirmId }) =>
  StagedConfirmPlan.make({
    commandId: input.commandId,
    seen: 1,
    shown: "shown",
    planAt: 1,
    digest: "digest",
    plan: ConfirmPlan.make({ draft: input.importId, rows: [] }),
    replacements: []
  })

layer(database, { timeout: "60 seconds" })("what a press reads on D1", (it) => {
  it.effect(
    "the items asked come with the version of the model's row, or none, from the asking organization only",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      VersionedItems | SqlClient.SqlClient
    > {
      const items = yield* VersionedItems
      const ours = { organizationId: prairie, importId: idOf("01"), member: "mem_dana" }
      const theirs = { organizationId: northline, importId: idOf("02"), member: "mem_elena" }
      yield* imported(ours)
      yield* imported(theirs)
      yield* stored({ ...ours, sku: "BLT-0042", version: O.some("v1") })
      yield* stored({ ...ours, sku: "NUT-0042", version: O.none() })
      yield* stored({ ...ours, sku: "PIN-0042", version: O.some("v3") })
      yield* stored({ ...theirs, sku: "BLT-0042", version: O.some("v9") })
      // 1,100 keys are read in three pieces, and the three SKUs stored lie in different ones. PIN-0042 is not asked.
      const others = A.makeBy(1_098, (index) => `NOT-${index}`)
      const keys = ["BLT-0042", ...others, "NUT-0042"]
      const read = yield* items.among({ organizationId: prairie, keys })
      expect(A.map(read, (one) => [one.stored.id, one.stored.name, one.version])).toEqual([
        ["org_prairie-BLT-0042", "Steel Bolt", O.some("v1")],
        ["org_prairie-NUT-0042", "Steel Bolt", O.none()]
      ])
      const none = yield* items.among({ organizationId: prairie, keys: [] })
      expect(none).toEqual([])
    })
  )

  it.effect(
    "an item's values and its version are read by one statement, each table by the item's key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      VersionedItems | SqlClient.SqlClient
    > {
      const items = yield* VersionedItems
      const plans = yield* plansOf(items.among({ organizationId: prairie, keys: ["BLT-0042"] }))
      // A second statement for the versions would let an edit land between the two.
      expect(plans).toHaveLength(1)
      for (const plan of plans) {
        expect(plan).toMatch(/SEARCH item USING INDEX \S+ \(organizationId=\? AND skuKey=\?\)/)
        expect(plan).toMatch(/SEARCH itemRow USING INDEX \S+ \(organizationId=\? AND item=\?\)/)
      }
    })
  )

  it.effect(
    "the imports that may be writing are those with a plan neither counted nor kept, of the asking organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ConfirmPlanStore | SqlClient.SqlClient
    > {
      const plans = yield* ConfirmPlanStore
      const sql = yield* SqlClient.SqlClient
      const importOf = (last: string) => ImportId.make(idOf(last))
      const confirmOf = (last: string) => ConfirmId.make(idOf(last))
      const own = importOf("10")
      const unsent = importOf("11")
      const writing = importOf("12")
      const written = importOf("13")
      const kept = importOf("14")
      // Kept first, while its plan is the only one there is.
      yield* plans.stage({
        organizationId: prairie,
        plan: staged({ importId: kept, commandId: confirmOf("24") })
      })
      const now = yield* DateTime.now
      const page = ConfirmPlanExpiryPage.make({
        before: DateTime.add(now, { milliseconds: 1 }),
        after: O.none(),
        take: 10
      })
      const expired = yield* plans.expired(page)
      expect(expired).toHaveLength(1)
      yield* Effect.forEach(expired, plans.keepAccepted, { concurrency: 1, discard: true })
      const calls = [
        { organizationId: prairie, importId: own, commandId: confirmOf("20") },
        { organizationId: prairie, importId: unsent, commandId: confirmOf("21") },
        { organizationId: prairie, importId: writing, commandId: confirmOf("22") },
        // Confirmed twice: the import is answered once.
        { organizationId: prairie, importId: writing, commandId: confirmOf("25") },
        { organizationId: prairie, importId: written, commandId: confirmOf("23") },
        { organizationId: northline, importId: importOf("15"), commandId: confirmOf("26") }
      ]
      yield* Effect.forEach(calls, ({ organizationId, ...one }) => plans.stage({ organizationId, plan: staged(one) }), {
        concurrency: 1,
        discard: true
      })
      yield* sql`INSERT INTO importBatchRow (organizationId,id,importId,confirmedById,confirmedByName,confirmedAt)
      VALUES (${prairie},${idOf("22")},${writing},'mem_dana','Dana Whitfield',${at})`
      yield* sql`INSERT INTO importBatchRow (organizationId,id,importId,confirmedById,confirmedByName,confirmedAt,created,updated,already,notImported)
      VALUES (${prairie},${idOf("23")},${written},'mem_dana','Dana Whitfield',${at},1,0,0,0)`
      const found = yield* plans.unwritten({ organizationId: prairie, except: own })
      expect(found).toEqual([unsent, writing])

      const read = yield* plansOf(plans.unwritten({ organizationId: prairie, except: own }))
      expect(read).toHaveLength(1)
      for (const plan of read) {
        expect(plan).toContain("confirmPlan USING INDEX confirmPlanExpiry (organizationId=? AND stagedAt>?)")
        expect(plan).toMatch(/SEARCH importBatchRow USING INDEX \S+ \(organizationId=\? AND id=\?\)/)
      }
    })
  )

  it.effect(
    "the drafts of one draftStanding are walked newest first off importDraft_standing, with no sort",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
      const plan = yield* planOf(
        "SELECT id, fileName FROM importDraft WHERE organizationId = 'org' AND draftStanding = 'Open' ORDER BY createdAt DESC LIMIT 5",
        []
      )
      expect(plan).toContain("USING INDEX importDraft_standing (organizationId=? AND draftStanding=?)")
      expect(plan).not.toContain("TEMP B-TREE")
    })
  )
})
