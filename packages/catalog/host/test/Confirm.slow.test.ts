/**
 * D1 confirms report the planned outcomes and keep the stored change columns compatible.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Tracer from "effect/Tracer"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { acceptedProposal, appliedByRule, typedChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { decidedByNobody } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active, discontinued } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { tookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { editor, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

layer(stores)("D1 confirm", (it) => {
  it.effect(
    "reports all four outcomes and preserves flat change columns and historical attribution",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError,
      ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const organizationId = editor.organizationId
      const existing = ItemFields.make({
        sku: "MIX-0001",
        name: "Bracket",
        description: O.none(),
        category: "components",
        uom: "EA",
        unitCost: BigDecimal.fromStringUnsafe("2"),
        quantityOnHand: 4,
        reorderPoint: O.none(),
        stocking: active,
        lotTracked: false,
        tags: [],
        firstReceivedOn: O.none(),
        dimensions: O.none(),
        vendors: []
      })
      const oldDraft = yield* startDraft
      yield* confirm({
        draft: oldDraft,
        itemIds: [ItemId.make("40000000-0000-4000-8000-000000000001")],
        rows: [
          PlannedRow.cases.ready.make({
            rowNumber: 2,
            part: 0,
            sku: existing.sku,
            name: existing.name,
            item: existing,
            changes: []
          })
        ]
      })

      const draft = yield* startDraft
      const item = ItemFields.make({
        ...existing,
        sku: "MIX-0002",
        name: "Mount",
        stocking: discontinued("2025-02-26")
      })
      const newItem = ItemId.make("40000000-0000-4000-8000-000000000002")
      const typed = typedChange({ field: "name", from: "Old mount", to: item.name })
      const applied = appliedByRule({
        field: "uom",
        from: "ea",
        to: "EA",
        basis: "Standard spelling",
        confidence: O.none()
      })
      const proposal = acceptedProposal({
        field: "category",
        from: "parts",
        to: "components",
        source: "model",
        basis: "Matches the description",
        confidence: O.some("high")
      })
      const changes = [
        PlannedChange.make({ change: typed, decidedByName: O.some(editor.name) }),
        PlannedChange.make({ change: applied, decidedByName: O.none() }),
        PlannedChange.make({ change: proposal, decidedByName: O.some(editor.name) })
      ]
      const commits: Array<Tracer.NativeSpan> = []
      const tracer = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          if (span.name === "Imports.commit") commits.push(span)
          return span
        }
      })
      const batch = yield* confirm({
        draft,
        itemIds: [newItem],
        rows: [
          PlannedRow.cases.ready.make({ rowNumber: 2, part: 0, sku: item.sku, name: item.name, item, changes }),
          PlannedRow.cases.update.make({
            rowNumber: 3,
            part: 0,
            sku: existing.sku,
            name: existing.name,
            item: existing,
            changes: []
          }),
          PlannedRow.cases.already.make({
            rowNumber: 4,
            part: 0,
            sku: "MIX-0003",
            name: "Known",
            reason: "Already there"
          }),
          PlannedRow.cases.notImported.make({
            rowNumber: 5,
            part: 0,
            sku: "MIX-0004",
            name: "Held",
            reason: "Left out",
            decidedBy: decidedByNobody
          })
        ]
      }).pipe(Effect.withTracer(tracer))
      const commit = A.head(commits)
      assertTrue(O.isSome(commit), "the store must record a confirm span")
      const counts = {
        "import.rows": 4,
        "import.rows.created": 1,
        "import.rows.updated": 1,
        "import.rows.already_there": 1,
        "import.rows.not_imported": 1
      }
      expect(R.fromEntries(commit.value.attributes)).toMatchObject(counts)
      expect(A.map(commit.value.events, ([message, , attributes]) => [message, attributes])).toMatchObject([
        ["Confirm wrote the import", { ...counts, "effect.logLevel": "INFO" }]
      ])

      const stored = yield* sql`SELECT isActive, discontinuedOn FROM item
        WHERE organizationId = ${organizationId} AND id = ${newItem}`
      expect(stored).toEqual([{ isActive: 0, discontinuedOn: "2025-02-26" }])
      const columns =
        yield* sql`SELECT field, fromValue, toValue, source, decidedBy, decidedByName, how, basis, confidence
        FROM importChange WHERE organizationId = ${organizationId} AND batchId = ${batch} ORDER BY field`
      expect(columns).toEqual([
        {
          field: "category",
          fromValue: "parts",
          toValue: "components",
          source: "model",
          decidedBy: "person",
          decidedByName: editor.name,
          how: "accepted a proposal",
          basis: "Matches the description",
          confidence: "high"
        },
        {
          field: "name",
          fromValue: "Old mount",
          toValue: "Mount",
          source: "person",
          decidedBy: "person",
          decidedByName: editor.name,
          how: "typed or chose a value",
          basis: null,
          confidence: null
        },
        {
          field: "uom",
          fromValue: "ea",
          toValue: "EA",
          source: "rule",
          decidedBy: "rule",
          decidedByName: null,
          how: "applied by a rule",
          basis: "Standard spelling",
          confidence: null
        }
      ])

      yield* sql`UPDATE importChange SET source = 'person', basis = NULL, confidence = NULL
        WHERE organizationId = ${organizationId} AND batchId = ${batch} AND field = 'category'`
      const legacy = acceptedProposal({
        field: "category",
        from: "parts",
        to: "components",
        source: "rule",
        basis: "",
        confidence: O.none()
      })
      const before = yield* imports.changes(organizationId)
      expect(A.map(before, ({ change, decidedByName, takenBack }) => [change, decidedByName, takenBack])).toEqual([
        [legacy, O.some(editor.name), false],
        [typed, O.some(editor.name), false],
        [applied, O.none(), false]
      ])
      const line = yield* audit("Took back an import")
      const outcome = yield* imports.takeBack(
        TakeBackWrite.make({
          draft,
          fileName: head.fileName,
          takeBack: line.id,
          confirms: [batch],
          audit: line
        })
      )
      expect(outcome).toEqual(tookBack)
      const after = yield* imports.changes(organizationId)
      expect(after).toEqual(A.map(before, (row) => ({ ...row, takenBack: true })))
    })
  )
})
