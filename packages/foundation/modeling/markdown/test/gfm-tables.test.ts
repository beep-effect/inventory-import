import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Markdown } from "@beep/markdown/Markdown"
import type { PhrasingContent, Table, TableAlign } from "@beep/markdown/MarkdownNode"
import { Point } from "@beep/markdown/MarkdownNode"
import { UnknownValue } from "@beep/schema/Wire"

import { parseBlocks } from "../src/internal/blockParser.ts"
import { lastOffsetOf, offsetOf } from "./support/offsets.ts"

const firstBlockIn = (args: { readonly source: string; readonly dialect: "commonmark" | "gfm" }) =>
  parseBlocks(args.source, { dialect: args.dialect }).root.children[0]

const firstBlock = (source: string) => firstBlockIn({ source, dialect: "gfm" })

const tableOfIn = (args: { readonly source: string; readonly dialect: "commonmark" | "gfm" }): O.Option<Table> =>
  A.findFirst(
    parseBlocks(args.source, { dialect: args.dialect }).root.children,
    (child): child is Table => child.type === "table"
  )

const tableOf = (source: string): O.Option<Table> => tableOfIn({ source, dialect: "gfm" })

const requireTable = (source: string): Table => O.getOrThrow(tableOf(source))

const sketchInline = (nodes: ReadonlyArray<PhrasingContent>): string =>
  A.join(
    A.map(nodes, (node) =>
      Match.value(node).pipe(
        Match.discriminators("type")({
          text: (n) => Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(n.value), identity),
          inlineCode: (n) =>
            `code${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(n.value), identity)}`,
          html: (n) => `html${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(n.value), identity)}`,
          link: (n) => `link(${n.url})[${sketchInline(n.children)}]`,
          linkReference: (n) => `ref(${n.identifier})[${sketchInline(n.children)}]`,
          delete: (n) => `del[${sketchInline(n.children)}]`,
          emphasis: (n) => `em[${sketchInline(n.children)}]`,
          strong: (n) => `strong[${sketchInline(n.children)}]`
        }),
        Match.orElse((n) => n.type)
      )
    ),
    ","
  )

const grid = (table: Table): string =>
  A.join(
    A.map(table.children, (row) =>
      A.join(
        A.map(row.children, (cell) => sketchInline(cell.children)),
        "/"
      )
    ),
    "|"
  )

const alignOf = (table: Table): string => {
  assertDefined(table.align)
  return A.join(
    A.map(table.align, (entry: TableAlign | null) => (P.isNull(entry) ? "-" : entry)),
    ","
  )
}

describe("gfm tables: rules the spec examples only sample, per cmark-gfm 0.29.0.gfm.13", () => {
  it.effect(
    "parses a 150,000-escaped-pipe cell in Node with its original source span",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const repetitions = 150_000
      const source = `| ${Str.repeat(repetitions)("a\\|")} b |\n| --- |\n`
      const parsed = Markdown.parseResult(source, { dialect: "gfm" })
      assertSuccess(parsed, parseBlocks(source, { dialect: "gfm" }).root)
      const table = parsed.success.children[0]
      assertDefined(table)
      if (table.type !== "table") assert.fail("expected table")
      assert.strictEqual(table.children.length, 1)
      const row = table.children[0]
      assertDefined(row)
      assert.strictEqual(row.children.length, 1)
      const cell = row.children[0]
      assertDefined(cell)
      const end = repetitions * 3 + 4
      assert.deepStrictEqual(cell.position.start, Point.make({ line: 1, column: 3, offset: 2 }))
      assert.deepStrictEqual(cell.position.end, Point.make({ line: 1, column: end + 1, offset: end }))
      assert.strictEqual(cell.children.length, 1)
      const text = cell.children[0]
      assertDefined(text)
      if (text.type !== "text") assert.fail("expected text")
      assert.strictEqual(text.value, `${Str.repeat(repetitions)("a|")} b`)
      assert.deepStrictEqual(text.position, cell.position)
    })
  )
  describe("formation", () => {
    it("forms from a header row and a delimiter row", () => {
      const table = requireTable("| a | b |\n| - | - |\n")
      assert.strictEqual(grid(table), '"a"/"b"')
    })

    it("forms without leading or trailing pipes", () => {
      const table = requireTable("a | b\n--- | ---\nc | d\n")
      assert.strictEqual(grid(table), '"a"/"b"|"c"/"d"')
    })

    it("does not form when the delimiter row's column count differs", () => {
      assertNone(tableOf("| a | b | c |\n| --- | --- |\n"))
    })

    it("does not form from a delimiter row with no header above it", () => {
      assertNone(tableOf("| --- | --- |\n"))
    })

    it("does not form when indented four spaces", () => {
      assertNone(tableOf("    | a | b |\n    | - | - |\n"))
    })

    it("prefers a setext heading to a single-column table", () => {
      const block = firstBlock("a\n---\n")
      assert.strictEqual(block?.type, "heading")
    })

    it("never forms under the commonmark dialect", () => {
      assertNone(tableOfIn({ source: "| a | b |\n| - | - |\n| c | d |\n", dialect: "commonmark" }))
      assert.strictEqual(firstBlockIn({ source: "| a | b |\n| - | - |\n", dialect: "commonmark" })?.type, "paragraph")
    })
  })

  describe("delimiter rows and alignment", () => {
    it("emits one align entry per column, null where undeclared", () => {
      assert.strictEqual(alignOf(requireTable("| a | b |\n| --- | --- |\n")), "-,-")
    })

    it("reads left, center and right markers", () => {
      assert.strictEqual(alignOf(requireTable("a|b|c\n:--|:-:|--:\n")), "left,center,right")
    })

    it("reads a one-dash marker with both colons as center", () => {
      assert.strictEqual(alignOf(requireTable("a\n:-:\n")), "center")
    })

    it("allows whitespace around each marker", () => {
      assert.strictEqual(alignOf(requireTable("a | b\n  :---  |  ---:  \n")), "left,right")
    })

    it("rejects a marker with no dash", () => {
      assertNone(tableOf("| a | b |\n| : | : |\n"))
    })

    it("rejects a marker with an interior colon", () => {
      assertNone(tableOf("| a | b |\n| -:- | --- |\n"))
    })

    it("rejects a delimiter row carrying other text", () => {
      assertNone(tableOf("| a | b |\n| --- | --- | x\n"))
    })
  })

  describe("cell splitting", () => {
    it("treats an empty cell between two pipes as a column", () => {
      assert.strictEqual(grid(requireTable("| a | b | c |\n| - | - | - |\n| d || e |\n")), '"a"/"b"/"c"|"d"//"e"')
    })

    it("trims whitespace around cell content", () => {
      assert.strictEqual(grid(requireTable("|   a   |\n| - |\n|\t b \t|\n")), '"a"|"b"')
    })

    it("unescapes an escaped pipe into cell text", () => {
      assert.strictEqual(grid(requireTable("| a |\n| - |\n| x \\| y |\n")), '"a"|"x | y"')
    })

    it("keeps an escaped pipe inside a code span as a literal pipe", () => {
      assert.strictEqual(grid(requireTable("| a |\n| - |\n| `x\\|y` |\n")), '"a"|code"x|y"')
    })

    it("splits on an unescaped pipe even inside a code span", () => {
      assert.strictEqual(
        grid(requireTable("| a | b |\n| - | - |\n| `x|y` | z |\n")),
        '"a"/"b"|"`x"/"y`"',
        "cells split before inline parsing (cmark-gfm's documented behavior): three cells truncate to two, each backtick unpaired"
      )
    })

    it("leaves a doubled backslash alone", () => {
      assert.strictEqual(grid(requireTable("| a |\n| - |\n| \\\\ |\n")), '"a"|"\\\\"')
    })

    it("does not treat a pipe after an escaped backslash as escaped", () => {
      assert.strictEqual(grid(requireTable("| a | b |\n| - | - |\n| x\\\\ | y |\n")), '"a"/"b"|"x\\\\"/"y"')
    })
  })

  describe("cell count mismatches", () => {
    it("pads a short row with empty cells", () => {
      assert.strictEqual(grid(requireTable("| a | b | c |\n| - | - | - |\n| x |\n")), '"a"/"b"/"c"|"x"//')
    })

    it("truncates a long row", () => {
      assert.strictEqual(grid(requireTable("| a | b |\n| - | - |\n| w | x | y | z |\n")), '"a"/"b"|"w"/"x"')
    })

    it("gives a padded cell a zero-width position", () => {
      const table = requireTable("| a | b |\n| - | - |\n| x |\n")
      const padded = table.children[1]?.children[1]
      assert.isDefined(padded)
      assert.strictEqual(padded.position.start.offset, padded.position.end.offset)
    })
  })

  describe("paragraph interaction", () => {
    it("reclaims only the last paragraph line as the header", () => {
      const { root } = parseBlocks("123\n456\n| a | b |\n| - | - |\nd | e\n", { dialect: "gfm" })
      const [paragraph, table] = root.children
      assertDefined(paragraph)
      if (paragraph.type !== "paragraph") {
        assert.fail("the reclaimed lines are a paragraph")
      }
      const text = paragraph.children[0]
      assertDefined(text)
      if (text.type !== "text") assert.fail("expected text")
      assert.strictEqual(text.value, "123\n456")
      assertDefined(table)
      if (table.type !== "table") assert.fail("the header line became a table")
      assert.strictEqual(grid(table), '"a"/"b"|"d"/"e"')
    })

    it("starts the table at the reclaimed header line, not the paragraph", () => {
      const source = "123\n| a |\n| - |\n"
      const table = requireTable(source)
      assert.strictEqual(table.position.start.offset, offsetOf(source, "| a |"))
    })

    it("is interrupted by a block-level construct", () => {
      const { root } = parseBlocks("| a | b |\n| - | - |\n| c | d |\n> quoted\n", { dialect: "gfm" })
      assert.strictEqual(root.children[0]?.type, "table")
      assert.strictEqual(root.children[1]?.type, "blockquote")
    })

    it("ends at a blank line and the next paragraph stands alone", () => {
      const { root } = parseBlocks("| a | b |\n| - | - |\n| c | d |\n\ntext\n", { dialect: "gfm" })
      assert.strictEqual(root.children[0]?.type, "table")
      assert.strictEqual(root.children[1]?.type, "paragraph")
    })

    it("absorbs a following pipe-less line as a one-cell row", () => {
      assert.strictEqual(
        grid(requireTable("| a | b |\n| - | - |\ntext\n")),
        '"a"/"b"|"text"/',
        "cmark-gfm's row scanner accepts any non-blank line as a row, so a plain line is a padded row"
      )
    })
  })

  describe("inline content in cells", () => {
    it("parses emphasis, code and strikethrough inside a cell", () => {
      const table = requireTable("| a | b | c |\n| - | - | - |\n| *x* | `y` | ~~z~~ |\n")
      assert.strictEqual(grid(table), '"a"/"b"/"c"|em["x"]/code"y"/del["z"]')
    })

    it("parses an autolink literal inside a cell", () => {
      const table = requireTable("| a |\n| - |\n| www.example.com |\n")
      assert.strictEqual(grid(table), '"a"|link(http://www.example.com)["www.example.com"]')
    })

    it("forms a reference link in a header cell against a later definition", () => {
      const table = requireTable("| [ref][] |\n| - |\n| x |\n\n[ref]: /url\n")
      assert.strictEqual(
        grid(table),
        'ref(ref)["ref"]|"x"',
        "references stay unresolved by design: consulting the refmap at all makes the cell a linkReference, not literal text"
      )
    })

    it("does not parse a block construct inside a cell", () => {
      assert.strictEqual(grid(requireTable("| a |\n| - |\n| # not a heading |\n")), '"a"|"# not a heading"')
    })
  })

  describe("positions", () => {
    it("spans each cell's trimmed content, excluding the delimiter pipes", () => {
      const source = "| a | b |\n| - | - |\n| xy | z |\n"
      const table = requireTable(source)
      const row = table.children[1]
      assertDefined(row)
      const [first, second] = row.children
      assertDefined(first)
      assertDefined(second)
      assert.strictEqual(first.position.start.offset, offsetOf(source, "xy"))
      assert.strictEqual(first.position.end.offset, offsetOf(source, "xy") + 2)
      assert.strictEqual(second.position.start.offset, lastOffsetOf(source, "z"))
      assert.strictEqual(second.position.end.offset, lastOffsetOf(source, "z") + 1)
    })

    it("keeps source offsets correct after an escaped pipe", () => {
      const source = "| a | b |\n| - | - |\n| x\\|y | z |\n"
      const table = requireTable(source)
      const row = table.children[1]
      assertDefined(row)
      const [first, second] = row.children
      assertDefined(first)
      assertDefined(second)
      assert.strictEqual(first.position.start.offset, offsetOf(source, "x\\|y"))
      assert.strictEqual(
        first.position.end.offset,
        offsetOf(source, "x\\|y") + 4,
        "the cell text x|y is one character shorter than its source, so the end offset clears the escape, not the text"
      )
      assert.strictEqual(second.position.start.offset, lastOffsetOf(source, "z"))
    })

    it("spans the whole construct on the table and each row", () => {
      const source = "| a |\n| - |\n| b |\n"
      const table = requireTable(source)
      assert.strictEqual(table.position.start.offset, 0)
      assert.strictEqual(table.position.end.offset, source.length - 1)
      assert.strictEqual(table.children[0]?.position.start.offset, 0)
      assert.strictEqual(table.children[1]?.position.start.offset, offsetOf(source, "| b |"))
    })

    it("carries 1-based lines on every node", () => {
      const table = requireTable("| a |\n| - |\n| b |\n")
      assert.strictEqual(table.position.start.line, 1)
      assert.strictEqual(table.children[1]?.position.start.line, 3)
      assert.strictEqual(table.children[1]?.children[0]?.position.start.line, 3)
    })
  })

  describe("containers", () => {
    it("forms inside a blockquote", () => {
      const { root } = parseBlocks("> | a | b |\n> | - | - |\n> | c | d |\n", { dialect: "gfm" })
      const quote = root.children[0]
      const table = quote?.type === "blockquote" ? quote.children[0] : undefined
      assert.isTrue(table?.type === "table", "the blockquote holds a table")
      assert.strictEqual(table?.type === "table" ? grid(table) : "", '"a"/"b"|"c"/"d"')
    })

    it("forms inside a list item", () => {
      const { root } = parseBlocks("- | a | b |\n  | - | - |\n  | c | d |\n", { dialect: "gfm" })
      const list = root.children[0]
      const table = list?.type === "list" ? list.children[0]?.children[0] : undefined
      assert.isTrue(table?.type === "table", "the list item holds a table")
      assert.strictEqual(table?.type === "table" ? grid(table) : "", '"a"/"b"|"c"/"d"')
    })
  })
})
