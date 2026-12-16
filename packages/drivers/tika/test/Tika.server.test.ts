/**
 * The Tika Server engine against a stubbed HTTP client: its configuration decodes and normalizes the base URL, it
 * probes the version, extracts each server format, holds both output budgets, targets the right endpoint, and maps
 * every transport, status, body and timeout failure to an operation error.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import type { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import { PosInt } from "@beep/schema/PosInt"
import { URLStr } from "@beep/schema/URL"
import { UnknownValue } from "@beep/schema/Wire"
import {
  BEEP_TIKA_BASE_URL_ENV,
  BEEP_TIKA_MAX_OUTPUT_BYTES_ENV,
  BEEP_TIKA_TIMEOUT_MILLIS_ENV,
  TIKA_SERVER_URL,
  TikaServerEngineConfig
} from "@beep/tika/TikaConfig"
import { makeTikaServerFileProcessingEngine, makeTikaServerFileProcessingEngineFromEnv } from "@beep/tika/TikaServer"

import type { TikaFixtureFormat } from "./fixtures.ts"
import { extractOperation, fixtureText, tikaRmetaResponse, tikaVersionResponse } from "./fixtures.ts"
import { fcRuns } from "./support/fcRuns.ts"

/** How a stubbed server answers one request. */
type Respond = (
  request: HttpClientRequest.HttpClientRequest
) => Effect.Effect<Response, HttpClientError.HttpClientError>

const encodeConfig = S.encodeEffect(TikaServerEngineConfig)
const configEquivalence = S.toEquivalence(TikaServerEngineConfig)

const extractableFormats: ReadonlyArray<TikaFixtureFormat> = [
  "Doc",
  "Docx",
  "Rtf",
  "Html",
  "Xhtml",
  "PdfTextLayer",
  "PlainText",
  "Markdown"
]

const classifiedOnlyFormats: ReadonlyArray<TikaFixtureFormat> = ["Docm", "Xls", "Xlsx"]

const jsonResponse = (reply: { readonly body: string; readonly status: number }): Response =>
  new Response(reply.body, { headers: { "content-type": "application/json" }, status: reply.status })

const answer =
  (reply: { readonly body: string; readonly status: number }): Respond =>
  () =>
    Effect.succeed(jsonResponse(reply))

const transportFailure: Respond = (request) =>
  Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ description: "connection refused", request })
    })
  )

const okVersion: Respond = () => Effect.succeed(new Response(tikaVersionResponse, { status: 200 }))

const rmetaFor =
  (format: TikaFixtureFormat): Respond =>
  () =>
    tikaRmetaResponse(format).pipe(
      Effect.map((body) => jsonResponse({ body, status: 200 })),
      Effect.orDie
    )

const stub =
  (routes: { readonly rmeta: Respond; readonly version: Respond }): Respond =>
  (request) =>
    Str.endsWith("/version")(request.url) ? routes.version(request) : routes.rmeta(request)

const serving = (rmeta: Respond): Respond => stub({ rmeta, version: okVersion })

const clientFor = (respond: Respond): HttpClient.HttpClient =>
  HttpClient.make((request) =>
    Effect.map(respond(request), (response) => HttpClientResponse.fromWeb(request, response))
  )

/** The Tika Server engine for a configuration, made against a stubbed server. */
const serverEngine = (setup: {
  readonly config: TikaServerEngineConfig
  readonly respond: Respond
}): Effect.Effect<FileProcessingEngineShape> =>
  makeTikaServerFileProcessingEngine(setup.config).pipe(
    Effect.provideService(HttpClient.HttpClient, clientFor(setup.respond))
  )

const metadataHeavyPayload = UnknownValue.FromJson.encodeEffect([
  { "Content-Type": "text/plain", "dc:description": Str.repeat(4_000)("x"), "X-TIKA:content": "hi" }
])

const expectRoundTrip = Effect.fnUntraced(function* (
  config: TikaServerEngineConfig
): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* encodeConfig(config)
  const decoded = yield* TikaServerEngineConfig.decodeEffect(encoded)
  const reencoded = yield* encodeConfig(decoded)
  deepStrictEqual(reencoded, encoded)
  assertTrue(configEquivalence(decoded, config))
})

/** Extract a fixture with an engine, expecting a failure, and read the operation error's reason. */
const failureReason = Effect.fnUntraced(function* (setup: {
  readonly config: TikaServerEngineConfig
  readonly respond: Respond
}): Effect.fn.Return<string, ExtractionResult | S.SchemaError> {
  const engine = yield* serverEngine(setup)
  const operation = yield* extractOperation({ format: "PlainText" })
  const error = yield* engine.extract(operation).pipe(Effect.flip)
  return error.reason
})

describe("TikaServerEngineConfig", () => {
  it.effect(
    "applies Tika Server schema defaults and keeps encoded shapes stable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = yield* TikaServerEngineConfig.decodeEffect({})

      strictEqual(config.baseUrl, TIKA_SERVER_URL)
      strictEqual(config.timeoutMillis, PosInt.make(120_000))
      assertNone(config.maxOutputBytes)
      const encoded = yield* encodeConfig(config)
      deepStrictEqual(encoded, { baseUrl: TIKA_SERVER_URL, timeoutMillis: 120_000 })
      const budgeted = yield* TikaServerEngineConfig.decodeEffect({ maxOutputBytes: 4_096 })
      const encodedBudgeted = yield* encodeConfig(budgeted)
      deepStrictEqual(encodedBudgeted, { baseUrl: TIKA_SERVER_URL, maxOutputBytes: 4_096, timeoutMillis: 120_000 })
    })
  )

  it.effect.prop(
    "round-trips schema-derived Tika Server config through encoded form",
    [Arbitrary.schema(TikaServerEngineConfig)],
    Effect.fnUntraced(function* ([config]): Effect.fn.Return<void, S.SchemaError> {
      yield* expectRoundTrip(config)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect.prop(
    "generates valid Tika Server configs for the nightly regression seed",
    [Arbitrary.schema(TikaServerEngineConfig)],
    Effect.fnUntraced(function* ([config]): Effect.fn.Return<void, S.SchemaError> {
      yield* expectRoundTrip(config)
    }),
    { arbitrary: { ...fcRuns(1_000), seed: 1_754_546_950 } }
  )

  it.effect(
    "strips trailing slashes from the base URL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const one = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "http://localhost:9998/" })
      const three = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "http://localhost:9998///" })
      const withPath = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "https://tika.internal/api/" })

      strictEqual(one.baseUrl, TIKA_SERVER_URL)
      strictEqual(three.baseUrl, TIKA_SERVER_URL)
      strictEqual(withPath.baseUrl, "https://tika.internal/api")
    })
  )

  it.effect(
    "rejects a base URL carrying a query string or fragment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const withQuery = yield* Effect.isFailure(
        TikaServerEngineConfig.decodeEffect({ baseUrl: "http://localhost:9998/?token=x" })
      )
      const withFragment = yield* Effect.isFailure(
        TikaServerEngineConfig.decodeEffect({ baseUrl: "http://localhost:9998/#frag" })
      )
      const plain = yield* Effect.isSuccess(TikaServerEngineConfig.decodeEffect({ baseUrl: TIKA_SERVER_URL }))

      assertTrue(withQuery)
      assertTrue(withFragment)
      assertTrue(plain)
    })
  )

  it.effect(
    "accepts http and https base URLs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const http = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "http://tika.internal:9998" })
      const https = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "https://tika.internal/api" })

      strictEqual(http.baseUrl, "http://tika.internal:9998")
      strictEqual(https.baseUrl, "https://tika.internal/api")
    })
  )

  it("rejects a non-normalized base URL passed straight to the constructor", () => {
    // make skips decode transformations, so the trailing-slash check must refuse instead of yielding //rmeta/text.
    assertNone(TikaServerEngineConfig.makeOption({ baseUrl: URLStr.make("http://localhost:9998/") }))
    assertNone(TikaServerEngineConfig.makeOption({ baseUrl: URLStr.make("http://localhost:9998///") }))
  })

  it("accepts an already-normalized base URL through the constructor", () => {
    strictEqual(TikaServerEngineConfig.make({ baseUrl: URLStr.make(TIKA_SERVER_URL) }).baseUrl, TIKA_SERVER_URL)
    strictEqual(TikaServerEngineConfig.make({}).baseUrl, TIKA_SERVER_URL)
  })

  it.effect(
    "rejects base URLs that are not http or https",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // An opaque URL such as A:/ would not survive trailing-slash stripping unchanged.
      for (const baseUrl of ["ftp://tika.internal", "file:///tmp/tika", "A:/"]) {
        const refused = yield* Effect.isFailure(TikaServerEngineConfig.decodeEffect({ baseUrl }))
        assertTrue(refused)
      }
    })
  )
})

describe("makeTikaServerFileProcessingEngine", () => {
  it.effect(
    "reports the engine name and the probed runtime version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({}),
        respond: serving(rmetaFor("PlainText"))
      })

      strictEqual(engine.descriptor.name, "apache-tika")
      strictEqual(engine.descriptor.engine, "Tika")
      strictEqual(engine.descriptor.version, tikaVersionResponse)
    })
  )

  it.effect(
    "constructs without a version and fails extraction as EngineUnavailable when the server is down",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({}),
        respond: stub({ rmeta: transportFailure, version: transportFailure })
      })

      assertNone(O.fromUndefinedOr(engine.descriptor.version))

      const operation = yield* extractOperation({ format: "PlainText" })
      const error = yield* engine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "EngineUnavailable")
    })
  )

  for (const format of extractableFormats) {
    it.effect(
      `extracts text and metadata for ${format}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const engine = yield* serverEngine({
          config: TikaServerEngineConfig.make({}),
          respond: serving(rmetaFor(format))
        })
        const operation = yield* extractOperation({ format })
        const result = yield* engine.extract(operation)

        strictEqual(result.engine, "apache-tika")
        strictEqual(result.format, format)
        strictEqual(result.text, fixtureText(format))
        strictEqual(result.metadata["dc:title"], `${format} fixture`)
        assertTrue(O.fromUndefinedOr(result.metadata["X-TIKA:Parsed-By"]).pipe(O.exists(Str.includes("DefaultParser"))))
        assertNone(O.fromUndefinedOr(result.metadata["X-TIKA:content"]))
      })
    )
  }

  it.effect(
    "returns metadata only for image-metadata sources",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({}),
        respond: serving(rmetaFor("ImageMetadata"))
      })
      const operation = yield* extractOperation({ format: "ImageMetadata" })
      const result = yield* engine.extract(operation)

      assertNone(O.fromUndefinedOr(result.text))
      strictEqual(result.metadata["Content-Type"], "image/png")
    })
  )

  for (const format of classifiedOnlyFormats) {
    it.effect(
      `classifies ${format} without extracting it`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
        const engine = yield* serverEngine({
          config: TikaServerEngineConfig.make({}),
          respond: serving(rmetaFor(format))
        })
        const operation = yield* extractOperation({ format })
        const error = yield* engine.extract(operation).pipe(Effect.flip)

        strictEqual(error.reason, "UnsupportedFileFormat")
      })
    )
  }

  it.effect(
    "fails with FileExtractionFailed when the source carries no readable content",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({}),
        respond: serving(rmetaFor("PlainText"))
      })
      const operation = yield* extractOperation({ format: "PlainText", withoutContent: true })
      const error = yield* engine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "FileExtractionFailed")
    })
  )
})

describe("makeTikaServerFileProcessingEngine output budgets", () => {
  it.effect(
    "fails with OutputLimitExceeded when the driver budget is exceeded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* failureReason({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(4)) }),
        respond: serving(rmetaFor("PlainText"))
      })

      strictEqual(reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "lets a tighter per-operation budget win over the driver budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(4_096)) }),
        respond: serving(rmetaFor("PlainText"))
      })
      const operation = yield* extractOperation({ format: "PlainText", maxMaterializedBytes: 4 })
      const error = yield* engine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "lets a tighter driver budget win over the per-operation budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(4)) }),
        respond: serving(rmetaFor("PlainText"))
      })
      const operation = yield* extractOperation({ format: "PlainText", maxMaterializedBytes: 4_096 })
      const error = yield* engine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "extracts normally when both budgets leave room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(4_096)) }),
        respond: serving(rmetaFor("PlainText"))
      })
      const operation = yield* extractOperation({ format: "PlainText", maxMaterializedBytes: 4_096 })
      const result = yield* engine.extract(operation)

      strictEqual(result.text, fixtureText("PlainText"))
    })
  )

  it.effect(
    "counts response metadata against the budget, not just extracted text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const body = yield* metadataHeavyPayload
      const reason = yield* failureReason({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(1_024)) }),
        respond: serving(answer({ body, status: 200 }))
      })

      strictEqual(reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "enforces the budget before parsing the response body",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      // The body is oversized and unparseable; the budget wins only if it is checked before JSON decoding.
      const reason = yield* failureReason({
        config: TikaServerEngineConfig.make({ maxOutputBytes: O.some(PosInt.make(64)) }),
        respond: serving(answer({ body: Str.repeat(4_000)("x"), status: 200 }))
      })

      strictEqual(reason, "OutputLimitExceeded")
    })
  )
})

describe("makeTikaServerFileProcessingEngine request shape", () => {
  it.effect(
    "targets exactly <baseUrl>/rmeta/text when the base URL has a trailing slash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const captured = MutableRef.make(A.empty<string>())
      const respond = serving(rmetaFor("PlainText"))
      const config = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: "http://localhost:9998/" })
      const engine = yield* serverEngine({
        config,
        respond: (request) => {
          MutableRef.update(captured, A.append(request.url))
          return respond(request)
        }
      })
      const operation = yield* extractOperation({ format: "PlainText" })
      yield* engine.extract(operation)

      const urls = MutableRef.get(captured)
      assertTrue(A.contains(urls, `${TIKA_SERVER_URL}/version`))
      assertTrue(A.contains(urls, `${TIKA_SERVER_URL}/rmeta/text`))
      assertFalse(A.some(urls, Str.includes("//rmeta")))
    })
  )
})

describe("makeTikaServerFileProcessingEngine error boundary", () => {
  it.effect.each([
    { body: "", expected: "UnsupportedFileFormat", name: "a 415 response", status: 415 },
    { body: "boom", expected: "FileExtractionFailed", name: "a 500 response", status: 500 },
    { body: "unparseable", expected: "FileExtractionFailed", name: "a 422 response", status: 422 },
    { body: "{not json at all", expected: "FileExtractionFailed", name: "an undecodable body", status: 200 },
    { body: "[]", expected: "FileExtractionFailed", name: "an empty rmeta array", status: 200 }
  ])(
    "maps $name to $expected",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* failureReason({
        config: TikaServerEngineConfig.make({}),
        respond: serving(answer({ body: row.body, status: row.status }))
      })

      strictEqual(reason, row.expected)
    })
  )

  it.effect(
    "maps a transport failure to EngineUnavailable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* failureReason({
        config: TikaServerEngineConfig.make({}),
        respond: serving(transportFailure)
      })

      strictEqual(reason, "EngineUnavailable")
    })
  )

  it.effect(
    "maps a slow Tika Server to OperationTimedOut",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const started = yield* Deferred.make<void>()
      const engine = yield* serverEngine({
        config: TikaServerEngineConfig.make({ timeoutMillis: PosInt.make(5) }),
        respond: serving((request) =>
          Deferred.succeed(started, undefined).pipe(
            Effect.andThen(rmetaFor("PlainText")(request).pipe(Effect.delay("500 millis")))
          )
        )
      })
      const operation = yield* extractOperation({ format: "PlainText" })
      const request = yield* engine.extract(operation).pipe(Effect.flip, Effect.forkChild)
      yield* Deferred.await(started)
      yield* TestClock.adjust("5 millis")
      const error = yield* Fiber.join(request)

      // TestClock advances only once supervised fibers suspend, so the response delay and the deadline are both armed.
      strictEqual(error.reason, "OperationTimedOut")
    })
  )
})

describe("makeTikaServerFileProcessingEngineFromEnv", () => {
  it.effect(
    "resolves BEEP_TIKA_* configuration through the Config provider",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const engine = yield* makeTikaServerFileProcessingEngineFromEnv().pipe(
        Effect.provideService(HttpClient.HttpClient, clientFor(serving(rmetaFor("PlainText")))),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            [BEEP_TIKA_BASE_URL_ENV]: TIKA_SERVER_URL,
            [BEEP_TIKA_MAX_OUTPUT_BYTES_ENV]: "4",
            [BEEP_TIKA_TIMEOUT_MILLIS_ENV]: "30000"
          })
        )
      )

      strictEqual(engine.descriptor.version, tikaVersionResponse)

      const operation = yield* extractOperation({ format: "PlainText" })
      const error = yield* engine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "fails with a Config error when BEEP_TIKA_* values are undecodable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProcessingEngineShape> {
      const error = yield* makeTikaServerFileProcessingEngineFromEnv().pipe(
        Effect.provideService(HttpClient.HttpClient, clientFor(serving(rmetaFor("PlainText")))),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown(R.singleton(BEEP_TIKA_TIMEOUT_MILLIS_ENV, "not-a-number"))
        ),
        Effect.flip
      )

      strictEqual(error.reason, "Config")
    })
  )
})
