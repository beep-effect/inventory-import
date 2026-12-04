/**
 * `emptyAsNone`: an empty text read as `None`, any other text as `Some` of what the field's schema reads, written back
 * as the same text, with the field's sentence on the wire side too.
 *
 * @packageDocumentation
 */

import { emptyAsNone } from "@beep/schema/Wire"
import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

const description = "The member the page acts for; empty for none"
const member = S.NonEmptyString.pipe(emptyAsNone({ description }))
const count = S.FiniteFromString.pipe(emptyAsNone({ description: "How many; empty for none" }))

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
    assertNone(S.decodeOption(count)("many"))
    assertNone(S.decodeUnknownOption(member)(null))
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
