/**
 * Upload routes return file problems as HTTP 200 data, while a malformed request receives a field-level HTTP 400.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"

import { ImportsApi } from "@inventory/catalog-contract/Catalog.contract"
import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import {
  FileProblem,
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
const ImportsLive = HttpApiBuilder.group(UploadApi, "imports", (handlers) =>
  handlers
    .handle("open", unexpected)
    .handle("past", unexpected)
    .handle("changes", unexpected)
    .handle("beginUpload", () => Effect.succeed(Result.succeed({ id })))
    .handle("putChunk", () => Effect.succeed(Result.fail(fileProblem.noRows({ fileName }))))
    .handle("finishUpload", () => Effect.succeed(Result.fail(fileProblem.noRows({ fileName }))))
    .handle("discardUpload", unexpected)
    .handle("get", unexpected)
    .handle("table", unexpected)
    .handle("match", unexpected)
    .handle("suggest", unexpected)
    .handle("decide", unexpected)
    .handle("commit", unexpected)
    .handle("takeBack", unexpected)
    .handle("reopen", unexpected)
    .handle("remove", unexpected)
)

const send = (request: Request) =>
  Effect.acquireUseRelease(
    Effect.sync(() =>
      UploadApi.pipe(
        HttpApiBuilder.layer,
        Layer.provide(ImportsLive),
        Layer.provide(Layer.succeedContext(testIdentity)),
        Layer.provide(HttpApiMiddleware.layerProblemDetails({ includeDetails: true })),
        Layer.provide(HttpServer.layerServices),
        HttpRouter.toWebHandler
      )
    ),
    ({ handler }) =>
      Effect.gen(function* () {
        const response = yield* Effect.promise(() => handler(request))
        const json = yield* Effect.promise((): Promise<unknown> => response.json())
        return { status: response.status, json }
      }),
    ({ dispose }) => Effect.promise(() => dispose())
  )

const JsonText = S.fromJsonString(S.Unknown)
const uploadUrl = "http://localhost/imports/uploads"

describe("the published upload routes", () => {
  it.effect("encode a successful start and staging problems as HTTP 200, and reject too few pieces", () =>
    Effect.gen(function* () {
      const start = yield* S.encodeEffect(UploadStart)(
        UploadStart.make({
          key: UploadKey.make("items-upload"),
          head: UploadHead.make({
            fileName,
            kind: "csv",
            sheet: O.none(),
            headerRowNumber: 1,
            columns: [StagedColumn.make({ index: 0, letter: "A", label: "SKU" })],
            notes: []
          }),
          rowCount: 501,
          chunkCount: 2
        })
      )
      const headers = { "content-type": "application/json" }
      const startBody = yield* S.encodeEffect(JsonText)(start)
      const started = yield* send(new Request(uploadUrl, { method: "POST", headers, body: startBody }))
      expect(started.status).toBe(200)
      expect(started.json).toHaveProperty("_tag", "Success")
      expect(started.json).toHaveProperty("success", { id })

      const chunk = yield* S.encodeEffect(UploadChunk)(
        UploadChunk.make({ seq: 0, rows: [StagedRow.make({ rowNumber: 2, cells: [] })] })
      )
      const chunkBody = yield* S.encodeEffect(JsonText)(chunk)
      const problem = FileProblem.make({
        kind: "empty",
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

      const invalidBody = yield* S.encodeEffect(JsonText)({ ...start, chunkCount: 1 })
      const invalid = yield* send(new Request(uploadUrl, { method: "POST", headers, body: invalidBody }))
      expect(invalid.status).toBe(400)
      expect(invalid.json).toMatchObject({
        errors: [
          {
            path: ["payload", "chunkCount"],
            message: "1 pieces cannot carry 501 rows: each carries one row at least and 500 at most"
          }
        ]
      })
    })
  )
})

describe("a file problem", () => {
  it.effect("reads back as the same problem", () =>
    Effect.gen(function* () {
      const outcome = ImportId.pipe(StagingOutcome, S.toCodecJson)
      const problem = fileProblem.tooManyRows({ fileName: "stock.xlsx", rows: 60_000, limit: 50_000 })
      const encoded = yield* S.encodeEffect(outcome)(Result.fail(problem))
      const decoded = yield* S.decodeEffect(outcome)(encoded)
      assertFailure(decoded, problem)
      expect(S.is(FileProblem)(decoded.failure)).toBe(true)
    })
  )

  it("gives each kind its heading, using the screen's noun for an empty file", () => {
    expect(fileProblemTitle("empty", "items")).toBe("This file has no items")
    expect(fileProblemTitle("wrongType", "items")).toBe("This file is not a spreadsheet")
    expect(fileProblemTitle("noHeaderRow", "items")).toBe("No column names found")
    expect(fileProblemTitle("tooLarge", "items")).toBe("This file is too large")
    expect(fileProblemTitle("unreadable", "items")).toBe("This file could not be read")
    expect(fileProblemTitle("incomplete", "items")).toBe("The file did not arrive whole")
  })

  it("tells the person which content to shorten and how to retry an incomplete upload", () => {
    for (const [problem, text, todo] of [
      [
        fileProblem.tooLong({ fileName, part: "cells" }),
        '"items.csv" has cells too long to store.',
        "Shorten the longest descriptions and choose it again."
      ],
      [
        fileProblem.tooLong({ fileName, part: "headings" }),
        '"items.csv" has notes or headings too long to store.',
        "Shorten the column names and choose it again."
      ],
      [
        fileProblem.incomplete({ fileName, how: "missing" }),
        'Part of "items.csv" did not reach the server.',
        "Choose the file again."
      ],
      [
        fileProblem.incomplete({ fileName, how: "order" }),
        'The rows of "items.csv" arrived out of order.',
        "Choose the file again."
      ],
      [fileProblem.incomplete({ fileName, how: "unsent" }), '"items.csv" could not be sent.', "Choose the file again."]
    ] as const) {
      expect(problem).toMatchObject({ fileName, problem: text, todo })
    }
  })
})
