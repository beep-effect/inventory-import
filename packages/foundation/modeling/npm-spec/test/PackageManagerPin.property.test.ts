import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import {
  InvalidPackageManagerPinError,
  PackageManagerPin,
  PackageManagerPinName
} from "@beep/npm-spec/PackageManagerPin"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("PackageManagerPin property floor", () => {
  roundTrips("InvalidPackageManagerPinError", InvalidPackageManagerPinError)
  roundTrips("PackageManagerPinName", PackageManagerPinName)
  roundTrips("PackageManagerPin", PackageManagerPin)
  roundTrips("PackageManagerPin.FromString", PackageManagerPin.FromString)
})

it.effect.prop(
  "FromString round-trip, canonical formatting idempotence and pin fidelity",
  [Arbitrary.schema(PackageManagerPin)],
  Effect.fnUntraced(function* ([pin]): Effect.fn.Return<void, S.SchemaError | InvalidPackageManagerPinError> {
    const text = yield* PackageManagerPin.FromString.encodeEffect(pin)
    const parsed = yield* PackageManagerPin.FromString.decodeEffect(text)
    assertTrue(PackageManagerPin.equivalence(parsed, pin))
    assert.strictEqual(parsed.toString(), text)
    const reparsed = yield* PackageManagerPin.parse(parsed.toString())
    assertTrue(PackageManagerPin.equivalence(reparsed, parsed))
    assert.strictEqual(reparsed.toString(), parsed.toString())
    assert.strictEqual(reparsed.bare, `${pin.name}@${pin.version.toString()}`)
    assert.deepStrictEqual(reparsed.version.build, [])
    assert.strictEqual(reparsed.integrity, pin.integrity)
  }),
  defaultRuns
)
