/**
 * Each driver and JSON batch fixture schema here generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { NoRows } from "@beep/d1/D1"
import { D1Error, D1Stage } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { D1TestOptions } from "@beep/d1/D1Test"

import { Note, NoteKey } from "./fixtures/Note.ts"
import { JsonBatchRequest, NoteId, NoteInput } from "./fixtures/NoteInput.ts"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid: {
  (name: string): <Schema extends S.Top>(schema: Schema) => void
  <Schema extends S.Top>(schema: Schema, name: string): void
} = dual(2, <Schema extends S.Top>(schema: Schema, name: string): void =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      expect(S.is(schema)(value)).toBe(true)
    },
    runs
  )
)

describe("every schema generates only valid values", () => {
  generatesOnlyValid(NoRows, "NoRows")
  generatesOnlyValid(D1Stage, "D1Stage")
  generatesOnlyValid(D1Error, "D1Error")
  generatesOnlyValid(D1TestOptions, "D1TestOptions")
  generatesOnlyValid(D1Instant, "D1Instant")
})

describe("stored note fixtures", () => {
  generatesOnlyValid(NoteKey, "NoteKey")

  it.effect("rejects a stored note with an empty body", () =>
    Effect.gen(function* () {
      const error = yield* S.decodeEffect(Note)({ id: "empty", body: "", tag: "none" }).pipe(Effect.flip)
      expect(error.message).toContain("body")
    })
  )

  it.effect("rejects an empty note identifier and encodes a valid identifier as its original text", () =>
    Effect.gen(function* () {
      expect(S.is(NoteId)("")).toBe(false)
      const id = yield* S.decodeEffect(NoteId)("fixture-id")
      const encoded = yield* S.encodeEffect(NoteId)(id)
      expect(encoded).toBe("fixture-id")
    })
  )
})

describe("JSON batch fixtures", () => {
  generatesOnlyValid(NoteInput, "NoteInput")
  generatesOnlyValid(JsonBatchRequest, "JsonBatchRequest")

  it.effect.prop(
    "round-trips the notes through the bound JSON text",
    [Arbitrary.schema(JsonBatchRequest)],
    Effect.fnUntraced(function* ([request]: readonly [JsonBatchRequest]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(JsonBatchRequest)(request)
      const decoded = yield* S.decodeEffect(JsonBatchRequest)(encoded)
      expectTypeOf<(typeof decoded.notes)[number]>().toEqualTypeOf<NoteInput>()
      expect(decoded.notes).toEqual(request.notes)
    }),
    runs
  )
})
