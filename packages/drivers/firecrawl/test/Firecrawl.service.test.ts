/**
 * The Firecrawl service against an HTTP client double: the request it sends (address, bearer key, formats), the
 * answers it keeps and refuses (a PDF, a refusal, a failed scrape, a body above the bound), a key read only once and
 * only on the first scrape, and the test layer. No test calls Firecrawl.
 *
 * @packageDocumentation
 */

import { describe, layer } from "@effect/vitest"
import { assertInclude, assertNone, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { Firecrawl } from "@beep/firecrawl/Firecrawl"
import {
  FIRECRAWL_API_KEY_REFERENCE,
  FIRECRAWL_MAX_RESPONSE_BYTES,
  FirecrawlConfigInput,
  FirecrawlOptions
} from "@beep/firecrawl/FirecrawlConfig"
import type { FirecrawlErrorReason } from "@beep/firecrawl/FirecrawlError"
import { FirecrawlError } from "@beep/firecrawl/FirecrawlError"
import type { FirecrawlScrapeResult } from "@beep/firecrawl/FirecrawlModels"
import { FirecrawlScrapeRequest, decodeFirecrawlScrapeBody } from "@beep/firecrawl/FirecrawlModels"
import { UnknownValue } from "@beep/schema/Wire"

import { $T } from "./support/identity.ts"

/** The page a test asks for, by name. */
const target = (name: string): string => `https://example.org/${name}`

/** A value as JSON text. */
const json = (value: unknown): string => Result.getOrThrow(UnknownValue.FromJson.encodeUnknownResult(value))

/** A page to answer with: its name, and the fields of its data that differ from a plain HTML report. */
interface PageInput {
  readonly name: string
  readonly data: R.ReadonlyRecord<string, unknown>
}

/** A successful scrape answer for a page. */
const page = (input: PageInput): string =>
  json({
    success: true,
    data: {
      markdown: "# Report\n\nFull text.",
      rawHtml: "<html><body><h1>Report</h1><p>Full text.</p></body></html>",
      metadata: { sourceURL: target(input.name), statusCode: 200, contentType: "text/html" },
      ...input.data
    }
  })

/** The answer for a page whose metadata reports the given content type. */
const labelled = (input: { readonly name: string; readonly contentType: string }): Response =>
  new Response(
    page({
      name: input.name,
      data: { metadata: { sourceURL: target(input.name), statusCode: 200, contentType: input.contentType } }
    }),
    { status: 200 }
  )

/** What the double answers, by the end of the page asked for. */
const routes: ReadonlyArray<readonly [string, () => Response]> = [
  [
    "/declared",
    () => new Response(page({ name: "declared", data: {} }), { status: 200, headers: { "content-length": "999999" } })
  ],
  ["/pdf-body", () => new Response(page({ name: "pdf-body", data: { rawHtml: "%PDF-1.7 binary" } }), { status: 200 })],
  ["/pdf-label", () => labelled({ name: "pdf-label", contentType: "application/pdf" })],
  ["/pdf-param", () => labelled({ name: "pdf-param", contentType: "text/html; name=pdf-guide" })],
  ["/unauthorized", () => new Response("{}", { status: 401 })],
  ["/limited", () => new Response("{}", { status: 429 })],
  ["/failed", () => new Response(json({ success: false, error: "blocked" }), { status: 200 })],
  ["/malformed", () => new Response(json({ success: true, data: { markdown: "x" } }), { status: 200 })]
]

/** The answer for the page asked for: its route's, or a plain report. */
const respondTo = (requested: O.Option<string>): Response =>
  A.findFirst(routes, ([suffix]) => requested.pipe(O.exists(Str.endsWith(suffix)))).pipe(
    O.match({
      onNone: () => new Response(page({ name: "report", data: {} }), { status: 200 }),
      onSome: ([, respond]) => respond()
    })
  )

/** A request body's text, when it was sent as bytes. */
const bodyText = (body: HttpBody.HttpBody): O.Option<string> =>
  body instanceof HttpBody.Uint8Array ? O.some(new TextDecoder().decode(body.body)) : O.none()

/** The page a scrape request body asks for. */
const requestedPage = (body: O.Option<string>): O.Option<string> =>
  body.pipe(O.flatMap((text) => Str.match(/"url":"([^"]+)"/)(text).pipe(O.flatMap(A.get(1)))))

/** One request the double answered. */
interface Seen {
  readonly url: string
  readonly authorization: O.Option<string>
  readonly body: O.Option<string>
}

/** What the request record offers: the last request the double answered. */
interface RequestsShape {
  readonly last: Effect.Effect<Seen, Cause.NoSuchElementError>
}

/** The requests the HTTP client double answered. */
class Requests extends Context.Service<Requests, RequestsShape>()($T.id("Requests")) {}

/** How many times a lazy key was read. */
interface KeyReadsShape {
  readonly count: Effect.Effect<number>
}

/** The count of key reads a lazy-key layer made. */
class KeyReads extends Context.Service<KeyReads, KeyReadsShape>()($T.id("KeyReads")) {}

/** An HTTP client double answering by route, and the record of what it answered. */
const recordingHttp = Effect.fnUntraced(function* (): Effect.fn.Return<Layer.Layer<HttpClient.HttpClient | Requests>> {
  const seen = yield* Ref.make(A.empty<Seen>())
  const double = HttpClient.make((request) => {
    const body = bodyText(request.body)
    const entry: Seen = { url: request.url, authorization: O.fromUndefinedOr(request.headers.authorization), body }
    return Ref.update(seen, A.append(entry)).pipe(
      Effect.as(HttpClientResponse.fromWeb(request, body.pipe(requestedPage, respondTo)))
    )
  })
  const requests = Layer.sync(Requests, () => {
    const last: RequestsShape["last"] = Ref.get(seen).pipe(Effect.flatMap((all) => Effect.fromOption(A.last(all))))
    return Requests.of({ last })
  })
  return double.pipe(Layer.succeed(HttpClient.HttpClient), Layer.merge(requests))
})

/** The live service with a held key and the given bound, over the double. */
const liveLayer = (maxResponseBytes: number): Layer.Layer<Firecrawl | HttpClient.HttpClient | Requests> =>
  Layer.unwrap(
    recordingHttp().pipe(
      Effect.map((http) =>
        Firecrawl.makeLayer(FirecrawlConfigInput.make({ apiKey: Redacted.make("test-key"), maxResponseBytes })).pipe(
          Layer.provideMerge(http)
        )
      )
    )
  )

/** The live service with a key read on first use, over the double, and the count of its reads. */
const lazyKeyLayer = Effect.fnUntraced(function* (): Effect.fn.Return<Layer.Layer<Firecrawl | KeyReads>> {
  const reads = yield* Ref.make(0)
  const http = yield* recordingHttp()
  const firecrawl = Firecrawl.makeLayerWithKey({
    apiKey: Ref.update(reads, Num.increment).pipe(Effect.as(Redacted.make("lazy-key"))),
    options: FirecrawlOptions.make({})
  }).pipe(Layer.provide(http))
  const keyReads = Layer.sync(KeyReads, () => {
    const count: KeyReadsShape["count"] = Ref.get(reads)
    return KeyReads.of({ count })
  })
  return Layer.merge(firecrawl, keyReads)
})

/** A scrape of the named page. */
const scrape = Effect.fn("test.scrape")(function* (
  name: string
): Effect.fn.Return<FirecrawlScrapeResult, FirecrawlError, Firecrawl> {
  const firecrawl = yield* Firecrawl
  return yield* firecrawl.scrape(FirecrawlScrapeRequest.make({ url: target(name) }))
})

/** Why a scrape of the named page failed. */
const failureReason = (name: string): Effect.Effect<FirecrawlErrorReason, FirecrawlScrapeResult, Firecrawl> =>
  scrape(name).pipe(
    Effect.flip,
    Effect.map((error) => error.reason)
  )

describe("Firecrawl", () => {
  layer(liveLayer(FIRECRAWL_MAX_RESPONSE_BYTES), { timeout: "30 seconds" })((it) => {
    it.effect(
      "scrapes markdown and raw HTML with a bearer key and retains the exact body",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FirecrawlError | Cause.NoSuchElementError,
        Firecrawl | Requests
      > {
        const result = yield* scrape("report")
        const requests = yield* Requests
        const request = yield* requests.last

        assertInclude(result.document.markdown, "Full text.")
        strictEqual(new TextDecoder().decode(result.body), page({ name: "report", data: {} }))
        strictEqual(request.url, "https://api.firecrawl.dev/v2/scrape")
        deepStrictEqual(request.authorization, O.some("Bearer test-key"))
        assertTrue(request.body.pipe(O.exists(Str.includes('"formats":["markdown","rawHtml"]'))))
      })
    )

    it.effect(
      "rejects a PDF target even when it is labelled as HTML",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlScrapeResult, Firecrawl> {
        const byBody = yield* failureReason("pdf-body")
        const byLabel = yield* failureReason("pdf-label")

        deepStrictEqual([byBody, byLabel], ["UnsupportedContent", "UnsupportedContent"])
      })
    )

    it.effect(
      "keeps an HTML page whose content-type parameter mentions pdf",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlError, Firecrawl> {
        const result = yield* scrape("pdf-param")

        deepStrictEqual(O.fromUndefinedOr(result.document.metadata.contentType), O.some("text/html; name=pdf-guide"))
      })
    )

    it.effect(
      "maps provider statuses and unsuccessful scrapes to typed reasons",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlScrapeResult, Firecrawl> {
        const reasons = yield* Effect.forEach(["unauthorized", "limited", "failed", "malformed"], failureReason, {
          concurrency: 1
        })

        deepStrictEqual(reasons, ["Unauthorized", "RateLimited", "ScrapeFailed", "ResponseDecoding"])
      })
    )
  })

  layer(liveLayer(64), { timeout: "30 seconds" })((it) => {
    it.effect(
      "rejects a body above the bound whether or not Content-Length declares it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlScrapeResult, Firecrawl> {
        const declared = yield* failureReason("declared")
        const streamed = yield* failureReason("report")

        deepStrictEqual([declared, streamed], ["ResponseBound", "ResponseBound"])
      })
    )
  })

  layer(Layer.unwrap(lazyKeyLayer()), { timeout: "30 seconds" })((it) => {
    it.effect(
      "resolves a lazy key once and never before the first scrape",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlError, Firecrawl | KeyReads> {
        const keyReads = yield* KeyReads
        const before = yield* keyReads.count
        yield* scrape("report")
        yield* scrape("report")
        const after = yield* keyReads.count

        strictEqual(before, 0)
        strictEqual(after, 1)
      })
    )
  })

  layer(
    Firecrawl.makeTestLayer((request) =>
      decodeFirecrawlScrapeBody({
        requestedUrl: request.url,
        body: new TextEncoder().encode(page({ name: "report", data: {} }))
      })
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "answers through the test layer and keeps the key a reference",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, FirecrawlError, Firecrawl> {
        const result = yield* scrape("report")

        strictEqual(result.document.metadata.statusCode, 200)
        strictEqual(FIRECRAWL_API_KEY_REFERENCE, "op://BEEP_SECRETS/BEEP_SECRETS/AI_FIRECRAWL_API_KEY")
        assertNone(FirecrawlError.make({ reason: "Transport", message: "x" }).status)
      })
    )
  })

  layer(ConfigProvider.layer(ConfigProvider.fromUnknown({})), { timeout: "30 seconds" })((it) => {
    it.effect(
      "fails the live layer with a config reason when no key is set",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Context.Context<Firecrawl>, Scope.Scope> {
        const failure = yield* Layer.build(Firecrawl.layer).pipe(Effect.flip)

        strictEqual(failure.reason, "Config")
        strictEqual(failure.message, "FIRECRAWL_API_KEY is not configured.")
      })
    )
  })
})
