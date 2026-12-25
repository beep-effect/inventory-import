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
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import type { Pending } from "@beep/d1/D1"
import type { D1Shape } from "@beep/d1/D1"
// D1 binds at most 100 values to a statement, and a file may have 50,000 rows (`maxStagedRows`). A match and a confirm
// write, inside their own batch, everything they decided: every item, every outcome and every changed value of the
// file. A confirm finished later also checks there everything its judgement read: every SKU of the file, the items
// stored under them, the import's created rows and its suggestions. None of them may stop working because the file is
// large: each is done here at that size, on the real SQL and a fresh D1. The rows are written by SQL, so the tests
// spend their time on the statements they are about.
import { D1 } from "@beep/d1/D1"
import * as English from "@beep/locale/English"
import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { DraftBusy, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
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
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { ItemsAsRead, noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, modelsDrafting, testAppAround, testAppOn } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { marcus } from "./support/members.ts"

/** The most values a statement of a match or a confirm binds (the store's own arithmetic, beside its lists). */
const mostBound = 32
/** D1's limit on one bound text, in bytes of UTF-8, which the local D1 does not hold a statement to. */
const longestBound = 2_000_000
const encoder = new TextEncoder()
const bytesOf = (value: unknown): number => (P.isString(value) ? encoder.encode(value).length : 0)

/** One statement, refused as it is built when it binds more than the store says any does, or a text D1 would not take. */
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

// D1 as it is, refusing a batch with a statement that binds more than the store says any does, whatever the file, or a
// text of more bytes than D1 takes.
const CountedD1 = watchedD1({ checked: boundChecked, around: () => (batch) => batch })
const App = testAppAround(ImportStoreD1.pipe(Layer.fresh, Layer.provide(CountedD1)))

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

/** The id the seeding gives the nth item, and the SKU of the nth row of the file. */
const itemId = (n: number): ItemId => ItemId.make(`00000000-0000-4000-8000-${Str.padStart(12, "0")(`${n}`)}`)
const prefixes = ["AAA", "AAB", "AAC", "AAD", "AAE"]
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
 * revision 1 (each row reads the same cost there), and the first `stored` of its SKUs in the organization already.
 */
const seeded: {
  (stored: number): (id: ImportId) => Effect.Effect<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
  (id: ImportId, stored: number): Effect.Effect<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient>
} = dual(
  2,
  Effect.fn("seeded")(function* (
    id: ImportId,
    stored: number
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
    // The import the stored items came from, and its confirm.
    const from = `${Str.slice(0, 35)(id)}f`
    yield* sql`INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson, rowCount, status,
      createdAt)
    VALUES (${from}, ${org}, 'mem_marcus', 'Marcus Oyelaran', 'stocked.csv', ${json.head}, 0, 'Imported', ${at})`
    yield* sql`INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt)
    VALUES (${from}, ${org}, ${from}, 'mem_marcus', 'Marcus Oyelaran', ${at})`
    yield* sql`WITH RECURSIVE n(i) AS (SELECT 0 WHERE ${stored} > 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ${stored})
    INSERT INTO item (id, organizationId, sku, skuKey, name, category, uom, unitCost, quantityOnHand, importId, batchId,
      sourceRow, createdById, createdBy, createdAt)
    SELECT printf('00000000-0000-4000-8000-%012d', i), ${org}, 'AA' || char(65 + i / 10000) || printf('-%04d', i % 10000),
      'AA' || char(65 + i / 10000) || printf('-%04d', i % 10000),
      'Oak Crate', 'Packaging', 'EA', '1', 10, ${from}, ${from}, i + 2, 'mem_marcus', 'Marcus Oyelaran', ${at} FROM n`
  })
)

/** How much of a confirm is stored: the items and changed values of one description, every outcome and decision. */
class Written extends S.Opaque<Written, { readonly brand: unique symbol }>()(
  S.Struct({ items: S.Int, changes: S.Int, outcomes: S.Int, decisions: S.Int }).annotate({
    description: "How many rows of each kind an import holds."
  })
) {}

/**
 * What a confirm left of an import: the organization's items of this description, the import's changed values that read
 * it, its outcomes and its decisions. The items are counted in the organization, because a replaced item stays under
 * the import that created it.
 */
const writtenFor = Effect.fn("writtenFor")(function* (input: {
  readonly id: ImportId
  readonly description: string
}): Effect.fn.Return<ReadonlyArray<Written>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const { id, description } = input
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Void,
    Result: Written,
    execute: () => sql`SELECT
      (SELECT COUNT(*) FROM item WHERE organizationId = ${org} AND description = ${description}) AS items,
      (SELECT COUNT(*) FROM importChange WHERE importId = ${id} AND toValue = ${description}) AS changes,
      (SELECT COUNT(*) FROM importOutcome WHERE importId = ${id}) AS outcomes,
      (SELECT COUNT(*) FROM importDecision WHERE importId = ${id}) AS decisions`
  })(undefined)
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
/** A decision as `importDecision.decisionJson` holds it. */
const decisionJson = S.encodeEffect(S.fromJsonString(RowDecision))

/** The nth item of the file as a confirm writes it, its description typed by a person where the file gave none. */
const typedRow: {
  (description: string): (n: number) => PlannedRow
  (n: number, description: string): PlannedRow
} = dual(2, (n: number, description: string): PlannedRow =>
  PlannedRow.cases.Ready.make({
    rowNumber: n + 2,
    part: 0,
    sku: sku(n),
    name: "Oak Crate",
    item: ItemFields.make({
      sku: sku(n),
      name: "Oak Crate",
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
  })
)

// 500 rows of any of them are more than D1 takes in one value. Written as JSON, a quote and a backslash are two bytes
// each; "木" is three and "📦" four, as UTF-8.
const heavy: ReadonlyArray<readonly [string, string]> = [
  ["quotes", '"'],
  ["backslashes", "\\"],
  ["letters of three bytes", "木"],
  ["characters of four bytes", "📦"]
]

layer(App)("a confirm of long typed values whose bytes are more than their characters", (it) => {
  for (const [index, [name, text]] of A.map(heavy, (one, index) => [index, one] as const)) {
    it.effect(
      `2,000 rows with 2,200 ${name} typed on each: every piece fits, and all are confirmed`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | SqlError.SqlError | StorageUnavailable,
        ImportStore | SqlClient.SqlClient
      > {
        const id = ImportId.make(`00000000-0000-4000-8000-0000000000${index + 1}1`)
        yield* seeded(id, index === 0 ? 1 : 0)
        const store = yield* ImportStore
        const at = yield* DateTime.now
        const draftNow = Effect.map(store.find(id, org), (draft) => {
          const valueOption = draft
          assertTrue(O.isSome(valueOption), "expected value to be present")
          const value = valueOption.value
          return value
        })
        const description = Str.repeat(2200)(text)
        // Each import's items are its own: SKUs no import before it stored.
        const from = 1 + index * 2000
        const rows = counted(2000, (n) => typedRow(from + n, description))
        const draft = yield* draftNow
        const confirmed = yield* store.commit(
          ConfirmWrite.make({
            line: "WithTheWrite",
            finishedLate: O.none(),
            stamp: O.some(stampFor(English.words.tag)),
            draft: id,
            fileName: "large.csv",
            confirm: ConfirmId.make(`00000000-0000-4000-8000-0000000000${index + 1}2`),
            expected: draft.revision,
            plan: ConfirmPlan.make({ draft: id, rows }),
            itemIds: counted(2000, (n) => itemId(from + n)),
            read: noItemsRead,
            audit: Activity.make({
              id: ActivityId.make(`00000000-0000-4000-8000-0000000000${index + 1}3`),
              organizationId: org,
              actorId: marcus.id,
              actorName: marcus.name,
              action: "ImportedItems",
              detail: "",
              agent: O.none(),
              createdAt: at
            })
          })
        )
        const held = yield* writtenFor({ id, description })
        expect([confirmed.kind, held]).toEqual([
          "Confirmed",
          [{ items: 2000, changes: 2000, outcomes: 2000, decisions: 0 }]
        ])
      })
    )
  }
})

layer(App)("a confirm that writes every row of a file of 50,000", (it) => {
  it.effect(
    "items created and replaced, rows left out, values typed: each is stored, and counted as stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | ImportNotFound
      | DraftBusy
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | SqlError.SqlError,
      ImportStore | SqlClient.SqlClient | TestApiNeeds<"imports">
    > {
      const id = ImportId.make("00000000-0000-4000-8000-0000000000f5")
      const replaced = 1000
      const leftOut = 10_000
      yield* seeded(id, replaced)
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      // The first rows replace their stored item, the last are left out, and every row typed on has a long description
      // whose bytes are more than its characters. Each is written by SQL, as the draft is.
      const description = 'a "quoted" 木 word'
      const typed = RowDecision.fromFlags({ edits: { description } })
      const replacing = RowDecision.fromFlags({ stored: "Replace", edits: { description } })
      const sql = yield* SqlClient.SqlClient
      const json = yield* Effect.all(
        {
          replacing: decisionJson(replacing),
          typed: decisionJson(typed),
          out: decisionJson(out)
        },
        { concurrency: 1 }
      )
      yield* sql`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ${maxStagedRows})
        INSERT INTO importDecision (organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt)
        SELECT ${org}, ${id}, 'row-' || (i + 2),
          CASE WHEN i < ${replaced} THEN ${json.replacing} WHEN i >= ${maxStagedRows - leftOut} THEN ${json.out}
            ELSE ${json.typed} END,
          'mem_marcus', 'Marcus Oyelaran', ${at}
        FROM n`
      // Written through the store, on the review and the plan of the whole file: a draft written by SQL is one the
      // catalog's model has no record of, whose confirm the site refuses.
      const done = yield* confirmedBeforeTheModel({ id, member: marcus })
      expect(done.kind).toBe("Confirmed")
      const confirmed = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(as("mem_marcus"))
      const resultOption = confirmed.result
      assertTrue(O.isSome(resultOption), "expected result to be present")
      const result = resultOption.value
      const written = maxStagedRows - leftOut
      expect([result.created, result.updated, result.already, result.notImported]).toEqual([
        written - replaced,
        replaced,
        0,
        leftOut
      ])
      const stored = yield* writtenFor({ id, description })
      expect(stored).toEqual([{ items: written, changes: written, outcomes: maxStagedRows, decisions: maxStagedRows }])
    }),
    // The whole file is reviewed and written, and the slow suite runs beside it. Measured runtimes were 56 to 59 s alone
    // on 64 cores, and 59 to 119 s in 41 passing CI runs, the whole file slower or faster together with the runner;
    // two runs timed out at the old 120 s, after 121.1 and 122.6 s. Twice the slowest pass (decision of that night).
    240_000
  )
})

/** What a judgement of the whole file read: each row's SKU, one stored item, and three created items a row. */
const everything = ItemsAsRead.cases.Performed.make({
  keys: counted(maxStagedRows, sku),
  items: [{ id: itemId(0), revision: 1 }],
  created: A.flatMap(
    counted(maxStagedRows, (n) => n + 2),
    (rowNumber) => A.map([1, 2, 3], (part) => ({ rowNumber, part }))
  ),
  suggestions: []
})

/** What `everything` says is there: an import confirmed before and reopened, whose every row held three items. */
const createdBefore = Effect.fn("createdBefore")(function* (
  id: ImportId
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ${maxStagedRows}),
      p(part) AS (VALUES (1), (2), (3))
    INSERT INTO importOutcome (organizationId, importId, rowNumber, part, sku, name, outcome, reason)
    SELECT ${org}, ${id}, i + 2, part, 'AAA-0000', 'Oak Crate', 'Created', '' FROM n, p`
})

layer(App)("a confirm of a file of 50,000 rows", (it) => {
  it.effect(
    "the confirm checks everything its judgement read, however much that is, and is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const id = ImportId.make("00000000-0000-4000-8000-0000000000b0")
      yield* seeded(id, 1)
      yield* createdBefore(id)
      const store = yield* ImportStore
      const now = yield* DateTime.now
      const found = yield* store.find(id, org)
      const beforeOption = found
      assertTrue(O.isSome(beforeOption), "expected before to be present")
      const before = beforeOption.value
      const write: {
        (read: ItemsAsRead): (confirm: string) => ConfirmWrite
        (confirm: string, read: ItemsAsRead): ConfirmWrite
      } = dual(2, (confirm: string, read: ItemsAsRead): ConfirmWrite =>
        ConfirmWrite.make({
          line: "WithTheWrite",
          finishedLate: O.none(),
          stamp: O.some(stampFor(English.words.tag)),
          draft: id,
          fileName: "large.csv",
          confirm: ConfirmId.make(confirm),
          expected: before.revision,
          plan: ConfirmPlan.make({ draft: id, rows: [] }),
          itemIds: [],
          read,
          audit: Activity.make({
            id: ActivityId.make(confirm),
            organizationId: org,
            actorId: marcus.id,
            actorName: marcus.name,
            action: "ImportedItems",
            detail: "",
            agent: O.none(),
            createdAt: now
          })
        })
      )
      // The last of the 150,000 created rows is not the one there: nothing is written.
      const other = ItemsAsRead.cases.Performed.make(
        Struct.assign(everything, {
          created: A.append(A.dropRight(everything.created, 1), { rowNumber: 1, part: 1 })
        })
      )
      const refused = yield* store.commit(write("00000000-0000-4000-8000-0000000000c0", other))
      const done = yield* store.commit(write("00000000-0000-4000-8000-0000000000c1", everything))
      const held = yield* savedFor(id)
      expect([refused.kind, done.kind, held]).toEqual(["ItemsChanged", "Confirmed", [[0, 0]]])
    })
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
      yield* seeded(id, 0)
      yield* uploadedAgain(id)
      const models = yield* Models
      const server = yield* models.catalogServer
      const member = yield* models.catalogMember
      const headers = R.singleton(actingAsHeader, "mem_marcus")
      const columns = yield* ColumnsText.encodeEffect(
        fieldColumnsOf(matchColumns({ table: StagedTable.make(Struct.assign(head, { rows: [] })), choices: [] }))
      )
      yield* server
        .BeginUpload({ uploadId: id, rows: maxStagedRows, pieces: maxStagedRows / chunkRows }, { headers })
        .pipe(Effect.orDie)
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
      const written = yield* savedOnce({ id, n: maxStagedRows }).pipe(delivering, timed)
      const wrote = MutableRef.get(most)
      yield* printed(
        `[measured] DecideGroup over ${maxStagedRows} rows: ${wrote.statements} statements in the largest batch, ` +
          `${wrote.bound} values bound at most, the longest ${wrote.boundBytes} bytes, ` +
          `the longest statement ${wrote.statementBytes} bytes, written in ${written.millis} ms`
      )
      expect([wrote.failed, written.answer]).toEqual([[], [[maxStagedRows, 0]]])
      // D1's documented limits (https://developers.cloudflare.com/d1/platform/limits/): 100 bound values a statement,
      // 100,000 bytes of SQL a statement, 2,000,000 bytes a stored value.
      expect(wrote.bound).toBeLessThanOrEqual(100)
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
    // One file seeded, staged, decided and read twice; the limit is the big confirm's.
    240_000
  )
})
