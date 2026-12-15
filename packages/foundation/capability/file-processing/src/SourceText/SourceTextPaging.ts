/**
 * Surrogate-safe canonical source-text paging.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PosInt } from "../PosInt/PosInt.schema.ts"
import { SourceTextResolverError } from "./SourceText.errors.ts"
import type { ResolvedSourceText } from "./SourceText.schema.ts"
import { SOURCE_TEXT_PAGE_CODE_UNITS, SourceTextPage } from "./SourceText.schema.ts"

const decodeNatural = S.decodeEffect(S.Natural)

const requireNatural = (input: {
  readonly value: number
  readonly subject: string
}): Effect.Effect<number, SourceTextResolverError> =>
  decodeNatural(input.value).pipe(
    Effect.mapError((cause) =>
      SourceTextResolverError.new("PageOutOfRange", {
        message: `Source-text ${input.subject} ${input.value} is not a non-negative integer.`,
        cause
      })
    )
  )

const isHighSurrogate = Num.between({ minimum: 0xd800, maximum: 0xdbff })
const isLowSurrogate = Num.between({ minimum: 0xdc00, maximum: 0xdfff })

const safePageBoundary = (input: { readonly text: string; readonly boundary: number }): number => {
  const { boundary, text } = input
  const splitsSurrogatePair =
    boundary > 0 &&
    boundary < Str.length(text) &&
    O.exists(Str.charCodeAt(text, boundary - 1), isHighSurrogate) &&
    O.exists(Str.charCodeAt(text, boundary), isLowSurrogate)

  return Bool.match(splitsSurrogatePair, {
    onFalse: () => boundary,
    onTrue: () => boundary - 1
  })
}

type SourceTextPageBound = readonly [startOffset: number, endOffset: number]

const nextPageBound = (input: {
  readonly text: string
  readonly startOffset: number
  readonly totalCodeUnits: number
}): readonly [SourceTextPageBound, number] => {
  const { startOffset, text, totalCodeUnits } = input
  const endOffset = safePageBoundary({
    text,
    boundary: Num.min(totalCodeUnits, startOffset + SOURCE_TEXT_PAGE_CODE_UNITS)
  })
  return [[startOffset, endOffset], endOffset < totalCodeUnits ? endOffset : totalCodeUnits + 1]
}

const sourceTextPageBounds = (text: string): ReadonlyArray<SourceTextPageBound> => {
  const totalCodeUnits = Str.length(text)
  return A.unfold<number, SourceTextPageBound>(0, (startOffset) =>
    startOffset > totalCodeUnits || (startOffset === totalCodeUnits && totalCodeUnits > 0)
      ? O.none()
      : O.some(nextPageBound({ text, startOffset, totalCodeUnits }))
  )
}

const sourceTextPageFromBounds = Effect.fn("SourceText.pageFromBounds")(function* (input: {
  readonly source: ResolvedSourceText
  readonly pageIndex: number
  readonly pageBounds: ReadonlyArray<SourceTextPageBound>
}): Effect.fn.Return<SourceTextPage, SourceTextResolverError> {
  const { pageBounds, pageIndex, source } = input
  const totalCodeUnits = Str.length(source.text)
  const pageCount = A.length(pageBounds)
  const [startOffset, endOffset] = yield* Effect.fromOption(A.get(pageBounds, pageIndex), () =>
    SourceTextResolverError.new("PageOutOfRange", {
      message: `Source-text page ${pageIndex} is outside the available range 0-${pageCount - 1}.`
    })
  )

  return SourceTextPage.make({
    endOffset: S.Natural.make(endOffset),
    hasNextPage: pageIndex + 1 < pageCount,
    hasPreviousPage: pageIndex > 0,
    identity: source.identity,
    pageCount: PosInt.make(pageCount),
    pageIndex,
    pageSizeCodeUnits: SOURCE_TEXT_PAGE_CODE_UNITS,
    startOffset: S.Natural.make(startOffset),
    text: Str.slice(startOffset, endOffset)(source.text),
    totalCodeUnits: S.Natural.make(totalCodeUnits)
  })
})

/**
 * Slice a complete canonical source into a bounded, surrogate-safe page.
 *
 * **Details**
 *
 * Paging is deterministic and in memory: it never reads or writes source storage.
 *
 * **Gotchas**
 *
 * Empty sources have one empty page at index zero. A negative or fractional page index, or one outside the computed
 * page count, fails with {@link SourceTextResolverError}; text is never truncated or fuzzy-relocated.
 *
 * **Example** (Load the first page)
 *
 * ```ts
 * import type { ResolvedSourceText } from "@beep/file-processing/SourceText/SourceTextSchema"
 * import { pageSourceText } from "@beep/file-processing/SourceText/SourceTextPaging"
 *
 * const loadFirstPage = (source: ResolvedSourceText) => pageSourceText(source, 0)
 * typeof loadFirstPage // => "function"
 * ```
 *
 * @category getters
 */
export const pageSourceText: {
  /**
   * Data-last: fix the page index, then give the source.
   *
   * **Example** (Load the second page of any source)
   *
   * ```ts
   * import { pageSourceText } from "@beep/file-processing/SourceText/SourceTextPaging"
   *
   * const secondPage = pageSourceText(1)
   * typeof secondPage // => "function"
   * ```
   */
  (pageIndex: number): (source: ResolvedSourceText) => Effect.Effect<SourceTextPage, SourceTextResolverError>
  /**
   * Data-first: the source and the page index.
   *
   * **Example** (Load the first page)
   *
   * ```ts
   * import type { ResolvedSourceText } from "@beep/file-processing/SourceText/SourceTextSchema"
   * import { pageSourceText } from "@beep/file-processing/SourceText/SourceTextPaging"
   *
   * const loadFirstPage = (source: ResolvedSourceText) => pageSourceText(source, 0)
   * typeof loadFirstPage // => "function"
   * ```
   */
  (source: ResolvedSourceText, pageIndex: number): Effect.Effect<SourceTextPage, SourceTextResolverError>
} = dual(
  2,
  Effect.fn("SourceText.pageSourceText")(function* (
    source: ResolvedSourceText,
    pageIndex: number
  ): Effect.fn.Return<SourceTextPage, SourceTextResolverError> {
    const index = yield* requireNatural({ value: pageIndex, subject: "page" })
    const pageBounds = sourceTextPageBounds(source.text)
    return yield* sourceTextPageFromBounds({ source, pageIndex: index, pageBounds })
  })
)

const pageIndexContaining = (input: {
  readonly pageBounds: ReadonlyArray<SourceTextPageBound>
  readonly codeUnitOffset: number
  readonly offset: number
}): Effect.Effect<number, SourceTextResolverError> =>
  Effect.fromOption(
    A.findFirstIndex(
      input.pageBounds,
      ([startOffset, endOffset]) =>
        Num.isLessThanOrEqualTo(startOffset, input.codeUnitOffset) && Num.isLessThan(input.codeUnitOffset, endOffset)
    ),
    () =>
      SourceTextResolverError.new("PageOutOfRange", {
        message: `Source-text offset ${input.offset} is outside the canonical source.`
      })
  )

/**
 * Locate the surrogate-safe page containing one absolute UTF-16 code-unit offset.
 *
 * **Details**
 *
 * This is the authoritative way to open an anchor's first page. Nominal division by
 * {@link SOURCE_TEXT_PAGE_CODE_UNITS} is insufficient because an earlier page boundary can move backward to avoid
 * splitting a surrogate pair. A negative or fractional offset fails with {@link SourceTextResolverError}. Paging is
 * deterministic and in memory: it never reads or writes source storage.
 *
 * **Example** (Load the page holding an offset)
 *
 * ```ts
 * import type { ResolvedSourceText } from "@beep/file-processing/SourceText/SourceTextSchema"
 * import { pageSourceTextContainingOffset } from "@beep/file-processing/SourceText/SourceTextPaging"
 *
 * const loadPageContaining = (source: ResolvedSourceText) => pageSourceTextContainingOffset(source, 120)
 * typeof loadPageContaining // => "function"
 * ```
 *
 * @category getters
 */
export const pageSourceTextContainingOffset: {
  /**
   * Data-last: fix the offset, then give the source.
   *
   * **Example** (Load the page holding offset 120 of any source)
   *
   * ```ts
   * import { pageSourceTextContainingOffset } from "@beep/file-processing/SourceText/SourceTextPaging"
   *
   * const pageAt120 = pageSourceTextContainingOffset(120)
   * typeof pageAt120 // => "function"
   * ```
   */
  (offset: number): (source: ResolvedSourceText) => Effect.Effect<SourceTextPage, SourceTextResolverError>
  /**
   * Data-first: the source and the offset.
   *
   * **Example** (Load the page holding an offset)
   *
   * ```ts
   * import type { ResolvedSourceText } from "@beep/file-processing/SourceText/SourceTextSchema"
   * import { pageSourceTextContainingOffset } from "@beep/file-processing/SourceText/SourceTextPaging"
   *
   * const loadPageContaining = (source: ResolvedSourceText) => pageSourceTextContainingOffset(source, 120)
   * typeof loadPageContaining // => "function"
   * ```
   */
  (source: ResolvedSourceText, offset: number): Effect.Effect<SourceTextPage, SourceTextResolverError>
} = dual(
  2,
  Effect.fn("SourceText.pageSourceTextContainingOffset")(function* (
    source: ResolvedSourceText,
    offset: number
  ): Effect.fn.Return<SourceTextPage, SourceTextResolverError> {
    const codeUnitOffset = yield* requireNatural({ value: offset, subject: "offset" })
    const pageBounds = sourceTextPageBounds(source.text)
    const pageIndex = yield* pageIndexContaining({ pageBounds, codeUnitOffset, offset })
    return yield* sourceTextPageFromBounds({ source, pageIndex, pageBounds })
  })
)
