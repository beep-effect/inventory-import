import { assert, describe, it, vi } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { MarkdownParseError, MarkdownStringifyError } from "@beep/markdown/Markdown"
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

const replaceHeaderTrigger = (args: {
  readonly dialect: BlockDialect
  readonly trigger: (start: BlockStart) => BlockStartTrigger
}): BlockDialect =>
  new BlockDialect(
    args.dialect.constructs,
    A.map(args.dialect.starts, (start) =>
      start === tableHeaderStart ? new BlockStart(start.name, args.trigger(start)) : start
    ),
    args.dialect.mayStartBlock
  )

const withHeaderTrigger = <A>(args: {
  readonly trigger: (start: BlockStart) => BlockStartTrigger
  readonly parse: () => A
}): A => {
  const lookup = vi
    .spyOn(BlockRegistry, "blockDialect")
    .mockReturnValue(replaceHeaderTrigger({ dialect: BlockRegistry.blockDialect("gfm"), trigger: args.trigger }))
  const outcome = Result.try({ try: args.parse, catch: identity })
  lookup.mockRestore()
  return Result.getOrThrowWith(outcome, identity)
}

const isDelimiterUnderParagraph = (args: { readonly scanner: BlockScanner; readonly container: BlockNode }): boolean =>
  args.container.type === "paragraph" && args.scanner.currentLine === "| --- |"

const countSegmentReads = (args: {
  readonly container: BlockNode
  readonly reads: MutableRef.MutableRef<number>
}): void => {
  const measured = A.map(args.container.segments, (segment) => ({
    get textOffset() {
      MutableRef.increment(args.reads)
      return segment.textOffset
    },
    get sourceOffset() {
      MutableRef.increment(args.reads)
      return segment.sourceOffset
    },
    get length() {
      MutableRef.increment(args.reads)
      return segment.length
    }
  }))
  args.container.segments.length = 0
  for (const segment of measured) args.container.segments.push(segment)
}

const blockAt = (args: { readonly block: BlockNode | undefined; readonly index: number }): BlockNode => {
  const child = args.block?.children[args.index]
  assertDefined(child)
  return child
}

type TopLevel = Root["children"][number]

const asTable = (node: TopLevel | undefined): Table =>
  P.isNotUndefined(node) && node.type === "table" ? node : assert.fail(`expected a table, got ${node?.type}`)

const asParagraph = (node: TopLevel | undefined): Paragraph =>
  P.isNotUndefined(node) && node.type === "paragraph" ? node : assert.fail(`expected a paragraph, got ${node?.type}`)

const headerCell = (args: { readonly table: Table; readonly index: number }): TableCell => {
  const cell = args.table.children[0]?.children[args.index]
  assertDefined(cell)
  return cell
}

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
const sourceOf = (args: { readonly text: string; readonly style: string }): string =>
  `| ${args.text} | other |\n| ${args.style} | --- |\n| body | tail |\n`

describe("table parser properties", () => {
  it.effect("bounds provenance reads while reclaiming a paragraph above escaped header pipes", () =>
    Effect.sync(() => {
      for (const scale of [500, 1_000, 2_000]) {
        const prefix = Str.repeat(scale)("lead\n")
        const source = `${prefix}| ${Str.repeat(scale)("a\\|")} z |\n| --- |\n`
        const reads = MutableRef.make(0)
        let promotionReads = 0
        let promotions = 0
        const root = withHeaderTrigger({
          trigger: (start) =>
            dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
              if (!isDelimiterUnderParagraph({ scanner, container })) return start.trigger(scanner, container)
              countSegmentReads({ container, reads })
              const result = start.trigger(scanner, container)
              promotionReads = MutableRef.get(reads)
              promotions += 1
              return result
            }),
          parse: () => parseBlocks(source, { dialect: "gfm" }).root
        })
        assert.strictEqual(promotions, 1)
        assert.isAbove(promotionReads, scale)
        assert.isAtMost(promotionReads, 30 * (scale + 1), `segment reads at scale ${scale}`)
        assert.strictEqual(root.children.length, 2)
        assert.strictEqual(firstText(asParagraph(root.children[0])), Str.slice(0, prefix.length - 1)(prefix))
        const cell = headerCell({ table: asTable(root.children[1]), index: 0 })
        assert.strictEqual(cell.position.start.offset, prefix.length + 2)
        assert.strictEqual(cell.position.end.offset, prefix.length + scale * 3 + 4)
        assert.strictEqual(firstText(cell), `${Str.repeat(scale)("a|")} z`)
      }
    })
  )
  it.effect("keeps reclaimed and header segment boundaries around escapes and injected newlines", () =>
    Effect.sync(() => {
      let promotions = 0
      const root = withHeaderTrigger({
        trigger: (start) =>
          dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
            const result = start.trigger(scanner, container)
            if (result !== 2) return result
            promotions += 1
            const table = scanner.tip
            const reclaimed = blockAt({ block: table.parent, index: 0 })
            assert.strictEqual(reclaimed.type, "paragraph")
            assert.strictEqual(reclaimed.stringContent, "a|b\nc|d\n")
            assert.deepStrictEqual(reclaimed.segments, [
              { textOffset: 0, sourceOffset: 0, length: 1 },
              { textOffset: 1, sourceOffset: 2, length: 2 },
              { textOffset: 4, sourceOffset: 5, length: 1 },
              { textOffset: 5, sourceOffset: 7, length: 2 }
            ])
            const row = blockAt({ block: table, index: 0 })
            assert.strictEqual(blockAt({ block: row, index: 0 }).stringContent, "e|f|g ")
            assert.deepStrictEqual(blockAt({ block: row, index: 0 }).segments, [
              { textOffset: 0, sourceOffset: 12, length: 1 },
              { textOffset: 1, sourceOffset: 14, length: 2 },
              { textOffset: 3, sourceOffset: 17, length: 3 }
            ])
            assert.strictEqual(blockAt({ block: row, index: 1 }).stringContent, "tail ")
            assert.deepStrictEqual(blockAt({ block: row, index: 1 }).segments, [
              { textOffset: 0, sourceOffset: 22, length: 5 }
            ])
            return result
          }),
        parse: () => parseBlocks("a\\|b\nc\\|d\n| e\\|f\\|g | tail |\n| --- | --- |\n", { dialect: "gfm" }).root
      })
      assert.strictEqual(promotions, 1)
      assert.strictEqual(root.children.length, 2)
    })
  )
  it.effect("drops zero-width provenance runs while unescaping a header cell", () =>
    Effect.sync(() => {
      let promotions = 0
      const root = withHeaderTrigger({
        trigger: (start) =>
          dual(2, (scanner: BlockScanner, container: BlockNode): BlockStartResult => {
            if (!isDelimiterUnderParagraph({ scanner, container })) return start.trigger(scanner, container)
            container.segments.length = 0
            container.segments.push(
              { textOffset: 0, sourceOffset: 0, length: 3 },
              { textOffset: 3, sourceOffset: 3, length: 0 },
              { textOffset: 3, sourceOffset: 3, length: 8 }
            )
            const result = start.trigger(scanner, container)
            assert.strictEqual(result, 2)
            promotions += 1
            const cell = blockAt({ block: blockAt({ block: scanner.tip, index: 0 }), index: 0 })
            assert.strictEqual(cell.stringContent, "abc|def ")
            assert.deepStrictEqual(cell.segments, [
              { textOffset: 0, sourceOffset: 2, length: 1 },
              { textOffset: 1, sourceOffset: 3, length: 2 },
              { textOffset: 3, sourceOffset: 6, length: 5 }
            ])
            return result
          }),
        parse: () => parseBlocks("| abc\\|def |\n| --- |\n", { dialect: "gfm" }).root
      })
      assert.strictEqual(promotions, 1)
      assert.strictEqual(firstText(headerCell({ table: asTable(root.children[0]), index: 0 })), "abc|def")
    })
  )
  it.effect(
    "scanner models retain text provenance, cell boundaries and optional scan status",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, MarkdownParseError> {
      const source = "| a\\|b | tail |\n| --- | --- |\n| c | d |\n"
      const root = yield* Markdown.parse(source)
      const table = root.children[0]
      assert.ok(table?.type === "table")
      if (table?.type === "table") {
        const cell = table.children[0]?.children[0]
        assertDefined(cell)
        assert.strictEqual(cell.position.start.offset, 2)
        assert.strictEqual(cell.position.end.offset, 6)
        assert.strictEqual(Str.slice(cell.position.start.offset, cell.position.end.offset)(source), "a\\|b")
        const text = cell.children[0]
        assert.strictEqual(text?.type === "text" ? text.value : undefined, "a|b")
      }
    })
  )
  it.effect.prop(
    "parse/stringify preserves all semantic fields and stabilizes",
    [words, styles],
    Effect.fnUntraced(function* ([text, style]): Effect.fn.Return<void, MarkdownParseError | MarkdownStringifyError> {
      const source = sourceOf({ text, style })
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

const rowLine = (args: { readonly cells: ReadonlyArray<string>; readonly outerPipes: boolean }): string =>
  args.outerPipes ? `| ${A.join(args.cells, " | ")} |` : A.join(args.cells, " | ")

const expectedText = (cell: string): string => Str.replaceAll("`", "")(Str.replaceAll("\\|", "|")(cell))

const alignOf = (marker: string): TableAlign | null => {
  const left = /^\s*:/.test(marker)
  const right = /:\s*$/.test(marker)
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
          rowLine({
            cells: A.map(shape.header, ({ cell }) => cell),
            outerPipes: shape.outerPipes
          }),
          rowLine({
            cells: A.map(shape.header, ({ marker }) => marker),
            outerPipes: true
          }),
          ...A.map(shape.body, (row) => rowLine({ cells: row, outerPipes: true }))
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
              (cell) => (P.isUndefined(cell) ? "" : expectedText(cell))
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
