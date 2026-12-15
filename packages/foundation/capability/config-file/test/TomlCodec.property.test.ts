import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { TomlCodec } from "@beep/config-file/TomlCodec"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Integer = S.Int.check(S.isBetween({ minimum: -1_000_000, maximum: 1_000_000 }))

class Section extends S.Opaque<Section>()(S.Struct({ label: S.String, count: Integer, enabled: S.Boolean })) {}

class NullFreeTomlDocument extends S.Opaque<NullFreeTomlDocument>()(
  S.Struct({
    title: S.String,
    count: Integer,
    enabled: S.Boolean,
    tags: S.Array(S.String),
    numbers: S.Array(Integer),
    section: Section,
    workers: S.Array(Section)
  })
) {}

const equivalent = S.toEquivalence(NullFreeTomlDocument)

describe("TomlCodec property floor", () => {
  it.effect.prop(
    "decodes encoded TOML tables without failure and recovers all fields",
    [Arbitrary.schema(NullFreeTomlDocument)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const encoded = yield* TomlCodec.stringify(value)
      const parsed = yield* TomlCodec.parse(encoded)
      const decoded = yield* S.decodeUnknownEffect(NullFreeTomlDocument)(parsed)
      assert.isTrue(
        equivalent(decoded, value),
        "TOML has no null, so the domain is tables, scalar arrays and arrays of tables"
      )
    }),
    runs
  )

  it.effect.prop(
    "parse/stringify fidelity and normalization idempotence hold with TOML comments",
    [Arbitrary.schema(NullFreeTomlDocument)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const input = `# leading comment\n${yield* TomlCodec.stringify(value)}\n# trailing comment\n`
      const parsed = yield* TomlCodec.parse(input)
      const formatted = yield* TomlCodec.stringify(parsed)
      const reparsed = yield* TomlCodec.parse(formatted)
      assert.deepStrictEqual(reparsed, parsed)
      const again = yield* TomlCodec.stringify(reparsed)
      assert.strictEqual(again, formatted)
      const value2 = yield* S.decodeUnknownEffect(NullFreeTomlDocument)(reparsed)
      assert.isTrue(equivalent(value2, value))
    }),
    runs
  )
})
