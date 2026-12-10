import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { PackageManager } from "@beep/package-json/PackageManager"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { defaultRuns, generationOnlyDefect, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

class Wire extends S.Opaque<Wire, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: packageManager names are lowercase npm/corepack spellings
    name: LiteralKit(["pnpm", "npm", "yarn", "custom"]),
    // literal-case: SemVer version literals are fixed version strings
    version: LiteralKit(["1.2.3", "10.0.0-rc.1", "0.0.0"]),
    integrity: S.Boolean
  })
) {}

const codec = PackageManager.FromString.annotate({
  toCodecArbitrary: () =>
    S.link<PackageManager>()(
      Wire,
      SchemaTransformation.transformEffect<PackageManager, Wire>({
        decode: (wire) =>
          PackageManager.FromString.decodeEffect(
            `${wire.name}@${wire.version}${wire.integrity ? "+sha512.abcdef" : ""}`
          ).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

describe("PackageManager property floor", () => {
  roundTripsWith({ name: "PackageManager class", schema: PackageManager, generation: codec })
  roundTrips("PackageManager.FromString", codec)

  it.effect.prop(
    "parse/stringify fidelity and canonical spelling idempotence",
    [Arbitrary.schema(codec)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const serialized = yield* PackageManager.FromString.encodeEffect(value)
      const first = yield* PackageManager.FromString.decodeEffect(serialized)
      const text = yield* PackageManager.FromString.encodeEffect(first)
      const second = yield* PackageManager.FromString.decodeEffect(text)
      const reencoded = yield* PackageManager.FromString.encodeEffect(second)
      assert.strictEqual(reencoded, text)
      assert.deepStrictEqual(second, first)
    }),
    defaultRuns
  )
})
