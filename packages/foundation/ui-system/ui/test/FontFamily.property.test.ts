import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { expect, it } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { fontFamilyWithDefault } from "@inventory/ui/FontFamily.rules"

const family = fontFamilyWithDefault("sans-serif").pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    is: S.is(schema)
  }))
)

it("defaults an empty property, preserves nonempty CSS text and rejects an empty decoded font", () => {
  expect(family.decodeOption("")).toEqual(O.some("sans-serif"))
  expect(family.decodeOption("Inter, sans-serif")).toEqual(O.some("Inter, sans-serif"))
  expect(family.decodeOption(" ")).toEqual(O.some(" "))
  expect(family.is("")).toBe(false)
})

it("generates only valid nonempty font families", () => {
  const result = Effect.runSync(
    Arbitrary.checkEffect(Arbitrary.schema(family), (font) => family.is(font) && Str.isNonEmpty(font))
  )
  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
})
