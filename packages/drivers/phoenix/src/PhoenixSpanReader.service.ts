/**
 * Reading back one stored span from Phoenix by its exact identity, bounded in time, size and concurrency.
 *
 * **Details**
 *
 * The reader asks for one span by its trace and span id and returns only the attributes the caller listed. No answer
 * leaves it whole: an unexpected attribute, an event or a message is dropped, and a failure carries only its reason.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { PhoenixConfigInput } from "./Phoenix.config.ts"
import type { PhoenixSpanReadErrorReason } from "./Phoenix.errors.ts"
import { PhoenixSpanReadError } from "./Phoenix.errors.ts"
import type { PhoenixSpanLookup } from "./PhoenixModels.schema.ts"
import { PhoenixSpanAttributeValue, PhoenixStoredSpan } from "./PhoenixModels.schema.ts"
import { $I } from "./internal/identity.ts"

/** The largest answer the reader reads, in bytes: 256 KiB. */
const MAX_ANSWER_BYTES = 262_144

/** How long one lookup may take before it fails as timed out. */
const LOOKUP_DEADLINE = "5 seconds"

/** The hosts a plain-HTTP origin may name: this machine only. */
const LOOPBACK_HOSTS = ["127.0.0.1", "localhost", "[::1]"]

/**
 * What the span reader does: look up one stored span by its exact identity.
 *
 * @category services
 */
export interface PhoenixSpanReaderShape {
  /**
   * Look up one span; `None` when Phoenix stores no span with that identity.
   *
   * **Details**
   *
   * Only one lookup runs at a time: a second one started while the first runs fails as `Busy` at once.
   */
  readonly lookup: (input: PhoenixSpanLookup) => Effect.Effect<O.Option<PhoenixStoredSpan>, PhoenixSpanReadError>
}

/** A failure with only its reason. */
const failure = (reason: PhoenixSpanReadErrorReason): PhoenixSpanReadError => PhoenixSpanReadError.make({ reason })

/** The identity of one span row, as Phoenix's span API writes it. */
class SpanContext extends S.Opaque<SpanContext, { readonly brand: unique symbol }>()(
  S.Struct({
    traceId: PhoenixStoredSpan.fields.traceId,
    spanId: PhoenixStoredSpan.fields.spanId
  }).pipe(
    S.encodeKeys({ traceId: "trace_id", spanId: "span_id" }),
    $I.annotate("SpanContext", { description: "The identity of one span row, as Phoenix's span API writes it." })
  )
) {}

/** One span row, as Phoenix's span API writes it, its attributes not yet narrowed to those asked for. */
class SpanRow extends S.Opaque<SpanRow, { readonly brand: unique symbol }>()(
  S.Struct({
    context: SpanContext,
    parentId: PhoenixStoredSpan.fields.parentId,
    name: PhoenixStoredSpan.fields.name,
    spanKind: PhoenixStoredSpan.fields.kind,
    startTime: PhoenixStoredSpan.fields.startTime,
    endTime: PhoenixStoredSpan.fields.endTime,
    statusCode: PhoenixStoredSpan.fields.status,
    attributes: S.Record(S.String, S.Unknown)
  }).pipe(
    S.encodeKeys({
      parentId: "parent_id",
      spanKind: "span_kind",
      startTime: "start_time",
      endTime: "end_time",
      statusCode: "status_code"
    }),
    $I.annotate("SpanRow", { description: "One span row, as Phoenix's span API writes it." })
  )
) {}

/** One page of span rows: at most two, since a lookup asks for two to tell one match from many. */
class SpanPage extends S.Opaque<SpanPage, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Array(SpanRow).check(S.isMaxLength(2)),
    nextCursor: S.String.pipe(S.OptionFromNullOr)
  }).pipe(
    S.encodeKeys({ nextCursor: "next_cursor" }),
    $I.annotate("SpanPage", { description: "One page of span rows." })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/** The attributes the lookup asked for, each a scalar the stored-span model accepts. */
const decodeAttributes = S.decodeUnknownEffect(S.Record(S.String, PhoenixSpanAttributeValue))

/** Whether a URL is HTTPS, or plain HTTP on this machine. */
const isAllowedScheme = (url: URL): boolean =>
  url.protocol === "https:" || (url.protocol === "http:" && A.contains(LOOPBACK_HOSTS, url.hostname))

/** Whether a URL names an origin alone: no credentials, query, fragment or path. */
const isBareOrigin = (url: URL): boolean =>
  A.every([url.username, url.password, url.search, url.hash], Str.isEmpty) && url.pathname === "/"

/** The origin a lookup is sent to: HTTPS, or plain HTTP on this machine, with no path, credentials or query. */
const allowedOrigin = Effect.fnUntraced(function* (baseUrl: string): Effect.fn.Return<string, PhoenixSpanReadError> {
  const url = yield* Effect.try({ try: () => new URL(baseUrl), catch: () => failure("Configuration") })
  if (!(isAllowedScheme(url) && isBareOrigin(url))) {
    return yield* failure("Configuration")
  }
  return url.origin
})

/** What a body read has held so far: the text decoded and the bytes it came from. */
interface BodyRead {
  readonly text: string
  readonly bytes: number
}

/** An answer's body as UTF-8 text, refused past the byte bound and on any invalid byte. */
const readBodyText = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<string, PhoenixSpanReadError> {
  const decoder = new TextDecoder("utf-8", { fatal: true })
  const read = yield* response.stream.pipe(
    Stream.mapError(() => failure("Transport")),
    Stream.runFoldEffect(
      (): BodyRead => ({ text: "", bytes: 0 }),
      (acc, chunk) =>
        acc.bytes + chunk.byteLength > MAX_ANSWER_BYTES
          ? Effect.fail(failure("Oversize"))
          : Effect.try({
              try: (): BodyRead => ({
                text: Str.concat(acc.text, decoder.decode(chunk, { stream: true })),
                bytes: acc.bytes + chunk.byteLength
              }),
              catch: () => failure("InvalidResponse")
            })
    )
  )
  const rest = yield* Effect.try({ try: () => decoder.decode(), catch: () => failure("InvalidResponse") })
  return Str.concat(read.text, rest)
})

/** A content type whose media type, in any case and without its parameters, is JSON. */
const JSON_MEDIA_TYPE = /^\s*application\/json\s*(?:;|$)/i

/** A content encoding, in any case, that leaves the body as it is. */
const IDENTITY_ENCODING = /^\s*identity\s*$/i

/** An answer read as a page of span rows: a found 200 with a plain JSON body, or the failure that says why not. */
const readSpanPage = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<SpanPage, PhoenixSpanReadError> {
  if (response.status === 404) {
    return yield* failure("NotFound")
  }
  if (response.status !== 200) {
    return yield* failure("Http")
  }
  const json = O.exists(Headers.get(response.headers, "content-type"), (contentType) =>
    JSON_MEDIA_TYPE.test(contentType)
  )
  const encoded = O.exists(
    Headers.get(response.headers, "content-encoding"),
    (encoding) => !IDENTITY_ENCODING.test(encoding)
  )
  if (!json || encoded) {
    return yield* failure("InvalidResponse")
  }
  const text = yield* readBodyText(response)
  return yield* SpanPage.FromJson.decodeEffect(text).pipe(Effect.mapError(() => failure("InvalidResponse")))
})

/** The one row of a page as a stored span, narrowed to the attributes asked for and checked against the lookup. */
const projectRow = Effect.fnUntraced(function* (input: {
  readonly row: SpanRow
  readonly lookup: PhoenixSpanLookup
}): Effect.fn.Return<PhoenixStoredSpan, PhoenixSpanReadError> {
  const { row, lookup } = input
  if (row.context.traceId !== lookup.traceId || row.context.spanId !== lookup.spanId) {
    return yield* failure("InvalidResponse")
  }
  const attributes = yield* decodeAttributes(
    R.filter(row.attributes, (_value, key) => A.contains(lookup.attributeKeys, key))
  ).pipe(Effect.mapError(() => failure("InvalidResponse")))
  return yield* PhoenixStoredSpan.makeEffect({
    traceId: row.context.traceId,
    spanId: row.context.spanId,
    parentId: row.parentId,
    name: row.name,
    kind: row.spanKind,
    startTime: row.startTime,
    endTime: row.endTime,
    status: row.statusCode,
    attributes
  }).pipe(Effect.mapError(() => failure("InvalidResponse")))
})

/** A page as the lookup's answer: no row is `None`, one row is the span, and more than one is ambiguous. */
const projectPage = Effect.fnUntraced(function* (input: {
  readonly page: SpanPage
  readonly lookup: PhoenixSpanLookup
}): Effect.fn.Return<O.Option<PhoenixStoredSpan>, PhoenixSpanReadError> {
  const { page, lookup } = input
  if (O.isSome(page.nextCursor) || A.length(page.data) > 1) {
    return yield* failure("Ambiguous")
  }
  return yield* O.match(A.head(page.data), {
    onNone: () => Effect.succeedNone,
    onSome: (row) => Effect.map(projectRow({ row, lookup }), O.some)
  })
})

/** The reader over the HTTP client in context, for a configuration whose origin it accepts. */
const reader = Effect.fnUntraced(function* (
  config: PhoenixConfigInput
): Effect.fn.Return<PhoenixSpanReaderShape, PhoenixSpanReadError, HttpClient.HttpClient> {
  const origin = yield* allowedOrigin(config.baseUrl)
  const client = yield* HttpClient.HttpClient
  const permit = yield* Semaphore.make(1)

  const lookup: PhoenixSpanReaderShape["lookup"] = Effect.fn("PhoenixSpanReader.lookup")(function* (
    input: PhoenixSpanLookup
  ): Effect.fn.Return<O.Option<PhoenixStoredSpan>, PhoenixSpanReadError> {
    const request = HttpClientRequest.get(`${origin}/v1/projects/${encodeURIComponent(input.project)}/spans`).pipe(
      HttpClientRequest.setUrlParams({ limit: "2", trace_id: input.traceId, span_id: input.spanId }),
      HttpClientRequest.setHeaders(config.headers),
      (base) =>
        O.match(config.apiKey, {
          onNone: () => base,
          onSome: (apiKey) => HttpClientRequest.bearerToken(base, apiKey)
        }),
      HttpClientRequest.setHeaders({ accept: "application/json", "accept-encoding": "identity" })
    )
    const exchange = client.execute(request).pipe(
      Effect.mapError(() => failure("Transport")),
      Effect.flatMap(readSpanPage),
      Effect.flatMap((page) => projectPage({ page, lookup: input })),
      Effect.scoped
    )
    const answered = yield* exchange.pipe(
      Effect.timeoutOrElse({ duration: LOOKUP_DEADLINE, orElse: () => Effect.fail(failure("TimedOut")) }),
      permit.withPermitsIfAvailable(1)
    )
    return yield* O.match(answered, {
      onNone: () => Effect.fail(failure("Busy")),
      onSome: (span) => Effect.succeed(span)
    })
  })

  return { lookup }
})

/**
 * Reads back one stored span from Phoenix by its exact identity.
 *
 * **Details**
 *
 * The origin must be HTTPS, or plain HTTP on this machine, with no path, credentials or query; any other fails the
 * layer as `Configuration`. Each lookup has a five-second deadline, reads at most 256 KiB, and runs alone: there is no
 * queue. The reader never reads the environment and is meant for an HTTP client that neither retries nor follows
 * redirects.
 *
 * @category services
 */
export class PhoenixSpanReader extends Context.Service<PhoenixSpanReader, PhoenixSpanReaderShape>()(
  $I.id("PhoenixSpanReader")
) {
  /**
   * The reader for a configuration the caller holds, over the HTTP client in context.
   *
   * **Example** (A layer from a held configuration)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import { PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
   * import { PhoenixSpanReader } from "@beep/phoenix/PhoenixSpanReader"
   *
   * Layer.isLayer(PhoenixSpanReader.makeLayer(PhoenixConfigInput.make({})))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (
    config: PhoenixConfigInput
  ): Layer.Layer<PhoenixSpanReader, PhoenixSpanReadError, HttpClient.HttpClient> =>
    Layer.effect(PhoenixSpanReader, reader(config))
}
