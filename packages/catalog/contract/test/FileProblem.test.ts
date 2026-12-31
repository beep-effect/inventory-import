/**
 * Upload routes return file problems as HTTP 200 data, while a malformed request receives a field-level HTTP 400.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertExitFailure, assertFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as TestSchema from "effect/testing/TestSchema"

import { RequestValidationLive } from "@beep/locale/RequestValidationLayer"
import { UnknownValue } from "@beep/schema/Wire"

import { ImportsApi } from "@inventory/catalog-contract/Catalog.contract"
import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import {
  FileProblem,
  Incompleteness,
  LongPart,
  fileProblem,
  fileProblemTitle
} from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Identity } from "@inventory/kernel/Identity"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../src/internal/identity.ts"

const fileName = "items.csv"
const id = ImportId.make("00000000-0000-4000-8000-000000000001")
const actor = Member.make({
  id: MemberId.make("00000000-0000-4000-8000-000000000002"),
  name: DisplayName.make("Import tester"),
  role: "editor",
  organizationId: OrganizationId.make("00000000-0000-4000-8000-000000000003"),
  organizationName: DisplayName.make("Test stockroom")
})

const testIdentity = Context.make(
  Identity,
  Identity.of((effect) => Effect.provideService(effect, CurrentActor, actor))
)

const UploadApi = HttpApi.make("uploadTest")
  .add(ImportsApi)
  .middleware(HttpApiMiddleware.ProblemDetails)
  .annotate(HttpApi.PayloadParseOptions, { errors: "all" })

const unexpected = () => Effect.die(Invariant.make({ message: "The upload test called an unrelated endpoint" }))
const refusedFile = "long-headings.csv"
const ImportsLive = HttpApiBuilder.group(UploadApi, "imports", (handlers) =>
  handlers
    .handle("teamChannel", unexpected)
    .handle("setTeamChannel", unexpected)
    .handle("clearTeamChannel", unexpected)
    .handle("open", unexpected)
    .handle("confirmed", unexpected)
    .handle("beginUpload", ({ payload }) =>
      Effect.succeed(
        payload.head.fileName === refusedFile
          ? Result.fail(fileProblem.tooLong({ fileName: refusedFile, sheet: O.none(), part: "Headings" }))
          : Result.succeed(AttemptAnswer.make({ id, stands: "Uploading" }))
      )
    )
    .handle("putChunk", () => Effect.succeed(Result.fail(fileProblem.noRows({ fileName, sheet: O.none() }))))
    .handle("finishUpload", () => Effect.succeed(Result.fail(fileProblem.noRows({ fileName, sheet: O.none() }))))
    .handle("discardUpload", unexpected)
    .handle("get", unexpected)
    .handle("download", unexpected)
    .handle("recordReviewDownload", unexpected)
    .handle("table", unexpected)
    .handle("press", unexpected)
    .handle("commit", unexpected)
    .handle("takeBack", unexpected)
    .handle("reopen", unexpected)
    .handle("remove", unexpected)
)

class UploadTestError extends S.TaggedError<UploadTestError, { readonly brand: unique symbol }>()(
  "UploadTestError",
  {
    operation: S.Literals(["HandleRequest", "ReadJsonBody", "DisposeHandler"]),
    cause: S.Defect({ includeStack: true })
  },
  { description: "A rejected promise while exercising the upload routes" }
) {}

const uploadFailure = (operation: UploadTestError["operation"]) => (cause: unknown) =>
  UploadTestError.make({ operation, cause })

const acquireHandler = Effect.sync(() =>
  UploadApi.pipe(
    HttpApiBuilder.layer,
    Layer.provide(ImportsLive),
    Layer.provide(Layer.succeedContext(testIdentity)),
    Layer.provide(RequestValidationLive),
    Layer.provide(HttpApiMiddleware.layerProblemDetails({ includeDetails: true })),
    Layer.provide(HttpServer.layerServices),
    HttpRouter.toWebHandler
  )
).pipe(
  Effect.map(({ handler, dispose }) => ({
    handle: (request: Request) =>
      Effect.tryPromise({ try: () => handler(request), catch: uploadFailure("HandleRequest") }),
    dispose: Effect.tryPromise({ try: dispose, catch: uploadFailure("DisposeHandler") })
  }))
)

const sendWith = (acquire: typeof acquireHandler) => (request: Request) =>
  Effect.acquireUseRelease(
    acquire,
    Effect.fnUntraced(function* ({
      handle
    }): Effect.fn.Return<{ readonly status: number; readonly json: unknown }, UploadTestError> {
      const response = yield* handle(request)
      const json: unknown = yield* Effect.tryPromise({
        try: () => response.json(),
        catch: uploadFailure("ReadJsonBody")
      })
      return { status: response.status, json }
    }),
    ({ dispose }) => dispose
  )

const send = sendWith(acquireHandler)

const uploadUrl = "http://localhost/imports/uploads"

describe("the published upload routes", () => {
  it.effect(
    "encode a successful start and staging problems as HTTP 200, and reject too few pieces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | UploadTestError> {
      const start = yield* UploadStart.encodeEffect(
        UploadStart.make({
          key: UploadKey.make("items-upload"),
          head: UploadHead.make({
            fileName,
            kind: "Csv",
            sheet: O.none(),
            headerRowNumber: 1,
            columns: [StagedColumn.make({ index: 0, letter: "A", label: "SKU" })],
            notes: []
          }),
          rowCount: 501,
          chunkCount: 2
        })
      )
      const headers = R.singleton("content-type", "application/json")
      const startBody = yield* UnknownValue.FromJson.encodeEffect(start)
      const started = yield* send(new Request(uploadUrl, { method: "POST", headers, body: startBody }))
      expect(started.status).toBe(200)
      expect(started.json).toHaveProperty("_tag", "Success")
      expect(started.json).toHaveProperty("success", { id, stands: "Uploading" })

      const refusalBody = yield* UnknownValue.FromJson.encodeEffect({
        ...start,
        head: { ...start.head, fileName: refusedFile }
      })
      const refused = yield* send(new Request(uploadUrl, { method: "POST", headers, body: refusalBody }))
      expect(refused.status).toBe(200)
      const expected = yield* UnknownValue.FromJson.decodeEffect(
        String.raw`{"_tag":"Failure","failure":{"_tag":"FileProblem","kind":"TooLarge","fileName":"${refusedFile}","problem":"\"long-headings.csv\" has notes or headings too long to store.","todo":"Shorten the column names and choose it again."}}`
      )
      expect(refused.json).toEqual(expected)

      const chunk = yield* UploadChunk.encodeEffect(
        UploadChunk.make({ seq: 0, rows: [StagedRow.make({ rowNumber: 2, cells: [] })] })
      )
      const chunkBody = yield* UnknownValue.FromJson.encodeEffect(chunk)
      const problem = FileProblem.make({
        kind: "Empty",
        fileName,
        problem: '"items.csv" has column names but no rows under them.',
        todo: "Choose the file that holds the rows to import."
      })
      const put = yield* send(new Request(`${uploadUrl}/${id}/chunks`, { method: "PUT", headers, body: chunkBody }))
      const finish = yield* send(new Request(`${uploadUrl}/${id}/finish`, { method: "POST" }))
      for (const response of [put, finish]) {
        expect(response.status).toBe(200)
        expect(response.json).toHaveProperty("_tag", "Failure")
        expect(response.json).toHaveProperty("failure", problem)
      }

      const invalidBody = yield* UnknownValue.FromJson.encodeEffect({ ...start, chunkCount: 1 })
      const invalid = yield* send(new Request(uploadUrl, { method: "POST", headers, body: invalidBody }))
      expect(invalid.status).toBe(400)
      expect(invalid.json).toHaveProperty("errors.0.issue._tag", "Check")
      expect(invalid.json).toHaveProperty("errors.0.issue.id", "inventory/upload/piecesCarry")
      expect(invalid.json).toHaveProperty("errors.0.issue.payload.rowsPerPiece", 500)
      expect(invalid.json).toMatchObject({
        errors: [
          {
            path: ["payload", "chunkCount"]
          }
        ]
      })
    })
  )

  it.effect(
    "identifies a rejected JSON read and still disposes the handler",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const disposed = yield* Ref.make(false)
      const response = new Response("not JSON")
      const sendBroken = sendWith(
        Effect.succeed({
          handle: () => Effect.succeed(response),
          dispose: Ref.set(disposed, true)
        })
      )
      const result = yield* Effect.result(sendBroken(new Request(uploadUrl)))
      expect(Result.isFailure(result)).toBe(true)
      expect(result).toHaveProperty("failure.operation", "ReadJsonBody")
      expect(result).toHaveProperty("failure.cause", expect.any(SyntaxError))
      const didDispose = yield* Ref.get(disposed)
      expect(didDispose).toBe(true)
    })
  )

  it.effect(
    "returns a disposal failure after reading a successful response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failure = uploadFailure("DisposeHandler")("Disposal rejected")
      const sendBroken = sendWith(
        Effect.succeed({
          handle: () => Effect.succeed(new Response("{}")),
          dispose: Effect.fail(failure)
        })
      )
      const exit = yield* Effect.exit(sendBroken(new Request(uploadUrl)))
      assertExitFailure(exit, Cause.fail(failure))
    })
  )
})

describe("a file problem", () => {
  it.effect(
    "reads back as the same problem",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const outcome = ImportId.pipe(StagingOutcome, S.toCodecJson)
      const problem = fileProblem.tooManyRows({
        fileName: "stock.xlsx",
        sheet: O.some("Movements"),
        rows: 60_000,
        limit: 50_000
      })
      const encoded = yield* S.encodeEffect(outcome)(Result.fail(problem))
      const decoded = yield* S.decodeEffect(outcome)(encoded)
      assertFailure(decoded, problem)
      expect(FileProblem.is(decoded.failure)).toBe(true)
    })
  )

  it("gives each kind its heading, using the screen's noun where nothing was found", () => {
    expect(fileProblemTitle("Empty", "items")).toBe("No items found")
    expect(fileProblemTitle("Empty", "invoices")).toBe("No invoices found")
    expect(fileProblemTitle("WrongType", "items")).toBe("This file is not a spreadsheet")
    expect(fileProblemTitle("NoHeaderRow", "items")).toBe("No column names found")
    expect(fileProblemTitle("TooLarge", "items")).toBe("This file is too large")
    expect(fileProblemTitle("Unreadable", "items")).toBe("This file could not be read")
    expect(fileProblemTitle("Incomplete", "items")).toBe("The file did not arrive whole")
  })

  // Breaks when the file's own count, the limit or the way on is left out, or a number loses its comma.
  it("says how many rows the file has, how many one import takes and what to do", () => {
    expect(fileProblem.tooManyRows({ fileName, sheet: O.none(), rows: 3_001, limit: 3_000 })).toEqual(
      FileProblem.make({
        kind: "TooLarge",
        fileName,
        problem: '"items.csv" has 3,001 rows. Up to 3,000 can be imported at a time.',
        todo: "Split it into files of up to 3,000 rows and import them one after another."
      })
    )
  })

  // Breaks when a count of one sheet is said of the whole workbook: the person could not tell which sheet is too long.
  it("names the sheet its count is of", () => {
    const workbook = { fileName: "stock.xlsx", sheet: O.some("Movements") }
    expect(fileProblem.tooManyRows({ ...workbook, rows: 10_000, limit: 3_000 }).problem).toBe(
      'The sheet "Movements" of "stock.xlsx" has 10,000 rows. Up to 3,000 can be imported at a time.'
    )
    expect(fileProblem.tooManyColumns({ ...workbook, columns: 201 }).problem).toBe(
      'The sheet "Movements" of "stock.xlsx" has 201 columns.'
    )
    expect(fileProblem.tooLong({ ...workbook, part: "Cells" }).problem).toBe(
      'The sheet "Movements" of "stock.xlsx" has cells too long to store.'
    )
    expect(fileProblem.tooLong({ ...workbook, part: "Headings" }).problem).toBe(
      'The sheet "Movements" of "stock.xlsx" has notes or headings too long to store.'
    )
  })

  // Breaks when one empty sheet is said of the whole workbook, or the person is sent away from its other sheets.
  it("says of an empty sheet that it is the sheet, and that another one can hold the rows", () => {
    const todo = "Choose the sheet or file that holds the rows to import."
    const archive = { fileName: "stock.xlsx", sheet: O.some("Archive") }
    expect(fileProblem.noRows(archive)).toEqual(
      expect.objectContaining({
        problem: 'The sheet "Archive" of "stock.xlsx" has column names but no rows under them.',
        todo
      })
    )
    expect(fileProblem.noValues({ ...archive, where: 'in the sheet "Archive"' })).toEqual(
      expect.objectContaining({ problem: '"stock.xlsx" has no values in the sheet "Archive".', todo })
    )
    expect(fileProblem.noValues({ ...archive, sheet: O.none(), where: "on any sheet" }).todo).toBe(
      "Choose the file that holds the rows to import."
    )
  })

  it("reports 201 columns and tells the person which columns to delete", () => {
    const problem = fileProblem.tooManyColumns({ fileName, sheet: O.none(), columns: 201 })
    expect(problem).toEqual(
      FileProblem.make({
        kind: "TooLarge",
        fileName,
        problem: '"items.csv" has 201 columns.',
        todo: "Delete the ones that are not about items and choose it again."
      })
    )
  })

  it("tells the person which content to shorten and how to retry an incomplete upload", () => {
    for (const [problem, kind, title, text, todo] of [
      [
        fileProblem.tooLong({ fileName, sheet: O.none(), part: "Cells" }),
        "TooLarge",
        "This file is too large",
        '"items.csv" has cells too long to store.',
        "Shorten the longest descriptions and choose it again."
      ],
      [
        fileProblem.tooLong({ fileName, sheet: O.none(), part: "Headings" }),
        "TooLarge",
        "This file is too large",
        '"items.csv" has notes or headings too long to store.',
        "Shorten the column names and choose it again."
      ],
      [
        fileProblem.Incomplete({ fileName, how: "Missing" }),
        "Incomplete",
        "The file did not arrive whole",
        'Part of "items.csv" did not reach the server.',
        "Choose the file again."
      ],
      [
        fileProblem.Incomplete({ fileName, how: "Order" }),
        "Incomplete",
        "The file did not arrive whole",
        'The rows of "items.csv" arrived out of order.',
        "Choose the file again."
      ],
      [
        fileProblem.Incomplete({ fileName, how: "Unsent" }),
        "Incomplete",
        "The file did not arrive whole",
        '"items.csv" could not be sent.',
        "Choose the file again."
      ]
    ] as const) {
      expect(problem).toMatchObject({ kind, fileName, problem: text, todo })
      expect(fileProblemTitle(problem.kind, "items")).toBe(title)
    }
  })
})

describe("the parts a file problem names", () => {
  it.effect(
    "reads the part too long to store and how an upload fell short, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const part = new TestSchema.Asserts(LongPart).decoding()
      yield* part.succeedEffect("Cells")
      yield* part.succeedEffect("Headings")
      yield* part.failEffect("rows", `Expected ${$I.id("LongPart")}`)
      const how = new TestSchema.Asserts(Incompleteness).decoding()
      yield* how.succeedEffect("Missing")
      yield* how.succeedEffect("Order")
      yield* how.succeedEffect("Unsent")
      yield* how.failEffect("late", `Expected ${$I.id("Incompleteness")}`)
    })
  )
})
