import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

import type { TomlParseError, TomlStringifyError } from "@beep/toml/Toml"
import { Toml } from "@beep/toml/Toml"
import * as D from "@beep/toml/TomlDateTime"

const dateLaws: {
  <T extends { toString(): string }, E>(schema: S.Codec<T, E>): (name: string) => void
  <T extends { toString(): string }, E>(name: string, schema: S.Codec<T, E>): void
} = dual(2, <T extends { toString(): string }, E>(name: string, schema: S.Codec<T, E>): void => {
  roundTrips(`${name} schema identity`, schema)
  it.effect.prop(
    `${name} textual fidelity and canonical idempotence`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError | TomlParseError | TomlStringifyError> {
      const source = `value = ${value.toString()}\n`
      const argument = S.decodeUnknownEffect(S.Struct({ value: schema }))
      const parsed1 = yield* Toml.parse(source)
      const parsed = yield* argument(parsed1)
      assertTrue(S.toEquivalence(schema)(parsed.value, value))
      assert.strictEqual(parsed.value.toString(), value.toString())
      const canonical = yield* Toml.stringify(parsed)
      const parsed4 = yield* Toml.parse(canonical)
      const stringify2 = yield* Toml.stringify(parsed4)
      assert.strictEqual(stringify2, canonical)
      const parsed3 = yield* Toml.parse(canonical)
      assert.deepStrictEqual(parsed3, parsed)
    }),
    runs
  )
})
describe("calendar and clock laws", () => {
  dateLaws("local date", D.TomlLocalDate)
  dateLaws("local time", D.TomlLocalTime)
  dateLaws("local date-time", D.TomlLocalDateTime)
  dateLaws("offset date-time", D.TomlOffsetDateTime)
})
