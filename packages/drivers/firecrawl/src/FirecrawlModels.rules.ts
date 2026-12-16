/**
 * What a Firecrawl scrape asks and returns, and the rule that reads a scrape answer's bytes into a document: UTF-8
 * JSON, a scrape Firecrawl did not report as failed, markdown, raw HTML and target metadata, and never a PDF.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { FirecrawlError } from "./Firecrawl.errors.ts"
import { $I } from "./internal/identity.ts"

const onlyMainContentDefault = Effect.succeed(false)

/**
 * Target of one Firecrawl scrape.
 *
 * **Details**
 *
 * `onlyMainContent` is false unless set: the whole page is kept, navigation, headers and footers included.
 *
 * **Example** (Asking for a whole page)
 *
 * ```ts
 * import { FirecrawlScrapeRequest } from "@beep/firecrawl/FirecrawlModels"
 *
 * FirecrawlScrapeRequest.make({ url: "https://example.org/report" }).onlyMainContent
 * // => false
 * ```
 *
 * @see {@link FirecrawlScrapeRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlScrapeRequest extends S.Opaque<FirecrawlScrapeRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The absolute URL to scrape" })),
    onlyMainContent: S.Boolean.pipe(
      S.annotateKey({ description: "Whether Firecrawl may drop navigation, headers and footers" }),
      S.withConstructorDefault(onlyMainContentDefault),
      S.withDecodingDefaultTypeKey(onlyMainContentDefault)
    )
  }).pipe($I.annotate("FirecrawlScrapeRequest", { description: "Target of one Firecrawl scrape." }))
) {}

export declare namespace FirecrawlScrapeRequest {
  /**
   * Encoded representation of {@link FirecrawlScrapeRequest}.
   *
   * @see {@link FirecrawlScrapeRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly onlyMainContent?: boolean
  }
}

/**
 * Target identity and HTTP status of a scrape.
 *
 * @see {@link FirecrawlScrapeMetadata.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlScrapeMetadata extends S.Opaque<FirecrawlScrapeMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    sourceURL: S.String.pipe(S.annotateKey({ description: "The URL Firecrawl was asked to scrape" })),
    statusCode: S.Finite.pipe(S.annotateKey({ description: "The HTTP status of the target page" })),
    url: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The final URL after redirects, when reported" })),
    contentType: S.String.pipe(
      S.optionalKey,
      S.annotateKey({ description: "The target's content type, when reported" })
    )
  }).pipe($I.annotate("FirecrawlScrapeMetadata", { description: "Target identity and HTTP status of a scrape." }))
) {}

export declare namespace FirecrawlScrapeMetadata {
  /**
   * Encoded representation of {@link FirecrawlScrapeMetadata}.
   *
   * @see {@link FirecrawlScrapeMetadata} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly sourceURL: string
    readonly statusCode: number
    readonly url?: string
    readonly contentType?: string
  }
}

/**
 * Markdown, raw HTML and target metadata.
 *
 * @see {@link FirecrawlScrapedDocument.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlScrapedDocument extends S.Opaque<FirecrawlScrapedDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    markdown: S.String.pipe(S.annotateKey({ description: "The page as markdown" })),
    rawHtml: S.String.pipe(S.annotateKey({ description: "The page's HTML as Firecrawl fetched it" })),
    metadata: FirecrawlScrapeMetadata.annotateKey({ description: "The target's identity and HTTP status" })
  }).pipe($I.annotate("FirecrawlScrapedDocument", { description: "Markdown, raw HTML and target metadata." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace FirecrawlScrapedDocument {
  /**
   * Encoded representation of {@link FirecrawlScrapedDocument}.
   *
   * @see {@link FirecrawlScrapedDocument} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly markdown: string
    readonly rawHtml: string
    readonly metadata: FirecrawlScrapeMetadata.Encoded
  }
}

/** Top-level Firecrawl scrape response body. */
class ScrapeEnvelope extends S.Opaque<ScrapeEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    success: S.Boolean.pipe(S.optionalKey),
    error: S.String.pipe(S.optionalKey),
    data: S.Unknown.pipe(S.optionalKey)
  }).pipe($I.annotate("ScrapeEnvelope", { description: "Top-level Firecrawl scrape response body." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

declare namespace ScrapeEnvelope {
  /**
   * Encoded representation of {@link ScrapeEnvelope}.
   *
   * @category models
   */
  export interface Encoded {
    readonly success?: boolean
    readonly error?: string
    readonly data?: unknown
  }
}

/**
 * Byte-bound Firecrawl response body and the full document decoded from it.
 *
 * **Details**
 *
 * `body` is the answer's exact bytes, kept within the configured bound, so a caller can store what Firecrawl sent.
 *
 * @see {@link FirecrawlScrapeResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlScrapeResult extends S.Opaque<FirecrawlScrapeResult, { readonly brand: unique symbol }>()(
  S.Struct({
    requestedUrl: S.String.pipe(S.annotateKey({ description: "The URL the scrape asked for" })),
    body: S.Uint8Array.pipe(S.annotateKey({ description: "The answer's exact bytes" })),
    document: FirecrawlScrapedDocument.annotateKey({ description: "The document decoded from the answer" })
  }).pipe(
    $I.annotate("FirecrawlScrapeResult", {
      description: "Byte-bound Firecrawl response body and the full document decoded from it."
    })
  )
) {}

export declare namespace FirecrawlScrapeResult {
  /**
   * Encoded representation of {@link FirecrawlScrapeResult}.
   *
   * @see {@link FirecrawlScrapeResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requestedUrl: string
    readonly body: Uint8Array
    readonly document: FirecrawlScrapedDocument.Encoded
  }
}

/** A PDF media type, with or without parameters, in any case. */
const pdfMediaType = /^\s*application\/(?:x-)?pdf\s*(?:;|$)/i

const isPdfText = Str.startsWith("%PDF-")

/** Whether a document is a PDF: by its reported media type, or by text that opens as a PDF file does. */
const isPdf = (document: FirecrawlScrapedDocument): boolean =>
  O.fromUndefinedOr(document.metadata.contentType).pipe(
    O.exists((contentType) => Str.match(pdfMediaType)(contentType).pipe(O.isSome))
  ) ||
  isPdfText(document.rawHtml) ||
  isPdfText(document.markdown)

/** The words of a failed scrape: Firecrawl's own detail, cut to 500 characters, or a note that it gave none. */
const failedScrapeMessage = (envelope: ScrapeEnvelope): string =>
  `Firecrawl reported an unsuccessful scrape: ${O.fromUndefinedOr(envelope.error).pipe(
    O.match({ onNone: () => "no error detail", onSome: Str.slice(0, 500) })
  )}`

/**
 * The scrape result a Firecrawl answer's bytes hold, or the reason they hold none.
 *
 * **Details**
 *
 * The bytes must be UTF-8 JSON, the scrape not reported as failed, and the document carry markdown, raw HTML and
 * target metadata; each refusal is a `ResponseDecoding` or `ScrapeFailed` error. A PDF target, by its media type or
 * by text that opens with `%PDF-`, is `UnsupportedContent`: scrape it through a full-text PDF route instead.
 *
 * **Example** (Reading a scrape answer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { decodeFirecrawlScrapeBody } from "@beep/firecrawl/FirecrawlModels"
 *
 * const answer =
 *   '{"success":true,"data":{"markdown":"# Report","rawHtml":"<h1>Report</h1>","metadata":{"sourceURL":"https://example.org/report","statusCode":200}}}'
 * const body = new TextEncoder().encode(answer)
 * const decoded = decodeFirecrawlScrapeBody({ requestedUrl: "https://example.org/report", body })
 * const result = Effect.runSync(decoded)
 * result.document.markdown
 * // => "# Report"
 * ```
 *
 * @category programs
 */
export const decodeFirecrawlScrapeBody = Effect.fn("Firecrawl.decodeScrapeBody")(function* (input: {
  readonly requestedUrl: string
  readonly body: Uint8Array
}): Effect.fn.Return<FirecrawlScrapeResult, FirecrawlError> {
  const text = yield* Effect.try({
    try: () => new TextDecoder("utf-8", { fatal: true }).decode(input.body),
    catch: () => FirecrawlError.make({ reason: "ResponseDecoding", message: "Firecrawl response body is not UTF-8." })
  })
  const envelope = yield* ScrapeEnvelope.FromJson.decodeEffect(text).pipe(
    Effect.mapError(() =>
      FirecrawlError.make({ reason: "ResponseDecoding", message: "Firecrawl response body is not JSON." })
    )
  )
  if (envelope.success === false) {
    return yield* FirecrawlError.make({ reason: "ScrapeFailed", message: failedScrapeMessage(envelope) })
  }
  const document = yield* FirecrawlScrapedDocument.decodeUnknownEffect(envelope.data).pipe(
    Effect.mapError(() =>
      FirecrawlError.make({
        reason: "ResponseDecoding",
        message: "Firecrawl omitted markdown, raw HTML or target metadata."
      })
    )
  )
  if (isPdf(document)) {
    return yield* FirecrawlError.make({
      reason: "UnsupportedContent",
      message: "Firecrawl target is a PDF; scrape it through a full-text PDF route instead."
    })
  }
  return FirecrawlScrapeResult.make({ requestedUrl: input.requestedUrl, body: input.body, document })
})
