/**
 * Each driver and JSON batch fixture schema here generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import { NoRows } from "@beep/d1/D1"
import { D1Error, D1Stage } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { D1TestOptions } from "@beep/d1/D1Test"

import { JsonBatchRequest, NoteInput } from "./fixtures/NoteInput.ts"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid = <Schema extends S.Top>(name: string, schema: Schema) =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      expect(S.is(schema)(value)).toBe(true)
    },
    runs
  )

describe("every schema generates only valid values", () => {
  generatesOnlyValid("NoRows", NoRows)
  generatesOnlyValid("D1Stage", D1Stage)
  generatesOnlyValid("D1Error", D1Error)
  generatesOnlyValid("D1TestOptions", D1TestOptions)
  generatesOnlyValid("D1Instant", D1Instant)
})

describe("JSON batch fixtures", () => {
  generatesOnlyValid("NoteInput", NoteInput)
  generatesOnlyValid("JsonBatchRequest", JsonBatchRequest)

  it.effect.prop(
    "round-trips the notes through the bound JSON text",
    [Arbitrary.schema(JsonBatchRequest)],
    ([request]) =>
      Effect.gen(function* () {
        const encoded = yield* S.encodeEffect(JsonBatchRequest)(request)
        const decoded = yield* S.decodeEffect(JsonBatchRequest)(encoded)
        expect(decoded.notes).toEqual(request.notes)
      }),
    runs
  )
})
