import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { expect, it } from "vitest"

import { fontFamilyWithDefault } from "../src/internal/FontFamily.codec.ts"

const family = fontFamilyWithDefault("sans-serif")
const read = S.decodeOption(family)
const isFamily = S.is(family)

it("defaults an empty property, preserves nonempty CSS text and rejects an empty decoded font", () => {
  expect(read("")).toEqual(O.some("sans-serif"))
  expect(read("Inter, sans-serif")).toEqual(O.some("Inter, sans-serif"))
  expect(read(" ")).toEqual(O.some(" "))
  expect(isFamily("")).toBe(false)
})

it("generates only valid nonempty font families", () => {
  const result = Effect.runSync(
    Arbitrary.checkEffect(Arbitrary.schema(family), (font) => isFamily(font) && Str.isNonEmpty(font))
  )
  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
})
