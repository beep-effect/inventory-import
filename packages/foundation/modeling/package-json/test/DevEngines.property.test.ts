import { assert, describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { DevEngine, DevEngineOrArray, DevEnginesSchema } from "@beep/package-json/DevEngines"
import type { PackageDecodeError } from "@beep/package-json/Package"
import { Package } from "@beep/package-json/Package"

import { roundTrips } from "./support/fcRuns.ts"

describe("DevEngines property floor", () => {
  roundTrips("DevEngine", DevEngine)
  roundTrips("DevEngineOrArray", DevEngineOrArray)
  roundTrips("DevEnginesSchema", DevEnginesSchema)
})

describe("DevEngine.onFail (npm documents warn, error and ignore)", () => {
  it.effect(
    "accepts download, per the OpenJS devEngines proposal pnpm implements",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PackageDecodeError> {
      const wire = { runtime: { name: "node", version: "^24.0.0", onFail: "download" as const } }
      const decoded = yield* DevEnginesSchema.decodeEffect(wire)
      assertTrue(DevEngine.is(decoded.runtime))
      const encoded = yield* DevEnginesSchema.encodeEffect(decoded)
      deepStrictEqual(encoded, wire)
      const devEngines = { packageManager: { name: "pnpm", onFail: "download" as const } }
      const pkg = yield* Package.decode({ name: "pkg", version: "1.0.0", devEngines })
      deepStrictEqual((yield* Package.schema.encodeUnknownEffect(pkg)).devEngines, devEngines)
    })
  )

  it.effect(
    "still rejects a value outside warn, error, ignore and download",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DevEngine> {
      const error = yield* Effect.flip(DevEngine.decodeUnknownEffect({ name: "node", onFail: "retry" }))
      assert.instanceOf(error, S.SchemaError)
    })
  )
})
