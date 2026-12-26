/**
 * D1 confirms report the planned outcomes and keep the stored change columns compatible.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestConsole from "effect/testing/TestConsole"

import { readerTags } from "@beep/locale/LocaleTag"

import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active, discontinued } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { editor, formerItems, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

const existing = ItemFields.make({
  sku: "MIX-0001",
  name: "Bracket",
  description: O.none(),
  category: "Components",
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

layer(stores)("D1 confirm", (it) => {
  it.effect(
    "records only a Review download for the open draft at the requested revision",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const importId = yield* startDraft
      const draft = yield* imports.find(importId, editor.organizationId)
      assertSome(
        O.map(draft, ({ change, revision, fileName }) => ({ change, revision, fileName })),
        {
          change: 0,
          revision: 0,
          fileName: head.fileName
        }
      )
      const line = yield* audit("Downloaded")
      const stamp = stampFor(readerTags.english)
      const evidence = Struct.assign(stamp, {
        importId,
        change: O.some(0),
        revision: O.some(0),
        fileName: head.fileName,
        rows: 0,
        csvHash: stamp.catalogHash
      })

      const issued = yield* imports.recordDownload({ audit: line, fact: ActivityFact.cases.Downloaded.make(evidence) })
      expect(issued).toBe(false)
      const fact = ActivityFact.cases.ReviewDownload.make(evidence)
      const wrote = yield* imports.recordDownload({ audit: line, fact })
      const retried = yield* imports.recordDownload({ audit: line, fact })
      const conflicting = yield* imports.recordDownload({
        audit: line,
        fact: ActivityFact.cases.ReviewDownload.make({ ...evidence, rows: 1 })
      })
      const stale = yield* imports.recordDownload({
        audit: line,
        fact: ActivityFact.cases.ReviewDownload.make({ ...evidence, revision: O.some(1) })
      })
      expect([wrote, retried, conflicting, stale]).toEqual([true, true, false, false])
      // Each number the fact names is compared, on a press of its own; one it leaves out is not, and naming neither
      // proves nothing.
      const recordedAt = Effect.fnUntraced(function* (named: {
        readonly change: O.Option<number>
        readonly revision: O.Option<number>
      }): Effect.fn.Return<boolean, StorageUnavailable, SecureRandom.SecureRandom> {
        const press = yield* audit("Downloaded")
        const at = ActivityFact.cases.ReviewDownload.make({ ...evidence, ...named })
        return yield* imports.recordDownload({ audit: press, fact: at })
      })
      const behind = yield* recordedAt({ change: O.some(1), revision: O.some(0) })
      const revisionOnly = yield* recordedAt({ change: O.none(), revision: O.some(0) })
      const changeOnly = yield* recordedAt({ change: O.some(0), revision: O.none() })
      const neither = yield* recordedAt({ change: O.none(), revision: O.none() })
      expect([behind, revisionOnly, changeOnly, neither]).toEqual([false, true, true, false])
      const receipts = yield* sql`SELECT id, action FROM activity
        WHERE organizationId = ${line.organizationId} AND id = ${line.id}`
      expect(receipts).toEqual([{ id: line.id, action: "ReviewDownload" }])
    })
  )

  it.effect(
    "reports all four outcomes and preserves flat change columns and historical attribution",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportListStore | ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const organizationId = editor.organizationId
      const oldDraft = yield* startDraft
      yield* confirm({
        draft: oldDraft,
        itemIds: [ItemId.make("40000000-0000-4000-8000-000000000001")],
        rows: [
          PlannedRow.cases.Ready.make({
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
      const item = ItemFields.make(
        Struct.assign(existing, {
          sku: "MIX-0002",
          name: "Mount",
          stocking: discontinued(DateTime.makeUnsafe("2025-02-26"))
        })
      )
      const newItem = ItemId.make("40000000-0000-4000-8000-000000000002")
      const typed = Change.cases.Typed.make({ field: "name", from: "Old mount", to: item.name })
      const applied = Change.cases.AppliedByRule.make({
        field: "uom",
        from: "ea",
        to: "EA",
        basis: ProposalEvidence.cases.EquivalentSpelling.make({ cell: "ea", rows: 1, to: "EA" }),
        confidence: O.none()
      })
      const proposal = Change.cases.AcceptedProposal.make({
        field: "category",
        from: "parts",
        to: "components",
        source: "Model",
        basis: ProposalEvidence.cases.CategoryNoPeers.make({ written: "parts", row: 2, count: 5 }),
        confidence: O.some("High")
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
      const mark = (yield* TestConsole.logLines).length
      const batch = yield* confirm({
        draft,
        itemIds: [newItem],
        rows: [
          PlannedRow.cases.Ready.make({ rowNumber: 2, part: 0, sku: item.sku, name: item.name, item, changes }),
          PlannedRow.cases.Update.make({
            rowNumber: 3,
            part: 0,
            sku: existing.sku,
            name: existing.name,
            item: existing,
            changes: []
          }),
          PlannedRow.cases.Already.make({
            rowNumber: 4,
            part: 0,
            sku: "MIX-0003",
            name: "Known",
            reason: "Already there"
          }),
          PlannedRow.cases.NotImported.make({
            rowNumber: 5,
            part: 0,
            sku: "MIX-0004",
            name: "Held",
            reason: "Left out",
            decidedBy: DecidedBy.cases.Nobody.make({})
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
      const logLines = yield* TestConsole.logLines
      const printed = A.drop(logLines, mark)
      expect(printed).toEqual([
        expect.stringContaining("INFO"),
        "Confirm wrote the import",
        expect.objectContaining(counts)
      ])

      const stored = yield* sql`SELECT isActive, discontinuedOn FROM item
        WHERE organizationId = ${organizationId} AND id = ${newItem}`
      expect(stored).toEqual([{ isActive: 0, discontinuedOn: "2025-02-26" }])
      const columns = yield* sql`SELECT field, fromValue, toValue, source, decidedBy, decidedByName, how,
        json_extract(basis, '$._tag') AS basis, json_extract(basis, '$.row') AS sourceRow, confidence
        FROM importChange WHERE organizationId = ${organizationId} AND batchId = ${batch} ORDER BY field`
      expect(columns).toEqual([
        {
          field: "category",
          fromValue: "parts",
          toValue: "components",
          source: "Model",
          decidedBy: "Person",
          decidedByName: editor.name,
          how: "AcceptedProposal",
          basis: "CategoryNoPeers",
          sourceRow: 2,
          confidence: "High"
        },
        {
          field: "name",
          fromValue: "Old mount",
          toValue: "Mount",
          source: "Person",
          decidedBy: "Person",
          decidedByName: editor.name,
          how: "Typed",
          basis: null,
          sourceRow: null,
          confidence: null
        },
        {
          field: "uom",
          fromValue: "ea",
          toValue: "EA",
          source: "Rule",
          decidedBy: "Rule",
          decidedByName: null,
          how: "AppliedByRule",
          basis: "EquivalentSpelling",
          sourceRow: null,
          confidence: null
        }
      ])

      const line = yield* audit("Took back an import")
      const outcome = yield* imports.takeBack(
        TakeBackWrite.make({
          line: "WithTheWrite",
          draft,
          fileName: head.fileName,
          takeBack: line.id,
          confirms: [batch],
          audit: line
        })
      )
      expect(outcome).toEqual(TookBack.cases.TookBack.make({}))
    })
  )
  it.effect(
    "records a ready row that loses a SKU conflict as already there without a change",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const org = editor.organizationId
      const item = ItemFields.make(Struct.assign(existing, { sku: "CNF-0001" }))
      const originalId = ItemId.make("40000000-0000-4000-8000-000000000003")
      const source = yield* startDraft
      yield* confirm({
        draft: source,
        itemIds: [originalId],
        rows: [
          PlannedRow.cases.Ready.make({
            rowNumber: 2,
            part: 0,
            sku: item.sku,
            name: item.name,
            item,
            changes: []
          })
        ]
      })
      const draft = yield* startDraft
      const incoming = ItemFields.make(Struct.assign(item, { name: "Incoming bracket", quantityOnHand: 99 }))
      const change = PlannedChange.make({
        change: Change.cases.Typed.make({ field: "name", from: "Bracket draft", to: incoming.name }),
        decidedByName: O.some(editor.name)
      })
      const batch = yield* confirm({
        draft,
        itemIds: [ItemId.make("40000000-0000-4000-8000-000000000004")],
        rows: [
          PlannedRow.cases.Ready.make({
            rowNumber: 2,
            part: 0,
            sku: item.sku,
            name: incoming.name,
            item: incoming,
            changes: [change]
          })
        ]
      })

      const items = yield* formerItems
      expect(
        A.map(
          A.filter(items, (row) => row.sku === item.sku),
          (row) => [row.id, row.revision, fieldsOf(row)]
        )
      ).toEqual([[originalId, 1, item]])
      const outcomes = yield* imports.outcomes(draft, org)
      expect(outcomes).toEqual([
        RowOutcome.cases.Already.make({
          rowNumber: 2,
          part: O.none(),
          sku: item.sku,
          name: incoming.name,
          reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({})
        })
      ])
      const history = yield* imports.history(draft, org)
      const confirms = A.filter(history, ImportEvent.guards.Confirmed)
      expect(
        A.map(confirms, ({ batchId, created, updated, already, notImported }) => [
          batchId,
          created,
          updated,
          already,
          notImported
        ])
      ).toEqual([[batch, 0, 0, 1, 0]])
      const changes = yield* sql`SELECT field FROM importChange WHERE organizationId = ${org} AND importId = ${draft}`
      expect(changes).toEqual([])
    })
  )
})
