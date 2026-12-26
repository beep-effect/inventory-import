import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import type { Pending } from "@beep/d1/D1"
import type { D1Shape } from "@beep/d1/D1"
// D1 binds at most 100 values to a statement and takes no text over 2,000,000 bytes, and a file may have 50,000 rows
// (`maxStagedRows`). A confirm's plan holds every row of the file, its outcomes and changed values are written from
// that plan in one batch, and a group act writes a decision for every row. None of them may stop working because the
// file is large: each is done here at that size, on the real SQL and a fresh D1. The items themselves are written one
// by one, so no statement of theirs grows with the file.
import { D1 } from "@beep/d1/D1"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StagedTable, maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
import { BatchWritten, ConfirmedPlan } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportBatchStoreD1 } from "@inventory/catalog-host/ImportBatchStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Models } from "../../src/server/Models.service.ts"
import { TestDatabase, as, modelsDrafting, testAppOn } from "./support/app.ts"
import { emptyPlanOf } from "./support/emptyPlan.ts"
import { marcus } from "./support/members.ts"

/** D1's limit on the values one statement binds, which the local D1 does not hold a statement to. */
const mostBound = 100
/** D1's limit on one bound text, in bytes of UTF-8, which the local D1 does not hold a statement to. */
const longestBound = 2_000_000
const encoder = new TextEncoder()
const bytesOf = (value: unknown): number => (P.isString(value) ? encoder.encode(value).length : 0)

/** One statement, refused as it is built when it binds more values than D1 takes, or a text D1 would not take. */
const boundChecked = <A, E, R>(query: Pending<A, E, R>): Pending<A, E, R> =>
  Effect.tap(query, (built) => {
    const [text, values] = built.statement.compile()
    const longest = A.reduce(values, 0, (most, value) => Math.max(most, bytesOf(value)))
    return values.length > mostBound || longest > longestBound
      ? Effect.die(
          Invariant.make({ message: `${values.length} values bound, the longest ${longest} bytes, by: ${text}` })
        )
      : Effect.void
  })

/** What a test does with each statement of a batch as it is built, before D1 is handed any of them. */
type Checked = <A, E, R>(query: Pending<A, E, R>) => Pending<A, E, R>

/**
 * Each statement of a batch counted as it is built; the tuple keeps the types of the statements as given. The first
 * signature is stated over the second, which is the one checked: it maps in place, so statement `i` stays at `i`, and
 * every test below decodes its answers by position (a batch handed on in another order fails all of them).
 */
function countedEach<const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(input: {
  readonly queries: Queries
  readonly checked: Checked
}): Queries
function countedEach<E, R>(input: {
  readonly queries: ReadonlyArray<Pending<unknown, E, R>>
  readonly checked: Checked
}): ReadonlyArray<Pending<unknown, E, R>> {
  return A.map(input.queries, (query) => input.checked(query))
}

/** D1 as it is, each statement of a batch `checked` first and each batch `around` its own run, told its statements. */
const watchedD1 = (input: {
  readonly checked: Checked
  readonly around: (statements: number) => <A, E, R>(batch: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}) =>
  Layer.effect(
    D1,
    Effect.gen(function* () {
      const d1 = yield* D1
      const batch: D1Shape["batch"] = <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
        queries: Queries
      ) => d1.batch(countedEach({ queries, checked: input.checked })).pipe(input.around(queries.length))
      const run: D1Shape["run"] = d1.run
      return D1.of({ run, batch })
    })
  )

// D1 as it is, refusing a batch with a statement D1 itself would refuse for what it binds, whatever the file.
const CountedD1 = watchedD1({ checked: boundChecked, around: () => (batch) => batch })
/** The stores a confirm's plan and its outcomes go through, as the model Worker has them, on `CountedD1`. */
const ConfirmStores = ImportBatchStoreD1.pipe(
  Layer.provideMerge(ConfirmPlanStoreD1),
  Layer.fresh,
  Layer.provide(CountedD1),
  Layer.provideMerge(TestDatabase)
)

/** The most of each thing D1 limits that `DraftRows`' batches held, and why a batch failed. */
interface Most {
  readonly statements: number
  readonly bound: number
  readonly boundBytes: number
  readonly statementBytes: number
  readonly failed: ReadonlyArray<string>
}
const nothingWritten: Most = { statements: 0, bound: 0, boundBytes: 0, statementBytes: 0, failed: [] }
const most = MutableRef.make(nothingWritten)

/** One statement, its size kept in `most` as it is built. */
const measured: Checked = (query) =>
  Effect.tap(query, (built) =>
    Effect.sync(() => {
      const [text, values] = built.statement.compile()
      MutableRef.update(most, (held) => ({
        ...held,
        bound: Math.max(held.bound, values.length),
        boundBytes: A.reduce(values, held.boundBytes, (longest, value) => Math.max(longest, bytesOf(value))),
        statementBytes: Math.max(held.statementBytes, bytesOf(text))
      }))
    })
  )

// The rows `DraftRows` writes, through the store the model Worker uses on a D1 that keeps what its batches held.
const MeasuredD1 = watchedD1({
  checked: measured,
  around: (statements) => (batch) =>
    Effect.suspend(() => {
      MutableRef.update(most, (held) => ({ ...held, statements: Math.max(held.statements, statements) }))
      return Effect.tapCause(batch, (cause) =>
        Effect.sync(() =>
          MutableRef.update(most, (held) => ({ ...held, failed: A.append(held.failed, Cause.pretty(cause)) }))
        )
      )
    })
})
const GroupApp = DraftStoreD1.pipe(
  Layer.fresh,
  Layer.provide(MeasuredD1),
  Layer.provide(SecureRandom.layerWebCrypto),
  modelsDrafting,
  testAppOn
)

const org = OrganizationId.make("org_prairie")
const at = "2026-11-21T00:00:00.000Z"

const labels = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "List cost"]
const letters = ["A", "B", "C", "D", "E", "F", "G"]
const unitCost = 4
const listCost = 6
const head = StagedHead.make({
  fileName: "large.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(A.zip(labels, letters), ([label, letter], index) => StagedColumn.make({ index, letter, label })),
  notes: []
})
const choices: ReadonlyArray<MappingChoice> = [
  MappingChoice.make({ field: "unitCost", column: O.some(listCost), by: "Person", at: 1 })
]
const moves: ReadonlyArray<ColumnMove> = [
  ColumnMove.make({ field: "unitCost", at: 1, was: O.some(unitCost), column: O.some(listCost), knownFrom: O.none() })
]
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    head: StagedHeadJson,
    choices: MappingChoice.pipe(S.Array, S.fromJsonString),
    moves: ColumnMove.pipe(S.Array, S.fromJsonString)
  }).annotate({ description: "The staged head, choices and moves stored by the fixture." })
) {
  static readonly encodeEffect = S.encodeEffect(Stored)
}

const prefixes = ["AAA", "AAB", "AAC", "AAD", "AAE"]
/** The SKU of the nth row of the file. */
const sku = (n: number): string => {
  const prefix = A.get(prefixes, Math.floor(n / 10_000))
  assertTrue(O.isSome(prefix), "expected a prefix for the generated SKU")
  return `${prefix.value}-${Str.padStart(4, "0")(`${n % 10_000}`)}`
}
const counted: {
  <A>(each: (index: number) => A): (n: number) => ReadonlyArray<A>
  <A>(n: number, each: (index: number) => A): ReadonlyArray<A>
} = dual(2, <A>(n: number, each: (index: number) => A): ReadonlyArray<A> => (n === 0 ? [] : A.makeBy(n, each)))

/**
 * A file of 50,000 rows staged as `id` (row 2 is `AAA-0000`), its unit cost matched by hand to "List cost" at
 * revision 1 (each row reads the same cost there). Its rows are written by SQL, so the test spends its time on the
 * statements it is about.
 */
const seeded = Effect.fn("seeded")(function* (
  id: ImportId
): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const json = yield* Stored.encodeEffect(Stored.make({ head, choices, moves }))
  yield* sql`INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson, rowCount, status,
      createdAt, revision, choicesJson, movesJson)
    VALUES (${id}, ${org}, 'mem_marcus', 'Marcus Oyelaran', 'large.csv', ${json.head}, ${maxStagedRows}, 'Open', ${at},
      1, ${json.choices}, ${json.moves})`
  yield* sql`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ${maxStagedRows})
    INSERT INTO importChunk (organizationId, importId, seq, rowsJson)
    SELECT ${org}, ${id}, i / 500, json_group_array(json_object('rowNumber', i + 2, 'cells', json_array(
      json_object('text', 'AA' || char(65 + i / 10000) || printf('-%04d', i % 10000)),
      json_object('text', 'Oak Crate'), json_object('text', 'packaging'),
      json_object('text', 'EA'), json_object('text', '2'), json_object('text', '10'), json_object('text', '2'))))
    FROM n GROUP BY i / 500`
})

/** How many of the import's decisions are stored, and how many pieces of a write's lists are left behind. */
const savedFor = Effect.fn("savedFor")(function* (
  id: ImportId
): Effect.fn.Return<Array<Array<number>>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const found = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: S.Struct({ n: S.Int, left: S.Int }),
    execute: () => sql`SELECT COUNT(*) AS n,
      (SELECT COUNT(*) FROM importWriteList) AS left FROM importDecision WHERE importId = ${id}`
  })(undefined)
  return A.map(found, (row) => [row.n, row.left])
})

const out = RowDecision.fromFlags({ out: true })

// 500 rows of any of them, 2,200 characters each, are more than D1 takes in one value. Written as JSON, a quote and a
// backslash are two bytes each; "木" is three and "📦" four, as UTF-8.
const heavy: ReadonlyArray<string> = ['"', "\\", "木", "📦"]
const heavyRows = 500
const heavyLength = 2200
const replaced = 1000
const leftOut = 10_000
const written = maxStagedRows - leftOut

/** What a person typed as the nth row's description: a long text on the first rows, `heavyRows` of each character. */
const typedOn = (n: number): string =>
  O.match(A.get(heavy, Math.floor(n / heavyRows)), {
    onNone: () => 'a "quoted" 木 word',
    onSome: Str.repeat(heavyLength)
  })

/** The nth item of the file as a confirm plans it: the first replace a stored item, the last are left out. */
const plannedRow = (n: number): PlannedRow => {
  const place = { rowNumber: n + 2, part: 0, sku: sku(n), name: "Oak Crate" }
  if (n >= written) {
    return PlannedRow.cases.NotImported.make({
      ...place,
      reason: "Left out by you.",
      decidedBy: DecidedBy.cases.Person.make({ name: O.some(marcus.name) })
    })
  }
  const description = typedOn(n)
  const writes = {
    ...place,
    item: ItemFields.make({
      sku: place.sku,
      name: place.name,
      description: O.some(description),
      category: "Packaging",
      uom: "EA",
      unitCost: BigDecimal.fromStringUnsafe("2"),
      quantityOnHand: 10,
      reorderPoint: O.none(),
      stocking: active,
      lotTracked: false,
      tags: [],
      firstReceivedOn: O.none(),
      dimensions: O.none(),
      vendors: []
    }),
    changes: [
      PlannedChange.make({
        change: Change.cases.Typed.make({ field: "description", from: "", to: description }),
        decidedByName: O.some(marcus.name)
      })
    ]
  }
  return n < replaced ? PlannedRow.cases.Update.make(writes) : PlannedRow.cases.Ready.make(writes)
}

/** How much of a confirm is stored: its outcomes of each kind, its changed values, and those holding a long text. */
class Written extends S.Opaque<Written, { readonly brand: unique symbol }>()(
  S.Struct({ created: S.Int, updated: S.Int, notImported: S.Int, changes: S.Int, long: S.Int }).annotate({
    description: "How many rows of each kind an import holds."
  })
) {}

const writtenFor = Effect.fn("writtenFor")(function* (
  id: ImportId
): Effect.fn.Return<ReadonlyArray<Written>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Void,
    Result: Written,
    execute: () => sql`SELECT
      (SELECT COUNT(*) FROM importOutcomeRow WHERE importId = ${id} AND outcome = 'Created') AS created,
      (SELECT COUNT(*) FROM importOutcomeRow WHERE importId = ${id} AND outcome = 'Updated') AS updated,
      (SELECT COUNT(*) FROM importOutcomeRow WHERE importId = ${id} AND outcome = 'NotImported') AS notImported,
      (SELECT COUNT(*) FROM importChangeRow WHERE importId = ${id}) AS changes,
      (SELECT COUNT(*) FROM importChangeRow WHERE importId = ${id}
        AND length(json_extract(change, '$.to')) = ${heavyLength}) AS long`
  })(undefined)
})

layer(ConfirmStores)("a confirm of a file of 50,000 rows", (it) => {
  it.effect(
    "its plan, every outcome and every typed value are written within D1's limits, whatever the texts weigh",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | StorageUnavailable | SqlError.SqlError,
      ImportBatchStore | ConfirmPlanStore | SqlClient.SqlClient
    > {
      const importId = ImportId.make("00000000-0000-4000-8000-0000000000f5")
      const plan = ConfirmId.make("00000000-0000-4000-8000-0000000000f6")
      const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
      const when = DateTime.makeUnsafe(at)
      const staged = StagedConfirmPlan.make(
        Struct.assign(emptyPlanOf({ importId, commandId: plan, digest: "whole-file" }), {
          plan: ConfirmPlan.make({ draft: importId, rows: counted(maxStagedRows, plannedRow) })
        })
      )
      yield* (yield* ConfirmPlanStore).stage({ organizationId: org, plan: staged })
      const store = yield* ImportBatchStore
      yield* store.staged(BatchStaged.make({ place: place(1), importId, organizationId: org, fileName: "large.csv" }))
      yield* store.confirmed(
        BatchConfirmed.make({
          place: place(2),
          importId,
          organizationId: org,
          plan,
          by: marcus.id,
          byName: marcus.name,
          at: when
        })
      )
      yield* store.written(
        BatchWritten.make({
          place: place(3),
          importId,
          plan: ConfirmedPlan.make({ id: plan }),
          at: when,
          done: ItemWriteTotals.make({ created: written - replaced, updated: replaced, skipped: [] })
        })
      )
      const held = yield* writtenFor(importId)
      expect(held).toEqual([
        {
          created: written - replaced,
          updated: replaced,
          notImported: leftOut,
          changes: written,
          long: heavy.length * heavyRows
        }
      ])
    }),
    // The whole file is planned, stored, read back and written, with the slow suite beside it.
    240_000
  )
})

/**
 * The file `seeded` staged, sent back to where an upload is once its last piece arrived and before it is staged: its
 * pieces waiting in `importUploadChunk` and no draft. Staging it is then the app's own, with no piece sent over HTTP.
 */
const uploadedAgain = Effect.fn("uploadedAgain")(function* (
  id: ImportId
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importUpload (id, organizationId, actorId, actorName, requestKey, fileName, headJson, rowCount,
      chunkCount, createdAt)
    SELECT id, organizationId, actorId, actorName, id, fileName, headJson, rowCount,
      (SELECT COUNT(*) FROM importChunk WHERE importId = ${id}), createdAt
    FROM importDraft WHERE id = ${id}`
  yield* sql`INSERT INTO importUploadChunk (organizationId, uploadId, seq, rowCount, rowsJson)
    SELECT organizationId, importId, seq, json_array_length(rowsJson), rowsJson FROM importChunk WHERE importId = ${id}`
  yield* sql`DELETE FROM importChunk WHERE importId = ${id}`
  yield* sql`DELETE FROM importDraft WHERE id = ${id}`
})

/** A read of the database, which lets the host's deliveries run between a test's steps. */
const tick = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`SELECT 1`.pipe(Effect.orDie)
})

/** Runs `effect` while the clock moves on by 25 ms at a time, with a read of the database between. */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.forever))

/** The import's stored decisions once there are `n` of them, or as they are once a batch of `DraftRows` failed. */
const savedOnce = (input: { readonly id: ImportId; readonly n: number }) =>
  savedFor(input.id).pipe(
    Effect.repeat({
      until: (held) =>
        A.isReadonlyArrayNonEmpty(MutableRef.get(most).failed) || A.some(held, ([saved]) => saved === input.n)
    })
  )

/** What `effect` answers, with the milliseconds it took by the machine's clock. */
const timed = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.fn.Return<{ readonly answer: A; readonly millis: number }, E, R> {
  const now = TestClock.withLive(Clock.currentTimeMillis)
  const from = yield* now
  const answer = yield* effect
  const to = yield* now
  return { answer, millis: to - from }
})

/** A line in the run's own output: the tests' console keeps what is logged to itself. */
const printed = (line: string) => Console.log(line).pipe(Effect.provideService(Console.Console, globalThis.console))

const [ImportReview] = Catalog.queries
const reviewText = S.encodeEffect(S.fromJsonString(O.getOrThrow(O.fromUndefinedOr(ImportReview.definition.success))))

layer(GroupApp)("a group act over a file of 50,000 rows", (it) => {
  it.effect(
    "every row is written within D1's limits, and the review that opens on them is measured",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError,
      Models | SqlClient.SqlClient | Scope.Scope
    > {
      const id = ImportId.make("00000000-0000-4000-8000-0000000000d0")
      yield* seeded(id)
      yield* uploadedAgain(id)
      const models = yield* Models
      const server = yield* models.catalogServer
      const member = yield* models.catalogMember
      const headers = R.singleton(actingAsHeader, "mem_marcus")
      const columns = yield* ColumnsText.encodeEffect(
        fieldColumnsOf(matchColumns({ table: StagedTable.make(Struct.assign(head, { rows: [] })), choices: [] }))
      )
      yield* (
        server
          .BeginUpload({ uploadId: id, rows: maxStagedRows, pieces: maxStagedRows / chunkRows }, { headers })
          // Whoever sent the upload stages it, whichever case of this file ran before.
          .pipe(Effect.orDie, as("mem_marcus"))
      )
      const staged = yield* server
        .StageImport(
          { importId: id, fileName: head.fileName, rows: maxStagedRows, columns },
          { commandId: id, headers }
        )
        .pipe(Effect.orDie)
      yield* delivering(member.ImportReview({ importId: id }, { atLeast: staged.commits, headers }).pipe(Effect.orDie))

      // The staging's own batch is not the one this test is about.
      yield* Effect.sync(() => MutableRef.set(most, nothingWritten))
      const rows = yield* GroupRows.encodeEffect([counted(maxStagedRows, (n) => `row-${n + 2}`)])
      const decided = yield* member
        .DecideGroup(
          {
            importId: id,
            step: "leave-out-all",
            opening: 0,
            seen: 0,
            madeOn: 0,
            patch: '[{"kind":"LeaveOut"}]',
            rows,
            count: maxStagedRows,
            label: "Leave out 50,000 rows",
            redoes: O.none(),
            notice: ""
          },
          { headers }
        )
        .pipe(Effect.orDie)
      const saved = yield* savedOnce({ id, n: maxStagedRows }).pipe(delivering, timed)
      const wrote = MutableRef.get(most)
      yield* printed(
        `[measured] DecideGroup over ${maxStagedRows} rows: ${wrote.statements} statements in the largest batch, ` +
          `${wrote.bound} values bound at most, the longest ${wrote.boundBytes} bytes, ` +
          `the longest statement ${wrote.statementBytes} bytes, written in ${saved.millis} ms`
      )
      expect([wrote.failed, saved.answer]).toEqual([[], [[maxStagedRows, 0]]])
      // D1's documented limits (https://developers.cloudflare.com/d1/platform/limits/): 100 bound values a statement,
      // 100,000 bytes of SQL a statement, 2,000,000 bytes a stored value.
      expect(wrote.bound).toBeLessThanOrEqual(mostBound)
      expect(wrote.statementBytes).toBeLessThanOrEqual(100_000)
      expect(wrote.boundBytes).toBeLessThanOrEqual(longestBound)
      // The rows travel in pieces of `chunkRows`, a statement a piece, and the act itself adds a few of its own (its
      // facts, its step, the draft's place, the marker), whatever the number of rows. One statement a row would be over
      // the 10,000 queries D1 allows an invocation by default on the paid plan.
      expect(wrote.statements).toBeLessThanOrEqual(maxStagedRows / chunkRows + 20)

      const review = yield* member
        .ImportReview({ importId: id }, { atLeast: decided.commits, headers })
        .pipe(Effect.orDie, delivering, timed)
      const text = yield* reviewText(review.answer)
      yield* printed(
        `[measured] ImportReview of ${review.answer.decisions.length} decided rows: ${bytesOf(text)} bytes as JSON, ` +
          `read in ${review.millis} ms`
      )
      expect(review.answer.decisions.length).toBe(maxStagedRows)
      expect(A.every(review.answer.decisions, ({ decision }) => RowDecision.equivalence(decision, out))).toBe(true)
    }, Effect.scoped),
    // One file seeded, staged, decided and read twice.
    240_000
  )
})
