import { it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { EditText } from "@inventory/review/Row/values/EditText.value"

const codec = new TestSchema.Asserts(EditText.codec)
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
      yield* codec.decoding().succeedEffect(text, EditText.shape.make({ text, submission }))
      yield* codec.encoding().succeedEffect(EditText.shape.make({ text, submission }), text)
    })
  )
}

it.effect(
  "rejects a submission unrelated to the raw box",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ReturnType<typeof EditText.shape.make>> {
    const error = yield* Effect.flip(S.decodeEffect(EditText.decoded)({ text: "", submission: O.some("pcs") }))
    assertTrue(S.isSchemaError(error))
  })
)

it("generates valid edit-box pairs", () => {
  new TestSchema.Asserts(EditText.decoded).arbitrary().verifyGeneration()
})
