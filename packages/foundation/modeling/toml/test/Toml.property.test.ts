import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

import { Toml, TomlParseError, TomlStringifyError, TomlStringifyOptions } from "@beep/toml/Toml"

class Table extends S.Opaque<Table, { readonly brand: unique symbol }>()(S.Struct({ text: S.String })) {}

class Value extends S.Opaque<Value, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.String,
    enabled: S.Boolean,
    numbers: S.Array(S.Int.check(S.isBetween({ minimum: -1000000, maximum: 1000000 }))),
    table: Table,
    large: S.BigInt.check(S.isBetweenBigInt({ minimum: 9007199254740992n, maximum: 9223372036854775807n }))
  })
) {}
const fresh = Toml.fromString().pipe(S.decodeTo(Value))
const shared = Toml.TomlFromString.pipe(S.decodeTo(Value))
const composed = Toml.schema(Value)
const bound = Toml.bind(Value)
describe("facade schemas and canonical value laws", () => {
  roundTrips("stringify options", TomlStringifyOptions)
  roundTrips("parse error", TomlParseError)
  roundTrips("stringify error", TomlStringifyError)
  roundTrips("fresh fromString codec on TOML values", fresh)
  roundTrips("shared TomlFromString codec on TOML values", shared)
  roundTrips("schema factory", composed)
  roundTrips("bound schema", bound.schema)
  it.effect.prop(
    "canonical stringify is idempotent and parse/stringify is faithful",
    [Arbitrary.schema(Value), Arbitrary.schema(TomlStringifyOptions)],
    Effect.fnUntraced(function* ([value, options]): Effect.fn.Return<
      void,
      S.SchemaError | TomlParseError | TomlStringifyError
    > {
      const text = yield* Toml.stringifyWith(value, options)
      const parsed = yield* Toml.parse(text)
      assert.deepStrictEqual(parsed, value)
      const stringify2 = yield* Toml.stringifyWith(parsed, options)
      assert.strictEqual(stringify2, text)
      const stringify5 = yield* Toml.stringify(parsed)
      const parsed3 = yield* Toml.parse(stringify5)
      assert.deepStrictEqual(parsed3, parsed)
      const encoded6 = yield* bound.encode(value)
      const decoded4 = yield* bound.decode(encoded6)
      assert.deepStrictEqual(decoded4, value)
    }),
    runs
  )
})
