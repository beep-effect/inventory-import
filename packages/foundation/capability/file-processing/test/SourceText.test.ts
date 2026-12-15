import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { SourceTextResolverError, SourceTextResolverErrorReason } from "@beep/file-processing/SourceText/SourceText"
import { pageSourceText, pageSourceTextContainingOffset } from "@beep/file-processing/SourceText/SourceTextPaging"
import {
  ResolvedSourceText,
  SOURCE_TEXT_PAGE_CODE_UNITS,
  SourceTextPage
} from "@beep/file-processing/SourceText/SourceTextSchema"
import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { fcRuns } from "./support/fcRuns.ts"

const emptyDigest = SourceTextDigest.make("sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
const identity = SourceTextIdentity.make({
  extractor: SourceTextExtractor.make({ name: "fixture", version: "1" }),
  locator: PosixPath.make("fixtures/source.txt"),
  normalizationVersion: "1",
  scopeRef: "workspace:1",
  sourceDigest: emptyDigest,
  sourceRef: "source:fixture",
  textDigest: emptyDigest
})

const acceptsPage = (input: unknown): boolean => pipe(SourceTextPage.decodeUnknownResult(input), Result.isSuccess)

/** The generation link SourceTextPage advertises, when it is a plain transformation. */
const generationLink = (): O.Option<{
  readonly to: SchemaAST.AST
  readonly transformation: SchemaTransformation.Transformation<SourceTextPage, unknown, unknown, unknown>
}> => {
  const annotations: O.Option<S.Annotations.Declaration<unknown, []>> = O.fromUndefinedOr(
    SchemaAST.toType(SourceTextPage.ast).annotations
  )
  return pipe(
    annotations,
    O.flatMap((found) => O.fromUndefinedOr(found.toCodecArbitrary)),
    O.map((toLink) => toLink({ typeParameters: [], constraint: undefined })),
    O.flatMap((link) =>
      SchemaTransformation.isTransformation(link.transformation)
        ? O.some({ to: link.to, transformation: link.transformation })
        : O.none()
    )
  )
}

describe("@beep/file-processing SourceText", () => {
  it.effect(
    "moves a nominal page boundary back rather than splitting a surrogate pair",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextResolverError> {
      const prefix = Str.repeat(SOURCE_TEXT_PAGE_CODE_UNITS - 1)("a")
      const text = `${prefix}😀z`
      const source = ResolvedSourceText.make({ identity, text })
      const first = yield* pageSourceText(source, 0)
      const second = yield* pageSourceText(source, 1)

      assert.strictEqual(first.endOffset, SOURCE_TEXT_PAGE_CODE_UNITS - 1)
      assert.strictEqual(second.startOffset, first.endOffset)
      assert.strictEqual(first.text, prefix)
      assert.strictEqual(second.text, "😀z")
      assert.strictEqual(`${first.text}${second.text}`, text)
      assertTrue(first.hasNextPage)
      assertTrue(second.hasPreviousPage)

      const containing = yield* pageSourceTextContainingOffset(source, SOURCE_TEXT_PAGE_CODE_UNITS - 1)
      assert.strictEqual(containing.pageIndex, 1)
      assert.strictEqual(containing.startOffset, SOURCE_TEXT_PAGE_CODE_UNITS - 1)
      assert.strictEqual(containing.text, "😀z")
    })
  )

  it.effect(
    "keeps every page within the code-unit cap after a shifted boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextResolverError> {
      const prefix = Str.repeat(SOURCE_TEXT_PAGE_CODE_UNITS - 1)("a")
      const suffix = Str.repeat(SOURCE_TEXT_PAGE_CODE_UNITS)("b")
      const text = `${prefix}😀${suffix}`
      const source = ResolvedSourceText.make({ identity, text })
      const first = yield* pageSourceText(source, 0)
      const second = yield* pageSourceText(source, 1)
      const third = yield* pageSourceText(source, 2)

      assertTrue(Str.length(first.text) <= SOURCE_TEXT_PAGE_CODE_UNITS)
      assertTrue(Str.length(second.text) <= SOURCE_TEXT_PAGE_CODE_UNITS)
      assertTrue(Str.length(third.text) <= SOURCE_TEXT_PAGE_CODE_UNITS)
      assert.strictEqual(`${first.text}${second.text}${third.text}`, text)
      assert.strictEqual(third.pageCount, 3)
    })
  )

  it.effect(
    "pages through the data-last forms",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextResolverError> {
      const source = ResolvedSourceText.make({ identity, text: "abc" })
      const first = yield* pageSourceText(0)(source)
      const containing = yield* pageSourceTextContainingOffset(2)(source)

      assert.strictEqual(first.text, "abc")
      assert.strictEqual(containing.pageIndex, 0)
    })
  )

  it.effect(
    "exposes one empty page and fails closed for an unavailable page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextResolverError | SourceTextPage> {
      const source = ResolvedSourceText.make({ identity, text: "" })
      const first = yield* pageSourceText(source, 0)
      const missing = yield* Effect.flip(pageSourceText(source, 1))

      assert.deepStrictEqual(
        {
          endOffset: first.endOffset,
          pageCount: first.pageCount,
          startOffset: first.startOffset,
          text: first.text,
          totalCodeUnits: first.totalCodeUnits
        },
        { endOffset: 0, pageCount: 1, startOffset: 0, text: "", totalCodeUnits: 0 }
      )
      assert.instanceOf(missing, SourceTextResolverError)
      assertTrue(SourceTextResolverErrorReason.is.PageOutOfRange(missing.reason))
      assert.strictEqual(missing.message, "Source-text page 1 is outside the available range 0-0.")
    })
  )

  it.effect(
    "rejects a negative or fractional page index and offset",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextPage> {
      const source = ResolvedSourceText.make({ identity, text: "abc" })
      const failures = yield* Effect.all(
        [
          Effect.flip(pageSourceText(source, -1)),
          Effect.flip(pageSourceText(source, 1.5)),
          Effect.flip(pageSourceTextContainingOffset(source, -1)),
          Effect.flip(pageSourceTextContainingOffset(source, 1.5))
        ],
        { concurrency: 1 }
      )

      assert.deepStrictEqual(
        A.map(failures, (failure) => ({ message: failure.message, reason: failure.reason })),
        [
          { message: "Source-text page -1 is not a non-negative integer.", reason: "PageOutOfRange" },
          { message: "Source-text page 1.5 is not a non-negative integer.", reason: "PageOutOfRange" },
          { message: "Source-text offset -1 is not a non-negative integer.", reason: "PageOutOfRange" },
          { message: "Source-text offset 1.5 is not a non-negative integer.", reason: "PageOutOfRange" }
        ]
      )
    })
  )

  it.effect(
    "fails closed for an offset past the canonical source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextPage> {
      const source = ResolvedSourceText.make({ identity, text: "abc" })
      const failure = yield* Effect.flip(pageSourceTextContainingOffset(source, 3))

      assert.strictEqual(failure.message, "Source-text offset 3 is outside the canonical source.")
      assertTrue(SourceTextResolverErrorReason.is.PageOutOfRange(failure.reason))
    })
  )

  it("rejects impossible page relationships", () => {
    const validPage = {
      endOffset: 5,
      hasNextPage: true,
      hasPreviousPage: false,
      identity,
      pageCount: 2,
      pageIndex: 0,
      pageSizeCodeUnits: SOURCE_TEXT_PAGE_CODE_UNITS,
      startOffset: 0,
      text: "hello",
      totalCodeUnits: 10
    }

    assertTrue(acceptsPage(validPage))
    assertFalse(acceptsPage({ ...validPage, pageIndex: 2 }))
    assertFalse(acceptsPage({ ...validPage, startOffset: 6 }))
    assertFalse(acceptsPage({ ...validPage, endOffset: 11 }))
    assertFalse(acceptsPage({ ...validPage, text: "four" }))
    assertFalse(acceptsPage({ ...validPage, hasPreviousPage: true }))
    assertFalse(acceptsPage({ ...validPage, hasNextPage: false }))
  })

  it.prop(
    "derives only relationally valid source-text pages",
    { page: Arbitrary.schema(SourceTextPage) },
    ({ page }) => {
      assertTrue(page.pageIndex < page.pageCount)
      assertTrue(page.startOffset <= page.endOffset)
      assertTrue(page.endOffset <= page.totalCodeUnits)
      assert.strictEqual(page.endOffset - page.startOffset, Str.length(page.text))
      assert.strictEqual(page.hasPreviousPage, page.pageIndex > 0)
      assert.strictEqual(page.hasNextPage, page.pageIndex + 1 < page.pageCount)
    },
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "encodes SourceTextPage through its generation link",
    [Arbitrary.schema(SourceTextPage)],
    Effect.fnUntraced(function* ([page]): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const link = yield* Effect.fromOption(generationLink())
      const linkCodec = S.make<S.Codec<SourceTextPage, unknown>>(
        SchemaAST.decodeTo(link.to, SchemaAST.toType(SourceTextPage.ast), link.transformation)
      ).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))
      const encoded = yield* linkCodec.encodeEffect(page)
      const encodedIdentity = yield* SourceTextIdentity.encodeResult(page.identity).pipe(Effect.fromResult)

      assert.deepStrictEqual(
        encoded,
        {
          identity: encodedIdentity,
          pageCount: page.pageCount,
          pageIndex: page.pageIndex,
          startOffset: page.startOffset,
          text: page.text
        },
        "the arbitrary compiler consumes decode only, so the advertised encoding is checked here"
      )
    }),
    { arbitrary: fcRuns(50) }
  )
})
