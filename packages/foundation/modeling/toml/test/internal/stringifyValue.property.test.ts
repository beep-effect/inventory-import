import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { parseExpressions } from "../../src/internal/parser.ts"
import { buildValue } from "../../src/internal/semantic.ts"
import { renderInlineValue, renderKey, stringifyValue } from "../../src/internal/stringifyValue.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Text = S.String.check(
  S.makeFilter((text) => text.isWellFormed(), {
    identifier: "WellFormedText",
    description: "TOML strings contain Unicode scalar values."
  })
)
const Integer = S.Int.check(S.isBetween({ minimum: -1_000_000, maximum: 1_000_000 }))
class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({ label: Text, count: Integer, enabled: S.Boolean })
) {}
class Document extends S.Opaque<Document, { readonly brand: unique symbol }>()(
  S.Struct({
    title: Text,
    flags: S.Array(S.Boolean),
    mixed: S.Array(S.Union([Text, Integer, Row])),
    nested: S.Struct({ settings: Row }),
    rows: S.Array(Row)
  })
) {}
const parse = (text: string) => buildValue(parseExpressions(text))
const decodeValue = S.decodeUnknownEffect(S.Struct({ value: S.Unknown }))

describe("stringifyValue property floor", () => {
  it.effect.prop(
    "renderKey preserves decoded keys and has stable canonical spelling",
    [Arbitrary.schema(Text), Arbitrary.schema(Text)],
    ([key, value]) =>
      Effect.sync(() => {
        const text = `${renderKey(key)} = ${renderInlineValue(value)}\n`
        const parsed = parse(text)
        assert.deepStrictEqual(parsed, R.singleton(key, value))
        assert.strictEqual(stringifyValue(parsed, "\n"), text)
        assert.deepStrictEqual(parse(stringifyValue(parsed, "\n")), parsed)
      }),
    runs
  )

  it.effect.prop(
    "renderInlineValue preserves nested values and is idempotent after parsing",
    [Arbitrary.schema(Document)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const fragment = renderInlineValue(value)
      const decoded = yield* decodeValue(parse(`value = ${fragment}\n`))
      assert.deepStrictEqual(decoded.value, value)
      assert.strictEqual(renderInlineValue(decoded.value), fragment)
      const reparsed = yield* decodeValue(parse(`value = ${renderInlineValue(decoded.value)}\n`))
      assert.deepStrictEqual(reparsed.value, decoded.value)
    }),
    runs
  )

  it.effect.prop(
    "stringifyValue is canonical and preserves document values with both newline styles",
    // literal-case: the two line separators TOML allows, written as they are
    [Arbitrary.schema(Document), Arbitrary.schema(S.Literals(["\n", "\r\n"]))],
    ([value, newline]) =>
      Effect.sync(() => {
        const text = stringifyValue(value, newline)
        const parsed = parse(text)
        assert.deepStrictEqual(parsed, value)
        assert.strictEqual(stringifyValue(newline)(parsed), text)
        assert.deepStrictEqual(parse(stringifyValue(parsed, newline)), parsed)
      }),
    runs
  )
})
