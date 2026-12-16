import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { AttributeName, AttributeValue, parseAttributeRun } from "../../src/internal/attributes.ts"
import { fcRuns, roundTrips } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("exported schema round trips", () => {
  roundTrips("AttributeName", AttributeName)
  roundTrips("AttributeValue", AttributeValue)
})

const pairs = AttributeValue.pipe(S.Array, Arbitrary.schema)
const stringify = (attributes: Record<string, string>): string =>
  A.join(
    R.collect(attributes, (name, value) => `${name}="${value}"`),
    " "
  )

it.effect.prop(
  "attribute parsing retains values and insertion order through canonical formatting",
  [pairs],
  ([values]) =>
    Effect.sync(() => {
      const expected = R.fromIterableWith(values.entries(), ([index, value]): readonly [string, string] => [
        `a${index}`,
        value
      ])
      const text = stringify(expected)
      if (A.isReadonlyArrayEmpty(values)) {
        assertNone(parseAttributeRun(text))
        return
      }
      const parsed = O.getOrThrow(parseAttributeRun(text))
      assert.deepStrictEqual(parsed, expected)
      const formatted = stringify(parsed)
      assert.strictEqual(parseAttributeRun(formatted).pipe(O.getOrThrow, stringify), formatted)
      assert.deepStrictEqual(O.getOrThrow(parseAttributeRun(formatted)), parsed)
      assert.deepStrictEqual(R.toEntries(parsed), R.toEntries(expected))
    }),
  runs
)
