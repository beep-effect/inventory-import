import { assert, describe, it, vi } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Markdown } from "@beep/markdown/Markdown"
import type { Paragraph, Root, Table, TableAlign, TableCell } from "@beep/markdown/MarkdownNode"

import { parseBlocks } from "../../../src/internal/blockParser.ts"
import * as BlockRegistry from "../../../src/internal/blockRegistry.ts"
import type { BlockNode, BlockScanner, BlockStartResult, BlockStartTrigger } from "../../../src/internal/blockTypes.ts"
import { BlockDialect, BlockStart } from "../../../src/internal/blockTypes.ts"
import { CellContent, RawCell, RowSource, ScannedRow, tableHeaderStart } from "../../../src/internal/blocks/table.ts"
import { fcRuns } from "../../support/fcRuns.ts"
import { withoutPositions } from "../../support/stripPositions.ts"

const runs = { arbitrary: fcRuns(100) }

const replaceHeaderTrigger = (dialect: BlockDialect, trigger: (start: BlockStart) => BlockStartTrigger): BlockDialect =>
  new BlockDialect(
    dialect.constructs,
    A.map(dialect.starts, (start) => (start === tableHeaderStart ? new BlockStart(start.name, trigger(start)) : start)),
    dialect.mayStartBlock
  )

const withHeaderTrigger = <A>(trigger: (start: BlockStart) => BlockStartTrigger, parse: () => A): A => {
  const lookup = vi
    .spyOn(BlockRegistry, "blockDialect")
    .mockReturnValue(replaceHeaderTrigger(BlockRegistry.blockDialect("gfm"), trigger))
  const outcome = Result.try({ try: parse, catch: identity })
  lookup.mockRestore()
  return Result.getOrThrowWith(outcome, identity)
}

const isDelimiterUnderParagraph = (scanner: BlockScanner, container: BlockNode): boolean =>
  container.type === "paragraph" && scanner.currentLine === "| --- |"

const countSegmentReads = (container: BlockNode, reads: { count: number }): void => {
  const measured = A.map(container.segments, (segment) => ({
    get textOffset() {
      reads.count += 1
      return segment.textOffset
    },
    get sourceOffset() {
      reads.count += 1
      return segment.sourceOffset
    },
    get length() {
      reads.count += 1
      return segment.length
    }
  }))
  container.segments.length = 0
  for (const segment of measured) container.segments.push(segment)
}

const blockAt = (block: BlockNode | undefined, index: number): BlockNode =>
  block?.children[index] ?? assert.fail(`expected child block ${index}`)

type TopLevel = Root["children"][number]

const asTable = (node: TopLevel | undefined): Table =>
  node !== undefined && node.type === "table" ? node : assert.fail(`expected a table, got ${node?.type}`)

const asParagraph = (node: TopLevel | undefined): Paragraph =>
  node !== undefined && node.type === "paragraph" ? node : assert.fail(`expected a paragraph, got ${node?.type}`)

const headerCell = (table: Table, index: number): TableCell =>
  table.children[0]?.children[index] ?? assert.fail(`expected header cell ${index}`)

const firstText = (node: Paragraph | TableCell): string | undefined => {
  const first = node.children[0]
  return first?.type === "text" ? first.value : undefined
}

// literal-case: CommonMark, GFM, and mdast specification spellings
const words = S.Array(S.Literals(["alpha", "beta", "gamma", "delta", "é", "世界"])).pipe(
  Arbitrary.schema,
  Arbitrary.map((items) => `word ${A.join(items, " ")}`)
)

// literal-case: CommonMark, GFM, and mdast specification spellings
const styles = Arbitrary.schema(S.Literals(["---", ":---", "---:", ":---:"]))
const sourceOf = (text: string, style: string) => `| ${text} | other |\n| ${style} | --- |\n| body | tail |\n`

describe("table parser properties", () => {
  it.effect("bounds provenance reads while reclaiming a paragraph above escaped header pipes", () =>
    Effect.sync(() => {
      for (const scale of [500, 1_000, 2_000]) {
        const prefix = Str.repeat(scale)("lead\n")
        const source = `${prefix}| ${Str.repeat(scale)("a\\|")} z |\n| --- |\n`
        const reads = { count: 0 }
        let promotionReads = 0
        let promotions = 0
        const root = withHeaderTrigger(
          (start) =>
            dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
              if (!isDelimiterUnderParagraph(scanner, container)) return start.trigger(scanner, container)
              countSegmentReads(container, reads)
              const result = start.trigger(scanner, container)
              promotionReads = reads.count
              promotions += 1
              return result
            }),
          () => parseBlocks(source, { dialect: "gfm" }).root
        )
        assert.strictEqual(promotions, 1)
        assert.isAbove(promotionReads, scale)
        assert.isAtMost(promotionReads, 30 * (scale + 1), `segment reads at scale ${scale}`)
        assert.strictEqual(root.children.length, 2)
        assert.strictEqual(firstText(asParagraph(root.children[0])), Str.slice(0, prefix.length - 1)(prefix))
        const cell = headerCell(asTable(root.children[1]), 0)
        assert.strictEqual(cell.position.start.offset, prefix.length + 2)
        assert.strictEqual(cell.position.end.offset, prefix.length + scale * 3 + 4)
        assert.strictEqual(firstText(cell), `${Str.repeat(scale)("a|")} z`)
      }
    })
  )
  it.effect("keeps reclaimed and header segment boundaries around escapes and injected newlines", () =>
    Effect.sync(() => {
      let promotions = 0
      const root = withHeaderTrigger(
        (start) =>
          dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
            const result = start.trigger(scanner, container)
            if (result !== 2) return result
            promotions += 1
            const table = scanner.tip
            const reclaimed = blockAt(table.parent, 0)
            assert.strictEqual(reclaimed.type, "paragraph")
            assert.strictEqual(reclaimed.stringContent, "a|b\nc|d\n")
            assert.deepStrictEqual(reclaimed.segments, [
              { textOffset: 0, sourceOffset: 0, length: 1 },
              { textOffset: 1, sourceOffset: 2, length: 2 },
              { textOffset: 4, sourceOffset: 5, length: 1 },
              { textOffset: 5, sourceOffset: 7, length: 2 }
            ])
            const row = blockAt(table, 0)
            assert.strictEqual(blockAt(row, 0).stringContent, "e|f|g ")
            assert.deepStrictEqual(blockAt(row, 0).segments, [
              { textOffset: 0, sourceOffset: 12, length: 1 },
              { textOffset: 1, sourceOffset: 14, length: 2 },
              { textOffset: 3, sourceOffset: 17, length: 3 }
            ])
            assert.strictEqual(blockAt(row, 1).stringContent, "tail ")
            assert.deepStrictEqual(blockAt(row, 1).segments, [{ textOffset: 0, sourceOffset: 22, length: 5 }])
            return result
          }),
        () => parseBlocks("a\\|b\nc\\|d\n| e\\|f\\|g | tail |\n| --- | --- |\n", { dialect: "gfm" }).root
      )
      assert.strictEqual(promotions, 1)
      assert.strictEqual(root.children.length, 2)
    })
  )
  it.effect("drops zero-width provenance runs while unescaping a header cell", () =>
    Effect.sync(() => {
      let promotions = 0
      const root = withHeaderTrigger(
        (start) =>
          dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
            if (!isDelimiterUnderParagraph(scanner, container)) return start.trigger(scanner, container)
            container.segments.length = 0
            container.segments.push(
              { textOffset: 0, sourceOffset: 0, length: 3 },
              { textOffset: 3, sourceOffset: 3, length: 0 },
              { textOffset: 3, sourceOffset: 3, length: 8 }
            )
            const result = start.trigger(scanner, container)
            assert.strictEqual(result, 2)
            promotions += 1
            const cell = blockAt(blockAt(scanner.tip, 0), 0)
            assert.strictEqual(cell.stringContent, "abc|def ")
            assert.deepStrictEqual(cell.segments, [
              { textOffset: 0, sourceOffset: 2, length: 1 },
              { textOffset: 1, sourceOffset: 3, length: 2 },
              { textOffset: 3, sourceOffset: 6, length: 5 }
            ])
            return result
          }),
        () => parseBlocks("| abc\\|def |\n| --- |\n", { dialect: "gfm" }).root
      )
      assert.strictEqual(promotions, 1)
      assert.strictEqual(firstText(headerCell(asTable(root.children[0]), 0)), "abc|def")
    })
  )
  it.effect(
    "scanner models retain text provenance, cell boundaries and optional scan status",
    Effect.fnUntraced(function* () {
      const source = RowSource.make({
        text: "  a\\|b | tail |\n",
        segments: [{ textOffset: 0, sourceOffset: 10, length: 15 }]
      })
      const cell = RawCell.make({ start: 0, contentStart: 2, end: 6 })
      const row = ScannedRow.make({ cells: [cell], paragraphOffset: 0 })
      const content = CellContent.make({
        text: "a|b",
        segments: [
          { textOffset: 0, sourceOffset: 12, length: 1 },
          { textOffset: 1, sourceOffset: 14, length: 2 }
        ]
      })
      const value1 = yield* S.decodeEffect(RowSource)(source)
      assert.deepStrictEqual(value1, source)
      const value2 = yield* S.decodeEffect(RawCell)(cell)
      assert.deepStrictEqual(value2, cell)
      const value3 = yield* S.decodeEffect(ScannedRow)(row)
      assert.deepStrictEqual(value3, row)
      const value4 = yield* S.decodeEffect(ScannedRow)(Struct.assign(row, { complete: false }))
      assert.deepStrictEqual(value4, ScannedRow.make(Struct.assign(row, { complete: false })))
      const value5 = yield* S.decodeEffect(CellContent)(content)
      assert.deepStrictEqual(value5, content)
      const value6 = yield* S.encodeEffect(RowSource)(source)
      assert.deepStrictEqual(value6, source)
      const value7 = yield* S.encodeEffect(CellContent)(content)
      assert.deepStrictEqual(value7, content)
      assert.isFalse(S.is(ScannedRow)(Struct.assign(row, { complete: null })))
      assert.isFalse(S.is(RawCell)(Struct.assign(cell, { end: Number.POSITIVE_INFINITY })))
      assert.isFalse(
        S.is(RowSource)(Struct.assign(source, { segments: [{ textOffset: 0, sourceOffset: "10", length: 15 }] }))
      )
    })
  )
  it.effect(
    "escaped cell text keeps its original source span",
    Effect.fnUntraced(function* () {
      const source = "| a\\|b | tail |\n| --- | --- |\n| c | d |\n"
      const root = yield* Markdown.parse(source)
      const table = root.children[0]
      assert.ok(table?.type === "table")
      if (table?.type === "table") {
        const cell = table.children[0]?.children[0]
        assert.ok(cell !== undefined)
        if (cell !== undefined) {
          assert.strictEqual(cell.position.start.offset, 2)
          assert.strictEqual(cell.position.end.offset, 6)
          assert.strictEqual(Str.slice(cell.position.start.offset, cell.position.end.offset)(source), "a\\|b")
          const text = cell.children[0]
          assert.strictEqual(text?.type === "text" ? text.value : undefined, "a|b")
        }
      }
    })
  )
  it.effect.prop(
    "parse/stringify preserves all semantic fields and stabilizes",
    [words, styles],
    Effect.fnUntraced(function* ([text, style]) {
      const source = sourceOf(text, style)
      const parsed = yield* Markdown.parse(source)
      const serialized = yield* Markdown.stringify(parsed)
      const reparsed = yield* Markdown.parse(serialized)
      assert.deepStrictEqual(
        withoutPositions(reparsed),
        withoutPositions(parsed),
        "positions refer to different byte strings after canonical serialization; every other mdast field must survive"
      )
      const stringify8 = yield* Markdown.stringify(reparsed)
      assert.strictEqual(stringify8, serialized)
    }),
    runs
  )
})

// literal-case: CommonMark, GFM, and mdast specification spellings
const Cell = S.Literals(["a", "b c", "x\\|y", "`c`", "é", "1\\|2\\|3", "q!"])
// literal-case: CommonMark, GFM, and mdast specification spellings
const Marker = S.Literals(["---", ":---", "---:", ":-:", " - ", "  :--  "])
class TableShape extends S.Opaque<TableShape, { readonly brand: unique symbol }>()(
  S.Struct({
    header: S.NonEmptyArray(S.Struct({ cell: Cell, marker: Marker })).check(S.isMaxLength(4)),
    body: S.Array(S.NonEmptyArray(Cell).check(S.isMaxLength(6))).check(S.isMaxLength(3)),
    outerPipes: S.Boolean
  })
) {}

const rowLine = (cells: ReadonlyArray<string>, outerPipes: boolean): string =>
  outerPipes ? `| ${A.join(cells, " | ")} |` : A.join(cells, " | ")

const expectedText = (cell: string): string => Str.replaceAll("`", "")(Str.replaceAll("\\|", "|")(cell))

const alignOf = (marker: string): TableAlign | null => {
  const trimmed = Str.trim(marker)
  const left = Str.startsWith(":")(trimmed)
  const right = Str.endsWith(":")(trimmed)
  return left && right ? "center" : left ? "left" : right ? "right" : null
}

describe("table scanner reference model", () => {
  it.effect.prop(
    "a table built from known cells parses back to those cells, padded and truncated to the header",
    [Arbitrary.schema(TableShape)],
    ([shape]) =>
      Effect.sync(() => {
        const columns = shape.header.length
        const lines = [
          rowLine(
            A.map(shape.header, ({ cell }) => cell),
            shape.outerPipes
          ),
          rowLine(
            A.map(shape.header, ({ marker }) => marker),
            true
          ),
          ...A.map(shape.body, (row) => rowLine(row, true))
        ]
        const source = `${A.join(lines, "\n")}\n`
        const table = parseBlocks(source, { dialect: "gfm" }).root.children[0]
        assert.strictEqual(table?.type, "table", source)
        if (table?.type !== "table") return
        assert.deepStrictEqual(
          table.align,
          A.map(shape.header, ({ marker }) => alignOf(marker))
        )
        const texts = A.map(table.children, (row) =>
          A.map(row.children, (cell) =>
            A.join(
              A.map(cell.children, (child) =>
                child.type === "text" || child.type === "inlineCode" ? child.value : ""
              ),
              ""
            )
          )
        )
        const expectedRows = [
          A.map(shape.header, ({ cell }) => expectedText(cell)),
          ...A.map(shape.body, (row) =>
            A.map(
              A.makeBy(columns, (index) => row[index]),
              (cell) => (cell === undefined ? "" : expectedText(cell))
            )
          )
        ]
        assert.deepStrictEqual(
          texts,
          expectedRows,
          `rows built from known cells give the expected table without re-implementing the scanner; source: ${source}`
        )
      }),
    { arbitrary: { ...fcRuns(1000), seed: 0x746162 } }
  )
})
