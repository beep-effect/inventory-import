/**
 * `pageWords` against the regex bbox parser it replaced: the same blocks, or the same failure message, for every
 * fixture, a parse error for output that is not well-formed XML, and a page past Effect Xml's default element limit.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import type { TextBlock } from "@beep/pdf-tools/PdfToolsModels"
import { PageTextRequest, PdfToolsConfig } from "@beep/pdf-tools/PdfToolsModels"

const PAGE = /<page\b[^>]*>([\s\S]*?)<\/page>/g
const BLOCK = /<block\b([^>]*)>([\s\S]*?)<\/block>/g
const LINE = /<line\b[^>]*>([\s\S]*?)<\/line>/g
const WORD = /<word\b[^>]*>([\s\S]*?)<\/word>/g
const ATTRIBUTE = /([A-Za-z]+)="([^"]*)"/g
const ENTITY = /&(#x[0-9A-Fa-f]+|#[0-9]+|amp|lt|gt|quot|apos);/
const XML_INVALID_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g

/** The five named entities XML defines, each with the text it stands for. */
const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' }

/** The code point of a numeric entity body: hexadecimal after `#x`, decimal after `#`. */
const codePointOf = (body: string): number =>
  Str.startsWith("#x")(body) ? Number.parseInt(Str.slice(2)(body), 16) : Number.parseInt(Str.slice(1)(body), 10)

/** The text an entity body stands for; the entity pattern admits no other name, so an unknown one stays as written. */
const decodeEntity = (body: string): string =>
  Str.startsWith("#")(body)
    ? String.fromCodePoint(codePointOf(body))
    : A.reduce(R.toEntries(NAMED_ENTITIES), body, (text, [name, character]) => (text === name ? character : text))

/** A text with its entities decoded: splitting on the captured entity puts each body at an odd index. */
const decodeText = (text: string): string =>
  A.join(
    A.map(Str.split(ENTITY)(text), (part, index) => (index % 2 === 1 ? decodeEntity(part) : part)),
    ""
  )

/** The first captured group of each match of a pattern. */
const firstGroups =
  (pattern: RegExp) =>
  (text: string): ReadonlyArray<string> =>
    A.getSomes(A.map(A.fromIterable(Str.matchAll(pattern)(text)), (match) => A.get(match, 1)))

/** The first two captured groups of each match of a pattern. */
const groupPairs =
  (pattern: RegExp) =>
  (text: string): ReadonlyArray<readonly [string, string]> =>
    A.getSomes(
      A.map(A.fromIterable(Str.matchAll(pattern)(text)), (match) => O.all([A.get(match, 1), A.get(match, 2)] as const))
    )

/** A block attribute as a finite number, or the message the regex parser failed with. */
const coordinate =
  (attributes: Readonly<Record<string, string>>) =>
  (name: string): Result.Result<number, string> =>
    R.get(attributes, name).pipe(
      O.map(Number),
      O.filter(Number.isFinite),
      Result.fromOption(() => `A pdftotext block has no numeric ${name}.`)
    )

/** One block as the regex parser read it. */
const blockWithRegex = ([attributeText, body]: readonly [string, string]) => {
  const attributes = R.fromEntries(groupPairs(ATTRIBUTE)(attributeText))
  const text = A.join(
    A.filter(
      A.map(firstGroups(LINE)(body), (line) => A.join(A.map(firstGroups(WORD)(line), decodeText), " ")),
      Str.isNonEmpty
    ),
    "\n"
  )
  return Result.map(Result.all(A.map(["xMin", "yMin", "xMax", "yMax"], coordinate(attributes))), (rect) => ({
    text,
    rect
  }))
}

/** The blocks of the first page as the regex parser read them, or the message it failed with. */
const blocksWithRegex = (xhtml: string) =>
  O.match(A.head(firstGroups(PAGE)(xhtml)), {
    onNone: () => "pdftotext -bbox-layout output has no page.",
    onSome: (page) =>
      Result.match(Result.all(A.map(groupPairs(BLOCK)(page), blockWithRegex)), {
        onFailure: (message): string | ReadonlyArray<{ readonly text: string; readonly rect: ReadonlyArray<number> }> =>
          message,
        onSuccess: (blocks) => A.filter(blocks, (block) => Str.isNonEmpty(block.text))
      })
  })

/** One word at an x position. */
const word = (at: { readonly x: number; readonly text: string }) =>
  `<word xMin="${at.x}" yMin="10.5" xMax="${at.x + 20}" yMax="20.25">${at.text}</word>`

/** A two-page document whose first page holds the given body. */
const page = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<title></title>
<meta name="Producer" content="Skia/PDF m128"/>
<meta name="CreationDate" content=""/>
</head>
<body>
<doc>
  <page width="1224.000000" height="792.000000">
${body}
  </page>
  <page width="1224.000000" height="792.000000"><flow><block xMin="1" yMin="1" xMax="2" yMax="2"><line xMin="1" yMin="1" xMax="2" yMax="2">${word({ x: 1, text: "second" })}</line></block></flow></page>
</doc>
</body>
</html>
`

const fixtures: ReadonlyArray<readonly [string, string]> = [
  [
    "two flows of title-block text",
    page(`    <flow>
      <block xMin="72.000000" yMin="84.500000" xMax="238.250000" yMax="108.000000">
        <line xMin="72.000000" yMin="84.500000" xMax="238.250000" yMax="94.000000">
          ${word({ x: 72, text: "SHEET" })}
          ${word({ x: 104, text: "A&amp;B" })}
        </line>
        <line xMin="72" yMin="98" xMax="200" yMax="108">${word({ x: 72, text: "&lt;rev&gt;" })}${word({ x: 122, text: "&#233;&#x2014;&quot;&apos;" })}</line>
      </block>
    </flow>
    <flow>
      <block xMin="900" yMin="700" xMax="1100" yMax="740"><line xMin="900" yMin="700" xMax="1100" yMax="740">${word({ x: 900, text: "DRAWN" })}${word({ x: 940, text: "BY" })}</line></block>
    </flow>`)
  ],
  [
    "an empty block and an empty line",
    page(`    <flow>
      <block xMin="10" yMin="10" xMax="20" yMax="20"><line xMin="10" yMin="10" xMax="20" yMax="20"></line></block>
      <block xMin="30" yMin="30" xMax="40" yMax="40"><line xMin="30" yMin="30" xMax="40" yMax="40"></line><line xMin="30" yMin="30" xMax="40" yMax="40">${word({ x: 30, text: "kept" })}</line></block>
    </flow>`)
  ],
  [
    "control characters in the title and in a word",
    Str.replace(
      "<title></title>",
      "<title>Plan\u0001Set</title>"
    )(
      page(
        `<flow><block xMin="1" yMin="2" xMax="3" yMax="4"><line>${word({ x: 1, text: "A\u0002B\u000BC" })}</line></block></flow>`
      )
    )
  ],
  ["a page with no flow", page("")],
  ["a document with no page", `<html xmlns="http://www.w3.org/1999/xhtml"><body><doc></doc></body></html>`],
  [
    "a nonnumeric coordinate",
    page(
      `<flow><block xMin="x" yMin="1" xMax="2" yMax="3"><line xMin="1" yMin="1" xMax="2" yMax="2">${word({ x: 1, text: "w" })}</line></block></flow>`
    )
  ],
  [
    "a missing coordinate",
    page(
      `<flow><block xMin="1" yMin="1" xMax="2"><line xMin="1" yMin="1" xMax="2" yMax="2">${word({ x: 1, text: "w" })}</line></block></flow>`
    )
  ]
]

const malformed = ["an unclosed flow", `<html><body><doc><page><flow></page></doc></body></html>`] as const

const largeWordCount = 500_000
const large = [
  "a page larger than the default collected-element limit",
  page(
    `<flow><block xMin="1" yMin="2" xMax="3" yMax="4"><line>${Str.repeat(largeWordCount)(word({ x: 1, text: "wordtext" }))}</line></block></flow>`
  )
] as const

/** The fixture whose name the PDF path argument (second from last) carries. */
const fixtureOf = (args: ReadonlyArray<string>) =>
  A.get(args, A.length(args) - 2).pipe(
    O.flatMap((pdfPath) =>
      A.findFirst([...fixtures, malformed, large], ([name]) => Str.endsWith(`${name}.pdf`)(pdfPath))
    )
  )

const tools = PdfTools.makeLayer(PdfToolsConfig.make({})).pipe(
  Layer.provide(
    ScriptedSpawner.make((spawn) =>
      O.match(fixtureOf(spawn.args), {
        onNone: () => ({}),
        onSome: ([, xhtml]) => ({ stdout: xhtml })
      })
    ).layer
  ),
  Layer.provide(Layer.merge(FileSystem.layerNoop({}), Path.layer))
)

describe("pageWords differential against the regex bbox parser", () => {
  it.layer(tools, { timeout: "30 seconds" })((it) => {
    it.effect.each(fixtures)(
      "reads %s as the regex parser did",
      Effect.fnUntraced(function* ([name, xhtml]): Effect.fn.Return<void, never, PdfTools> {
        const pdfTools = yield* PdfTools
        const result = yield* pdfTools.pageWords(PageTextRequest.make({ pdfPath: `${name}.pdf`, page: 1 })).pipe(
          Effect.map(
            A.map((block) => ({
              text: block.text,
              rect: [block.rect.xMin, block.rect.yMin, block.rect.xMax, block.rect.yMax]
            }))
          ),
          Effect.catch((error: PdfToolsError) => Effect.succeed(error.message))
        )
        expect(result).toStrictEqual(blocksWithRegex(Str.replace(XML_INVALID_CHARACTERS, "�")(xhtml)))
      })
    )

    it.effect(
      "fails with a parse error on output that is not well-formed XML",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<TextBlock>, PdfTools> {
        const pdfTools = yield* PdfTools
        const error = yield* Effect.flip(
          pdfTools.pageWords(PageTextRequest.make({ pdfPath: `${malformed[0]}.pdf`, page: 1 }))
        )
        expect([error.reason, error.message]).toStrictEqual([
          "Parse",
          "Could not parse the pdftotext -bbox-layout output."
        ])
      })
    )

    it.effect(
      "reads a page larger than Effect Xml's default 16 MiB collected-element limit",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const pdfTools = yield* PdfTools
        const blocks = yield* pdfTools.pageWords(PageTextRequest.make({ pdfPath: `${large[0]}.pdf`, page: 1 }))
        expect(Str.length(large[1])).toBeGreaterThan(16 * 1024 * 1024)
        expect(A.map(blocks, (block) => Str.length(block.text))).toStrictEqual([largeWordCount * 9 - 1])
      })
    )
  })
})
