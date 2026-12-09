import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"
import { YamlFormat } from "@beep/yaml/YamlFormat"

import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import * as C from "../../../src/internal/composer/scalars.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import { renderDoubleQuoted } from "../../../src/internal/stringifier.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const node = (source: string): CstNode =>
  CstNode.make({ type: "flow-scalar", source, offset: 0, length: source.length })

describe("scalar parser properties", () => {
  it.effect.prop(
    "double quoted decoding is faithful and canonical rendering is idempotent",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const encoded = renderDoubleQuoted(value, false)
      const decoded = C.getScalarValue(node(encoded))
      expect(decoded).toBe(value)
      expect(C.getScalarValue(node(renderDoubleQuoted(decoded, false)))).toBe(decoded)
      const formatted = YamlFormat.formatToString(encoded)
      expect(YamlFormat.formatToString(formatted)).toBe(formatted)
      const parsed10 = yield* Yaml.parse(encoded)
      const stringify7 = yield* Yaml.stringify(parsed10)
      const parsed1 = yield* Yaml.parse(stringify7)
      expect(parsed1).toBe(value)
    }),
    runs
  )

  it.effect.prop(
    "plain integer resolution preserves value across spelling and stringify",
    [Arbitrary.schema(S.Int)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlStringifyError> {
      const source = String(value)
      assertSome(C.classifyPlainNumeric(source), "int")
      const decoded = C.resolveScalar(C.getScalarValue(node(source)), ["plain"])
      expect(decoded).toBe(value + 0)
      const stringify2 = yield* Yaml.stringify(decoded)
      expect(C.resolveScalar(C.getScalarValue(node(stringify2)), ["plain"])).toBe(decoded)
      const formatted = YamlFormat.formatToString(source)
      expect(YamlFormat.formatToString(formatted)).toBe(formatted)
    }),
    runs
  )

  it.effect.prop(
    "single quoted collection, key collection and flow folding preserve textual words",
    [Arbitrary.schema(S.Array(S.Int).check(S.isMinLength(1), S.isMaxLength(12)))],
    ([values]) =>
      Effect.sync(() => {
        const words = A.map(values, (value) => `word${value}`)
        const source = A.join(words, "\n  ")
        const expected = A.join(words, " ")
        expect(C.foldFlowLines(source)).toBe(expected)
        expect(C.foldFlowLines(C.foldFlowLines(source))).toBe(expected)
        expect(C.getScalarValue(node(`'${source}'`))).toBe(expected)
        expect(C.getScalarValue(node(renderDoubleQuoted(C.getScalarValue(node(`'${source}'`)), false)))).toBe(expected)
        const children = A.map(words, node)
        const key = C.collectMultilineKey(children, 0).value
        const plain = C.collectMultilinePlainScalar(children, 0).value
        expect(key).toBe(expected)
        expect(plain).toBe(expected)
        expect(C.getScalarValue(node(renderDoubleQuoted(key, false)))).toBe(key)
        expect(C.getScalarValue(node(renderDoubleQuoted(plain, false)))).toBe(plain)
        expect(C.collectMultilineKey([node(renderDoubleQuoted(expected, false))], 0).value).toBe(
          renderDoubleQuoted(expected, false)
        )
      }),
    runs
  )

  it.effect.prop(
    "scalar formatting preserves noncanonical numeric spelling and comments",
    [Arbitrary.schema(S.Int)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const spelling = value < 0 ? `-0${Math.abs(value)}` : `+0${value}`
      const source = `key: ${spelling} # scalar spelling\n`
      const formatted = YamlFormat.formatToString(source)
      expect(formatted).toContain(`${spelling} # scalar spelling`)
      expect(YamlFormat.formatToString(formatted)).toBe(formatted)
      const parsed3 = yield* Yaml.parse(formatted)
      const expectation = expect(parsed3)
      const parsed2 = yield* Yaml.parse(source)
      expectation.toEqual(parsed2)
      const parsed11 = yield* Yaml.parse(source)
      const stringify8 = yield* Yaml.stringify(parsed11)
      const parsed4 = yield* Yaml.parse(stringify8)
      expect(parsed4).toEqual({ key: value + 0 })
    }),
    runs
  )
  it.effect.prop(
    "block scalar composition keeps value, metadata and parse-stringify fidelity",
    [Arbitrary.schema(S.Array(S.Int).check(S.isMinLength(1), S.isMaxLength(12)))],
    Effect.fnUntraced(function* ([values]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const words = A.map(values, (value) => `word${value}`)
      for (const indicator of ["|", ">"] as const) {
        const source = `${indicator}- # header\n${A.join(
          A.map(words, (word) => `  ${word}`),
          "\n"
        )}\n`
        const cst: CstNode = CstNode.make({ type: "block-scalar", source, offset: 0, length: source.length })
        const state = createState(source, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
        const composed = C.makeScalar(cst, state)
        const expected = A.join(words, indicator === "|" ? "\n" : " ")
        expect(C.getScalarValue(cst, source)).toBe(expected)
        expect(composed.value).toBe(expected)
        expect(composed.comment).toBe(" header")
        expect(composed.offset).toBe(0)
        expect(composed.length).toBe(source.length)
        expect(state.errors.items()).toEqual([])
        const parsed = yield* Yaml.parse(source)
        expect(parsed).toBe(expected)
        const stringify9 = yield* Yaml.stringify(parsed)
        const parsed5 = yield* Yaml.parse(stringify9)
        expect(parsed5).toBe(parsed)
        const formatted = YamlFormat.formatToString(source)
        expect(YamlFormat.formatToString(formatted)).toBe(formatted)
        const parsed6 = yield* Yaml.parse(formatted)
        expect(parsed6).toBe(parsed)
        expect(formatted).toContain("# header")
      }
    }),
    runs
  )
})
