/**
 * The selector union over one text capture: the Web Annotation selector
 * algebra beside the canonical `TextAnchor`.
 *
 * **Details**
 *
 * `Position` (from `OffsetUnit`) and `Quote` locate text directly, `Fragment`
 * names a fragment under a specification, `Refined` applies one selector inside
 * the segment another selects, and `Range` spans from the start of one
 * selection to the start of another. A selector locates text; it never
 * identifies an occurrence.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { IRI } from "@beep/iri/Iri"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Position } from "./OffsetUnit.ts"
import { $I } from "./internal/identity.ts"

/**
 * An `oa:TextQuoteSelector`.
 *
 * **Details**
 *
 * The `Quote` case of {@link Selector}: an exact quote with optional context,
 * which locates but never identifies.
 *
 * **Example** (Quote with a prefix)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { QuoteSelector } from "@beep/text/Selector"
 *
 * const quote = QuoteSelector.make({ exact: "1 U.S. 1", prefix: O.some("; "), suffix: O.none() })
 * Result.getOrThrow(QuoteSelector.encodeResult(quote)) // => { _tag: "Quote", exact: "1 U.S. 1", prefix: "; " }
 * ```
 *
 * @see {@link QuoteSelector.Encoded} for fields such as `_tag` and `exact`
 * @category models
 */
export class QuoteSelector extends S.Opaque<QuoteSelector, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Quote", {
    exact: S.NonEmptyString.annotateKey({ description: "Exact quoted text." }),
    prefix: S.OptionFromOptionalKey(S.String).annotateKey({ description: "Text immediately before the quote." }),
    suffix: S.OptionFromOptionalKey(S.String).annotateKey({ description: "Text immediately after the quote." })
  }).pipe($I.annotate("QuoteSelector", { description: "An `oa:TextQuoteSelector`." }))
) {
  static readonly encodeResult = S.encodeResult(QuoteSelector)
}

export declare namespace QuoteSelector {
  /**
   * Wire shape of a {@link QuoteSelector}.
   *
   * @see {@link QuoteSelector} for the schema that checks fields such as `_tag` and `exact`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Quote"
    readonly exact: string
    readonly prefix?: string
    readonly suffix?: string
  }
}

/**
 * An `oa:FragmentSelector`.
 *
 * **Details**
 *
 * The `Fragment` case of {@link Selector}: a fragment identifier conforming to
 * a named specification.
 *
 * **Example** (Fragment under a media-fragment specification)
 *
 * ```ts
 * import { FragmentSelector } from "@beep/text/Selector"
 *
 * FragmentSelector.is({
 *   _tag: "Fragment",
 *   conformsTo: "http://www.w3.org/TR/media-frags/",
 *   value: "page=2"
 * }) // => true
 * ```
 *
 * @see {@link FragmentSelector.Encoded} for fields such as `_tag` and `conformsTo`
 * @category models
 */
export class FragmentSelector extends S.Opaque<FragmentSelector, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Fragment", {
    conformsTo: IRI.annotateKey({ description: "Specification the fragment conforms to." }),
    value: S.NonEmptyString.annotateKey({ description: "Fragment identifier value." })
  }).pipe($I.annotate("FragmentSelector", { description: "An `oa:FragmentSelector`." }))
) {
  static readonly is = S.is(FragmentSelector)
  static readonly encodeResult = S.encodeResult(FragmentSelector)
}

export declare namespace FragmentSelector {
  /**
   * Wire shape of a {@link FragmentSelector}.
   *
   * @see {@link FragmentSelector} for the schema that checks fields such as `_tag` and `conformsTo`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Fragment"
    readonly conformsTo: string
    readonly value: string
  }
}

type SelectorType = Position | QuoteSelector | FragmentSelector | RefinedSelector | RangeSelector

type SelectorEncoded =
  | Position.Encoded
  | QuoteSelector.Encoded
  | FragmentSelector.Encoded
  | {
      readonly _tag: "Refined"
      readonly base: SelectorEncoded
      readonly by: SelectorEncoded
    }
  | {
      readonly _tag: "Range"
      readonly from: SelectorEncoded
      readonly to: SelectorEncoded
    }

const SelectorRef = S.suspend((): S.Codec<SelectorType, Selector.Encoded> => Selector)

/**
 * An `oa:refinedBy` chain.
 *
 * **Details**
 *
 * The `Refined` case of {@link Selector}: `by` is applied inside the segment
 * `base` selects, with offsets relative to that segment.
 *
 * **Example** (Refine a quote inside a position)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Position } from "@beep/text/OffsetUnit"
 * import { QuoteSelector, RefinedSelector, Selector } from "@beep/text/Selector"
 *
 * const refined = RefinedSelector.make({
 *   base: Position.make({ unit: "Utf16CodeUnit", start: 10, end: 20 }),
 *   by: QuoteSelector.make({ exact: "fact", prefix: O.none(), suffix: O.none() })
 * })
 * Selector.guards.Position(refined.base) // => true
 * ```
 *
 * @see {@link RefinedSelector.Encoded} for fields such as `_tag` and `base`
 * @category models
 */
export class RefinedSelector extends S.Opaque<RefinedSelector, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Refined", {
    base: SelectorRef.annotateKey({ description: "Outer selector." }),
    by: SelectorRef.annotateKey({ description: "Selector applied inside the outer selection." })
  }).pipe($I.annotate("RefinedSelector", { description: "An `oa:refinedBy` chain." }))
) {
  static readonly encodeResult = S.encodeResult(RefinedSelector)
}

export declare namespace RefinedSelector {
  /**
   * Wire shape of a {@link RefinedSelector}.
   *
   * @see {@link RefinedSelector} for the schema that checks fields such as `_tag` and `base`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Refined"
    readonly base: Selector.Encoded
    readonly by: Selector.Encoded
  }
}

/**
 * An `oa:RangeSelector`.
 *
 * **Details**
 *
 * The `Range` case of {@link Selector}: the span from the start of `from` to
 * the start of `to`, which is excluded (W3C Web Annotation 4.2.8).
 *
 * **Example** (Range between two quotes)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { QuoteSelector, RangeSelector, Selector } from "@beep/text/Selector"
 *
 * const range = RangeSelector.make({
 *   from: QuoteSelector.make({ exact: "Claim 1", prefix: O.none(), suffix: O.none() }),
 *   to: QuoteSelector.make({ exact: "Claim 2", prefix: O.none(), suffix: O.none() })
 * })
 * Selector.guards.Quote(range.to) // => true
 * ```
 *
 * @see {@link RangeSelector.Encoded} for fields such as `_tag` and `from`
 * @category models
 */
export class RangeSelector extends S.Opaque<RangeSelector, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Range", {
    from: SelectorRef.annotateKey({ description: "Selector whose start opens the range." }),
    to: SelectorRef.annotateKey({ description: "Selector whose start closes the range, exclusive." })
  }).pipe($I.annotate("RangeSelector", { description: "An `oa:RangeSelector`." }))
) {
  static readonly encodeResult = S.encodeResult(RangeSelector)
}

export declare namespace RangeSelector {
  /**
   * Wire shape of a {@link RangeSelector}.
   *
   * @see {@link RangeSelector} for the schema that checks fields such as `_tag` and `from`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Range"
    readonly from: Selector.Encoded
    readonly to: Selector.Encoded
  }
}

/**
 * The Web Annotation selector algebra over one text capture.
 *
 * **Details**
 *
 * The one selector union beside the canonical `TextAnchor`, recursive through
 * {@link RefinedSelector} and {@link RangeSelector}.
 *
 * **Example** (Decode a nested selector)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Selector } from "@beep/text/Selector"
 *
 * const selector = Result.getOrThrow(
 *   Selector.decodeUnknownResult({
 *     _tag: "Refined",
 *     base: { _tag: "Position", unit: "Utf16CodeUnit", start: 0, end: 8 },
 *     by: { _tag: "Quote", exact: "U.S." }
 *   })
 * )
 * Selector.guards.Refined(selector) // => true
 * ```
 *
 * @see {@link Selector.Encoded} for the five encoded selector variants
 * @category models
 */
export const Selector = S.Union([Position, QuoteSelector, FragmentSelector, RefinedSelector, RangeSelector]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("Selector", { description: "The Web Annotation selector algebra over one text capture." }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema),
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((json) => ({
        decodeOption: S.decodeOption(json),
        decodeResult: S.decodeResult(json),
        encodeResult: S.encodeResult(json)
      }))
    )
  }))
)

export type Selector = typeof Selector.Type

export declare namespace Selector {
  /**
   * Encoded selector.
   *
   * @see {@link Selector} for the schema that checks the five selector variants by tag
   * @category models
   */
  export type Encoded = SelectorEncoded
}
