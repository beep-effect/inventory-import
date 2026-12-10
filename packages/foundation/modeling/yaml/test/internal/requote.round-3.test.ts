import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { RequoteMode, RequoteScalarInput, requoteScalarText } from "../../src/internal/requote.ts"
import { fcRuns } from "../support/fcRuns.ts"

describe("Requote structural schema regressions", () => {
  it.effect.prop(
    "structural payloads round-trip through their defining schema",
    [Arbitrary.schema(RequoteScalarInput)],
    Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(RequoteScalarInput)(input)
      const value1 = yield* S.decodeEffect(RequoteScalarInput)(encoded)
      assert.deepStrictEqual(value1, input)
    }),
    { arbitrary: fcRuns(100) }
  )

  it.effect.prop(
    "quote policies round-trip through their defining vocabulary",
    [Arbitrary.schema(RequoteMode)],
    Effect.fnUntraced(function* ([mode]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(RequoteMode)(mode)
      const value2 = yield* S.decodeEffect(RequoteMode)(encoded)
      assert.strictEqual(value2, mode)
    }),
    { arbitrary: fcRuns(100) }
  )

  it.effect("plain inputs retain absent metadata and reject explicit undefined metadata", () =>
    Effect.sync(() => {
      const scalar: RequoteScalarInput = RequoteScalarInput.make({
        value: "hello",
        style: "single-quoted",
        offset: 0,
        length: 7
      })
      assert.isTrue(S.is(RequoteScalarInput)(scalar))
      assertSome(requoteScalarText("'hello'", scalar, '"', "Conservative"), '"hello"')
      assertSome(requoteScalarText("'hello'", scalar, '"', "Escaping"), '"hello"')
      assert.isFalse(S.is(RequoteScalarInput)(Struct.assign(scalar, { tag: undefined, anchor: undefined })))
      assert.isTrue(S.is(RequoteScalarInput)(Struct.assign(scalar, { value: { arbitrary: [1, "x"] } })))
      for (const input of [Struct.assign(scalar, { tag: "!str" }), Struct.assign(scalar, { anchor: "ref" })]) {
        assert.isTrue(S.is(RequoteScalarInput)(input))
        assertNone(requoteScalarText("'hello'", input, '"', "Escaping"))
      }
    })
  )

  it.effect("finite span fields and the shared scalar style reject invalid payloads", () =>
    Effect.sync(() => {
      const scalar: RequoteScalarInput = RequoteScalarInput.make({
        value: "hello",
        style: "plain",
        offset: 0,
        length: 5
      })
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        assert.isFalse(S.is(RequoteScalarInput)(Struct.assign(scalar, { offset: value })))
        assert.isFalse(S.is(RequoteScalarInput)(Struct.assign(scalar, { length: value })))
      }
      assert.isFalse(S.is(RequoteScalarInput)(Struct.assign(scalar, { style: "unknown" })))
      assert.isFalse(S.is(RequoteScalarInput)(Struct.assign(scalar, { tag: null })))
    })
  )

  it.effect("the named policy vocabulary keeps both conversion modes", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(RequoteMode.literals, ["Conservative", "Escaping"])
      assert.isTrue(S.is(RequoteMode)("Conservative"))
      assert.isTrue(S.is(RequoteMode)("Escaping"))
      assert.isFalse(S.is(RequoteMode)("unknown"))
      const scalar: RequoteScalarInput = RequoteScalarInput.make({
        value: "it's",
        style: "single-quoted",
        offset: 0,
        length: 7
      })
      assertNone(requoteScalarText("'it''s'", scalar, '"', "Conservative"))
      assertSome(requoteScalarText("'it''s'", scalar, '"', "Escaping"), '"it\'s"')
    })
  )
})
