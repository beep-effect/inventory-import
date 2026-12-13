import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import {
  InvalidPackageNameError,
  PackageName,
  ScopedPackageName,
  UnscopedPackageName
} from "@beep/package-json/PackageName"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("package name property floor", () => {
  roundTrips("InvalidPackageNameError", InvalidPackageNameError)
  roundTrips("PackageName", PackageName)
  roundTrips("ScopedPackageName", ScopedPackageName)
  roundTrips("UnscopedPackageName", UnscopedPackageName)

  it.effect.prop(
    "unscoping is idempotent and scoped decomposition is faithful",
    [Arbitrary.schema(ScopedPackageName)],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void> {
      const plain = PackageName.unscoped(name)
      assert.strictEqual(PackageName.unscoped(plain), plain)
      assert.strictEqual(`@${O.getOrThrow(PackageName.scope(name))}/${plain}`, name)
    }),
    defaultRuns
  )
})
