/**
 * `emptyAsNone`: an empty text read as `None`, any other text as `Some` of what the field's schema reads, written back
 * as the same text, with the field's sentence on the wire side too.
 *
 * @packageDocumentation
 */

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue, UnknownValue, emptyAsNone } from "@beep/schema/Wire"
import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

const description = "The member the page acts for; empty for none"
const member = S.NonEmptyString.pipe(emptyAsNone({ description }), withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) })))
const count = S.FiniteFromString.pipe(emptyAsNone({ description: "How many; empty for none" }), withStatics((schema) => ({ decodeOption: S.decodeOption(schema) })))

it("reads finite JSON values and detects number overflow after parsing", () => {
  expect(JsonValue.FromJson.decodeOption('{"count":2}')).toEqual(O.some({ count: 2 }))
  expect(JsonValue.FromJson.decodeOption("1e999")).toEqual(O.none())
  expect(UnknownValue.FromJson.decodeOption("1e999")).toEqual(O.some(Infinity))
  expect(JsonValue.FromJson.encodeResult({ count: 2 })).toEqual(Result.succeed('{"count":2}'))
})

describe("emptyAsNone", () => {
  it("generates valid optional text and number values", () => {
    new TestSchema.Asserts(member).arbitrary().verifyGeneration()
    new TestSchema.Asserts(count).arbitrary().verifyGeneration()
  })

  it.effect(
    "reads an empty text as none and any other text as some, and writes back the same text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(member)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("", O.none())
      yield* decoding.succeedEffect("m-1", O.some("m-1"))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(O.none(), "")
      yield* encoding.succeedEffect(O.some("m-1"), "m-1")
    })
  )

  it.effect(
    "reads a text through the field's own schema, both ways",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(count)
      yield* asserts.decoding().succeedEffect("42", O.some(42))
      yield* asserts.encoding().succeedEffect(O.some(42), "42")
    })
  )

  it("refuses what the field's schema refuses, null and a missing key", () => {
    assertNone(count.decodeOption("many"))
    assertNone(member.decodeUnknownOption(null))
    assertNone(S.decodeUnknownOption(S.Struct({ member }))({}))
  })

  it("says the field's sentence on the wire side, also for a schema that transforms its text", () => {
    expect(S.toJsonSchemaDocument(S.Struct({ member, count })).schema).toMatchObject({
      properties: {
        member: { type: "string", allOf: [{ description }] },
        count: { type: "string", allOf: [{ description: "How many; empty for none" }] }
      }
    })
  })

})


describe("UnknownValue.FromJson", () => {
  it.effect("leaves the parsed value unknown and preserves a JSON encoder failure", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const text = yield* UnknownValue.FromJson.encodeEffect({ values: [0, null] })
    const decoded = yield* UnknownValue.FromJson.decodeEffect(text)
    const scalar = yield* UnknownValue.FromJson.decodeEffect("false")
    expect(decoded).toEqual({ values: [0, null] })
    expect(scalar).toBe(false)
    assertNone(UnknownValue.FromJson.decodeUnknownOption("{"))
    assertNone(UnknownValue.FromJson.encodeUnknownOption(1n))
  }))
})
