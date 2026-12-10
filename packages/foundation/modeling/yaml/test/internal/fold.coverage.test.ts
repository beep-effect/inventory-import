import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import {
  foldRenderedScalar,
  foldScalarLine,
  hasInteriorTrailingWhitespace,
  hasNewlineSpacesTab,
  isControlChar,
  renderBlockFolded,
  renderBlockLiteral,
  renderSingleQuotedMultiline
} from "../../src/internal/fold.ts"

const isLayoutWhitespace = (code: number): boolean => code === 9 || code === 10 || code === 13

const expectedControl = (code: number): boolean => code >= 0 && code < 32 && !isLayoutWhitespace(code)

describe("scalar folding boundaries", () => {
  it.effect("folds only safe interior spaces and handles disabled or exhausted budgets", () =>
    Effect.sync(() => {
      assert.strictEqual(foldScalarLine("a b", "  ", 0, 0), "a b")
      assert.strictEqual(foldScalarLine(" a  b ", "  ", 1, 9), " a  b ")
      assert.strictEqual(foldScalarLine("a b c", "    ", 1, 9), "a\n    b\n    c")
      assert.strictEqual(foldScalarLine("", "", 5, 0), "")
      assert.strictEqual(foldScalarLine("longword", "  ", 1, 0), "longword")
      const rendered = foldRenderedScalar("word gamma gamma end", "  ", 20)
      assert.strictEqual(rendered, "word gamma gamma\n  end")
      assert.strictEqual(foldRenderedScalar(rendered, "  ", 20), rendered)
    })
  )
  it.effect("dispatches scalar styles and folds only exact-indent block content", () =>
    Effect.sync(() => {
      assert.strictEqual(foldRenderedScalar("hello world", "  ", 0), "hello world")
      assert.strictEqual(foldRenderedScalar("", "  ", 8), "")
      assert.strictEqual(foldRenderedScalar("'hello world'", "  ", 8), "'hello world'")
      assert.strictEqual(foldRenderedScalar("|-\n  hello world", "  ", 8), "|-\n  hello world")
      assert.strictEqual(foldRenderedScalar('"hello world"', "  ", 8), '"hello\n  world"')
      assert.strictEqual(foldRenderedScalar("hello world", "  ", 8), "hello\n  world")
      assert.strictEqual(
        foldRenderedScalar(">-\n  hello world\n\n  \n x\n   more\n  \ttab", "  ", 8),
        ">-\n  hello\n  world\n\n  \n x\n   more\n  \ttab"
      )
    })
  )
  it.effect("classifies control and mixed/trailing whitespace precisely", () =>
    Effect.sync(() => {
      for (let code = -1; code <= 33; code++) {
        assert.strictEqual(isControlChar(code), expectedControl(code))
      }
      for (const [value, expected] of [
        ["", false],
        ["a\nb", false],
        ["a \n", false],
        ["a\t\nb", true],
        ["a \nb\n\n", true],
        ["\n", false]
      ] as const) {
        assert.strictEqual(hasInteriorTrailingWhitespace(value), expected)
      }
      for (const [value, expected] of [
        ["a\n \tb", true],
        ["\n  \t", true],
        ["a\n\tb", false],
        ["a\n  ", false],
        ["\n x", false],
        ["", false]
      ] as const) {
        assert.strictEqual(hasNewlineSpacesTab(value), expected)
      }
      assertNone(renderSingleQuotedMultiline("a\rb", "  "))
      assertNone(renderSingleQuotedMultiline("a\u0000b", "  "))
      assertSome(renderSingleQuotedMultiline("", "  "), "''")
      assertSome(renderSingleQuotedMultiline("a'\nb\n", "  "), "'a''\n\n  b\n\n'")
    })
  )
  it.effect("renders chomp and explicit-indent boundaries", () =>
    Effect.sync(() => {
      assertSome(
        renderBlockLiteral("\n", { indent: "  ", explicitChomp: "keep", parentPosition: "BlockMapValue" }),
        "|2+\n"
      )
      assertSome(
        renderBlockLiteral("\n", { indent: "", explicitChomp: "keep", parentPosition: "BlockMapValue" }),
        "|+\n"
      )
      assertSome(
        renderBlockLiteral("\n", { indent: "  ", explicitChomp: "keep", parentPosition: "BlockSeqItem" }),
        "|+\n"
      )
      assertSome(renderBlockLiteral("\n\nx", { indent: "  " }), "|2-\n\n\n  x")
      assertSome(renderBlockLiteral(" x", { indent: "  " }), "|2-\n   x")
      assertSome(renderBlockLiteral("x", { indent: "  ", preserveKeep: false, explicitIndent: 3 }), "|-\n  x")
      assertSome(renderBlockFolded("\n\nx", { indent: "  " }), ">2-\n\n\n  x")
      assertSome(renderBlockFolded("x", { indent: "  ", explicitIndent: 3 }), ">-\n  x")
      assertSome(renderBlockFolded("a\n\n b", { indent: "  " }), ">-\n  a\n\n   b")
      assertSome(renderBlockFolded("a\n\nb", { indent: "  " }), ">-\n  a\n\n\n  b")
      assertSome(renderBlockFolded("", { indent: "  " }), ">-\n")
    })
  )
})
