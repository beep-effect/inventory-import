/**
 * The DraftRows port exercised on fresh local D1, with the same writes read from its memory twin, and the migrations
 * that carried what the old import tables held, on a database that still has them.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { trailPage } from "@inventory/access-domain/Activity/ActivityTrail.rules"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftCompared, DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { matchedLineId } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { DraftActivity } from "@inventory/catalog-domain/Draft/values/DraftActivity.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftMatchActivity } from "@inventory/catalog-domain/Draft/values/DraftMatchActivity.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import type { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import {
  ActedWrite,
  DraftWrite,
  RemovedWrite,
  ReopenedWrite,
  StagedWrite
} from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { HistoryRow } from "@inventory/catalog-domain/Draft/values/HistoryRow.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import confirmsUnwritten from "../../migrations/20261226081102_confirms_unwritten/migration.sql?raw"
import lateImportLines from "../../migrations/20261226103618_late_import_lines/migration.sql?raw"
import { TestDatabase } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemRowStored } from "./support/itemRows.ts"
import { databaseBefore } from "./support/migrations.ts"

const dana = "mem_dana"
const marcus = "mem_marcus"
const fileName = "draft-rows.csv"
const at = "2026-11-17T00:00:00.000Z"
const org = "org_prairie"
const upload = {
  by: dana,
  action: "UploadedAFile",
  detail: "draft-rows.csv: 2 rows staged, nothing imported yet"
} as const
const reopened = {
  by: marcus,
  action: "ReopenedAnImport",
  detail: "draft-rows.csv: to fix the rows that were not imported"
} as const
const removed = {
  by: dana,
  action: "RemovedAnImport",
  detail: "draft-rows.csv: 2 rows, every item it created had been taken back"
} as const

/** Runs the migration of late lines over the rows a test wrote. */
const lateLinesRun = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* Effect.forEach(Str.split(lateImportLines, "--> statement-breakpoint"), (statement) => sql.unsafe(statement), {
    concurrency: 1,
    discard: true
  })
})

/** The lines of the trail whose id starts with `prefix`, each with the press it tells of. */
const pressesTold = Effect.fnUntraced(function* (
  prefix: string
): Effect.fn.Return<ReadonlyArray<unknown>, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* sql`SELECT id, pressId FROM activity
    WHERE organizationId = ${org} AND id LIKE ${`${prefix}-%`} ORDER BY id`
})

/** An import's draft, confirmed. */
const draftConfirmed = Effect.fnUntraced(function* (
  id: string
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importDraft
    (organizationId, id, actorId, actorName, fileName, headJson, rowCount, status, createdAt)
    VALUES (${org}, ${id}, ${dana}, 'Dana Whitfield', 'ids.csv', '{}', 2, 'Imported', '2026-10-07T08:00:00.000Z')`
})

/** Dana's confirm `id` of the import `of`, in the old table. */
const batch = Effect.fnUntraced(function* (row: {
  readonly of: string
  readonly id: string
  readonly at: string
}): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importBatch (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt)
    VALUES (${org}, ${row.id}, ${row.of}, ${dana}, 'Dana Whitfield', ${row.at})`
})

/** Marcus's take-back `back` of the confirm `id`, in the old table. */
const batchTakenBack = Effect.fnUntraced(function* (row: {
  readonly id: string
  readonly back: string
  readonly at: string
}): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`UPDATE importBatch SET takeBackId = ${row.back}, takenBackById = ${marcus},
    takenBackByName = 'Marcus Lee', takenBackAt = ${row.at} WHERE organizationId = ${org} AND id = ${row.id}`
})

/** Dana's confirm `id` of the import `of`, in the model's table. */
const model = Effect.fnUntraced(function* (row: {
  readonly of: string
  readonly id: string
  readonly at: string
}): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importBatchRow (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt)
    VALUES (${org}, ${row.id}, ${row.of}, ${dana}, 'Dana Whitfield', ${row.at})`
})

/** Dana's take-back `back` of the confirm `id`, in the model's table. */
const modelTakenBack = Effect.fnUntraced(function* (row: {
  readonly id: string
  readonly back: string
  readonly at: string
}): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`UPDATE importBatchRow SET takeBackId = ${row.back}, takeBackChange = 2, takenBackById = ${dana},
    takenBackByName = 'Dana Whitfield', takenBackAt = ${row.at} WHERE organizationId = ${org} AND id = ${row.id}`
})

const rowTwo = RowId.make("row-2")
const rowThree = RowId.make("row-3")
const accept = RowDecision.fromFlags(RowDecisionFlags.make({ accepted: ["uom"] }))
const flags = '{"accepted":["uom"]}'
const firstStep = DecisionStep.cases.Row.make({
  step: "own",
  label: "Accept UOM",
  change: 1,
  row: rowTwo,
  flags,
  inForce: true,
  undone: false,
  undoneAt: 0,
  redo: false
})
const under = UndoLevel.make({ row: rowTwo, next: noLevel, below: "" })
const ownStep = DecisionHistory.make({ by: dana, entry: firstStep, under: O.some(under) })
const groupStep = DecisionHistory.make({
  by: marcus,
  entry: DecisionStep.cases.Group.make({
    step: "group",
    label: "Accept UOM",
    change: 2,
    group: 2,
    inForce: true,
    undone: false,
    undoneAt: 0,
    redo: false
  }),
  under: O.none()
})
const undoneStep = DecisionHistory.make({
  by: dana,
  entry: DecisionStep.cases.Row.make({ ...firstStep, inForce: false, undone: true, undoneAt: 3, redo: true }),
  under: O.none()
})
const part = TakenBack.make({ rowId: rowThree, field: "uom", kind: "Accept", matching: 1, group: O.some(2) })

const scenario = (importId: ImportId) => {
  const draft: {
    (change: number, fields: Partial<DraftWrite>): (seq: number) => DraftWrite
    (seq: number, change: number, fields: Partial<DraftWrite>): DraftWrite
  } = dual(3, (seq: number, change: number, fields: Partial<DraftWrite>): DraftWrite =>
    DraftWrite.make({
      importId,
      place: InputPlace.make({ stream: `Import/${importId}`, seq }),
      at: DraftPlace.make({ change, standing: "Open" }),
      kind: ActedWrite.make({}),
      facts: [],
      decisions: [],
      cleared: [],
      history: [],
      decisionHistory: O.some([]),
      takenBack: [],
      ...fields
    })
  )
  const begun = DraftStart.make({
    organizationId: org,
    fileName,
    needsAtStart: 1,
    activity: DraftUploadActivity.make(upload)
  })
  return {
    begun,
    start: draft(1, 0, {
      kind: StagedWrite.make({ start: begun, fromUpload: false }),
      facts: [DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: "[]" })]
    }),
    act: draft(2, 1, {
      facts: [
        DraftFact.cases.Own.make({
          row: rowTwo,
          act: 1,
          step: "own",
          label: "Accept UOM",
          actor: dana,
          holds: O.some(1),
          by: dana,
          madeOn: 0,
          flags,
          redoes: O.none()
        })
      ],
      decisions: [DecisionRow.make({ row: rowTwo, decision: accept, holds: 1, by: dana })],
      history: [
        HistoryRow.make({
          change: 1,
          step: "own",
          row: rowTwo,
          label: "Accept UOM",
          holds: O.some(1),
          by: dana,
          actor: dana,
          flags,
          madeOn: 0
        })
      ],
      decisionHistory: O.some([ownStep])
    }),
    counted: draft(3, 1, {
      facts: [DraftFact.cases.Counted.make({ group: true, change: 2, redoes: O.none() })],
      decisionHistory: O.some([ownStep])
    }),
    group: draft(1, 1, {
      place: InputPlace.make({ stream: `Group/${importId}/group`, seq: 1 }),
      facts: [
        DraftFact.cases.Group.make({
          step: "group",
          by: marcus,
          change: 2,
          madeOn: 0,
          label: "Accept UOM",
          patch: '{"accepted":["uom"]}',
          rows: '["row-3"]'
        })
      ],
      decisions: [DecisionRow.make({ row: rowThree, decision: accept, holds: 2, by: marcus })],
      decisionHistory: O.some([ownStep])
    }),
    undo: draft(4, 3, {
      facts: [DraftFact.cases.Counted.make({ change: 3, group: false, redoes: O.none() })],
      cleared: [rowTwo],
      decisionHistory: O.some([undoneStep, groupStep])
    }),
    match: draft(5, 4, {
      facts: [DraftFact.cases.Matched.make({ matching: 1, change: 4, columns: "[]" })],
      cleared: [rowThree],
      takenBack: [part, part],
      decisionHistory: O.some([undoneStep, groupStep])
    }),
    close: draft(6, 5, {
      facts: [DraftFact.cases.Stood.make({ change: 5, standing: "Imported" })],
      at: DraftPlace.make({ change: 5, standing: "Imported" })
    }),
    reopen: draft(7, 6, { kind: ReopenedWrite.make({ activity: DraftActivity.make(reopened) }) }),
    remove: draft(8, 7, {
      kind: RemovedWrite.make({ activity: DraftActivity.make(removed) }),
      at: DraftPlace.make({ change: 7, standing: "Removed" })
    })
  }
}

const snapshot = Effect.fn("DraftStoreTest.snapshot")(function* (input: {
  readonly store: DraftStoreShape
  readonly id: ImportId
}): Effect.fn.Return<
  {
    readonly organization: O.Option<string>
    readonly facts: ReadonlyArray<DraftFact>
    readonly compared: DraftCompared
    readonly read: DraftRead
    readonly steps: ReadonlyArray<DecisionStep>
    readonly newestOnly: ReadonlyArray<DecisionStep>
    readonly beforeUndo: ReadonlyArray<DecisionStep>
    readonly colleagueSteps: ReadonlyArray<DecisionStep>
    readonly undo: O.Option<UndoLevel>
    readonly colleagueUndo: O.Option<UndoLevel>
  },
  StorageUnavailable
> {
  const { store, id } = input
  const organization = yield* store.organizationOf(id)
  const facts = yield* store.facts(id)
  const compared = yield* store.compared({ importId: id })
  const read = yield* store.read(id)
  const steps = yield* store.mySteps(id, dana, Infinity, 10)
  const newestOnly = yield* store.mySteps(dana, 100, 1)(id)
  const beforeUndo = yield* store.mySteps(id, dana, 3, 10)
  const colleagueSteps = yield* store.mySteps(id, marcus, 100, 10)
  const undo = yield* store.undoLevel(id, dana, 1)
  const colleagueUndo = yield* store.undoLevel(marcus, 1)(id)
  return { organization, facts, compared, read, steps, newestOnly, beforeUndo, colleagueSteps, undo, colleagueUndo }
})

/** The two group inputs of a scenario in the order they are written: the count first, or the group first. */
const groupInputs = ({
  writes,
  countFirst
}: {
  readonly writes: ReturnType<typeof scenario>
  readonly countFirst: boolean
}): readonly [DraftWrite, DraftWrite] => {
  const group = DraftWrite.make(
    Struct.assign(writes.group, {
      at: DraftPlace.make({ change: countFirst ? 2 : 1, standing: "Open" }),
      decisionHistory: O.some(countFirst ? [ownStep, groupStep] : [ownStep])
    })
  )
  const counted = DraftWrite.make(
    Struct.assign(writes.counted, {
      at: DraftPlace.make({ change: countFirst ? 1 : 2, standing: "Open" }),
      decisionHistory: O.some(countFirst ? [ownStep] : [ownStep, groupStep])
    })
  )
  return countFirst ? [counted, group] : [group, counted]
}

/** The writes the D1 store is sent twice, to show a repeated write changes nothing. */
const writtenTwice = ["row act", "remove"]

/** What a write needs done first, by the write's label: an import is removed once none of its items are left. */
const beforeWrite: R.ReadonlyRecord<
  string,
  (importId: ImportId) => Effect.Effect<void, SqlError.SqlError, SqlClient.SqlClient>
> = {
  remove: Effect.fnUntraced(function* (
    importId: ImportId
  ): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
    const sql = yield* SqlClient.SqlClient
    yield* sql`DELETE FROM itemRow WHERE importId = ${importId}`
  })
}

/** What each write leaves in both stores beyond their being equal, by the write's label. */
const afterWrite: R.ReadonlyRecord<string, (actual: Effect.Success<ReturnType<typeof snapshot>>) => void> = {
  "row act": (actual) => {
    expect(actual.undo).toEqual(O.some(under))
    expect(actual.colleagueUndo).toEqual(O.none())
  },
  "second group input": (actual) => {
    expect(actual.read.place.change).toBe(2)
    expect(A.map(actual.read.decisions, (row) => row.row)).toEqual(["row-2", "row-3"])
  },
  undo: (actual) => {
    expect(actual.beforeUndo).toEqual([])
    expect(A.map(actual.steps, (step) => step.undoneAt)).toEqual([3])
  },
  "match that names one part": (actual) => {
    expect(actual.read.takenBack).toHaveLength(1)
    expect(actual.read.decisions).toEqual([])
  }
}

const draftDatabase = Layer.mergeAll(DraftStoreD1, AuditTrailStoreD1, ImportStoreD1).pipe(
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provideMerge(TestDatabase)
)

/** A database that still holds the old import tables, which the migrations below read. */
const beforeTheDrop = Layer.effectContext(
  databaseBefore("20261226225348_old_import_tables_gone").pipe(Effect.map((database) => database.services))
).pipe(Layer.provide(NodeServices.layer))

layer(draftDatabase)("DraftStore on D1", (it) => {
  it.effect(
    "round-trips the same start, row act, group, undo, match, reopen and removal as the twin",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase> | Scope.Scope
    > {
      const d1 = yield* DraftStore
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const memory = yield* Layer.build(draftRowsMemory)
      const twin = Context.get(memory, DraftStore)
      const { ref } = Context.get(memory, DraftRowsMemory)
      const table = yield* stage(
        new File(
          ["SKU,Name,Category,UOM,Unit Cost\nABC-1234,Bracket,components,EA,1.20\nABC-5555,Clamp,components,EA,2.00"],
          fileName
        )
      )
      const { rows, ...head } = table
      const headJson = yield* StagedHeadJson.encodeEffect(StagedHead.make(head))
      const rowsJson = yield* StagedRow.Collection.FromJson.encodeEffect(rows)

      for (const [order, createdSku] of [
        ["count-first", "MDE-0001"],
        ["group-first", "MDE-0002"]
      ] as const) {
        const generated = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
        const writes = scenario(generated)
        const same = Effect.gen(function* () {
          const actual = yield* snapshot({ store: d1, id: generated })
          const expected = yield* snapshot({ store: twin, id: generated })
          expect(actual).toEqual(expected)
          return actual
        })
        yield* same
        const { start } = writes
        // The legacy upload path owns the staged head and chunks. A projection start on a fresh draft may land first.
        yield* d1.write([start, start])
        yield* twin.write([start])
        yield* same
        yield* sql`UPDATE importDraft SET headJson = ${headJson}, rowCount = ${rows.length}
          WHERE organizationId = ${org} AND id = ${generated}`
        yield* sql`INSERT INTO importChunk (organizationId, importId, seq, rowsJson)
          VALUES (${org}, ${generated}, 0, ${rowsJson})`
        // An item row 2 created: the import's created row, and the one item stored for the organization.
        yield* itemRowStored({
          organizationId: org,
          importId: generated,
          member: dana,
          sku: createdSku,
          name: "Bracket",
          category: "Components",
          unitCost: "1.20",
          version: "v1",
          sourcePart: 0,
          at
        })
        // No cell of the file names it, so it is known by its key alone.
        const { storedItems, versioned, takenKeys } = yield* d1.compared({ importId: generated })
        expect([storedItems, versioned, takenKeys]).toEqual([[], [], [createdSku]])
        const [createdItem] = yield* imports.items(OrganizationId.make(org))
        assertDefined(createdItem)
        yield* Ref.update(ref, (s) =>
          Struct.assign(s, {
            compared: HashMap.set(s.compared, generated, {
              table,
              storedItems: [fieldsOf(createdItem)],
              createdIds: ["row-2"],
              suggestions: []
            })
          })
        )
        yield* same

        const [firstInput, secondInput] = groupInputs({ writes, countFirst: order === "count-first" })
        const cases = [
          ["row act", writes.act],
          ["first group input", firstInput],
          ["second group input", secondInput],
          ["undo", writes.undo],
          ["match that names one part", writes.match],
          ["close", writes.close],
          ["reopen", writes.reopen],
          ["remove", writes.remove]
        ] as const
        for (const [label, write] of cases) {
          yield* R.get(beforeWrite, label).pipe(
            O.match({ onNone: () => Effect.void, onSome: (prepare) => prepare(generated) })
          )
          yield* twin.write([write])
          yield* d1.write(A.contains(writtenTwice, label) ? [write, write] : [write])
          const actual = yield* same
          O.map(R.get(afterWrite, label), (expectation) => expectation(actual))
          if (label === "match that names one part") {
            yield* d1.write([writes.act])
            yield* same
          }
        }

        const markers = yield* sql`SELECT seq FROM projectionMarker
          WHERE organizationId = ${org} AND projection = 'DraftRows' AND importId = ${generated}`
        expect(markers).toHaveLength(9)
        const drafts = yield* sql`SELECT id FROM importDraft WHERE organizationId = ${org} AND id = ${generated}`
        const chunks = yield* sql`SELECT seq FROM importChunk WHERE organizationId = ${org} AND importId = ${generated}`
        const facts = yield* sql`SELECT payload FROM importDraftFact
          WHERE organizationId = ${org} AND importId = ${generated}`
        expect([drafts, chunks, facts]).toEqual([[], [], []])
      }
    })
  )

  it.effect(
    "reads a staged file, stored items, created rows and suggestions from the same organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase> | Scope.Scope
    > {
      const d1 = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const newId = Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const id = yield* newId
      const otherId = yield* newId
      const table = yield* stage(
        new File(["SKU,Name,Category,UOM,Unit Cost\nABC-1234,Bracket,components,EA,1.20"], fileName)
      )
      const { rows, ...head } = table
      const headJson = yield* StagedHeadJson.encodeEffect(StagedHead.make(head))
      const rowsJson = yield* StagedRow.Collection.FromJson.encodeEffect(rows)

      const tenants = [
        { organization: org, id, member: dana, name: "Dana Whitfield" },
        { organization: "org_northline", id: otherId, member: "mem_tom", name: "Tom Becker" }
      ]
      for (const tenant of tenants) {
        const { organization, id, member, name } = tenant
        yield* sql`INSERT INTO importDraft
          (organizationId, id, actorId, actorName, fileName, headJson, rowCount, createdAt)
          VALUES (${organization}, ${id}, ${member}, ${name}, ${fileName}, ${headJson}, 1, ${at})`
        yield* sql`INSERT INTO importChunk (organizationId, importId, seq, rowsJson)
          VALUES (${organization}, ${id}, 0, ${rowsJson})`
      }
      // Ours was created by the second item of our import's row 2; theirs by an import of theirs that is not read here.
      yield* itemRowStored({
        organizationId: org,
        importId: id,
        member: dana,
        sku: "ABC-1234",
        name: "Prairie bracket",
        category: "Components",
        unitCost: "1.20",
        version: "v1",
        sourcePart: 1,
        at
      })
      const elsewhere = yield* newId
      yield* itemRowStored({
        organizationId: "org_northline",
        importId: elsewhere,
        member: "mem_tom",
        sku: "ABC-1234",
        name: "Northline bracket",
        category: "Components",
        unitCost: "1.20",
        version: "v1",
        sourcePart: 0,
        at
      })
      const suggestion = yield* newId
      yield* sql`INSERT INTO importSuggestion (organizationId, id, importId, kind, rowId, rowNumber, field,
          fromValue, toValue, madeBy, confidence, basis, askedById, createdAt)
        VALUES (${org}, ${suggestion}, ${id}, 'Name', 'row-2', 2, 'name', '', 'Bracket',
          'Model', 'Medium', 'From the file', ${dana}, ${at})`
      const { start } = scenario(id)
      yield* d1.write([start])
      const own = yield* d1.compared({ importId: id })
      const other = yield* d1.compared({ importId: otherId })
      expect(own.table).toEqual(O.some(table))
      expect(A.map(own.storedItems, (item) => item.name)).toEqual(["Prairie bracket"])
      expect(own.createdIds).toEqual(["row-2.1"])
      expect(A.map(own.suggestions, (line) => line.id)).toEqual([suggestion])
      expect(A.map(other.storedItems, (item) => item.name)).toEqual(["Northline bracket"])
      expect(other.createdIds).toEqual([])
      expect(other.suggestions).toEqual([])
    })
  )

  it.effect(
    "materializes one finished upload, keeps its pieces in order, and leaves redelivery inert",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase>
    > {
      const d1 = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const id = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const table = yield* stage(
        new File(
          ["SKU,Name,Category,UOM,Unit Cost\nABC-1234,Bracket,components,EA,1.20\nABC-5555,Clamp,components,EA,2.00"],
          fileName
        )
      )
      const { rows, ...head } = table
      const headJson = yield* StagedHeadJson.encodeEffect(StagedHead.make(head))
      yield* sql`INSERT INTO importUpload
        (organizationId, id, actorId, actorName, requestKey, fileName, headJson, rowCount, chunkCount, createdAt)
        VALUES (${org}, ${id}, ${dana}, 'Name when the upload began', ${id}, ${fileName}, ${headJson}, 2, 2, ${at})`
      for (const [seq, row] of A.map(rows, (row, seq) => [seq, row] as const)) {
        const rowsJson = yield* StagedRow.Collection.FromJson.encodeEffect([row])
        yield* sql`INSERT INTO importUploadChunk (organizationId, uploadId, seq, rowCount, rowsJson)
          VALUES (${org}, ${id}, ${seq}, 1, ${rowsJson})`
      }
      const staged = O.some({ organizationId: org, by: dana })
      const before = yield* d1.compared({ importId: id, staging: staged })
      expect(before.table).toEqual(O.some(table))
      const { begun, start } = scenario(id)
      const detail = `Upload ${id}: 2 rows staged, nothing imported yet`
      const transfer = DraftWrite.make(
        Struct.assign(start, {
          kind: StagedWrite.make({
            start: DraftStart.make(
              Struct.assign(begun, { activity: DraftUploadActivity.make(Struct.assign(begun.activity, { detail })) })
            ),
            fromUpload: true
          })
        })
      )
      yield* d1.write([transfer, transfer])
      const after = yield* d1.compared({ importId: id })
      expect(after.table).toEqual(O.some(table))
      const drafts = yield* sql`SELECT fileName, rowCount, draftStanding, needsAtStart FROM importDraft
        WHERE organizationId = ${org} AND id = ${id}`
      expect(drafts).toEqual([{ fileName, rowCount: 2, draftStanding: "Open", needsAtStart: 1 }])
      const uploads = yield* sql`SELECT id FROM importUpload WHERE organizationId = ${org} AND id = ${id}`
      const pieces = yield* sql`SELECT seq FROM importUploadChunk WHERE organizationId = ${org} AND uploadId = ${id}`
      const lines = yield* sql`SELECT actorName FROM activity WHERE organizationId = ${org} AND detail = ${detail}`
      expect([uploads, pieces, lines]).toEqual([[], [], [{ actorName: "Dana Whitfield" }]])

      // A cancellation that already removed the upload leaves no empty draft or upload Activity.
      const cancelled = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const cancelledScenario = scenario(cancelled)
      yield* d1.write([
        DraftWrite.make(
          Struct.assign(cancelledScenario.start, {
            kind: StagedWrite.make({ start: cancelledScenario.begun, fromUpload: true })
          })
        )
      ])
      const absent = yield* d1.read(cancelled)
      expect(absent.start).toEqual(O.none())
    })
  )

  it.effect(
    "snapshots each member's name when writing today's Activity and leaves removal redelivery inert",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase> | Scope.Scope
    > {
      const d1 = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const id = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const { start, reopen: openAgain, remove } = scenario(id)
      const old = yield* sql`SELECT id FROM activity WHERE organizationId = ${org}`
      yield* d1.write([start, start])
      yield* sql`UPDATE member SET name = 'Dana at removal' WHERE organizationId = ${org} AND id = ${dana}`
      yield* d1.write([openAgain, remove, remove])

      // A row created later under the same key is not part of the earlier removal.
      yield* sql`INSERT INTO importDraft
        (organizationId, id, actorId, actorName, fileName, headJson, rowCount, createdAt)
        VALUES (${org}, ${id}, ${dana}, 'Dana at removal', 'replacement.csv', '', 0, ${at})`
      yield* sql`INSERT INTO importChunk (organizationId, importId, seq, rowsJson) VALUES (${org}, ${id}, 0, '[]')`
      yield* d1.write([remove])
      const drafts = yield* sql`SELECT id FROM importDraft WHERE organizationId = ${org} AND id = ${id}`
      const chunks = yield* sql`SELECT seq FROM importChunk WHERE organizationId = ${org} AND importId = ${id}`
      expect(drafts).toEqual([{ id }])
      expect(chunks).toEqual([{ seq: 0 }])
      const current = yield* sql`SELECT id, actorId, actorName, action, detail FROM activity
        WHERE organizationId = ${org} ORDER BY rowid`
      expect(A.map(A.drop(current, old.length), ({ id: _id, ...line }) => line)).toEqual([
        { actorId: dana, actorName: "Dana Whitfield", action: upload.action, detail: upload.detail },
        { actorId: marcus, actorName: "Marcus Oyelaran", action: reopened.action, detail: reopened.detail },
        { actorId: dana, actorName: "Dana at removal", action: removed.action, detail: removed.detail }
      ])
    })
  )
  it.effect(
    "writes a match's Matched a column line once, handed twice, and Activity reads it with the name the match recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase>
    > {
      const d1 = yield* DraftStore
      const trail = yield* AuditTrailStore
      const id = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const { start, match, close } = scenario(id)
      // Every line this test writes says its import, so a line of another test is never counted.
      const detail = `Unit cost reads column E "Unit Cost" in ${id}.csv; took back 1 accepted proposal`
      // The name at the press is not the member record's ("Dana Whitfield"): the line keeps the one recorded.
      const recorded = DraftMatchActivity.make({
        id: O.getOrThrow(matchedLineId({ importId: id, matching: 1 })),
        by: dana,
        byName: "Dana at the press",
        action: "MatchedAColumn",
        detail
      })
      // A match that recorded no name, by a member the record no longer held when DraftRows named it.
      const nameless = DraftMatchActivity.make({
        id: O.getOrThrow(matchedLineId({ importId: id, matching: 2 })),
        by: marcus,
        byName: "A former member",
        action: "MatchedAColumn",
        detail: `Unit cost reads column E "Unit Cost" in ${id}-again.csv`
      })
      const withLine = DraftWrite.make(Struct.assign(match, { matched: [recorded] }))
      yield* d1.write([start])
      yield* d1.write([withLine, withLine])
      // Handed again at another place, the line's own key still holds it to one.
      yield* d1.write([
        DraftWrite.make(Struct.assign(withLine, { place: InputPlace.make({ stream: `Import/${id}`, seq: 50 }) }))
      ])
      yield* d1.write([DraftWrite.make(Struct.assign(close, { matched: [nameless] }))])
      const recent = yield* trail.recent(OrganizationId.make(org))
      const lines = A.filter(
        recent,
        (line) => line.action === "MatchedAColumn" && A.contains([recorded.detail, nameless.detail], line.detail)
      )
      expect(
        A.map(
          A.sort(
            lines,
            Order.mapInput(Order.String, (line: { readonly actorId: string }) => line.actorId)
          ),
          ({ id, actorId, actorName, detail }) => ({ id, actorId, actorName, detail })
        )
      ).toEqual([
        { id: recorded.id, actorId: dana, actorName: "Dana at the press", detail },
        { id: nameless.id, actorId: marcus, actorName: "A former member", detail: nameless.detail }
      ])
    })
  )
  it.effect(
    "lists the lines of one call with the later act first, and keeps the newest where the page ends between them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | AuditTrailStore> {
      const drafts = yield* DraftStore
      const trail = yield* AuditTrailStore
      yield* DateTime.makeUnsafe("2026-12-30T12:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      const organizationId = OrganizationId.make(org)
      const importId = ImportId.make("10000000-0000-4000-8000-000000000012")
      const activity = DraftUploadActivity.make({ by: dana, action: "UploadedAFile", detail: "Fixture uploaded" })
      const start = DraftStart.make({ organizationId, fileName: fileName, needsAtStart: 0, activity })
      const matched = (n: number) =>
        DraftMatchActivity.make({
          id: `20000000-0000-4000-8000-${1000 + n}00000000`,
          by: dana,
          byName: "Dana Whitfield",
          action: "MatchedAColumn",
          detail: `Fixture match ${n}`
        })
      const write = {
        importId,
        facts: [],
        decisions: [],
        cleared: [],
        history: [],
        takenBack: [],
        decisionHistory: O.none()
      }
      const at = (seq: number) => ({
        place: InputPlace.make({ stream: `Import/${importId}`, seq }),
        at: DraftPlace.make({ change: seq - 1, standing: "Open" as const })
      })
      yield* drafts.write([
        DraftWrite.make({ ...write, ...at(1), kind: StagedWrite.make({ start, fromUpload: false }) }),
        DraftWrite.make({ ...write, ...at(2), kind: ActedWrite.make({}), matched: [matched(0)] }),
        DraftWrite.make({
          ...write,
          ...at(3),
          kind: ActedWrite.make({}),
          matched: A.map(A.range(1, trailPage - 1), matched)
        })
      ])
      const whole = yield* trail.recent(organizationId)
      const newest = A.map(A.range(0, trailPage - 1), (n) => `Fixture match ${trailPage - 1 - n}`)
      expect(A.map(whole, (line) => line.detail)).toEqual(newest)
      yield* drafts.write([
        DraftWrite.make({ ...write, ...at(4), kind: ActedWrite.make({}), matched: [matched(trailPage)] })
      ])
      const next = yield* trail.recent(organizationId)
      expect(A.map(next, (line) => line.detail)).toEqual([
        `Fixture match ${trailPage}`,
        ...A.take(newest, trailPage - 1)
      ])
    })
  )
})

layer(beforeTheDrop, { timeout: "60 seconds" })("the migrations that read the old import tables", (it) => {
  it.effect(
    "the migration closes a draft closed before the model kept its standing, and leaves one the model has closed or moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | Cause.NoSuchElementError,
      SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const drafts = [
        { id: "migrated-1-open", status: "Open", standing: "Open", draftChange: 0 },
        { id: "migrated-2-imported", status: "Imported", standing: "Open", draftChange: 0 },
        { id: "migrated-3-taken-back", status: "TakenBack", standing: "Open", draftChange: 0 },
        // The model reopened it, and D1's status has not followed.
        { id: "migrated-4-moved", status: "TakenBack", standing: "Open", draftChange: 3 },
        // Already removed: it must not come back as an import taken back.
        { id: "migrated-5-removed", status: "TakenBack", standing: "Removed", draftChange: 0 }
      ]
      for (const draft of drafts) {
        yield* sql`INSERT INTO importDraft
          (organizationId, id, actorId, actorName, fileName, headJson, rowCount, status, createdAt, draftStanding,
            draftChange)
          VALUES (${org}, ${draft.id}, ${dana}, 'Dana Whitfield', ${fileName}, '{}', 0, ${draft.status}, ${at},
            ${draft.standing}, ${draft.draftChange})`
      }
      // The database already holds the migration's index: only the statement that writes rows is run again.
      const update = yield* Effect.fromOption(
        A.findFirst(Str.split(confirmsUnwritten, "--> statement-breakpoint"), Str.includes("UPDATE"))
      )
      yield* sql.unsafe(update)
      const standing = yield* sql`SELECT draftStanding FROM importDraft
        WHERE organizationId = ${org} AND id LIKE 'migrated-%' ORDER BY id`
      expect(standing).toEqual([
        { draftStanding: "Open" },
        { draftStanding: "Imported" },
        { draftStanding: "TakenBack" },
        { draftStanding: "Open" },
        { draftStanding: "Removed" }
      ])
    })
  )
  it.effect(
    "the migration of late lines loses no line, and gives each line of the trail that has none the press it tells of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const pressed = "2026-10-05T09:00:00.000Z"
      const backAt = "2026-10-05T10:00:00.000Z"
      const counts = `'fileName', 'late.csv', 'created', 2, 'updated', 0`
      const undone = `'fileName', 'late.csv', 'removed', 2, 'restored', 0, 'kept', 0`
      yield* sql`INSERT INTO importDraft
        (organizationId, id, actorId, actorName, fileName, headJson, rowCount, status, createdAt)
        VALUES (${org}, 'late-kept', ${dana}, 'Dana Whitfield', 'late.csv', '{}', 2, 'TakenBack', ${pressed})`
      // One import whose confirm the old `importBatch` still holds, and one removed: only the model's tables hold its press.
      yield* sql`INSERT INTO importBatch
        (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt, takeBackId, takenBackById,
          takenBackByName, takenBackAt)
        VALUES (${org}, 'late-press', 'late-kept', ${dana}, 'Dana Whitfield', ${pressed}, 'late-back-d1', ${marcus},
          'Marcus Lee', ${backAt})`
      yield* sql`INSERT INTO importBatchRow
        (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt, takeBackId, takeBackChange,
          takenBackById, takenBackByName, takenBackAt)
        VALUES (${org}, 'late-press', 'late-kept', ${dana}, 'Dana Whitfield', ${pressed}, 'late-back-model', 2,
          ${marcus}, 'Marcus Lee', ${backAt}),
          (${org}, 'late-gone-press', 'late-gone', ${dana}, 'Dana Whitfield', '2026-10-06T09:00:00.000Z',
          'late-gone-back', 2, ${marcus}, 'Marcus Lee', '2026-10-06T10:00:00.000Z')`
      yield* sql.unsafe(`INSERT INTO importLineRow
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId, operator)
        VALUES ('${org}', 'late-line-1', '${dana}', 'Dana Whitfield', 'Imported', '', '2026-10-06T09:00:04.000Z',
          json_object('_tag', 'Imported', ${counts}), 'late-gone-press', 'Olu Support'),
          ('${org}', 'late-line-2', '${marcus}', 'Marcus Lee', 'TookBack', '', '2026-10-06T10:00:04.000Z',
          json_object('_tag', 'TookBack', ${undone}), 'late-gone-back', NULL)`)
      yield* sql.unsafe(`INSERT INTO activity
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
        ('${org}', 'late-1-confirm', '${dana}', 'Dana Whitfield', 'Imported', '', '${pressed}', NULL, NULL),
        ('${org}', 'late-2-back', '${marcus}', 'Marcus Lee', 'TookBack', '', '${backAt}', NULL, NULL),
        ('${org}', 'late-3-has-one', '${dana}', 'Dana Whitfield', 'Imported', '', '${pressed}', NULL, 'its-own'),
        ('${org}', 'late-4-gone', '${dana}', 'Dana Whitfield', 'Imported', '', '2026-10-06T09:00:01.500Z',
          json_object('_tag', 'Imported', ${counts}), NULL),
        ('${org}', 'late-5-gone-back', '${marcus}', 'Marcus Lee', 'TookBack', '', '2026-10-06T10:00:01.500Z',
          json_object('_tag', 'TookBack', ${undone}), NULL),
        ('${org}', 'late-6-other-file', '${dana}', 'Dana Whitfield', 'Imported', '', '2026-10-06T09:00:01.500Z',
          json_object('_tag', 'Imported', 'fileName', 'other.csv', 'created', 2, 'updated', 0), NULL),
        ('${org}', 'late-7-upload', '${dana}', 'Dana Whitfield', 'UploadedAFile', 'late.csv', '${pressed}', NULL, NULL)`)
      const lines = sql`SELECT * FROM importLineRow WHERE organizationId = ${org} ORDER BY id`
      const before = yield* lines
      const told = [
        { id: "late-1-confirm", pressId: "late-press" },
        { id: "late-2-back", pressId: "late-back-model" },
        { id: "late-3-has-one", pressId: "its-own" },
        { id: "late-4-gone", pressId: "late-gone-press" },
        { id: "late-5-gone-back", pressId: "late-gone-back" },
        { id: "late-6-other-file", pressId: null },
        { id: "late-7-upload", pressId: null }
      ]
      // Run a second time, it changes nothing.
      for (const _ of ["first", "second"]) {
        yield* lateLinesRun
        const linesAfter = yield* lines
        const pressesAfter = yield* pressesTold("late")
        expect(linesAfter).toEqual(before)
        expect(pressesAfter).toEqual(told)
      }
    })
  )
  it.effect(
    "the migration of late lines ties a press held under two ids to the model's, and leaves a line two presses fit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const day = "2026-10-07"
      const undone = `'fileName', 'ids.csv', 'removed', 3, 'restored', 0, 'kept', 0`
      yield* Effect.forEach(["ids-one", "ids-two", "ids-again"], draftConfirmed, { concurrency: 1 })
      // Held under two ids, and its take-back finished two days later by somebody else.
      yield* batch({ of: "ids-one", id: "ids-one-d1", at: `${day}T09:00:00.000Z` })
      yield* batchTakenBack({ id: "ids-one-d1", back: "ids-one-back-d1", at: "2026-10-09T09:00:00.000Z" })
      yield* model({ of: "ids-one", id: "ids-one-model", at: `${day}T08:59:30.000Z` })
      yield* modelTakenBack({ id: "ids-one-model", back: "ids-one-model-back", at: `${day}T10:00:00.000Z` })
      // Two presses of the model fit one confirm.
      yield* batch({ of: "ids-two", id: "ids-two-d1", at: `${day}T09:00:00.000Z` })
      yield* model({ of: "ids-two", id: "ids-two-first", at: `${day}T08:59:30.000Z` })
      yield* model({ of: "ids-two", id: "ids-two-second", at: `${day}T08:59:40.000Z` })
      // Confirmed again after a take-back: the model's press is a later one, not this.
      yield* batch({ of: "ids-again", id: "ids-again-d1", at: `${day}T09:00:00.000Z` })
      yield* batchTakenBack({ id: "ids-again-d1", back: "ids-again-back-d1", at: `${day}T09:10:00.000Z` })
      yield* model({ of: "ids-again", id: "ids-again-model", at: `${day}T09:20:00.000Z` })
      // Removed since: only the model's tables know the import.
      yield* model({ of: "ids-gone", id: "ids-gone-model", at: `${day}T09:00:00.000Z` })
      yield* modelTakenBack({ id: "ids-gone-model", back: "ids-gone-model-back", at: `${day}T10:00:00.000Z` })
      yield* sql.unsafe(`INSERT INTO importLineRow
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId)
        VALUES ('${org}', 'ids-line', '${dana}', 'Dana Whitfield', 'TookBack', '', '${day}T10:00:04.000Z',
          json_object('_tag', 'TookBack', ${undone}), 'ids-gone-model-back')`)
      yield* sql.unsafe(`INSERT INTO activity
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
        ('${org}', 'ids-1-confirm', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T09:00:00.000Z', NULL,
          'ids-one-d1'),
        ('${org}', 'ids-2-back', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '2026-10-09T09:00:00.000Z', NULL,
          NULL),
        ('${org}', 'ids-3-two-fit', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T09:00:00.000Z', NULL,
          'ids-two-d1'),
        ('${org}', 'ids-4-again', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T09:00:00.000Z', NULL,
          'ids-again-d1'),
        ('${org}', 'ids-5-gone-back', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '2026-10-10T09:00:00.000Z',
          json_object('_tag', 'FinishedTakeBack', ${undone}), NULL)`)
      // Run a second time, it changes nothing.
      for (const _ of ["first", "second"]) {
        yield* lateLinesRun
        const presses = yield* pressesTold("ids")
        expect(presses).toEqual([
          { id: "ids-1-confirm", pressId: "ids-one-model" },
          { id: "ids-2-back", pressId: "ids-one-model-back" },
          { id: "ids-3-two-fit", pressId: "ids-two-d1" },
          { id: "ids-4-again", pressId: "ids-again-d1" },
          { id: "ids-5-gone-back", pressId: "ids-gone-model-back" }
        ])
      }
    })
  )
  it.effect(
    "the migration of late lines leaves a press both tables hold to its own line, and ties a doubled one past it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const day = "2026-10-12"
      const counts = `'fileName', 'own.csv', 'created', 4, 'updated', 0`
      const undone = `'fileName', 'own.csv', 'removed', 4, 'restored', 0, 'kept', 0`
      const usual = `'fileName', 'usual.csv', 'removed', 4, 'restored', 0, 'kept', 0`
      const cut = `'fileName', 'cut.csv', 'removed', 4, 'restored', 0, 'kept', 0`
      yield* Effect.forEach(
        [
          "own-lost",
          "own-twice",
          "own-back-lost",
          "own-back-twice",
          "own-living",
          "own-usual",
          "own-refused",
          "own-cut",
          "own-cut-too"
        ],
        draftConfirmed,
        { concurrency: 1 }
      )
      const both = Effect.fnUntraced(function* (
        row: Parameters<typeof batch>[0]
      ): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
        yield* batch(row)
        yield* model(row)
      })
      const bothTakenBack = Effect.fnUntraced(function* (
        row: Parameters<typeof batchTakenBack>[0]
      ): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
        yield* batchTakenBack(row)
        yield* modelTakenBack(row)
      })
      // The model never took the first confirm. Twenty minutes later the import was confirmed again, as usual.
      yield* batch({ of: "own-lost", id: "own-lost-first", at: `${day}T09:00:00.000Z` })
      yield* both({ of: "own-lost", id: "own-lost-second", at: `${day}T09:20:00.000Z` })
      // A usual confirm, and within the hour one held under two ids.
      yield* both({ of: "own-twice", id: "own-twice-first", at: `${day}T09:00:00.000Z` })
      yield* batch({ of: "own-twice", id: "own-twice-d1", at: `${day}T09:30:00.000Z` })
      yield* model({ of: "own-twice", id: "own-twice-model", at: `${day}T09:29:30.000Z` })
      // Each was confirmed and taken back as usual, and confirmed again. The model never took the second take-back of
      // the one, and holds that of the other under an id of its own.
      for (const of of ["own-back-lost", "own-back-twice"]) {
        yield* both({ of, id: `${of}-first`, at: `${day}T09:00:00.000Z` })
        yield* bothTakenBack({ id: `${of}-first`, back: `${of}-first-back`, at: `${day}T09:10:00.000Z` })
        yield* both({ of, id: `${of}-second`, at: `${day}T11:00:00.000Z` })
        yield* batchTakenBack({ id: `${of}-second`, back: `${of}-d1`, at: `${day}T11:40:00.000Z` })
      }
      yield* modelTakenBack({ id: "own-back-twice-second", back: "own-back-twice-model", at: `${day}T11:30:00.000Z` })
      // Still there, confirmed and taken back under two ids each. A removed import had the same file and counts.
      yield* batch({ of: "own-living", id: "own-living-d1", at: `${day}T14:00:00.000Z` })
      yield* batchTakenBack({ id: "own-living-d1", back: "own-living-back-d1", at: `${day}T15:00:00.000Z` })
      yield* model({ of: "own-living", id: "own-living-model", at: `${day}T13:59:30.000Z` })
      yield* modelTakenBack({ id: "own-living-model", back: "own-living-back-model", at: `${day}T14:59:30.000Z` })
      // Still there, and taken back as usual: only the model's line tells of it. A removed import had the same file and
      // counts, and its take-back was finished days later.
      yield* both({ of: "own-usual", id: "own-usual-press", at: `${day}T14:00:00.000Z` })
      yield* bothTakenBack({ id: "own-usual-press", back: "own-usual-back", at: `${day}T16:00:00.000Z` })
      // The model refused the first take-back. Confirmed again, the second one took back both confirms there.
      yield* both({ of: "own-refused", id: "own-refused-first", at: `${day}T09:00:00.000Z` })
      yield* batchTakenBack({ id: "own-refused-first", back: "own-refused-back", at: `${day}T09:20:00.000Z` })
      yield* both({ of: "own-refused", id: "own-refused-second", at: `${day}T11:00:00.000Z` })
      yield* bothTakenBack({ id: "own-refused-second", back: "own-refused-later", at: `${day}T12:10:00.000Z` })
      yield* modelTakenBack({ id: "own-refused-first", back: "own-refused-later", at: `${day}T12:10:00.000Z` })
      // A confirm held under two ids and a usual one, taken back by the model, cut off, and finished under an id of its
      // own. A removed import had the same file and counts as the second of these imports.
      for (const { of, finished } of [
        { of: "own-cut", finished: `${day}T13:20:00.000Z` },
        { of: "own-cut-too", finished: `${day}T13:25:00.000Z` }
      ]) {
        yield* batch({ of, id: `${of}-first-d1`, at: `${day}T09:00:00.000Z` })
        yield* model({ of, id: `${of}-first-model`, at: `${day}T08:59:30.000Z` })
        yield* both({ of, id: `${of}-second`, at: `${day}T11:40:00.000Z` })
        for (const id of [`${of}-first-model`, `${of}-second`]) {
          yield* modelTakenBack({ id, back: `${of}-back-model`, at: `${day}T12:40:00.000Z` })
        }
        for (const id of [`${of}-first-d1`, `${of}-second`]) {
          yield* batchTakenBack({ id, back: `${of}-back-d1`, at: finished })
        }
      }
      yield* model({ of: "own-gone", id: "own-gone-press", at: `${day}T12:00:00.000Z` })
      yield* modelTakenBack({ id: "own-gone-press", back: "own-gone-back", at: `${day}T13:00:00.000Z` })
      yield* sql.unsafe(`INSERT INTO importLineRow
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
        ('${org}', 'own-line-1', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T13:59:34.000Z',
          json_object('_tag', 'Imported', ${counts}), 'own-living-model'),
        ('${org}', 'own-line-2', '${dana}', 'Dana Whitfield', 'TookBack', '', '${day}T14:59:34.000Z',
          json_object('_tag', 'TookBack', ${undone}), 'own-living-back-model'),
        ('${org}', 'own-line-3', '${dana}', 'Dana Whitfield', 'TookBack', '', '${day}T16:00:04.000Z',
          json_object('_tag', 'TookBack', ${usual}), 'own-usual-back'),
        ('${org}', 'own-line-4', '${dana}', 'Dana Whitfield', 'TookBack', '', '${day}T13:00:04.000Z',
          json_object('_tag', 'TookBack', ${cut}), 'own-gone-back')`)
      yield* sql.unsafe(`INSERT INTO activity
        (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
        ('${org}', 'own-1-lost', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T09:00:00.000Z', NULL,
          'own-lost-first'),
        ('${org}', 'own-2-twice', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T09:30:00.000Z', NULL,
          'own-twice-d1'),
        ('${org}', 'own-3-back-lost', '${marcus}', 'Marcus Lee', 'TookBack', '', '${day}T11:40:00.000Z', NULL,
          'own-back-lost-d1'),
        ('${org}', 'own-4-back-twice', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '${day}T11:40:00.000Z', NULL,
          'own-back-twice-d1'),
        ('${org}', 'own-5-living', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T14:00:00.000Z', NULL,
          'own-living-d1'),
        ('${org}', 'own-6-living-back', '${marcus}', 'Marcus Lee', 'TookBack', '', '${day}T15:00:00.000Z', NULL,
          'own-living-back-d1'),
        ('${org}', 'own-7-gone', '${dana}', 'Dana Whitfield', 'Imported', '', '${day}T14:10:00.000Z',
          json_object('_tag', 'Imported', ${counts}), NULL),
        ('${org}', 'own-8-gone-back', '${dana}', 'Dana Whitfield', 'TookBack', '', '${day}T15:10:00.000Z',
          json_object('_tag', 'TookBack', ${undone}), NULL),
        ('${org}', 'own-9-gone-late', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '2026-10-14T09:00:00.000Z',
          json_object('_tag', 'FinishedTakeBack', ${usual}), NULL),
        ('${org}', 'own-late-1-refused', '${marcus}', 'Marcus Lee', 'TookBack', '', '${day}T09:20:00.000Z', NULL, NULL),
        ('${org}', 'own-late-2-taken', '${marcus}', 'Marcus Lee', 'TookBack', '', '${day}T12:10:00.000Z', NULL, NULL),
        ('${org}', 'own-late-3-cut', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '${day}T13:20:00.000Z', NULL,
          NULL),
        ('${org}', 'own-late-4-cut-too', '${marcus}', 'Marcus Lee', 'FinishedTakeBack', '', '${day}T13:25:00.000Z',
          json_object('_tag', 'FinishedTakeBack', ${cut}), NULL)`)
      // Run a second time, it changes nothing.
      for (const _ of ["first", "second"]) {
        yield* lateLinesRun
        const presses = yield* pressesTold("own")
        expect(presses).toEqual([
          { id: "own-1-lost", pressId: "own-lost-first" },
          { id: "own-2-twice", pressId: "own-twice-model" },
          { id: "own-3-back-lost", pressId: "own-back-lost-d1" },
          { id: "own-4-back-twice", pressId: "own-back-twice-model" },
          { id: "own-5-living", pressId: "own-living-model" },
          { id: "own-6-living-back", pressId: "own-living-back-model" },
          { id: "own-7-gone", pressId: null },
          { id: "own-8-gone-back", pressId: null },
          { id: "own-9-gone-late", pressId: null },
          { id: "own-late-1-refused", pressId: "own-refused-back" },
          { id: "own-late-2-taken", pressId: "own-refused-later" },
          { id: "own-late-3-cut", pressId: "own-cut-back-model" },
          { id: "own-late-4-cut-too", pressId: "own-cut-too-back-model" }
        ])
      }
    })
  )
})
