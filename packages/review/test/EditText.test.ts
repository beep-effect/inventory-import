import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { editText } from "../src/internal/schema/EditText.schema.ts"

const codec = new TestSchema.Asserts(editText.codec)
const cases = [
  ["padded text", "  Box   of bolts  ", O.some("Box   of bolts")],
  ["whitespace only", "  \t  ", O.none()],
  ["ordinary text", "Washer", O.some("Washer")],
  ["blank text", "", O.none()]
] as const

for (const [name, text, submission] of cases) {
  it.effect(
    `keeps and encodes the exact raw value for ${name}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* codec.decoding().succeedEffect(text, editText.shape.make({ text, submission }))
      yield* codec.encoding().succeedEffect(editText.shape.make({ text, submission }), text)
    })
  )
}

it.effect(
  "rejects a submission unrelated to the raw box",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ReturnType<typeof editText.shape.make>> {
    const error = yield* Effect.flip(S.decodeEffect(editText.decoded)({ text: "", submission: O.some("pcs") }))
    expect(S.isSchemaError(error)).toBe(true)
  })
)

it("generates valid edit-box pairs", () => {
  new TestSchema.Asserts(editText.decoded).arbitrary().verifyGeneration()
})
