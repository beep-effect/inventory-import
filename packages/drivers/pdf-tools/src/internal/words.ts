/**
 * The parser of `pdftotext -bbox-layout` XHTML: page, flow, block, line and word, each with `xMin`, `yMin`, `xMax`
 * and `yMax` in points from the page's top-left corner.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Xml from "effect/encoding/Xml"

import { PdfToolsError } from "../PdfTools.errors.ts"
import { PdfRect, TextBlock } from "../PdfToolsModels.schema.ts"

const parseFailure = (message: string): PdfToolsError => PdfToolsError.make({ reason: "Parse", message })

/** Characters XML 1.0 forbids, which pdftotext copies from a PDF's text as they are. */
const XML_INVALID_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g

const withValidXmlCharacters = Str.replace(XML_INVALID_CHARACTERS, "�")

const childElements = (element: Xml.Element): ReadonlyArray<Xml.Element> =>
  A.flatMap(element.children, (child) => (P.isString(child) ? [] : [child]))

/** The elements of a name under an element, outermost first, not looking inside a match. */
const descendantsNamed =
  (name: string) =>
  (element: Xml.Element): ReadonlyArray<Xml.Element> =>
    A.flatMap(childElements(element), (child) => (child.name === name ? [child] : descendantsNamed(name)(child)))

const textOf = (element: Xml.Element): string =>
  A.join(
    A.map(element.children, (child) => (P.isString(child) ? child : textOf(child))),
    ""
  )

/** A block's coordinate of a name, as a finite number. */
const coordinate =
  (block: Xml.Element) =>
  (name: string): Effect.Effect<number, PdfToolsError> =>
    pipe(
      R.get(block.attributes, name),
      O.map(Number),
      O.filter(Number.isFinite),
      Effect.fromOption(() => parseFailure(`A pdftotext block has no numeric ${name}.`))
    )

/** A line's words joined by single spaces. */
const lineText = (line: Xml.Element): string => A.join(A.map(descendantsNamed("word")(line), textOf), " ")

const blockOf = Effect.fnUntraced(function* (block: Xml.Element): Effect.fn.Return<TextBlock, PdfToolsError> {
  const text = pipe(descendantsNamed("line")(block), A.map(lineText), A.filter(Str.isNonEmpty), A.join("\n"))
  const at = coordinate(block)
  return TextBlock.make({
    text,
    rect: PdfRect.make({
      xMin: yield* at("xMin"),
      yMin: yield* at("yMin"),
      xMax: yield* at("xMax"),
      yMax: yield* at("yMax")
    })
  })
})

/** The first `page` element of the output, read as one element however large it is. */
const firstPage = (xhtml: string): Effect.Effect<Xml.Element, PdfToolsError> =>
  Stream.make(withValidXmlCharacters(xhtml)).pipe(
    Stream.pipeThroughChannel(Xml.decodeString()),
    Stream.pipeThroughChannel(
      Xml.elements(["html", "body", "doc", "page"], { maxElementSize: Math.max(1, Str.length(xhtml)) })
    ),
    Stream.runHead,
    Effect.mapError((cause) =>
      PdfToolsError.fromUnknown({
        reason: "Parse",
        message: "Could not parse the pdftotext -bbox-layout output.",
        cause
      })
    ),
    Effect.flatMap(Effect.fromOption(() => parseFailure("pdftotext -bbox-layout output has no page.")))
  )

/**
 * Parse the first page of `pdftotext -bbox-layout` output into text blocks, in document order; blocks without words
 * are dropped.
 *
 * @category converting
 */
export const parseBboxLayout = Effect.fnUntraced(function* (
  xhtml: string
): Effect.fn.Return<ReadonlyArray<TextBlock>, PdfToolsError> {
  const page = yield* firstPage(xhtml)
  const blocks = yield* Effect.forEach(descendantsNamed("block")(page), blockOf, { concurrency: 1 })
  return A.filter(blocks, (block) => Str.isNonEmpty(block.text))
})
