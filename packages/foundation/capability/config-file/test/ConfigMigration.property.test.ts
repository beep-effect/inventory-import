import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ConfigMigrationError } from "@beep/config-file/ConfigMigration"
import { ConfigMigration } from "@beep/config-file/ConfigMigration"
import { JsonCodec } from "@beep/config-file/JsonCodec"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

describe("ConfigMigration schema properties", () => {
  roundTrips({ name: "ConfigMigrationError", schema: ConfigMigrationError })
})

class Latest extends S.Opaque<Latest, { readonly brand: unique symbol }>()(
  S.Struct({ version: S.tag(2), payload: S.Json }).pipe(
    $I.annotate("MigrationLatest", { description: "A document at the latest version." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Latest)
  static readonly equivalence = S.toEquivalence(Latest)
}
class Previous extends S.Opaque<Previous, { readonly brand: unique symbol }>()(
  S.Struct({ version: S.tag(1), payload: S.Json }).pipe(
    $I.annotate("MigrationPrevious", { description: "A document at the version before the latest." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Previous)
}
const migrating = ConfigMigration.make({
  codec: JsonCodec,
  migrations: [{ version: 2, name: "upgrade", up: Effect.succeed }]
})

it.effect.prop(
  "migration codec round-trips current documents and normalization is idempotent",
  [Arbitrary.schema(Latest)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, never> {
    const encoded = yield* migrating.stringify(value)
    const parsed1 = yield* migrating.parse(encoded)
    const decoded = yield* Latest.decodeUnknownEffect(parsed1)
    assert.isTrue(Latest.equivalence(decoded, value))
    const parsed7 = yield* migrating.parse(encoded)
    const stringify2 = yield* migrating.stringify(parsed7)
    assert.strictEqual(stringify2, encoded)
  }),
  runs
)

it.effect.prop(
  "upgrading old documents preserves their payload and is stable on reparse",
  [Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([payload]): Effect.fn.Return<void, unknown, never> {
    const old = yield* JsonCodec.stringify({ version: 1, payload })
    const parsed2 = yield* JsonCodec.parse(old)
    const previous = yield* Previous.decodeUnknownEffect(parsed2)
    const parsed = yield* migrating.parse(old)
    assert.deepStrictEqual(
      parsed,
      { version: 2, payload: previous.payload },
      "migration keeps the decoded document; JSON encoding turns -0 into 0"
    )
    const formatted = yield* migrating.stringify(parsed)
    const parsed3 = yield* migrating.parse(formatted)
    assert.deepStrictEqual(parsed3, parsed)
    const parsed8 = yield* migrating.parse(formatted)
    const stringify4 = yield* migrating.stringify(parsed8)
    assert.strictEqual(stringify4, formatted)
  }),
  runs
)

it.effect(
  "upgrading preserves JSON-normalized negative zero in nested payloads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
    const old = yield* JsonCodec.stringify({ version: 1, payload: { scalar: -0, values: [-0] } })
    const parsed = yield* migrating.parse(old)
    assert.deepStrictEqual(parsed, { version: 2, payload: { scalar: 0, values: [0] } })
    const formatted = yield* migrating.stringify(parsed)
    const parsed5 = yield* migrating.parse(formatted)
    assert.deepStrictEqual(parsed5, parsed)
    const parsed9 = yield* migrating.parse(formatted)
    const stringify6 = yield* migrating.stringify(parsed9)
    assert.strictEqual(stringify6, formatted)
  })
)

it.effect(
  "the failing step is carried on `migration`, so `name` and `String(error)` keep the error type",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
    const error = ConfigMigrationError.make({ version: 2, migration: "add-b", phase: "Apply", cause: "failure" })
    assert.strictEqual(error.migration, "add-b")
    assert.notStrictEqual(error.name, "add-b", "a payload field called name would shadow Error.name in logs")
    assert.isFalse(Str.startsWith("add-b")(String(error)))
    const encoded = yield* ConfigMigrationError.encodeEffect(error)
    assert.isTrue(P.hasProperty(encoded, "migration"))
    assert.isFalse(P.hasProperty(encoded, "name"), "the encoded error carries no name field")
  })
)
