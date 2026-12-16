import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { RawYamlDocument } from "@beep/yaml/YamlRawDocument"

import { composeFirstDocument } from "../../src/internal/composer/document.ts"
import { ParseOptionsInput, StringifyOptionsInput } from "../../src/internal/options.ts"
import {
  StringifyDepthExceeded,
  StringifyFailure,
  renderDoubleQuoted,
  renderSingleQuoted,
  stringifyDocument,
  stringifyValue,
  stripNodeComments
} from "../../src/internal/stringifier.ts"
import { fcRuns } from "../support/fcRuns.ts"

// literal-case: YAML source text the generator writes, read by the parser as written
const safeText = S.Array(S.Literals(["a", "b", " ", "'", "\\"])).pipe(Arbitrary.schema, Arbitrary.map(A.join("")))
// literal-case: YAML source text the generator writes, read by the parser as written
const wordText = S.Array(S.Literals(["a", "b", "c"])).pipe(
  Arbitrary.schema,
  Arbitrary.map((chars) => `x${A.join(chars, "")}`)
)
const runs = { arbitrary: fcRuns(100) }
const read = (text: string) => {
  const doc = composeFirstDocument(text, ParseOptionsInput.make({}))
  assert.deepStrictEqual(doc.errors, [])
  return P.isNull(doc.contents) ? null : doc.contents.toValue()
}

describe("stringifier property floor", () => {
  it.effect.prop(
    "StringifyFailure encoding decodes successfully and preserves both diagnostic fields",
    [Arbitrary.schema(StringifyFailure)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* StringifyFailure.encodeEffect(value)
      const decoded = yield* StringifyFailure.decodeEffect(encoded)
      assert.isTrue(StringifyFailure.equivalence(value, decoded))
    }),
    runs
  )
  it.effect.prop(
    "StringifyDepthExceeded encoding decodes successfully and preserves the diagnostic",
    [Arbitrary.schema(StringifyDepthExceeded)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* StringifyDepthExceeded.encodeEffect(value)
      const decoded = yield* StringifyDepthExceeded.decodeEffect(encoded)
      assert.isTrue(StringifyDepthExceeded.equivalence(value, decoded))
    }),
    runs
  )
  it.effect.prop(
    "stringifyValue is stable after parsing and preserves parsed JSON values",
    [Arbitrary.schema(S.Json)],
    ([value]) =>
      Effect.sync(() => {
        const text = stringifyValue(value, StringifyOptionsInput.make({}))
        const parsed = read(text)
        const formatted = stringifyValue(parsed, StringifyOptionsInput.make({}))
        assert.strictEqual(stringifyValue(read(formatted), StringifyOptionsInput.make({})), formatted)
        assert.deepStrictEqual(read(formatted), parsed)
      }),
    runs
  )
  it.effect.prop(
    "stringifyDocument is idempotent after composition and preserves values",
    [Arbitrary.schema(S.Json)],
    ([value]) =>
      Effect.sync(() => {
        const input = stringifyValue(value, StringifyOptionsInput.make({}))
        const doc = composeFirstDocument(input, ParseOptionsInput.make({}))
        const text = stringifyDocument(doc, StringifyOptionsInput.make({}))
        assert.deepStrictEqual(read(text), read(input))
        assert.strictEqual(
          stringifyDocument(composeFirstDocument(text, ParseOptionsInput.make({})), StringifyOptionsInput.make({})),
          text
        )
      }),
    runs
  )
  it("preserves a newline key sibling after a compact block sequence inside a sequence mapping", () => {
    const value = [{ "": { "": [false] }, "\n": null }]
    const input = stringifyValue(value, StringifyOptionsInput.make({}))
    const doc = composeFirstDocument(input, ParseOptionsInput.make({}))
    assert.deepStrictEqual(doc.errors, [])
    const text = stringifyDocument(doc, StringifyOptionsInput.make({}))
    assert.deepStrictEqual(read(input), value)
    assert.deepStrictEqual(read(text), value)
    assert.strictEqual(
      stringifyDocument(composeFirstDocument(text, ParseOptionsInput.make({})), StringifyOptionsInput.make({})),
      text
    )
  })
  it.effect.prop(
    "double quoted rendering preserves strings and is stable after decoding in either mode",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([value, canonical]): Effect.fn.Return<void, S.SchemaError> {
      const text = renderDoubleQuoted(value, canonical)
      assert.strictEqual(read(text), value)
      const parsed = yield* S.decodeUnknownEffect(S.String)(read(text))
      assert.strictEqual(renderDoubleQuoted(parsed, canonical), text)
    }),
    runs
  )
  it.effect.prop(
    "single quoted rendering preserves apostrophes and is stable after decoding",
    [safeText],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const text = renderSingleQuoted(value)
      const parsed = yield* S.decodeUnknownEffect(S.String)(read(text))
      assert.strictEqual(parsed, value)
      assert.strictEqual(renderSingleQuoted(parsed), text)
    }),
    runs
  )
  it.effect.prop(
    "comment stripping is idempotent and preserves values while document rendering retains entry comments",
    [wordText],
    ([value]) =>
      Effect.sync(() => {
        const input = `# header\nkey: '${value}' # tail\n`
        const doc = composeFirstDocument(input, ParseOptionsInput.make({}))
        assert.strictEqual(stringifyDocument(doc, StringifyOptionsInput.make({})), input)
        if (P.isNull(doc.contents)) assert.fail("Expected a mapping")
        else {
          const stripped = stripNodeComments(doc.contents, 0)
          assert.deepStrictEqual(stripNodeComments(stripped, 0), stripped)
          assert.deepStrictEqual(stripped.toValue(), doc.contents.toValue())
          assert.strictEqual(
            stringifyDocument(
              RawYamlDocument.make(Struct.assign(doc, { contents: stripped })),
              StringifyOptionsInput.make({})
            ),
            `key: '${value}'\n`
          )
        }
      }),
    runs
  )
})
