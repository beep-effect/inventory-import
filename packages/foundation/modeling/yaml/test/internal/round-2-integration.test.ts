import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"
import type { YamlParseError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "../../src/internal/composer/flow.ts"
import { getScalarValue } from "../../src/internal/composer/scalars.ts"
import { createState } from "../../src/internal/composer/state.ts"
import { CstNode } from "../../src/internal/cst.ts"
import { parseCSTAll } from "../../src/internal/cstParser.ts"
import { CstVisitorEvent, cstEvents } from "../../src/internal/cstVisitor.ts"
import { ParseOptionsInput, StringifyOptionsInput } from "../../src/internal/options.ts"
import { RawDirective, RawYamlDocument } from "../../src/internal/rawDocument.ts"
import { stringifyValue } from "../../src/internal/stringifier.ts"

const CstNodes = S.Array(CstNode).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const node: {
  (type: CstNode["type"], source: string): CstNode
  (source: string): (type: CstNode["type"]) => CstNode
} = dual(2, (type: CstNode["type"], source: string): CstNode =>
  CstNode.make({ type, source, offset: 0, length: source.length })
)

describe("round 2 integration seams", () => {
  it.effect("runtime structural codecs validate recursive nodes and engine inputs", () =>
    Effect.sync(() => {
      const docs = parseCSTAll("a: [1, 2]\n")
      assert.isTrue(CstNodes.is(docs))
      assert.isFalse(S.is(CstNode)({ type: "unknown", source: "", offset: 0, length: 0 }))
      assert.isTrue(S.is(ParseOptionsInput)({ strict: false, maxAliasCount: 4, uniqueKeys: true }))
      assert.isFalse(S.is(ParseOptionsInput)({ strict: "false" }))
      assert.isTrue(
        S.is(StringifyOptionsInput)(StringifyOptionsInput.make({ indent: 2, quoteStyle: "double", inFlow: true }))
      )
      assert.isFalse(S.is(StringifyOptionsInput)({ quoteStyle: "invalid" }))
      assert.isTrue(S.is(RawDirective)({ name: "YAML", parameters: ["1.2"] }))
      assert.isTrue(
        S.is(RawYamlDocument)({
          contents: null,
          errors: [],
          warnings: [],
          directives: [],
          hasDocumentStart: false,
          hasDocumentEnd: false,
          hasDocumentStartTab: false
        })
      )
    })
  )

  for (const text of [
    "? {a: b}\n: c",
    "? [a, b]\n: c",
    "? &a key\n? *a\n: c",
    "?\n  a: b\n: c",
    "{? {a: b}: c}",
    "{? [a, b]: c}",
    "{? *a : c}"
  ]) {
    it.effect(`collection and alias keys remain keys: ${text}`, () =>
      Effect.sync(() => {
        const events = [...cstEvents(text)]
        assert.isTrue(CstVisitorEvent.guards.CstDocumentStartEvent(A.getUnsafe(events, 0)))
        assert.isTrue(CstVisitorEvent.guards.CstDocumentEndEvent(A.getUnsafe(events, events.length - 1)))
        assert.deepStrictEqual(
          A.map(A.filter(events, CstVisitorEvent.guards.CstValueEvent), (event) => event.source),
          Str.includes("a: b")(text) ? ["b", "c"] : ["c"]
        )
      })
    )
  }

  it.effect(
    "CRLF flow continuation is indented under its block parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError> {
      const parsed = yield* Yaml.parse("a: [\r\n  b,\r\n  c]\r\n")
      assert.deepStrictEqual(parsed, { a: ["b", "c"] })
    })
  )

  it.effect("terminal explicit flow key skips intervening trivia", () =>
    Effect.sync(() => {
      const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
      const items = flattenFlowChildren(
        [
          node("flow-scalar", "?"),
          node("newline", "\n"),
          node("comment", "# c"),
          node("whitespace", " "),
          node("whitespace", "}")
        ],
        state
      )
      assert.strictEqual(items[0]?.kind, "key")
    })
  )

  it.effect("parent indentation scans quoted escapes and whole-line comments", () =>
    Effect.sync(() => {
      for (const prefix of ['"a\\"b": ', "'a''b': ", "# comment\n", "  # comment\n"]) {
        const source = "|2\n  x\n"
        assert.strictEqual(
          getScalarValue(
            CstNode.make(Struct.assign(node("block-scalar", source), { offset: prefix.length })),
            prefix + source
          ),
          "x\n"
        )
      }
    })
  )

  it.effect("multiline plain scalar falls back to quotes for an unrepresentable indent", () =>
    Effect.sync(() => {
      assert.strictEqual(
        stringifyValue(" leading\ntext", StringifyOptionsInput.make({ indent: 0 })),
        '" leading\\ntext"\n'
      )
    })
  )
})
