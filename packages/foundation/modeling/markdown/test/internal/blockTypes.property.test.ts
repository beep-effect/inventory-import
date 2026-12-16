import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { Heading, ListItem, Paragraph, Root, TableCell, TableRow, Text } from "@beep/markdown/MarkdownNode"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { MaterializedBlock } from "../../src/internal/blockTypes.ts"
import {
  BlockContinueResult,
  BlockData,
  BlockNode,
  BlockStartResult,
  BlockType,
  DefinitionData,
  FootnoteData,
  ListData,
  ListType,
  PreparedInline,
  RawInlineSegment,
  RawInlineSlice,
  TableData,
  containsFlow,
  containsNothing,
  flowChildren,
  listItemChildren,
  makeBlockNode,
  tableCellChildren,
  tableRowChildren
} from "../../src/internal/blockTypes.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
// literal-case: CommonMark, GFM, and mdast specification spellings
const Tag = LiteralKit(["root", "paragraph", "listItem", "tableRow", "tableCell"])
type Tag = typeof Tag.Type
const Tags = S.Array(Tag)
const construct = (tag: Tag): MaterializedBlock =>
  Match.value(tag).pipe(
    Match.when("root", () => Root.make({ children: [] })),
    Match.when("paragraph", () => Paragraph.make({ children: [] })),
    Match.when("listItem", () => ListItem.make({ children: [] })),
    Match.when("tableRow", () => TableRow.make({ children: [] })),
    Match.when("tableCell", () => TableCell.make({ children: [] })),
    Match.exhaustive
  )

describe("blockTypes properties", () => {
  it.effect.prop(
    "child selectors retain order and identity and are idempotent",
    [Arbitrary.schema(Tags)],
    ([tags]) =>
      Effect.sync(() => {
        const children = A.map(tags, construct)
        const selectors: ReadonlyArray<
          readonly [(nodes: ReadonlyArray<MaterializedBlock>) => ReadonlyArray<MaterializedBlock>, string]
        > = [
          [flowChildren, "paragraph"],
          [listItemChildren, "listItem"],
          [tableRowChildren, "tableRow"],
          [tableCellChildren, "tableCell"]
        ]
        for (const [select, type] of selectors) {
          const selected = select(children)
          assert.deepStrictEqual(
            selected,
            A.filter(children, (child) => child.type === type)
          )
          assert.deepStrictEqual(select(selected), selected)
          for (const child of selected) assert.isTrue(A.contains(children, child))
        }
        assert.deepStrictEqual(
          A.map(children, (child) => child.type),
          [...tags]
        )
      }),
    runs
  )
  it.effect.prop(
    "both constructor forms preserve position and allocate isolated mutable carriers",
    [Arbitrary.schema(S.Struct({ offset: S.Int, line: S.Int, depth: S.Int }))],
    ([value]) =>
      Effect.sync(() => {
        const direct = makeBlockNode("paragraph", value.offset, value.line, value.depth)
        const curried = makeBlockNode(value.offset, value.line, value.depth)("paragraph")
        assert.deepStrictEqual(curried, direct)
        assert.strictEqual(direct.startOffset, value.offset)
        assert.strictEqual(direct.endOffset, value.offset)
        assert.strictEqual(direct.startLine, value.line)
        assert.strictEqual(direct.depth, value.depth)
        assert.isTrue(direct instanceof BlockNode)
        assert.isTrue(direct.open)
        assert.strictEqual(direct.parent, undefined)
        direct.children.push(makeBlockNode("heading", 0, 1))
        direct.data.level = 2
        assert.deepStrictEqual(curried.children, [])
        assert.strictEqual(curried.data.level, undefined)
      }),
    runs
  )
})

it.effect.prop(
  "RawInlineSegment decodes finite plain source runs",
  [Arbitrary.schema(RawInlineSegment)],
  Effect.fnUntraced(function* ([segment]): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* S.decodeEffect(RawInlineSegment)(segment)
    assert.deepStrictEqual(decoded, segment)
    assert.isFalse("_tag" in decoded)
  }),
  runs
)

it("source-run and block-kind schemas reject invalid domain values", () => {
  const valid = { textOffset: 1.5, sourceOffset: -2, length: 0 }
  assert.isTrue(S.is(RawInlineSegment)(valid))
  for (const field of ["textOffset", "sourceOffset", "length"] as const) {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "1", undefined]) {
      assert.isFalse(S.is(RawInlineSegment)({ ...valid, [field]: value }))
    }
  }
  for (const type of BlockType.literals) assert.isTrue(S.is(BlockType)(type))
  assert.isFalse(S.is(BlockType)("root"))
})

it.effect.prop(
  "inline engine records carry the prepared text to every inline host",
  [
    Arbitrary.schema(
      S.Struct({
        text: S.String,
        startOffset: S.Finite,
        endOffset: S.Finite,
        segments: S.Array(RawInlineSegment)
      })
    )
  ],
  ([source]) =>
    Effect.sync(() => {
      const children = [Text.make({ value: source.text })]
      const prepared = new PreparedInline(source.text, source.startOffset, source.endOffset, source.segments, children)
      assert.strictEqual(prepared.text, source.text)
      assert.strictEqual(prepared.startOffset, source.startOffset)
      assert.strictEqual(prepared.endOffset, source.endOffset)
      assert.deepStrictEqual(prepared.segments, source.segments)
      assert.deepStrictEqual(prepared.children, children)
      for (const parent of [
        Paragraph.make({ children }),
        Heading.make({ depth: 2, children }),
        TableCell.make({ children })
      ]) {
        const slice = new RawInlineSlice(parent, prepared)
        assert.strictEqual(slice.parent, parent)
        assert.strictEqual(slice.text, source.text)
        assert.strictEqual(slice.startOffset, source.startOffset)
        assert.strictEqual(slice.segments, source.segments)
        assert.isFalse("endOffset" in slice)
      }
    }),
  runs
)

it.effect.prop(
  "definition payload schema round-trips the exact optional title key",
  [Arbitrary.schema(DefinitionData)],
  Effect.fnUntraced(function* ([definition]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(DefinitionData)(definition)
    const decoded = yield* S.decodeEffect(DefinitionData)(encoded)
    assert.deepStrictEqual(decoded, definition)
    assert.strictEqual("title" in decoded, "title" in definition)
    assert.isFalse("_tag" in decoded)
  }),
  runs
)

it.effect.prop(
  "footnote payload schema round-trips normalized and raw labels",
  [Arbitrary.schema(FootnoteData)],
  Effect.fnUntraced(function* ([footnote]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(FootnoteData)(footnote)
    const decoded = yield* S.decodeEffect(FootnoteData)(encoded)
    assert.deepStrictEqual(decoded, footnote)
    assert.isFalse("_tag" in decoded)
  }),
  runs
)

it("payload schemas retain required fields and verdict schemas retain numeric codes", () => {
  const definition = { key: "ref", identifier: "ref", label: "Ref", url: "/target" }
  const footnote = { key: "note", identifier: "note", label: "Note" }
  assert.isTrue(S.is(DefinitionData)(definition))
  assert.isTrue(S.is(DefinitionData)({ ...definition, title: "" }))
  assert.isTrue(S.is(FootnoteData)(footnote))
  assert.isFalse(S.is(DefinitionData)({ ...definition, title: undefined }))
  assert.isFalse(S.is(DefinitionData)({ key: "ref", identifier: "ref", label: "Ref" }))
  assert.isFalse(S.is(FootnoteData)({ key: "note", identifier: "note" }))
  assert.strictEqual(DefinitionData.make(definition).url, "/target")
  for (const verdict of [BlockContinueResult, BlockStartResult]) {
    assert.deepStrictEqual(verdict.literals, [0, 1, 2])
    for (const code of [0, 1, 2]) assert.isTrue(S.is(verdict)(code))
    for (const code of [-1, 3, "0", undefined]) assert.isFalse(S.is(verdict)(code))
  }
})

it("mutable engine records start from their documented defaults", () => {
  const list = new ListData("ordered", 2)
  assert.deepStrictEqual(
    [list.type, list.markerOffset, list.padding, list.tight, list.start, list.bulletChar],
    ["ordered", 2, 0, true, undefined, undefined]
  )
  assert.deepStrictEqual(ListType.literals, ["bullet", "ordered"])
  const table = new TableData(["left", null], 2)
  assert.deepStrictEqual([table.align, table.columns, table.rows, table.nonemptyCells], [["left", null], 2, 0, 0])
  const data = new BlockData()
  assert.isUndefined(data.lang)
  assert.isUndefined(data.listData)
  assert.isUndefined(data.headingStyle)
  assert.isUndefined(data.level)
  data.lang = "ts"
  data.headingStyle = "atx"
  data.level = 2
  assert.strictEqual(data.lang, "ts")
  assert.strictEqual(data.headingStyle, "atx")
  assert.strictEqual(data.level, 2)
  assert.isFalse(containsNothing("paragraph"))
  assert.isTrue(containsFlow("paragraph"))
  assert.isFalse(containsFlow("listItem"))
})
