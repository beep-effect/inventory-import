import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import * as C from "../../../src/internal/composer/scalars.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import type { CstNodeType } from "../../../src/internal/cst.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"

const leaf: {
  (source: string, offset: number): (type: CstNodeType) => CstNode
  (type: CstNodeType, source: string, offset: number): CstNode
} = dual(3, (type: CstNodeType, source: string, offset: number): CstNode =>
  CstNode.make({
    type,
    source,
    offset,
    length: source.length
  })
)
const node: {
  (source: string, offset: number, children: ReadonlyArray<CstNode>): (type: CstNodeType) => CstNode
  (type: CstNodeType, source: string, offset: number, children: ReadonlyArray<CstNode>): CstNode
} = dual(4, (type: CstNodeType, source: string, offset: number, children: ReadonlyArray<CstNode>): CstNode =>
  CstNode.make(Struct.assign(leaf(type, source, offset), { children }))
)
const scalar = (source: string) => C.getScalarValue(leaf("flow-scalar", source, 0))
const block: {
  (text: string | undefined, offset: number): (source: string) => string
  (source: string, text: string | undefined, offset: number): string
} = dual(3, (source: string, text: string | undefined, offset: number): string =>
  C.getScalarValue(leaf("block-scalar", source, offset), text)
)
const state = (text: string) => createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))

describe("scalar seam coverage", () => {
  it.effect("resolves explicit tags independently of core schema spelling", () =>
    Effect.sync(() => {
      for (const [text, tag, value] of [
        ["0o17", "!!int", 15],
        ["0x10", "!!int", 16],
        ["bad", "!!int", "bad"],
        [".inf", "!!float", Number.POSITIVE_INFINITY],
        ["-.inf", "!!float", Number.NEGATIVE_INFINITY],
        [".nan", "!!float", Number.NaN],
        ["1.5", "!!float", 1.5],
        ["bad", "!!float", "bad"],
        ["false", "!!bool", false],
        ["bad", "!!bool", "bad"]
      ] as const)
        expect(C.resolveScalar(text, ["plain", tag])).toEqual(value)
      expect(C.resolveScalar("-.inf", ["plain"])).toBe(Number.NEGATIVE_INFINITY)
      expect(C.resolveScalar("+.inf", ["plain"])).toBe(Number.POSITIVE_INFINITY)
      expect(C.resolveScalar("false", ["plain", ""])).toBe(false)
      assertNone(C.classifyPlainNumeric("words"))
    })
  )

  it.effect("decodes every escape and both physical line ending styles", () =>
    Effect.sync(() => {
      for (const [source, value] of [
        ['"\\/\\b\\f\\a\\v\\N\\_\\L\\P"', "/\b\f\x07\x0b\u0085\u00a0\u2028\u2029"],
        ['"\\U00110000"', "\ufffd"],
        ['"\\q"', "q"],
        ['"\\"', "\\"],
        ['"a\\\rb"', "ab"],
        ['"a\\\r\n \tb"', "ab"],
        ['"a\\\r \tb"', "ab"],
        ['"a\r\n \tb"', "a b"],
        ['"a\n\rb"', "a\nb"],
        ['"a\n\r\n \tb"', "a\nb"],
        ['"a\rb"', "a\rb"],
        ["a\n  b", "a b"]
      ] as const)
        expect(scalar(source)).toBe(value)
      expect(C.foldFlowLines("\n\n")).toBe("\n")
      assertSome(C.getBlockChomp(leaf("block-scalar", "invalid", 0)), "clip")
      assertNone(C.getBlockIndent(leaf("block-scalar", "invalid", 0)))
      expect(block("invalid", undefined, 0)).toBe("")
      expect(block("|2\n  x", "", 4)).toBe("x\n")
      expect(C.makeScalar(leaf("flow-scalar", "0x10", 0), state("0x10")).raw).toBe("0x10")
    })
  )

  it.effect("collects fragments and respects CST boundaries and absent nodes", () =>
    Effect.sync(() => {
      const first = leaf("flow-scalar", "one", 0)
      const second = leaf("flow-scalar", "two", 5)
      expect(C.collectMultilineKey([], 0)).toEqual({ value: "", nextIdx: 1 })
      expect(C.collectMultilineKey([leaf("tag", "  !x ", 0)], 0)).toEqual({ value: "!x", nextIdx: 1 })
      expect(C.collectMultilineKey([first, leaf("tag", "!x", 0)], 0)).toEqual({ value: "one", nextIdx: 1 })
      expect(C.collectMultilineKey([first, second], 0)).toEqual({ value: "one two", nextIdx: 2 })
      expect(C.collectMultilineKey([first, leaf("whitespace", ",", 0)], 0)).toEqual({ value: "one", nextIdx: 1 })
      const holes = new Array<CstNode>(1)
      expect(C.collectMultilineKey([first, ...holes], 0)).toEqual({ value: "one", nextIdx: 1 })
      expect(C.collectMultilinePlainScalar([], 0)).toEqual({ value: "", nextIdx: 1, partsCount: 1, endOffset: 0 })
      expect(C.collectMultilinePlainScalar([leaf("tag", "!x", 0)], 0).value).toBe("!x")
      expect(C.collectMultilinePlainScalar([leaf("flow-scalar", "'x'", 0)], 0).value).toBe("x")
      expect(C.collectMultilinePlainScalar([first, ...holes], 0).nextIdx).toBe(1)
      const text = "one\n\n  &x  \t\r\nend"
      const list = [
        first,
        leaf("newline", "\n", 3),
        leaf("newline", "\n", 4),
        leaf("anchor", "&x", 7),
        leaf("tag", "!x", 20)
      ]
      expect(C.collectMultilinePlainScalar([...A.take(list, 4), ...holes], 0, 1, text).value).toBe("one\n&x")
      const collected = C.collectMultilinePlainScalar(list, 0, 1, text)
      expect(collected).toEqual({ value: "one\n&x", nextIdx: 4, partsCount: 3, endOffset: 9 })
      expect(
        C.collectMultilinePlainScalar([first, leaf("newline", "\n", 3), leaf("anchor", "", 5)], 0, 0, "one\n  ").value
      ).toBe("one")
    })
  )

  it.effect("scans sparse child lists and distinguishes trivia from structure", () =>
    Effect.sync(() => {
      const holes = new Array<CstNode>(1)
      const nl = leaf("newline", "\n", 0)
      const comment = leaf("comment", "# c", 0)
      const blank = leaf("whitespace", " ", 0)
      const colon = leaf("whitespace", ":", 4)
      const content = leaf("flow-scalar", "x", 0)
      const trivia = [...holes, nl, comment, blank]
      expect(C.findNextSignificantChild([...trivia, content], 0)).toBe(4)
      expect(C.hasBlockMapAfterInList([...trivia, colon], 0)).toBe(false)
      expect(C.findValueSepOffset([...trivia, colon], 0)).toBe(4)
      expect(C.hasValueSepBetween([...trivia, colon], 0, 5)).toBe(true)
      expect(C.hasValueSepThroughPlainScalars([...trivia, colon], 0)).toBe(true)
      expect(C.findNextContentInList([...trivia, content], 0)).toEqual({ node: content, idx: 4 })
      expect(C.findNextContentChild([...trivia, content], 0)).toBe(content)
      expect(C.hasValueSepAfter([...holes, blank, nl, colon], 0)).toBe(true)
      assertNone(C.findFirstContent([...holes, blank, nl]))
      assertNone(C.findLastContent([...holes, blank, nl]))
      assertSome(C.findFirstContent([colon]), colon)
      assertSome(C.findLastContent([colon]), colon)
      expect(C.indexOfChild([], content)).toBe(-1)
      const solidTrivia = [nl, comment, blank]
      for (const [children, expected] of [
        [undefined, false],
        [solidTrivia, false],
        [[...solidTrivia, colon], true],
        [[blank, leaf("whitespace", "?", 0)], false],
        [[content], false]
      ] as const) {
        const cst = O.match(O.fromUndefinedOr(children), {
          onNone: () => leaf("block-map", "", 0),
          onSome: (some) => node("block-map", "", 0, some)
        })
        expect(C.blockMapStartsWithValueSep(cst)).toBe(expected)
      }
    })
  )

  it.effect("handles block headers, empty bodies, indentation and carriage returns", () =>
    Effect.sync(() => {
      for (const [source, value] of [
        ["| # c\r\n  x\r\n", "x\n"],
        ["|\r  x\r", "x\n"],
        ["|+\r\n\r\n", "\n"],
        ["|+\r\r", "\n"],
        ["|+\n  ", "\n"],
        ["|+\n\n  ", "\n"],
        ["|\n  \r\n  x\n", "\nx\n"],
        ["|2\n x\n", ""],
        ["|2\n  x\r\n  \r\n", "x\n"],
        ["|2\n  x\r  \r", "x\n"],
        [">2", ""],
        [">2+\n", ""],
        [">2\n\n", ""],
        [">2-\n\n", ""],
        [">2+\n\n", "\n"],
        [">2+\n  x", "x\n"],
        [">2-\n  x", "x"],
        ["|2\n\n   \n  x\n", "\n \nx\n"]
      ] as const)
        expect(block(source, undefined, 0)).toBe(value)
      for (const prefix of ["  - ", "\r  -\t", "  -key: ", "  key: !tag &anchor\n    ", "-: "]) {
        const raw = "|2\n    x\n"
        expect(block(raw, prefix + raw, prefix.length)).toBe(prefix === "-: " ? "  x\n" : "x\n")
      }
      for (const raw of ["|#bad\n  x", "|\t# yes\n  x", "|", "|\r\n   \r\n  x", "|\r   \r  x", "|\n   "]) {
        const s = state(raw)
        const result = C.makeScalar(leaf("block-scalar", raw, 0), s)
        expect(result.value).toBe(block(raw, raw, 0))
        expect(s.errors.items().length).toBe(Str.includes("   \r")(raw) ? 1 : 0)
      }
    })
  )
})
