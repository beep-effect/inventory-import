/**
 * Canonical source-text schemas.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { PosInt } from "@beep/schema/PosInt"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { $I } from "../internal/identity.ts"

/**
 * Number of UTF-16 code units in each nominal source-text page.
 *
 * **Details**
 *
 * Page boundaries move back by one code unit when the nominal boundary would split a surrogate pair.
 *
 * **Example** (Compute a nominal page count)
 *
 * ```ts
 * import { SOURCE_TEXT_PAGE_CODE_UNITS } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * const sourceCodeUnits = SOURCE_TEXT_PAGE_CODE_UNITS * 2 + 1
 * Math.ceil(sourceCodeUnits / SOURCE_TEXT_PAGE_CODE_UNITS) // => 3
 * ```
 *
 * @category constants
 */
export const SOURCE_TEXT_PAGE_CODE_UNITS = 65_536

/**
 * Stable extractor name for canonical UTF-8 text and Markdown sources.
 *
 * **Example** (Build an extractor identity string)
 *
 * ```ts
 * import {
 *   UTF8_SOURCE_TEXT_EXTRACTOR_NAME,
 *   UTF8_SOURCE_TEXT_EXTRACTOR_VERSION
 * } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * `${UTF8_SOURCE_TEXT_EXTRACTOR_NAME}@${UTF8_SOURCE_TEXT_EXTRACTOR_VERSION}` // => "utf8@1"
 * ```
 *
 * @category constants
 */
export const UTF8_SOURCE_TEXT_EXTRACTOR_NAME = "utf8"

/**
 * Version of the strict UTF-8 decoding contract used for source text.
 *
 * **Example** (Read the extractor version)
 *
 * ```ts
 * import { UTF8_SOURCE_TEXT_EXTRACTOR_VERSION } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * UTF8_SOURCE_TEXT_EXTRACTOR_VERSION // => "1"
 * ```
 *
 * @category constants
 */
export const UTF8_SOURCE_TEXT_EXTRACTOR_VERSION = "1"

/**
 * Request to resolve complete canonical text from an immutable provenance source identity.
 *
 * **Example** (Inspect the identity field)
 *
 * ```ts
 * import { ResolveSourceTextRequest } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * "identity" in ResolveSourceTextRequest.fields // => true
 * ```
 *
 * @see {@link ResolveSourceTextRequest.Encoded} for the `identity` field
 * @category models
 */
export class ResolveSourceTextRequest extends S.Opaque<ResolveSourceTextRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    identity: SourceTextIdentity
  }).pipe(
    $I.annotate("ResolveSourceTextRequest", {
      description: "Request to resolve complete canonical text from an immutable provenance source identity."
    })
  )
) {}

export declare namespace ResolveSourceTextRequest {
  /**
   * Encoded representation of {@link ResolveSourceTextRequest}.
   *
   * @see {@link ResolveSourceTextRequest} for the schema that checks the `identity` field
   * @category models
   */
  export interface Encoded {
    readonly identity: SourceTextIdentity.Encoded
  }
}

/**
 * Complete canonical source text whose source, extractor, and text digests have been verified.
 *
 * **Example** (Inspect the text field)
 *
 * ```ts
 * import { ResolvedSourceText } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * "text" in ResolvedSourceText.fields // => true
 * ```
 *
 * @see {@link ResolvedSourceText.Encoded} for the `identity` and `text` fields
 * @category models
 */
export class ResolvedSourceText extends S.Opaque<ResolvedSourceText, { readonly brand: unique symbol }>()(
  S.Struct({
    identity: SourceTextIdentity,
    text: S.String
  }).pipe(
    $I.annotate("ResolvedSourceText", {
      description: "Complete canonical source text whose source, extractor, and text digests have been verified."
    })
  )
) {}

export declare namespace ResolvedSourceText {
  /**
   * Encoded representation of {@link ResolvedSourceText}.
   *
   * @see {@link ResolvedSourceText} for the schema that checks the `identity` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly identity: SourceTextIdentity.Encoded
    readonly text: string
  }
}

class SourceTextPageStruct extends S.Opaque<SourceTextPageStruct, { readonly brand: unique symbol }>()(
  S.Struct({
    endOffset: S.Natural,
    hasNextPage: S.Boolean,
    hasPreviousPage: S.Boolean,
    identity: SourceTextIdentity,
    pageCount: PosInt,
    pageIndex: S.Natural,
    pageSizeCodeUnits: S.tag(SOURCE_TEXT_PAGE_CODE_UNITS),
    startOffset: S.Natural,
    text: S.String,
    totalCodeUnits: S.Natural
  }).pipe(
    $I.annotate("SourceTextPageStruct", {
      description: "Structural base for a bounded canonical source-text page."
    })
  )
) {}

const SourceTextPageFieldsSchema = SourceTextPageStruct.mapFields(identity)

type SourceTextPageFieldsSchema = typeof SourceTextPageFieldsSchema.Type

const SourceTextPageChecks = S.makeFilterGroup<SourceTextPageFieldsSchema>([
  S.makeFilter(
    ({ pageCount, pageIndex }: { readonly pageCount: number; readonly pageIndex: number }) =>
      pageIndex < pageCount ? undefined : "Expected pageIndex to be less than pageCount.",
    {
      title: "Source Text Page Index",
      description: "Checks that a zero-based page index identifies a page within the declared page count."
    }
  ),
  S.makeFilter(
    ({
      endOffset,
      startOffset,
      totalCodeUnits
    }: {
      readonly endOffset: number
      readonly startOffset: number
      readonly totalCodeUnits: number
    }) =>
      Num.between(endOffset, { minimum: startOffset, maximum: totalCodeUnits })
        ? undefined
        : "Expected startOffset <= endOffset <= totalCodeUnits.",
    {
      title: "Source Text Page Offset Bounds",
      description: "Checks that page offsets are ordered and bounded by the complete source width."
    }
  ),
  S.makeFilter(
    ({
      endOffset,
      startOffset,
      text
    }: {
      readonly endOffset: number
      readonly startOffset: number
      readonly text: string
    }) =>
      endOffset - startOffset === Str.length(text)
        ? undefined
        : "Expected endOffset - startOffset to equal the page text's UTF-16 code-unit length.",
    {
      title: "Source Text Page Width",
      description: "Checks that the page's absolute half-open range has the same UTF-16 width as its text."
    }
  ),
  S.makeFilter(
    ({ hasPreviousPage, pageIndex }: { readonly hasPreviousPage: boolean; readonly pageIndex: number }) =>
      hasPreviousPage === pageIndex > 0
        ? undefined
        : "Expected hasPreviousPage to be true exactly when pageIndex is greater than zero.",
    {
      title: "Source Text Page Previous Flag",
      description: "Checks that hasPreviousPage agrees with the zero-based page index."
    }
  ),
  S.makeFilter(
    ({
      hasNextPage,
      pageCount,
      pageIndex
    }: {
      readonly hasNextPage: boolean
      readonly pageCount: number
      readonly pageIndex: number
    }) =>
      hasNextPage === pageIndex + 1 < pageCount
        ? undefined
        : "Expected hasNextPage to be true exactly when another page remains.",
    {
      title: "Source Text Page Next Flag",
      description: "Checks that hasNextPage agrees with the declared final page."
    }
  )
])

const SourceTextPageSchema = SourceTextPageFieldsSchema.check(SourceTextPageChecks)

/**
 * Bounded canonical source-text page with absolute surrogate-safe UTF-16 offsets.
 *
 * **Details**
 *
 * Offsets are absolute half-open UTF-16 code-unit offsets into the complete canonical text. Adjacent pages are
 * contiguous even when a nominal boundary must move to avoid splitting a surrogate pair.
 *
 * **Example** (Inspect the start offset field)
 *
 * ```ts
 * import { SourceTextPage } from "@beep/file-processing/SourceText/SourceTextSchema"
 *
 * "startOffset" in SourceTextPage.fields // => true
 * ```
 *
 * @see {@link SourceTextPage.Encoded} for fields such as `endOffset` and `hasNextPage`
 * @category models
 */
export class SourceTextPage extends S.Class<SourceTextPage, { readonly brand: unique symbol }>($I.id("SourceTextPage"))(
  SourceTextPageSchema,
  {
    toCodecArbitrary: (): SchemaAST.Link =>
      S.link<SourceTextPage>()(
        S.Struct({
          identity: SourceTextIdentity,
          pageCount: S.Int.check(S.isBetween({ minimum: 1, maximum: 32 })),
          pageIndex: S.Natural.check(S.isLessThanOrEqualTo(10_000)),
          startOffset: S.Natural.check(S.isLessThanOrEqualTo(10_000)),
          text: S.String.check(S.isMaxLength(256))
        }),
        SchemaTransformation.transform({
          decode: (value) => {
            const pageIndex = value.pageIndex % value.pageCount
            const endOffset = value.startOffset + Str.length(value.text)
            return SourceTextPage.make({
              ...value,
              pageCount: PosInt.make(value.pageCount),
              pageIndex: S.Natural.make(pageIndex),
              endOffset: S.Natural.make(endOffset),
              totalCodeUnits: S.Natural.make(endOffset),
              pageSizeCodeUnits: SOURCE_TEXT_PAGE_CODE_UNITS,
              hasNextPage: pageIndex + 1 < value.pageCount,
              hasPreviousPage: pageIndex > 0
            })
          },
          encode: identity
        })
      ),
    description: "Bounded canonical source-text page with absolute surrogate-safe UTF-16 offsets."
  }
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(SourceTextPage)
}

export declare namespace SourceTextPage {
  /**
   * Encoded representation of {@link SourceTextPage}.
   *
   * @see {@link SourceTextPage} for the schema that checks fields such as `endOffset` and `hasNextPage`
   * @category models
   */
  export interface Encoded {
    readonly endOffset: number
    readonly hasNextPage: boolean
    readonly hasPreviousPage: boolean
    readonly identity: SourceTextIdentity.Encoded
    readonly pageCount: PosInt.Encoded
    readonly pageIndex: number
    readonly pageSizeCodeUnits: 65536
    readonly startOffset: number
    readonly text: string
    readonly totalCodeUnits: number
  }
}
