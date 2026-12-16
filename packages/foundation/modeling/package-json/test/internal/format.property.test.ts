import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withJsonText } from "@beep/schema/Wire"

import {
  detectIndent,
  renderJson,
  resolveFormatOptions,
  resolveIndent,
  sortKeys,
  stripEmptyDependencyMaps
} from "../../src/internal/format.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const ObjectJson = S.Record(S.String, S.Json).pipe(withJsonText)

class StrippableRecord extends S.Opaque<StrippableRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    custom: S.Json,
    scripts: S.Record(S.String, S.String)
  })
) {}

describe("internal format property floor", () => {
  it.effect.prop(
    "sortKeys is idempotent and value-faithful",
    [Arbitrary.schema(ObjectJson)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void> {
      const sorted = sortKeys(value)
      assert.deepStrictEqual(sortKeys(sorted), sorted)
      assert.deepStrictEqual(sorted, value)
    }),
    defaultRuns
  )

  it.effect.prop(
    "stripping empty maps is idempotent and keeps other fields",
    [Arbitrary.schema(StrippableRecord)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void> {
      const stripped = stripEmptyDependencyMaps({ custom: value.custom, scripts: value.scripts })
      assert.deepStrictEqual(stripEmptyDependencyMaps(stripped), stripped)
      assert.deepStrictEqual(stripped.custom, value.custom)
      if (R.isEmptyReadonlyRecord(value.scripts)) {
        assert.isUndefined(stripped.scripts)
      } else {
        assert.deepStrictEqual(stripped.scripts, value.scripts)
      }
    }),
    defaultRuns
  )

  it.effect.prop(
    "renderJson is idempotent and parse/stringify is faithful",
    [Arbitrary.schema(ObjectJson)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const options = resolveFormatOptions({ stripEmpty: false })
      const text = renderJson(value, options)
      const parsed = yield* ObjectJson.FromJson.decodeEffect(text)
      const encoded = yield* ObjectJson.FromJson.encodeEffect(value)
      const originalParsed = yield* ObjectJson.FromJson.decodeEffect(encoded)
      assert.deepStrictEqual(parsed, originalParsed)
      assert.strictEqual(renderJson(parsed, options), text)
      assert.strictEqual(renderJson(options)(parsed), text)
    }),
    defaultRuns
  )

  it.effect.prop(
    "indent detection and preserve resolution agree",
    [Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 10 })))],
    Effect.fnUntraced(function* ([size]): Effect.fn.Return<void> {
      const source = renderJson({ name: "p" }, resolveFormatOptions({ indent: size }))
      assertSome(detectIndent(source), Str.repeat(size)(" "))
      assert.strictEqual(resolveIndent("preserve", source), Str.repeat(size)(" "))
      assert.strictEqual(resolveIndent(source)("preserve"), Str.repeat(size)(" "))
    }),
    defaultRuns
  )
})
