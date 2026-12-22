/**
 * Web Annotation wire DTOs and the codec between a `TextAnchor` and an
 * `oa:` target.
 *
 * **Details**
 *
 * A `TextAnchor` counts UTF-16 code units; Web Annotation position selectors
 * count code points. The codec converts through `@beep/text` `convertPosition`
 * over the source text, writes one position and one quote selector, and reads
 * every selector of a target back, failing closed when they disagree. What it
 * decodes is a candidate anchor, never a proof: the caller verifies it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { constTrue, constant, dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IRIReference } from "@beep/iri/Iri"
import { LiteralKit } from "@beep/schema/LiteralKit"
import type { UnitConversionRefused } from "@beep/text/OffsetUnit"
import { Position, convertPosition } from "@beep/text/OffsetUnit"
import { Resolution, resolve } from "@beep/text/Resolution"
import { QuoteSelector } from "@beep/text/Selector"
import { TextAnchor } from "@beep/text/TextAnchor"

import { makeSemanticSchemaMetadata } from "../SemanticSchemaMetadata.ts"
import { $I } from "../internal/identity.ts"

const adapterMetadata = (options: { readonly canonicalName: string; readonly overview: string }) =>
  makeSemanticSchemaMetadata({
    kind: "AdapterBoundary",
    canonicalName: options.canonicalName,
    overview: options.overview,
    status: "Stable",
    specifications: [{ name: "Web Annotation Data Model", disposition: "Informative" }],
    equivalenceBasis: "Exact DTO field equality.",
    representations: [{ kind: "JSON-LD" }],
    evidenceAnchoring: "Optional adapter seam only; not the canonical package storage model."
  })

/**
 * Web Annotation text-quote selector DTO.
 *
 * **Example** (Decode text-quote selector)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotationTextQuoteSelector } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const selector = S.decodeResult(WebAnnotationTextQuoteSelector)({
 *   type: "TextQuoteSelector",
 *   exact: "quoted text"
 * })
 * Result.isSuccess(selector) // => true
 * ```
 *
 * @see {@link WebAnnotationTextQuoteSelector.Encoded} for the `TextQuoteSelector` record with `exact` and `prefix`
 * @category models
 */
export class WebAnnotationTextQuoteSelector extends S.Opaque<
  WebAnnotationTextQuoteSelector,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.tag("TextQuoteSelector"),
    exact: S.NonEmptyString,
    prefix: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    suffix: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("WebAnnotationTextQuoteSelector", {
      description: "Web Annotation text-quote selector DTO.",
      semanticSchemaMetadata: adapterMetadata({
        canonicalName: "WebAnnotationTextQuoteSelector",
        overview: "Web Annotation text-quote selector DTO."
      })
    })
  )
) {}

export declare namespace WebAnnotationTextQuoteSelector {
  /**
   * Wire shape of a {@link WebAnnotationTextQuoteSelector}.
   *
   * @see {@link WebAnnotationTextQuoteSelector} for the schema that checks the `TextQuoteSelector` record with `exact` and `prefix`
   * @category models
   */
  export interface Encoded {
    readonly type: "TextQuoteSelector"
    readonly exact: string
    readonly prefix?: string
    readonly suffix?: string
  }
}

/**
 * Web Annotation text-position selector DTO.
 *
 * **Example** (Decode text-position selector)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotationTextPositionSelector } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const selector = S.decodeResult(WebAnnotationTextPositionSelector)({
 *   type: "TextPositionSelector",
 *   start: 10,
 *   end: 21
 * })
 * Result.isSuccess(selector) // => true
 * ```
 *
 * @see {@link WebAnnotationTextPositionSelector.Encoded} for the `TextPositionSelector` record with `start` and `end`
 * @category models
 */
export class WebAnnotationTextPositionSelector extends S.Opaque<
  WebAnnotationTextPositionSelector,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.tag("TextPositionSelector"),
    start: S.Natural,
    end: S.Natural
  }).pipe(
    $I.annotate("WebAnnotationTextPositionSelector", {
      description: "Web Annotation text-position selector DTO.",
      semanticSchemaMetadata: adapterMetadata({
        canonicalName: "WebAnnotationTextPositionSelector",
        overview: "Web Annotation text-position selector DTO."
      })
    })
  )
) {}

export declare namespace WebAnnotationTextPositionSelector {
  /**
   * Wire shape of a {@link WebAnnotationTextPositionSelector}.
   *
   * @see {@link WebAnnotationTextPositionSelector} for the schema that checks the `TextPositionSelector` record with `start` and `end`
   * @category models
   */
  export interface Encoded {
    readonly type: "TextPositionSelector"
    readonly start: number
    readonly end: number
  }
}

/**
 * Web Annotation fragment selector DTO.
 *
 * **Example** (Decode fragment selector)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotationFragmentSelector } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const selector = S.decodeResult(WebAnnotationFragmentSelector)({
 *   type: "FragmentSelector",
 *   value: "section-1"
 * })
 * Result.isSuccess(selector) // => true
 * ```
 *
 * @see {@link WebAnnotationFragmentSelector.Encoded} for the `FragmentSelector` record with `value` and `conformsTo`
 * @category models
 */
export class WebAnnotationFragmentSelector extends S.Opaque<
  WebAnnotationFragmentSelector,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    type: S.tag("FragmentSelector"),
    value: S.NonEmptyString,
    conformsTo: S.OptionFromOptionalKey(IRIReference).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("WebAnnotationFragmentSelector", {
      description: "Web Annotation fragment selector DTO.",
      semanticSchemaMetadata: adapterMetadata({
        canonicalName: "WebAnnotationFragmentSelector",
        overview: "Web Annotation fragment selector DTO."
      })
    })
  )
) {}

export declare namespace WebAnnotationFragmentSelector {
  /**
   * Wire shape of a {@link WebAnnotationFragmentSelector}.
   *
   * @see {@link WebAnnotationFragmentSelector} for the schema that checks the `FragmentSelector` record with `value` and `conformsTo`
   * @category models
   */
  export interface Encoded {
    readonly type: "FragmentSelector"
    readonly value: string
    readonly conformsTo?: IRIReference.Encoded
  }
}

/**
 * Web Annotation selector union.
 *
 * **Example** (Decode selector union)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotationSelector } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const selector = S.decodeResult(WebAnnotationSelector)({
 *   type: "TextPositionSelector",
 *   start: 0,
 *   end: 5
 * })
 * Result.isSuccess(selector) // => true
 * ```
 *
 * @see {@link WebAnnotationSelector.Encoded} for the input alternatives including `WebAnnotationTextQuoteSelector.Encoded` and `WebAnnotationTextPositionSelector.Encoded`
 * @category models
 */
export const WebAnnotationSelector = S.Union([
  WebAnnotationTextQuoteSelector,
  WebAnnotationTextPositionSelector,
  WebAnnotationFragmentSelector
]).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("WebAnnotationSelector", {
    description: "Web Annotation selector union."
  })
)

export type WebAnnotationSelector = typeof WebAnnotationSelector.Type

export declare namespace WebAnnotationSelector {
  /**
   * Wire shape of a {@link WebAnnotationSelector}.
   *
   * @see {@link WebAnnotationSelector} for the schema that distinguishes the cases including `WebAnnotationTextQuoteSelector.Encoded` and `WebAnnotationTextPositionSelector.Encoded`
   * @category models
   */
  export type Encoded =
    | WebAnnotationTextQuoteSelector.Encoded
    | WebAnnotationTextPositionSelector.Encoded
    | WebAnnotationFragmentSelector.Encoded
}

/**
 * Web Annotation target DTO.
 *
 * **Details**
 *
 * Holds one or more selectors of the same source. `selector` decodes one selector object or an array of them to a
 * non-empty array, and a one-member array encodes back to the bare object, so a single-selector annotation keeps its
 * wire bytes.
 *
 * **Example** (Decode annotation target)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotationTarget } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const target = S.decodeResult(WebAnnotationTarget)({
 *   source: "https://example.org/document",
 *   selector: { type: "FragmentSelector", value: "section-1" }
 * })
 * Result.isSuccess(target) // => true
 * ```
 *
 * @see {@link WebAnnotationTarget.Encoded} for the `source` and `selector` fields
 * @category models
 */
export class WebAnnotationTarget extends S.Opaque<WebAnnotationTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    source: IRIReference,
    selector: S.ArrayEnsure(WebAnnotationSelector).check(S.isMinLength(1))
  }).pipe(
    $I.annotate("WebAnnotationTarget", {
      description: "Web Annotation target DTO.",
      semanticSchemaMetadata: adapterMetadata({
        canonicalName: "WebAnnotationTarget",
        overview: "Web Annotation target DTO."
      })
    })
  )
) {}

export declare namespace WebAnnotationTarget {
  /**
   * Wire shape of a {@link WebAnnotationTarget}.
   *
   * @see {@link WebAnnotationTarget} for the schema that checks the `source` and `selector` fields
   * @category models
   */
  export interface Encoded {
    readonly source: IRIReference.Encoded
    readonly selector: WebAnnotationSelector.Encoded | ReadonlyArray<WebAnnotationSelector.Encoded>
  }
}

/**
 * Web Annotation DTO.
 *
 * **Example** (Decode web annotation)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { WebAnnotation } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const annotation = S.decodeResult(WebAnnotation)({
 *   id: "https://example.org/annotation/1",
 *   type: "Annotation",
 *   bodyValue: "supports the claim",
 *   target: {
 *     source: "https://example.org/document",
 *     selector: { type: "TextQuoteSelector", exact: "quoted text" }
 *   }
 * })
 * Result.isSuccess(annotation) // => true
 * ```
 *
 * @see {@link WebAnnotation.Encoded} for the `Annotation` record with `id` and `bodyValue`
 * @category models
 */
export class WebAnnotation extends S.Opaque<WebAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({
    id: IRIReference,
    type: S.tag("Annotation"),
    bodyValue: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    target: WebAnnotationTarget
  }).pipe(
    $I.annotate("WebAnnotation", {
      description: "Web Annotation DTO.",
      semanticSchemaMetadata: adapterMetadata({
        canonicalName: "WebAnnotation",
        overview: "Web Annotation DTO."
      })
    })
  )
) {}

export declare namespace WebAnnotation {
  /**
   * Wire shape of a {@link WebAnnotation}.
   *
   * @see {@link WebAnnotation} for the schema that checks the `Annotation` record with `id` and `bodyValue`
   * @category models
   */
  export interface Encoded {
    readonly id: IRIReference.Encoded
    readonly type: "Annotation"
    readonly bodyValue?: string
    readonly target: WebAnnotationTarget.Encoded
  }
}

/**
 * Reason a TextAnchor and a Web Annotation target could not be mapped.
 *
 * **Details**
 *
 * `SplitBoundary`, `OutOfRange` and `IllFormedText` come from the unit
 * conversion. `EmptyRange` is a wire position whose start is not before its
 * end, `SelectorConflict` is selectors (or an anchor and its text) that
 * disagree, `Ambiguous` and `NotFound` are a quote-only target that does not
 * resolve to one place, and `NoTextSelector` is a target with neither a
 * position nor a quote selector.
 *
 * **Example** (Check a refusal reason)
 *
 * ```ts
 * import { WebAnnotationAnchorRefusal } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * WebAnnotationAnchorRefusal.is.SelectorConflict("SelectorConflict") // => true
 * ```
 *
 * @see {@link WebAnnotationAnchorRefusal.Encoded} for the input alternatives including `"SplitBoundary"` and `"OutOfRange"`
 * @see {@link WebAnnotationAnchorRefused} for the error that carries this reason
 * @category models
 */
export const WebAnnotationAnchorRefusal = LiteralKit([
  "SplitBoundary",
  "OutOfRange",
  "IllFormedText",
  "EmptyRange",
  "SelectorConflict",
  "Ambiguous",
  "NotFound",
  "NoTextSelector"
]).pipe(
  $I.annotate("WebAnnotationAnchorRefusal", {
    description: "Reason a TextAnchor and a Web Annotation target could not be mapped.",
    semanticSchemaMetadata: adapterMetadata({
      canonicalName: "WebAnnotationAnchorRefusal",
      overview: "Reason a TextAnchor and a Web Annotation target could not be mapped."
    })
  })
)

export type WebAnnotationAnchorRefusal = typeof WebAnnotationAnchorRefusal.Type

export declare namespace WebAnnotationAnchorRefusal {
  /**
   * Wire shape of a {@link WebAnnotationAnchorRefusal}.
   *
   * @see {@link WebAnnotationAnchorRefusal} for the schema that distinguishes the cases including `"SplitBoundary"` and `"OutOfRange"`
   * @category models
   */
  export type Encoded =
    | "SplitBoundary"
    | "OutOfRange"
    | "IllFormedText"
    | "EmptyRange"
    | "SelectorConflict"
    | "Ambiguous"
    | "NotFound"
    | "NoTextSelector"
}

/**
 * A TextAnchor and a Web Annotation target that could not be mapped onto each other.
 *
 * **Example** (Read a refusal)
 *
 * ```ts
 * import { WebAnnotationAnchorRefused } from "@beep/rdf/Adapters/WebAnnotation"
 *
 * const refused = WebAnnotationAnchorRefused.make({ reason: "Ambiguous" })
 * refused.reason // => "Ambiguous"
 * ```
 *
 * @see {@link WebAnnotationAnchorRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class WebAnnotationAnchorRefused extends S.TaggedError<
  WebAnnotationAnchorRefused,
  { readonly brand: unique symbol }
>($I.id("WebAnnotationAnchorRefused"))(
  "WebAnnotationAnchorRefused",
  { reason: WebAnnotationAnchorRefusal },
  {
    description: "A TextAnchor and a Web Annotation target that could not be mapped onto each other.",
    semanticSchemaMetadata: adapterMetadata({
      canonicalName: "WebAnnotationAnchorRefused",
      overview: "A TextAnchor and a Web Annotation target that could not be mapped onto each other."
    })
  }
) {}

export declare namespace WebAnnotationAnchorRefused {
  /**
   * Wire shape of a {@link WebAnnotationAnchorRefused}.
   *
   * @see {@link WebAnnotationAnchorRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WebAnnotationAnchorRefused"
    readonly reason: WebAnnotationAnchorRefusal.Encoded
  }
}

const refused = (reason: WebAnnotationAnchorRefusal): WebAnnotationAnchorRefused =>
  WebAnnotationAnchorRefused.make({ reason })

const conversionRefused = (refusal: UnitConversionRefused): WebAnnotationAnchorRefused => refused(refusal.reason)

const selectorConflict = (): WebAnnotationAnchorRefused => refused("SelectorConflict")

const utf16Position = (options: { readonly start: number; readonly end: number }): Position =>
  Position.make({ unit: "Utf16CodeUnit", start: options.start, end: options.end })

const toCodePointsOverWellFormedPrefix = (options: {
  readonly range: Position
  readonly sourceText: string
}): Result.Result<Position, WebAnnotationAnchorRefused> =>
  pipe(convertPosition(options.range, "UnicodeCodePoint", options.sourceText), Result.mapError(conversionRefused))

const sameRange =
  (left: Position) =>
  (right: Position): boolean =>
    left.start === right.start && left.end === right.end

const agreeingRangeOfOneKind = (
  ranges: ReadonlyArray<Position>
): Result.Result<O.Option<Position>, WebAnnotationAnchorRefused> =>
  A.match(ranges, {
    onEmpty: () => Result.succeedNone,
    onNonEmpty: (all) =>
      pipe(
        Result.succeed(A.headNonEmpty(all)),
        Result.filterOrFail((first) => A.every(all, sameRange(first)), selectorConflict),
        Result.map(O.some)
      )
  })

const positionRange =
  (sourceText: string) =>
  (selector: WebAnnotationTextPositionSelector): Result.Result<Position, WebAnnotationAnchorRefused> =>
    selector.start < selector.end
      ? pipe(
          convertPosition(
            Position.make({ unit: "UnicodeCodePoint", start: selector.start, end: selector.end }),
            "Utf16CodeUnit",
            sourceText
          ),
          Result.mapError(conversionRefused)
        )
      : Result.fail(refused("EmptyRange"))

const quoteFitsPositionAndContext =
  (options: { readonly sourceText: string; readonly range: Position }) =>
  (quote: WebAnnotationTextQuoteSelector): boolean =>
    quote.exact === Str.slice(options.range.start, options.range.end)(options.sourceText) &&
    O.match(quote.prefix, {
      onNone: constTrue,
      onSome: (prefix) => Str.endsWith(prefix, options.range.start)(options.sourceText)
    }) &&
    O.match(quote.suffix, {
      onNone: constTrue,
      onSome: (suffix) => Str.startsWith(suffix, options.range.end)(options.sourceText)
    })

const quoteRange =
  (sourceText: string) =>
  (quote: WebAnnotationTextQuoteSelector): Result.Result<Position, WebAnnotationAnchorRefused> =>
    Resolution.match(
      resolve(sourceText, QuoteSelector.make({ exact: quote.exact, prefix: quote.prefix, suffix: quote.suffix })),
      {
        Unique: (unique) => Result.succeed(unique.position),
        Ambiguous: () => Result.fail(refused("Ambiguous")),
        NotFound: () => Result.fail(refused("NotFound"))
      }
    )

const anchorOver = (options: { readonly sourceText: string; readonly range: Position }): TextAnchor =>
  TextAnchor.make({
    startChar: options.range.start,
    endChar: options.range.end,
    quote: Str.slice(options.range.start, options.range.end)(options.sourceText)
  })

const fromPosition = (options: {
  readonly sourceText: string
  readonly range: Position
  readonly quotes: ReadonlyArray<WebAnnotationTextQuoteSelector>
}): Result.Result<TextAnchor, WebAnnotationAnchorRefused> =>
  A.every(options.quotes, quoteFitsPositionAndContext({ sourceText: options.sourceText, range: options.range }))
    ? Result.succeed(anchorOver({ sourceText: options.sourceText, range: options.range }))
    : Result.fail(selectorConflict())

const fromUniqueQuoteThatEncodesAgain = (options: {
  readonly sourceText: string
  readonly quotes: ReadonlyArray<WebAnnotationTextQuoteSelector>
}): Result.Result<TextAnchor, WebAnnotationAnchorRefused> =>
  pipe(
    Result.all(A.map(options.quotes, quoteRange(options.sourceText))),
    Result.flatMap(agreeingRangeOfOneKind),
    Result.flatMap(Result.fromOption(() => refused("NoTextSelector"))),
    Result.flatMap((range) =>
      Result.map(toCodePointsOverWellFormedPrefix({ range, sourceText: options.sourceText }), constant(range))
    ),
    Result.map((range) => anchorOver({ sourceText: options.sourceText, range }))
  )

/**
 * Write a `TextAnchor` as a Web Annotation target over its source text.
 *
 * **Details**
 *
 * The anchor's UTF-16 range is converted to code points over `sourceText`,
 * the text there must be the anchor's quote, and the target carries a
 * `TextPositionSelector` and a `TextQuoteSelector`. `source` is the caller's
 * `oa:hasSource` IRI: a source text identity is not one.
 *
 * @category converting
 */
export const textAnchorToWebAnnotationTarget: {
  /**
   * Data-last: source and source text first, returning an encoder over a `TextAnchor`.
   *
   * **Example** (Encode an anchor in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { IRIReference } from "@beep/iri/Iri"
   * import { textAnchorToWebAnnotationTarget } from "@beep/rdf/Adapters/WebAnnotation"
   * import { TextAnchor } from "@beep/text/TextAnchor"
   *
   * const anchor = TextAnchor.make({ startChar: 3, endChar: 4, quote: "B" })
   * const source = IRIReference.make("https://example.org/document")
   * const target = Result.getOrThrow(pipe(anchor, textAnchorToWebAnnotationTarget({ source, sourceText: "A😀B" })))
   * target.selector.length // => 2
   * ```
   */
  (options: {
    readonly source: IRIReference
    readonly sourceText: string
  }): (anchor: TextAnchor) => Result.Result<WebAnnotationTarget, WebAnnotationAnchorRefused>
  /**
   * Data-first: anchor and options in one call.
   *
   * **Example** (Encode an anchor after an astral character)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { IRIReference } from "@beep/iri/Iri"
   * import { WebAnnotationTarget, textAnchorToWebAnnotationTarget } from "@beep/rdf/Adapters/WebAnnotation"
   * import { TextAnchor } from "@beep/text/TextAnchor"
   *
   * const anchor = TextAnchor.make({ startChar: 3, endChar: 4, quote: "B" })
   * const source = IRIReference.make("https://example.org/document")
   * const target = Result.getOrThrow(textAnchorToWebAnnotationTarget(anchor, { source, sourceText: "A😀B" }))
   * Result.isSuccess(S.encodeResult(WebAnnotationTarget)(target)) // => true
   * ```
   */
  (
    anchor: TextAnchor,
    options: { readonly source: IRIReference; readonly sourceText: string }
  ): Result.Result<WebAnnotationTarget, WebAnnotationAnchorRefused>
} = dual(
  2,
  (
    anchor: TextAnchor,
    options: { readonly source: IRIReference; readonly sourceText: string }
  ): Result.Result<WebAnnotationTarget, WebAnnotationAnchorRefused> =>
    pipe(
      toCodePointsOverWellFormedPrefix({
        range: utf16Position({ start: anchor.startChar, end: anchor.endChar }),
        sourceText: options.sourceText
      }),
      Result.filterOrFail(
        () => Str.slice(anchor.startChar, anchor.endChar)(options.sourceText) === anchor.quote,
        selectorConflict
      ),
      Result.map((points) =>
        WebAnnotationTarget.make({
          source: options.source,
          selector: [
            WebAnnotationTextPositionSelector.make({
              type: "TextPositionSelector",
              start: points.start,
              end: points.end
            }),
            WebAnnotationTextQuoteSelector.make({ type: "TextQuoteSelector", exact: anchor.quote })
          ]
        })
      )
    )
)

/**
 * Read a Web Annotation target back to a candidate `TextAnchor` over its
 * source text.
 *
 * **Details**
 *
 * Every selector is read and all must agree. Position selectors are code
 * points; each converts to UTF-16, and two of them must give one range. A
 * quote beside a position must be the text there, with any stated prefix and
 * suffix matching the text on either side. Without a position, each quote
 * must resolve to one place (`resolve`) and all to the same one. Fragment
 * selectors are ignored beside a text selector. The anchor holds no prefix,
 * suffix or fragment, so re-encoding is stable on the anchor, not on the
 * target. The result is never a proof: verify it against the source.
 *
 * @category converting
 */
export const webAnnotationTargetToTextAnchor: {
  /**
   * Data-last: source text first, returning a decoder over a Web Annotation target.
   *
   * **Example** (Decode a quote-only target in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { WebAnnotationTarget, webAnnotationTargetToTextAnchor } from "@beep/rdf/Adapters/WebAnnotation"
   *
   * const target = Result.getOrThrow(
   *   S.decodeResult(WebAnnotationTarget)({
   *     source: "https://example.org/document",
   *     selector: { type: "TextQuoteSelector", exact: "B" }
   *   })
   * )
   * const anchor = Result.getOrThrow(pipe(target, webAnnotationTargetToTextAnchor("A😀B")))
   * anchor.startChar // => 3
   * ```
   */
  (sourceText: string): (target: WebAnnotationTarget) => Result.Result<TextAnchor, WebAnnotationAnchorRefused>
  /**
   * Data-first: target and source text in one call.
   *
   * **Example** (Decode a quote-only target)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { WebAnnotationTarget, webAnnotationTargetToTextAnchor } from "@beep/rdf/Adapters/WebAnnotation"
   *
   * const target = Result.getOrThrow(
   *   S.decodeResult(WebAnnotationTarget)({
   *     source: "https://example.org/document",
   *     selector: { type: "TextQuoteSelector", exact: "B" }
   *   })
   * )
   * const anchor = Result.getOrThrow(webAnnotationTargetToTextAnchor(target, "A😀B"))
   * anchor.startChar // => 3
   * ```
   */
  (target: WebAnnotationTarget, sourceText: string): Result.Result<TextAnchor, WebAnnotationAnchorRefused>
} = dual(
  2,
  (target: WebAnnotationTarget, sourceText: string): Result.Result<TextAnchor, WebAnnotationAnchorRefused> => {
    const quotes = A.filter(target.selector, WebAnnotationSelector.guards.TextQuoteSelector)
    return pipe(
      Result.all(
        A.map(A.filter(target.selector, WebAnnotationSelector.guards.TextPositionSelector), positionRange(sourceText))
      ),
      Result.flatMap(agreeingRangeOfOneKind),
      Result.flatMap(
        O.match({
          onNone: () => fromUniqueQuoteThatEncodesAgain({ sourceText, quotes }),
          onSome: (range) => fromPosition({ sourceText, range, quotes })
        })
      )
    )
  }
)
