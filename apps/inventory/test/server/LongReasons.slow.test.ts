/**
 * A cell can hold 32,767 characters, and a reason quotes the cell it is about. A row with a long cell and a second
 * problem is left out with a reason that names both; a SKU and a name a full cell long are stored and read back whole.
 * The write is reached through the catalog's model: the confirm's handler stages the plan in D1 and sends
 * `ConfirmImport`, the model writes the items, and `ImportBatches` writes each row's outcome to its own tables. The
 * Result is read through `ImportResultCounts` and `ImportOutcomes` with the receipt of the write that carries the rows
 * (`ItemsWritten`) as `atLeast`, so neither answers before that confirm's outcome rows land, and the reason is read
 * back from `importOutcomeRow` beside what today's `importOutcome` holds for the same row. On the real handlers and
 * SQL, a fresh D1.
 *
 * The case of a reason a past version stored longer than the result reads is gone: nothing stored today is carried
 * into the new model (decision 37, "Start empty"), so no such reason can reach the Result.
 *
 * The one thing not to break: the left-out row's reason is stored and read back whole, naming both problems.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type { SchemaError } from "effect/Schema"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as SqlClient from "effect/sql/SqlClient"
import type { SqlError } from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import * as Aggregate from "@alchemy.run/domain/Aggregate"
import type { AtLeast } from "@alchemy.run/domain/Query"

import * as English from "@beep/locale/English"
import { SourceHash } from "@beep/locale/Entry"
import { readerTags } from "@beep/locale/LocaleTag"
import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ReaderMiddleware } from "@inventory/access-contract/Session/Reader.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AlreadyImported,
  DraftBusy,
  UploadNotFound,
  ImportNotFound as ViewNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { DownloadRequest, ReviewDownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { CellExcerpt } from "@inventory/catalog-contract/Import/values/CellExcerpt.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import {
  OutcomeReason,
  englishOutcomeReason,
  maxReason,
  outcomeReasonOf
} from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { recordingTracer } from "./support/spans.ts"
import { upload } from "./support/upload.ts"

const columns = A.map(
  [
    ["A", "sku"],
    ["B", "name"],
    ["C", "category"],
    ["D", "uom"],
    ["E", "unit_cost"],
    ["F", "quantity_on_hand"]
  ] as const,
  ([letter, label], index) => StagedColumn.make({ index, letter, label })
)
const longCategory = Str.repeat(4000)("x")
const table = StagedTable.make({
  fileName: "long.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns,
  notes: [],
  rows: [
    {
      rowNumber: 2,
      cells: A.map(["AAA-0001", "Oak Crate", longCategory, "XX", "12.50", "10"], (text) =>
        StagedCell.make({ text, shown: O.none() })
      )
    },
    {
      rowNumber: 3,
      cells: A.map(["AAA-0002", "Steel Bolt", "packaging", "EA", "3", "4"], (text) =>
        StagedCell.make({ text, shown: O.none() })
      )
    }
  ]
})
const spanishHeaders = HttpApiMiddleware.layerClient(ReaderMiddleware, ({ request, next }) =>
  next(HttpClientRequest.setHeader(request, "accept-language", readerTags.spanish))
)
const spanishClient = Effect.gen(function* () {
  const headers = yield* Layer.build(spanishHeaders)
  return yield* HttpApiTest.groups(Api, ["imports"]).pipe(Effect.provideContext(headers))
})
const memberId = "mem_marcus"
const marcus = as(memberId)

/** Row 2 of one import as a set of tables stores it: its reason, and how long its SKU and name are. */
class StoredRow extends S.Opaque<StoredRow, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.fromJsonString(OutcomeReason),
    reasonFormat: S.Literal("Case"),
    bytes: S.Int,
    skuLength: S.Int,
    nameLength: S.Int
  }).annotate({
    description: "Row 2's reason and the lengths of its SKU and name, as importOutcome or importOutcomeRow stores them"
  })
) {}

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String }).annotate({ description: "The import a read names" })
) {}

/** Row 2 of one import in both sets of tables: today's `importOutcome`, and `ImportBatches`' own `importOutcomeRow`. */
interface StoredBoth {
  readonly todays: ReadonlyArray<StoredRow>
  readonly own: ReadonlyArray<StoredRow>
}

/** Read row 2 of the import back from what each set of tables stores. */
const storedRow2 = Effect.fn("test.storedRow2")(function* (
  asked: Asked
): Effect.fn.Return<StoredBoth, SchemaError | SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const todays = yield* SqlSchema.findAll({
    Request: Asked,
    Result: StoredRow,
    execute: ({ importId }) =>
      sql`SELECT reason, reasonFormat, length(CAST(reason AS blob)) AS bytes, length(sku) AS skuLength, length(name) AS nameLength FROM importOutcome
        WHERE importId = ${importId} AND rowNumber = 2`
  })(asked)
  const own = yield* SqlSchema.findAll({
    Request: Asked,
    Result: StoredRow,
    execute: ({ importId }) =>
      sql`SELECT reason, reasonFormat, length(CAST(reason AS blob)) AS bytes, length(sku) AS skuLength, length(name) AS nameLength FROM importOutcomeRow
        WHERE importId = ${importId} AND rowNumber = 2`
  })(asked)
  return { todays, own }
})

/** What the Result step reads through the model, after the write that carries the confirm's rows. */
interface ReadBack {
  readonly counts: ResultCounts
  readonly rows: ReadonlyArray<RowOutcome>
}

/**
 * Confirm the table as a person does, wait for the model to record that the items are written, and read the Result's
 * two queries with that record's receipt as `atLeast`: no polling, so the answer is the one the receipt waits for.
 */
const confirmedThroughModel = Effect.fn("test.confirmedThroughModel")(function* (
  staged: StagedTable
): Effect.fn.Return<
  { readonly importId: ImportId } & ReadBack,
  | SchemaError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ViewNotFound
  | AlreadyImported
  | DraftBusy
  | DraftMoved
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError,
  TestApiNeeds<"imports"> | Models | Scope.Scope
> {
  const client = yield* spanishClient
  const uploaded = yield* upload({ client, table: staged }).pipe(marcus)
  yield* client.imports
    .commit({
      params: { id: uploaded.id },
      payload: ConfirmRequest.make(pressed(uploaded))
    })
    .pipe(marcus)
  yield* itemsWritten({ importId: uploaded.id, memberId })
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, memberId)
  const history = yield* member.ImportStatus.list(uploaded.id, { headers }).pipe(Effect.orDie)
  const written = A.findLast(history.entries, ({ event }) => ItemsWritten.Event.is(event))
  assertTrue(O.isSome(written), "expected the model to record ItemsWritten")
  // The receipt names the import's own stream (`Import/<id>`), not the view's (`ImportStatus/<id>`, which the view's
  // envelope carries: given that, nothing is waited for). `ImportStatus` keeps every event of the import in order, so
  // the place it numbers `ItemsWritten` is the import's version after it.
  const receipt: AtLeast = {
    stream: Aggregate.streamOf(Import.ref(uploaded.id)),
    version: written.value.envelope.seq
  }
  const counts = yield* member
    .ImportResultCounts({ importId: uploaded.id }, { headers, atLeast: receipt })
    .pipe(Effect.orDie)
  const page = yield* member
    .ImportOutcomes({ importId: uploaded.id }, { headers, atLeast: receipt, take: 500 })
    .pipe(Effect.orDie)
  return { importId: uploaded.id, counts, rows: page.entries }
})

/** The four counts and the rows, once written: a test fails on anything else. */
const writtenCounts = (counts: ResultCounts): ReadonlyArray<number> =>
  ResultCounts.guards.Written(counts)
    ? [counts.created, counts.updated, counts.already, counts.notImported, counts.rows]
    : []

const recording = recordingTracer()

layer(TypedApp.pipe(Layer.provideMerge(recording.layer)))(
  "a row whose cell is thousands of characters long, confirmed through the model",
  (it) => {
    it.effect(
      "records metadata from one Review download for its open revision and refuses a conflicting resend",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | SchemaError
        | SqlError
        | FileProblem
        | Forbidden
        | NotSignedIn
        | StorageUnavailable
        | UploadNotFound
        | ViewNotFound
        | DraftBusy
        | DraftMoved
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"imports"> | SqlClient.SqlClient | Scope.Scope
      > {
        const client = yield* spanishClient
        const uploaded = yield* upload({ client, table }).pipe(marcus)
        const params = { id: uploaded.id }
        const browserCsv = "\uFEFFRow,Reason,SKU\r\n2,Left out in this tab,À-123\r\n"
        const bytes = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(browserCsv)))
        const hex = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(bytes))
        const csvHash = SourceHash.make(hex)
        const stamp = stampFor(readerTags.mexicanSpanish)
        const payload = ReviewDownloadRequest.make(
          Struct.assign(
            {
              change: uploaded.change,
              revision: uploaded.revision,
              commandId: "00000000-0000-4000-8000-000000002007",
              rows: 1,
              csvHash
            },
            stamp
          )
        )
        const record = client.imports.recordReviewDownload({ params, payload }).pipe(marcus)
        yield* record
        yield* record
        const conflict = yield* client.imports
          .recordReviewDownload({ params, payload: ReviewDownloadRequest.make(Struct.assign(payload, { rows: 2 })) })
          .pipe(marcus, Effect.result)
        assertFailure(
          conflict,
          DraftMoved.make({
            change: uploaded.change,
            revision: uploaded.revision,
            detail: ReviewFailure.cases.MovedReviewDownload.make({})
          })
        )
        const sql = yield* SqlClient.SqlClient
        const receipts = yield* sql`SELECT action, actorId, detail, json_extract(fact, '$.locale') AS locale,
          json_extract(fact, '$.catalogHash') AS catalogHash, json_extract(fact, '$.rows') AS rows,
          json_extract(fact, '$.change') AS change, json_extract(fact, '$.revision') AS revision,
          json_extract(fact, '$.csvHash') AS csvHash, json_extract(fact, '$.importId') AS importId
        FROM activity WHERE id = ${payload.commandId}`
        expect(receipts).toEqual([
          Struct.assign(
            Struct.assign(
              {
                action: "ReviewDownload",
                actorId: memberId,
                detail: ""
              },
              stamp
            ),
            {
              rows: 1,
              change: uploaded.change,
              revision: uploaded.revision,
              csvHash,
              importId: uploaded.id
            }
          )
        ])
        const open = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus)
        expect(open.revision).toBe(uploaded.revision)
        expect(open.status).toBe("Open")
      })
    )

    it.effect(
      "is left out with a reason that names both problems, stored whole in importOutcomeRow and read back by the Result",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | SchemaError
        | SqlError
        | FileProblem
        | Forbidden
        | NotSignedIn
        | StorageUnavailable
        | UploadNotFound
        | ViewNotFound
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"imports" | "activity"> | Models | SqlClient.SqlClient | Scope.Scope
      > {
        const read = yield* confirmedThroughModel(table)
        expect(writtenCounts(read.counts)).toEqual([1, 0, 0, 1, 2])
        const reason = O.flatMap(
          A.findFirst(read.rows, (row) => row.rowNumber === 2),
          outcomeReasonOf
        )
        assertTrue(O.isSome(reason), "expected row 2 to be left out with a reason")
        // The whole reason, both problems: the long category said back cut with its length, and the unit after it.
        expect(reason.value).toBe(
          `Category "${Str.repeat(80)("x")}…" (4,000 characters) is not one of the 5 categories. Unit of measure "XX" is not one of EA, BX, KG, M, L.`
        )
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const params = { id: read.importId }
        const view = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus)
        const payload = DownloadRequest.make({
          change: view.change,
          revision: view.revision,
          commandId: "00000000-0000-4000-8000-000000002004"
        })
        const issue = client.imports.download({ params, payload }).pipe(marcus)
        const csv = yield* issue
        const recorded = A.findLast(recording.spans(), (span) => span.name === "Imports.recordDownload")
        assertSome(
          O.map(recorded, (span) => {
            const attributes = R.fromEntries(span.attributes)
            return [
              attributes["import.id"],
              attributes["import.revision"],
              attributes["import.rows"],
              attributes["app.outcome"]
            ]
          }),
          [read.importId, view.revision, 1, "Ok"]
        )
        const retried = yield* issue
        expect(retried).toBe(csv)
        expect(csv).toContain("Why it was not imported")
        expect(csv).toContain(Str.replaceAll('"', '""')(reason.value))
        const sql = yield* SqlClient.SqlClient
        const confirmed = yield* sql`SELECT locale, catalogHash FROM importBatch WHERE importId = ${read.importId}`
        expect(confirmed).toEqual([stampFor(readerTags.spanish)])
        const receipts = yield* sql`SELECT actorId, json_extract(fact, '$.locale') AS locale,
        json_extract(fact, '$.catalogHash') AS catalogHash, json_extract(fact, '$.rows') AS rows,
        json_extract(fact, '$.change') AS change, json_extract(fact, '$.revision') AS revision,
        json_extract(fact, '$.csvHash') AS csvHash
        FROM activity WHERE id = ${payload.commandId}`
        const bytes = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv)))
        const csvHash = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(bytes))
        expect(receipts).toEqual([
          Struct.assign(stampFor(English.words.tag), {
            actorId: memberId,
            rows: 1,
            change: view.change,
            revision: view.revision,
            csvHash
          })
        ])
        const spanish = yield* spanishClient
        const spanishPress = DownloadRequest.make({
          change: view.change,
          revision: view.revision,
          commandId: "00000000-0000-4000-8000-000000002005"
        })
        const spanishCsv = yield* spanish.imports.download({ params, payload: spanishPress }).pipe(marcus)
        expect(spanishCsv).toContain(",Fila,Por qué no se importó\r\n")
        const issued = yield* sql`SELECT json_extract(fact, '$.locale') AS locale,
        json_extract(fact, '$.catalogHash') AS catalogHash FROM activity WHERE id = ${spanishPress.commandId}`
        expect(issued).toEqual([stampFor(readerTags.spanish)])
        // What the query read is what ImportBatches stored, and what today's confirm stored for the same row.
        const asked = Asked.make({ importId: read.importId })
        const stored = yield* storedRow2(asked)
        expect(A.map(stored.own, (row) => englishOutcomeReason(row.reason))).toEqual([reason.value])
        expect(A.map(stored.todays, (row) => englishOutcomeReason(row.reason))).toEqual([reason.value])
        const literal = '{"_tag":"KeptChangedSince","sku":"as entered"}'
        yield* sql`UPDATE importOutcome SET reason = ${literal}, reasonFormat = NULL
        WHERE importId = ${read.importId} AND rowNumber = 2`
        const legacy = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus)
        const old = O.flatMap(legacy.result, (result) => A.findFirst(result.rows, (one) => one.rowNumber === 2))
        assertSome(
          old.pipe(
            O.filter(RowOutcome.guards.NotImported),
            O.map((row) => row.reason)
          ),
          OutcomeReason.cases.AsWritten.make({ text: literal })
        )
        // The two tables now differ for row 2. The file is made from the rows the Result step lists, so it is unchanged.
        const unchanged = yield* issue
        expect(unchanged).toBe(csv)
        // Once the listed row itself changes, the same press would give another file, and is refused.
        yield* sql`UPDATE importOutcomeRow SET reason = ${literal}, reasonFormat = NULL
        WHERE importId = ${read.importId} AND rowNumber = 2`
        const changed = yield* Effect.result(issue)
        assertFailure(
          changed,
          DraftMoved.make({
            change: view.change,
            revision: view.revision,
            detail: ReviewFailure.cases.MovedDownload.make({})
          })
        )
        const refused = A.findLast(recording.spans(), (span) => span.name === "imports.download")
        assertSome(
          O.map(refused, (span) => {
            const attributes = R.fromEntries(span.attributes)
            return [
              attributes["import.id"],
              attributes["import.revision"],
              attributes["app.outcome"],
              attributes["error.type"]
            ]
          }),
          [read.importId, view.revision, "Refused", "DraftMoved"]
        )
        const corrupt = "{unreadable recorded value"
        yield* sql`UPDATE importOutcome SET reason = ${corrupt}, reasonFormat = 'Case'
        WHERE importId = ${read.importId} AND rowNumber = 2`
        const unreadableResult = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus, Effect.result)
        assertFailure(unreadableResult, StorageUnavailable.make({ during: "Read" }))
        yield* sql`UPDATE activity SET fact = ${corrupt} WHERE id = ${payload.commandId}`
        const unreadableActivity = yield* client.activity.recent().pipe(marcus, Effect.result)
        assertFailure(unreadableActivity, StorageUnavailable.make({ during: "Read" }))
      })
    )

    it.effect(
      "a row whose SKU and name are each a full cell long is left out, and both are stored and read back whole",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | SchemaError
        | SqlError
        | FileProblem
        | Forbidden
        | NotSignedIn
        | StorageUnavailable
        | UploadNotFound
        | ViewNotFound
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
      > {
        const [longSku, longName] = [Str.repeat(32_767)("界"), Str.repeat(32_767)("é")]
        const longCategory = Str.repeat(16_383)("🌳")
        const read = yield* confirmedThroughModel(
          StagedTable.make(
            Struct.assign(table, {
              fileName: "long-place.csv",
              rows: [
                {
                  rowNumber: 2,
                  cells: A.map([longSku, longName, longCategory, "XX", "1", "1"], (text) =>
                    StagedCell.make({ text, shown: O.none() })
                  )
                },
                {
                  rowNumber: 3,
                  cells: A.map(["AAA-0003", "Steel Nut", "packaging", "EA", "3", "4"], (text) =>
                    StagedCell.make({ text, shown: O.none() })
                  )
                }
              ]
            })
          )
        )
        expect(writtenCounts(read.counts)).toEqual([1, 0, 0, 1, 2])
        const row2 = A.findFirst(read.rows, (row) => row.rowNumber === 2)
        assertTrue(O.isSome(row2), "expected row 2 among the Result's rows")
        const reason = outcomeReasonOf(row2.value)
        assertTrue(O.isSome(reason), "expected row 2 to be left out with a reason")
        expect([
          row2.value.sku === longSku,
          row2.value.name === longName,
          Str.isNonEmpty(reason.value) && reason.value.length <= maxReason
        ]).toEqual([true, true, true])
        const asked = Asked.make({ importId: read.importId })
        const stored = yield* storedRow2(asked)
        expect(stored.own).toHaveLength(1)
        expect(stored.own).toEqual(stored.todays)
        for (const entry of stored.own) {
          expect([entry.skuLength, entry.nameLength, englishOutcomeReason(entry.reason)]).toEqual([
            32_767,
            32_767,
            reason.value
          ])
          assertTrue(OutcomeReason.guards.RowReasons(entry.reason))
          expect(entry.reason.reasons).toEqual(
            expect.arrayContaining([
              RowReason.cases.InvalidSku.make({
                cell: CellExcerpt.make({ prefix: Str.repeat(80)("界"), length: 32_767 })
              }),
              RowReason.cases.InvalidCategory.make({
                cell: CellExcerpt.make({ prefix: Str.repeat(40)("🌳"), length: 32_766 }),
                count: 5
              })
            ])
          )
          expect(entry.bytes).toBeLessThan(1024)
        }
      })
    )
  }
)
