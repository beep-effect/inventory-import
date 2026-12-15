import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ConfigEvent, ConfigEventPayload, ConfigSourceRef } from "@beep/config-file/ConfigEvent"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const roundTrips = <T, E>(subject: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  it.effect.prop(
    `${subject.name}: decoding an encoded value succeeds and recovers the value`,
    [Arbitrary.schema(subject.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(subject.schema)(value)
      const decoded = yield* S.decodeEffect(subject.schema)(encoded)
      assert.isTrue(S.toEquivalence(subject.schema)(decoded, value))
      const again = yield* S.encodeEffect(subject.schema)(decoded)
      assert.deepStrictEqual(again, encoded)
    }),
    runs
  )
}

describe("ConfigEvent schema properties", () => {
  roundTrips({ name: "ConfigSourceRef", schema: ConfigSourceRef })
  roundTrips({ name: "ConfigEventPayload", schema: ConfigEventPayload })
  roundTrips({ name: "ConfigEvent", schema: ConfigEvent })
})
