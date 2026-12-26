/**
 * D1 confirms report the planned outcomes and keep the stored change columns compatible.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { readerTags } from "@beep/locale/LocaleTag"

import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active, discontinued } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { finishCutOffConfirm } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { CutOffConfirm } from "@inventory/catalog-domain/Confirm/values/CutOffConfirm.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { SuggestionStoreD1 } from "@inventory/catalog-host/SuggestionStoreD1"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { editor, edits, stores } from "./support/database.ts"
import { audit, confirm, confirmWrite, head, markHeld, startDraft } from "./support/imports.ts"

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
      const lists = yield* ImportListStore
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

      const unheld = yield* imports.listPast(PastImportListQuery.make({ organizationId, limit: O.none() }))
      expect([unheld.imports, unheld.total]).toEqual([[], 0])
      const unheldChanges = yield* lists.changes(organizationId)
      expect(unheldChanges).toEqual([])
      yield* markHeld()
      const history = yield* imports.listPast(PastImportListQuery.make({ organizationId, limit: O.none() }))
      const recent = yield* imports.listPast(PastImportListQuery.make({ organizationId, limit: O.some(1) }))
      expect(A.map(history.imports, (entry) => entry.id)).toEqual([draft, oldDraft])
      expect([recent.imports, recent.total]).toEqual([A.take(history.imports, 1), 2])

      const recorded = yield* lists.changes(organizationId)
      expect(O.getOrThrow(A.findFirst(recorded, ({ change }) => change.field === "category")).change).toEqual(proposal)
      const literal = '{"_tag":"CategoryNoPeers","written":"as originally recorded"}'
      yield* sql`UPDATE importChange SET how = 'accepted a proposal', source = 'Person', basis = ${literal}, basisFormat = NULL, confidence = NULL
        WHERE organizationId = ${organizationId} AND batchId = ${batch} AND field = 'category'`
      const legacy = Change.cases.AcceptedProposal.make({
        field: "category",
        from: "parts",
        to: "components",
        source: "Rule",
        basis: ProposalEvidence.cases.Legacy.make({ text: literal }),
        confidence: O.none()
      })
      const before = yield* lists.changes(organizationId)
      expect(A.map(before, ({ change, decidedByName, takenBack }) => [change, decidedByName, takenBack])).toEqual([
        [legacy, O.some(editor.name), false],
        [typed, O.some(editor.name), false],
        [applied, O.none(), false]
      ])
      expect(O.getOrThrow(A.findFirst(before, ({ change }) => change.field === "category")).recordedHow).toEqual(
        O.some("accepted a proposal")
      )
      // Migration 0016 normalized the action but retained the original, possibly JSON-looking basis.
      yield* sql`UPDATE importChange SET how = 'AcceptedProposal'
        WHERE organizationId = ${organizationId} AND batchId = ${batch} AND field = 'category'`
      const normalized = yield* lists.changes(organizationId)
      expect(A.findFirst(normalized, ({ change }) => change.field === "category")).toEqual(
        A.findFirst(before, ({ change }) => change.field === "category")
      )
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
      const after = yield* lists.changes(organizationId)
      expect(after).toEqual(A.map(before, (row) => Struct.assign(row, { takenBack: true })))

      yield* sql`UPDATE importBatch SET confirmedAt = '0000-invalid-legacy-timestamp'
        WHERE organizationId = ${organizationId} AND importId = ${oldDraft}`
      const stillRecent = yield* imports.listPast(PastImportListQuery.make({ organizationId, limit: O.some(1) }))
      expect([A.map(stillRecent.imports, (entry) => entry.id), stillRecent.total]).toEqual([[draft], 2])
      const unreadable = yield* imports
        .listPast(PastImportListQuery.make({ organizationId, limit: O.none() }))
        .pipe(Effect.result)
      expect(unreadable).toEqual(Result.fail(StorageUnavailable.make({ during: "Read" })))
    })
  )
  it.effect(
    "records a ready row that loses a SKU conflict as already there without a change",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      ImportListStore | ImportStore | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const lists = yield* ImportListStore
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

      const items = yield* imports.items(org)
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
      const changes = yield* lists.changes(org)
      expect(A.filter(changes, (row) => row.importId === draft)).toEqual([])
    })
  )

  it.effect(
    "keeps changes on edited creations and replacements in force after take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportListStore | ImportStore | Effect.Services<typeof edits> | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const imports = yield* ImportStore
      const lists = yield* ImportListStore
      const org = editor.organizationId
      const original = ItemFields.make(Struct.assign(existing, { sku: "KPT-0001" }))
      const originalId = ItemId.make("40000000-0000-4000-8000-000000000005")
      const source = yield* startDraft
      yield* confirm({
        draft: source,
        itemIds: [originalId],
        rows: [
          PlannedRow.cases.Ready.make({
            rowNumber: 2,
            part: 0,
            sku: original.sku,
            name: original.name,
            item: original,
            changes: []
          })
        ]
      })
      const draft = yield* startDraft
      // A row of the plan whose name the editor changed from the sheet's.
      type Changed = {
        readonly rowNumber: number
        readonly part: number
        readonly sku: ItemFields["sku"]
        readonly name: ItemFields["name"]
        readonly item: ItemFields
        readonly changes: ReadonlyArray<PlannedChange>
      }
      const changed: {
        (rowNumber: number): (item: ItemFields) => Changed
        (item: ItemFields, rowNumber: number): Changed
      } = dual(2, (item: ItemFields, rowNumber: number): Changed => ({
        rowNumber,
        part: 0,
        sku: item.sku,
        name: item.name,
        item,
        changes: [
          PlannedChange.make({
            change: Change.cases.Typed.make({ field: "name", from: "Sheet name", to: item.name }),
            decidedByName: O.some(editor.name)
          })
        ]
      }))
      const replacement = ItemFields.make(Struct.assign(original, { name: "Replacement bracket" }))
      const kept = ItemFields.make(Struct.assign(original, { sku: "KPT-0002", name: "New bracket" }))
      const removed = ItemFields.make(Struct.assign(original, { sku: "KPT-0003", name: "Untouched bracket" }))
      const keptId = ItemId.make("40000000-0000-4000-8000-000000000006")
      const removedId = ItemId.make("40000000-0000-4000-8000-000000000007")
      const batch = yield* confirm({
        draft,
        itemIds: [keptId, removedId],
        rows: [
          PlannedRow.cases.Update.make(changed(replacement, 2)),
          PlannedRow.cases.Ready.make(changed(kept, 3)),
          PlannedRow.cases.Ready.make(changed(removed, 4))
        ]
      })
      const items = yield* edits
      const stored = yield* imports.items(org)
      yield* Effect.forEach(
        [originalId, keptId],
        Effect.fnUntraced(function* (id: ItemId): Effect.fn.Return<void, StorageUnavailable> {
          const found = A.findFirst(stored, (row) => row.id === id)
          assertTrue(O.isSome(found), "the edit target must exist")
          // The fixture creates the item in the model, so its row there starts at revision one.
          const projected = yield* items.current(found.value.sku).pipe(Effect.orDie)
          expect(projected.revision).toBe(1)
          const edited = yield* items
            .save(ItemEdit.make(Struct.assign(found.value, { name: "Edited bracket" })))
            .pipe(Effect.orDie)
          expect(edited.revision).toBe(projected.revision + 1)
          const after = yield* imports.items(org)
          const mirrored = yield* A.findFirst(after, (row) => row.id === id).pipe(Effect.fromOption, Effect.orDie)
          expect(mirrored.revision).toBe(found.value.revision + 1)
          expect(mirrored.name).toBe(edited.name)
        }),
        { concurrency: 1, discard: true }
      )

      const auditLine = yield* audit("Took back an import")
      const reversed = yield* imports.takeBack(
        TakeBackWrite.make({
          line: "WithTheWrite",
          draft,
          fileName: head.fileName,
          takeBack: auditLine.id,
          confirms: [batch],
          audit: auditLine
        })
      )
      expect(reversed).toEqual(TookBack.cases.TookBack.make({}))
      yield* markHeld()
      const changes = yield* lists.changes(org)
      expect(
        A.map(
          A.filter(changes, (row) => row.importId === draft),
          ({ sku, takenBack }) => [sku, takenBack]
        )
      ).toEqual([
        [replacement.sku, false],
        [kept.sku, false],
        [removed.sku, true]
      ])
    })
  )
})

/**
 * An item an earlier import stored, and an open import whose one row replaces it: its press as the model staged it, and
 * the write that press's own request brings to D1.
 */
const replacing = Effect.fnUntraced(function* (sku: string): Effect.fn.Return<
  {
    readonly stored: StoredItem
    readonly cutOff: CutOffConfirm
    readonly staged: StagedConfirmPlan
    readonly request: ConfirmWrite
  },
  Cause.NoSuchElementError | StorageUnavailable,
  ImportStore | SecureRandom.SecureRandom
> {
  const imports = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const item = ItemFields.make(Struct.assign(existing, { sku }))
  const itemId = yield* random.uuidV4()
  const source = yield* startDraft
  yield* confirm({
    draft: source,
    itemIds: [ItemId.make(itemId)],
    rows: [PlannedRow.cases.Ready.make({ rowNumber: 2, part: 0, sku, name: item.name, item, changes: [] })]
  })
  const stored = yield* storedAs(sku)
  const draft = yield* startDraft
  const found = yield* imports.find(draft, editor.organizationId)
  const open = yield* Effect.fromOption(found)
  const uuid = yield* random.uuidV4()
  const press = ConfirmId.make(uuid)
  const replacement = ItemFields.make(Struct.assign(item, { name: "Replacement bracket", quantityOnHand: 9 }))
  const row = PlannedRow.cases.Update.make({
    rowNumber: 2,
    part: 0,
    sku,
    name: replacement.name,
    item: replacement,
    changes: []
  })
  const request = yield* confirmWrite({
    draft,
    rows: [row],
    itemIds: [],
    confirm: press,
    expected: open.revision,
    read: ItemsAsRead.cases.Performed.make({
      keys: [skuKey(item)],
      items: [{ id: stored.id, revision: stored.revision }],
      created: [],
      suggestions: []
    })
  })
  const at = yield* DateTime.now
  return {
    stored,
    request,
    cutOff: CutOffConfirm.make({
      organizationId: editor.organizationId,
      importId: draft,
      confirm: press,
      confirmedById: editor.id,
      confirmedByName: editor.name,
      confirmedOperator: O.none(),
      confirmedAt: at,
      fileName: head.fileName,
      revision: open.revision
    }),
    staged: StagedConfirmPlan.make({
      commandId: press,
      seen: 0,
      shown: "shown",
      planAt: 0,
      digest: "digest",
      plan: request.plan,
      replacements: [
        StagedReplacement.make({
          row: skipKeyOf(row),
          itemId: stored.id,
          revision: stored.revision,
          version: O.none()
        })
      ]
    })
  }
})

/** An open import whose one row creates an item, pressed and not written: what the schedule or a read finishes. */
const creating = Effect.fnUntraced(function* (
  sku: string
): Effect.fn.Return<
  { readonly item: ItemFields; readonly cutOff: CutOffConfirm; readonly staged: StagedConfirmPlan },
  Cause.NoSuchElementError | StorageUnavailable,
  ImportStore | SecureRandom.SecureRandom
> {
  const imports = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const item = ItemFields.make(Struct.assign(existing, { sku }))
  const draft = yield* startDraft
  const found = yield* imports.find(draft, editor.organizationId)
  const open = yield* Effect.fromOption(found)
  const uuid = yield* random.uuidV4()
  const press = ConfirmId.make(uuid)
  const at = yield* DateTime.now
  const row = PlannedRow.cases.Ready.make({ rowNumber: 2, part: 0, sku, name: item.name, item, changes: [] })
  return {
    item,
    cutOff: CutOffConfirm.make({
      organizationId: editor.organizationId,
      importId: draft,
      confirm: press,
      confirmedById: editor.id,
      confirmedByName: editor.name,
      confirmedOperator: O.none(),
      confirmedAt: at,
      fileName: head.fileName,
      revision: open.revision
    }),
    staged: StagedConfirmPlan.make({
      commandId: press,
      seen: 0,
      shown: "shown",
      planAt: 0,
      digest: "digest",
      plan: ConfirmPlan.make({ draft, rows: [row] }),
      replacements: []
    })
  }
})

/** The item a press created in the model and an edit of it 30 seconds later, neither in today's table: the edited record. */
const editedInTheModel = Effect.fnUntraced(function* ({
  cutOff,
  item
}: Pick<Effect.Success<ReturnType<typeof creating>>, "cutOff" | "item">): Effect.fn.Return<
  ItemFields,
  S.SchemaError | StorageUnavailable,
  ItemRowStore
> {
  const rows = yield* ItemRowStore
  const instance = `${cutOff.organizationId}/${item.sku}`
  const createdFields = yield* ItemFields.FromJson.encodeEffect(item)
  const edited = ItemFields.make(
    Struct.assign(item, {
      name: "Edited bracket",
      quantityOnHand: 7,
      stocking: discontinued(DateTime.makeUnsafe("2025-02-26"))
    })
  )
  const editedFields = yield* ItemFields.FromJson.encodeEffect(edited)
  const created = ItemRowWrite.cases.Created.make({
    place: WritePlace.make({ stream: `Item/${instance}`, seq: 1 }),
    at: cutOff.confirmedAt,
    row: ItemRow.make({
      item: instance,
      organizationId: cutOff.organizationId,
      createdBy: editor.id,
      importId: cutOff.importId,
      confirm: cutOff.confirm,
      row: 2,
      part: 0,
      fields: createdFields,
      version: "v1"
    })
  })
  const edit = ItemRowWrite.cases.Edited.make({
    place: WritePlace.make({ stream: `Item/${instance}`, seq: 2 }),
    item: instance,
    by: "mem_dana",
    at: DateTime.add(cutOff.confirmedAt, { seconds: 30 }),
    audit: O.some(EditAudit.make({ operator: "" })),
    fields: editedFields,
    aisle: "A-12",
    version: "v2"
  })
  yield* rows.write([created, edit], cutOff.organizationId)
  return edited
})

/** Whether the history says the confirm was finished late, and the Activity lines that say so. */
const saidLate = Effect.fnUntraced(function* (
  cutOff: CutOffConfirm
): Effect.fn.Return<
  { readonly events: ReadonlyArray<boolean>; readonly lines: ReadonlyArray<unknown> },
  SqlError.SqlError | StorageUnavailable,
  ImportStore | SqlClient.SqlClient
> {
  const imports = yield* ImportStore
  const sql = yield* SqlClient.SqlClient
  const history = yield* imports.history(cutOff.importId, cutOff.organizationId)
  const lines = yield* sql`SELECT actorName, fact FROM activity
    WHERE organizationId = ${cutOff.organizationId} AND pressId = ${cutOff.confirm} AND action = 'FinishedImport'`
  return { events: A.map(A.filter(history, ImportEvent.guards.Confirmed), (one) => one.finishedLate), lines }
})

const storedAs = Effect.fnUntraced(function* (
  sku: string
): Effect.fn.Return<StoredItem, Cause.NoSuchElementError | StorageUnavailable, ImportStore> {
  const imports = yield* ImportStore
  const items = yield* imports.items(editor.organizationId)
  return yield* Effect.fromOption(A.findFirst(items, (row) => row.sku === sku))
})

/** What one press wrote, whoever wrote it and however many tried: one replacement, which a take-back undoes. */
const expectWrittenOnce = Effect.fnUntraced(function* ({
  cutOff,
  stored
}: Pick<Effect.Success<ReturnType<typeof replacing>>, "cutOff" | "stored">): Effect.fn.Return<
  void,
  Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
  ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
> {
  const imports = yield* ImportStore
  const sql = yield* SqlClient.SqlClient
  const org = editor.organizationId
  const copies = yield* sql`SELECT revision, revisionAfter FROM importReplaced
    WHERE organizationId = ${org} AND batchId = ${cutOff.confirm}`
  expect(copies).toEqual([{ revision: stored.revision, revisionAfter: stored.revision + 1 }])
  const replaced = yield* storedAs(stored.sku)
  expect([replaced.name, replaced.quantityOnHand, replaced.revision]).toEqual([
    "Replacement bracket",
    9,
    stored.revision + 1
  ])
  const outcomes = yield* imports.outcomes(cutOff.importId, org)
  expect(outcomes).toEqual([
    RowOutcome.cases.Updated.make({ rowNumber: 2, part: O.none(), sku: stored.sku, name: "Replacement bracket" })
  ])
  const history = yield* imports.history(cutOff.importId, org)
  expect(
    A.map(A.filter(history, ImportEvent.guards.Confirmed), (one) => [
      one.batchId,
      one.created,
      one.updated,
      one.already,
      one.notImported
    ])
  ).toEqual([[cutOff.confirm, 0, 1, 0, 0]])
  const line = yield* audit("Took back an import")
  const outcome = yield* imports.takeBack(
    TakeBackWrite.make({
      line: "WithTheWrite",
      draft: cutOff.importId,
      fileName: head.fileName,
      takeBack: line.id,
      confirms: [cutOff.confirm],
      audit: line
    })
  )
  expect(outcome).toEqual(TookBack.cases.TookBack.make({}))
  const restored = yield* storedAs(stored.sku)
  expect(restored).toEqual(stored)
})

layer(SuggestionStoreD1.pipe(Layer.provideMerge(stores)))("D1 confirm written twice under one press", (it) => {
  it.effect(
    "the press's own request writes nothing when it arrives after a read finished it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const { cutOff, request, staged, stored } = yield* replacing("TWC-0001")
      const finished = yield* finishCutOffConfirm({ cutOff, staged })
      const late = yield* imports.commit(request)
      yield* expectWrittenOnce({ cutOff, stored })
      expect([finished, late]).toEqual([true, Confirmed.cases.Closed.make({})])
    })
  )

  it.effect(
    "a second finisher that compared the stored items before the first one wrote writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const { cutOff, staged, stored } = yield* replacing("TWC-0002")
      const context = yield* Effect.context<SuggestionStore | SecureRandom.SecureRandom>()
      const first = finishCutOffConfirm({ cutOff, staged }).pipe(
        Effect.provideService(ImportStore, imports),
        Effect.provideContext(context)
      )
      // The second has read the items and is about to write when the first one's whole finish runs.
      const overtaken = ImportStore.of({
        ...imports,
        commit: Effect.fnUntraced(function* (write: ConfirmWrite): Effect.fn.Return<Confirmed, StorageUnavailable> {
          yield* first
          return yield* imports.commit(write)
        })
      })
      const finished = yield* finishCutOffConfirm({ cutOff, staged }).pipe(
        Effect.provideService(ImportStore, overtaken)
      )
      yield* expectWrittenOnce({ cutOff, stored })
      expect(finished).toBe(true)
    })
  )

  it.effect(
    "a second finisher that compared the stored items after the first one wrote changes no outcome and no count",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const { cutOff, staged, stored } = yield* replacing("TWC-0003")
      const first = yield* finishCutOffConfirm({ cutOff, staged })
      const second = yield* finishCutOffConfirm({ cutOff, staged })
      yield* expectWrittenOnce({ cutOff, stored })
      expect([first, second]).toEqual([true, true])
    })
  )

  it.effect(
    "an import reopened in between stays open, and the press writes nothing more",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const { cutOff, request, staged, stored } = yield* replacing("TWC-0004")
      yield* finishCutOffConfirm({ cutOff, staged })
      const imported = yield* imports.find(cutOff.importId, editor.organizationId)
      const closed = yield* Effect.fromOption(imported)
      yield* imports.finishReopen(closed, editor.organizationId)
      const open = yield* imports.find(cutOff.importId, editor.organizationId)
      const reopened = yield* Effect.fromOption(open)
      const late = yield* imports.commit(request)
      const after = yield* imports.find(cutOff.importId, editor.organizationId)
      expect(O.map(after, (one) => [one.status, one.revision])).toEqual(O.some(["Open", reopened.revision]))
      yield* expectWrittenOnce({ cutOff, stored })
      expect(late).toEqual(Confirmed.cases.Moved.make({ revision: reopened.revision }))
    })
  )

  it.effect(
    "an item edited between the press and its finish keeps the edit, and its row says so in no language of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom | Effect.Services<typeof edits>
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const { cutOff, staged, stored } = yield* replacing("TWC-0005")
      const items = yield* edits
      yield* items.current(stored.sku).pipe(Effect.orDie)
      yield* items.save(ItemEdit.make(Struct.assign(stored, { name: "Edited bracket" }))).pipe(Effect.orDie)
      const finished = yield* finishCutOffConfirm({ cutOff, staged })
      expect(finished).toBe(true)
      const kept = yield* storedAs(stored.sku)
      expect([kept.name, kept.quantityOnHand, kept.revision]).toEqual(["Edited bracket", 4, stored.revision + 1])
      const outcomes = yield* imports.outcomes(cutOff.importId, editor.organizationId)
      expect(outcomes).toEqual([
        RowOutcome.cases.NotImported.make({
          rowNumber: 2,
          part: O.none(),
          sku: stored.sku,
          name: "Replacement bracket",
          reason: OutcomeReason.cases.ChangedAfterConfirm.make({ sku: stored.sku }),
          decidedBy: DecidedBy.cases.Nobody.make({})
        })
      ])
      // The language of the press is not known to who finishes it, and none is made up.
      const stamps = yield* sql`SELECT locale, catalogHash FROM importBatch
        WHERE organizationId = ${editor.organizationId} AND id = ${cutOff.confirm}`
      expect(stamps).toEqual([{ locale: null, catalogHash: null }])
    })
  )

  it.effect(
    "an item it created that was edited before the write reaches today's table with the edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | S.SchemaError | StorageUnavailable,
      ImportStore | ItemRowStore | SuggestionStore | SecureRandom.SecureRandom
    > {
      const { cutOff, item, staged } = yield* creating("TWC-0006")
      const untouched = yield* creating("TWC-0007")
      const edited = yield* editedInTheModel({ cutOff, item })
      const finished = yield* finishCutOffConfirm({ cutOff, staged })
      yield* finishCutOffConfirm(untouched)
      expect(finished).toBe(true)
      const kept = yield* storedAs(item.sku)
      expect(fieldsOf(kept)).toEqual(edited)
      expect([kept.aisleLabel, kept.revision]).toEqual([O.some("A-12"), 2])
      const other = yield* storedAs(untouched.item.sku)
      expect(fieldsOf(other)).toEqual(untouched.item)
      expect([other.aisleLabel, other.revision]).toEqual([O.none(), 1])
    })
  )

  it.effect(
    "an item edited after a press that failed keeps the edit when the next press writes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | S.SchemaError | StorageUnavailable,
      ImportStore | ItemRowStore | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const { cutOff, item, staged } = yield* creating("TWC-0010")
      // The model took the first press and its write here failed: a line says so, and the import stays open.
      const line = yield* audit(failedAction.Confirm)
      const said = yield* imports.failed(
        FailedWrite.cases.Confirm.make({
          draft: cutOff.importId,
          confirms: [cutOff.confirm],
          line: Activity.make(Struct.assign(line, { id: ActivityId.make(cutOff.confirm) }))
        })
      )
      expect(said).toBe(true)
      const edited = yield* editedInTheModel({ cutOff, item })
      // The next press comes after the edit, with a later time of its own.
      yield* TestClock.adjust("2 minutes")
      yield* confirm({
        draft: cutOff.importId,
        rows: staged.plan.rows,
        itemIds: [ItemId.make("40000000-0000-4000-8000-000000000010")]
      })
      const kept = yield* storedAs(item.sku)
      expect(fieldsOf(kept)).toEqual(edited)
      expect([kept.aisleLabel, kept.revision]).toEqual([O.some("A-12"), 2])
    })
  )

  it.effect(
    "a confirm finished more than a minute after the press says so, and one finished in time does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const late = yield* creating("TWC-0008")
      yield* TestClock.adjust("30 seconds")
      const inTime = yield* creating("TWC-0009")
      yield* TestClock.adjust("31 seconds")
      yield* finishCutOffConfirm(inTime)
      yield* finishCutOffConfirm(late)
      const said = yield* saidLate(late.cutOff)
      const unsaid = yield* saidLate(inTime.cutOff)
      expect(said).toEqual({
        events: [true],
        lines: [
          {
            actorName: editor.name,
            fact: '{"_tag":"FinishedImport","created":1,"updated":0,"fileName":"fixture.csv"}'
          }
        ]
      })
      expect(unsaid).toEqual({ events: [false], lines: [] })
    })
  )
})
