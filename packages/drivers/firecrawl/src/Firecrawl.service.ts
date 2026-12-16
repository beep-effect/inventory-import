/**
 * Scraping one page through Firecrawl: the service, its live layers, and a test layer.
 *
 * **Details**
 *
 * The key is `Redacted` from end to end: read from config or a caller's effect, sent only as the bearer header,
 * never logged and never put on a span. An answer is read up to a byte bound and never followed through a redirect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { FirecrawlConfigInput } from "./Firecrawl.config.ts"
import { FIRECRAWL_API_URL, FirecrawlOptions } from "./Firecrawl.config.ts"
import { FirecrawlError } from "./Firecrawl.errors.ts"
import type { FirecrawlScrapeRequest, FirecrawlScrapeResult } from "./FirecrawlModels.rules.ts"
import { decodeFirecrawlScrapeBody } from "./FirecrawlModels.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the Firecrawl service does: scrape one page.
 *
 * @category services
 */
export interface FirecrawlShape {
  /** Scrape one URL as markdown and raw HTML, keeping the answer's bytes within the bound. */
  readonly scrape: (request: FirecrawlScrapeRequest) => Effect.Effect<FirecrawlScrapeResult, FirecrawlError>
}

/** Firecrawl v2 scrape request body. */
class ScrapeRequestBody extends S.Opaque<ScrapeRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    // literal-case: Firecrawl's v2 API names its scrape formats in camel case
    formats: S.Array(S.Literals(["markdown", "rawHtml"])),
    onlyMainContent: S.Boolean
  }).pipe($I.annotate("ScrapeRequestBody", { description: "Firecrawl v2 scrape request body." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

declare namespace ScrapeRequestBody {
  /**
   * Encoded representation of {@link ScrapeRequestBody}.
   *
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly formats: ReadonlyArray<"markdown" | "rawHtml">
    readonly onlyMainContent: boolean
  }
}

/** The failure an answer's status outside 2xx stands for: a refused key, the rate limit, or any other status. */
const statusError = (status: number): FirecrawlError =>
  Match.value(status).pipe(
    Match.whenOr(401, 402, 403, () =>
      FirecrawlError.make({
        reason: "Unauthorized",
        message: `Firecrawl refused the request with HTTP ${status}.`,
        status: O.some(status)
      })
    ),
    Match.when(429, () =>
      FirecrawlError.make({ reason: "RateLimited", message: "Firecrawl rate limit reached.", status: O.some(status) })
    ),
    Match.orElse(() =>
      FirecrawlError.make({
        reason: "ResponseStatus",
        message: `Firecrawl returned HTTP ${status}.`,
        status: O.some(status)
      })
    )
  )

/** Whether a status is a success. */
const isSuccess = Num.between({ minimum: 200, maximum: 299 })

/** The bytes read so far and how many there are. */
interface Collected {
  readonly chunks: ReadonlyArray<Uint8Array>
  readonly total: number
}

/** One buffer holding the collected chunks in order. */
const joined = (collected: Collected): Uint8Array => {
  const bytes = new Uint8Array(collected.total)
  A.reduce(collected.chunks, 0, (offset, chunk) => {
    bytes.set(chunk, offset)
    return offset + chunk.byteLength
  })
  return bytes
}

/**
 * An answer's body, refused before it is read when its declared length is above the bound, and cut off with a
 * failure as soon as the bytes read pass it.
 */
const readBoundedBody = Effect.fn("Firecrawl.readBoundedBody")(function* (input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly limit: number
}): Effect.fn.Return<Uint8Array, FirecrawlError> {
  const { response, limit } = input
  const declared = S.decodeUnknownOption(S.FiniteFromString)(response.headers["content-length"])
  if (O.isSome(declared) && declared.value > limit) {
    return yield* FirecrawlError.make({
      reason: "ResponseBound",
      message: `Firecrawl response declared ${declared.value} bytes above the ${limit}-byte bound.`
    })
  }
  const tooLarge = FirecrawlError.make({
    reason: "ResponseBound",
    message: `Firecrawl response exceeded the ${limit}-byte observed stream bound.`
  })
  const collected = yield* response.stream.pipe(
    Stream.mapError(() => FirecrawlError.make({ reason: "Transport", message: "Firecrawl response stream failed." })),
    Stream.runFoldEffect(
      (): Collected => ({ chunks: A.empty<Uint8Array>(), total: 0 }),
      (acc, chunk) =>
        acc.total + chunk.byteLength > limit
          ? Effect.fail(tooLarge)
          : Effect.succeed({ chunks: A.append(acc.chunks, chunk), total: acc.total + chunk.byteLength })
    )
  )
  return joined(collected)
})

/** The scrape member over the HTTP client in context, its key read once, on the first scrape. */
const scrapeService = Effect.fnUntraced(function* (input: {
  readonly apiKey: Effect.Effect<Redacted.Redacted<string>, FirecrawlError>
  readonly options: FirecrawlOptions
}): Effect.fn.Return<FirecrawlShape, never, HttpClient.HttpClient> {
  const client = yield* HttpClient.HttpClient
  const cachedKey = yield* Effect.cached(input.apiKey)
  const scrape: FirecrawlShape["scrape"] = Effect.fn("Firecrawl.scrape")(function* (
    request: FirecrawlScrapeRequest
  ): Effect.fn.Return<FirecrawlScrapeResult, FirecrawlError> {
    const key = yield* cachedKey
    const body = yield* ScrapeRequestBody.FromJson.encodeEffect(
      ScrapeRequestBody.make({
        url: request.url,
        formats: ["markdown", "rawHtml"],
        onlyMainContent: request.onlyMainContent
      })
    ).pipe(
      Effect.mapError(() =>
        FirecrawlError.make({ reason: "Config", message: "Cannot encode the Firecrawl scrape request." })
      )
    )
    const response = yield* client
      .execute(
        HttpClientRequest.post(`${input.options.apiUrl}/v2/scrape`).pipe(
          HttpClientRequest.bearerToken(key),
          HttpClientRequest.acceptJson,
          HttpClientRequest.bodyText(body, "application/json")
        )
      )
      .pipe(
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
        Effect.mapError(() =>
          FirecrawlError.make({ reason: "Transport", message: "Firecrawl request failed in transport." })
        )
      )
    if (!isSuccess(response.status)) {
      return yield* statusError(response.status)
    }
    const bytes = yield* readBoundedBody({ response, limit: input.options.maxResponseBytes })
    return yield* decodeFirecrawlScrapeBody({ requestedUrl: request.url, body: bytes })
  })
  return { scrape }
})

/** The live layer's parts read from config: the key, and the origin, its trailing slashes dropped. */
const configuredLayer = Effect.fnUntraced(function* (): Effect.fn.Return<
  Layer.Layer<Firecrawl, never, HttpClient.HttpClient>,
  FirecrawlError
> {
  const apiKey = yield* Config.Redacted("FIRECRAWL_API_KEY").pipe(
    Effect.mapError(() => FirecrawlError.make({ reason: "Config", message: "FIRECRAWL_API_KEY is not configured." }))
  )
  const apiUrl = yield* Config.String("FIRECRAWL_API_URL").pipe(
    Config.withDefault(FIRECRAWL_API_URL),
    Effect.mapError(() => FirecrawlError.make({ reason: "Config", message: "FIRECRAWL_API_URL could not be read." }))
  )
  const options = yield* FirecrawlOptions.decodeEffect({ apiUrl }).pipe(
    Effect.mapError(() =>
      FirecrawlError.make({ reason: "Config", message: "FIRECRAWL_API_URL is not a URL Firecrawl can be reached at." })
    )
  )
  return Firecrawl.makeLayerWithKey({ apiKey: Effect.succeed(apiKey), options })
})

/**
 * Scrapes one page through Firecrawl.
 *
 * **Details**
 *
 * Every failure is a `FirecrawlError` whose reason says what went wrong. Use `layer` in a program, `makeLayer` or
 * `makeLayerWithKey` when the caller holds the key, and `makeTestLayer` in a test.
 *
 * @category services
 */
export class Firecrawl extends Context.Service<Firecrawl, FirecrawlShape>()($I.id("Firecrawl")) {
  /**
   * The live service with a key already resolved.
   *
   * **Example** (A layer from a held key)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   * import { Firecrawl } from "@beep/firecrawl/Firecrawl"
   * import { FirecrawlConfigInput } from "@beep/firecrawl/FirecrawlConfig"
   *
   * const layer = Firecrawl.makeLayer(FirecrawlConfigInput.make({ apiKey: Redacted.make("a key") }))
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (config: FirecrawlConfigInput): Layer.Layer<Firecrawl, never, HttpClient.HttpClient> =>
    Firecrawl.makeLayerWithKey({
      apiKey: Effect.succeed(config.apiKey),
      options: FirecrawlOptions.make({ apiUrl: config.apiUrl, maxResponseBytes: config.maxResponseBytes })
    })

  /**
   * The live service with a key resolved on the first scrape and kept afterwards.
   *
   * **When to use**
   *
   * When reading the key has a cost, such as a 1Password read, that a command which never scrapes should not pay.
   *
   * **Example** (A layer whose key is read on first use)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   * import { Firecrawl } from "@beep/firecrawl/Firecrawl"
   * import { FirecrawlOptions } from "@beep/firecrawl/FirecrawlConfig"
   *
   * const layer = Firecrawl.makeLayerWithKey({
   *   apiKey: Effect.sync(() => Redacted.make("a key")),
   *   options: FirecrawlOptions.make({})
   * })
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayerWithKey = (input: {
    readonly apiKey: Effect.Effect<Redacted.Redacted<string>, FirecrawlError>
    readonly options: FirecrawlOptions
  }): Layer.Layer<Firecrawl, never, HttpClient.HttpClient> => Layer.effect(Firecrawl, scrapeService(input))

  /**
   * The live service, its key read from `FIRECRAWL_API_KEY` and its origin from `FIRECRAWL_API_URL`.
   *
   * **Details**
   *
   * The origin is {@link FIRECRAWL_API_URL} when unset. A missing key, or an origin that is not a URL, fails the
   * build with a `Config` error; requests are sent with Fetch.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Firecrawl, FirecrawlError> = Layer.unwrap(configuredLayer()).pipe(
    Layer.provide(FetchHttpClient.layer)
  )

  /**
   * A service that answers every scrape with the given handler, for tests.
   *
   * **Example** (A test service that always fails)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import { Firecrawl } from "@beep/firecrawl/Firecrawl"
   * import { FirecrawlError } from "@beep/firecrawl/FirecrawlError"
   *
   * const layer = Firecrawl.makeTestLayer(() =>
   *   Effect.fail(FirecrawlError.make({ reason: "Transport", message: "offline" }))
   * )
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeTestLayer = (handler: FirecrawlShape["scrape"]): Layer.Layer<Firecrawl> =>
    Layer.sync(Firecrawl, () => {
      const scrape: FirecrawlShape["scrape"] = handler
      return Firecrawl.of({ scrape })
    })
}
