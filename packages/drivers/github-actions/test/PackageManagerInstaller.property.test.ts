import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import {
  AmbientPackageManager,
  CachedPackageManager,
  InstalledPackageManager,
  PackageManagerInstallerError
} from "@beep/github-actions/PackageManagerInstaller"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

roundTrips({ name: "ambient manager survives its codec", schema: AmbientPackageManager })
roundTrips({ name: "cached manager preserves its directory and bins", schema: CachedPackageManager })
roundTrips({ name: "installed manager preserves the discriminated variant", schema: InstalledPackageManager })
roundTrips({ name: "installer error preserves its fields", schema: PackageManagerInstallerError })

it.effect.prop(
  "installer error preserves its diagnostic",
  [Arbitrary.schema(PackageManagerInstallerError)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(PackageManagerInstallerError)(value)
    const decoded = yield* S.decodeEffect(PackageManagerInstallerError)(encoded)
    assert.strictEqual(decoded.message, value.message)
  }),
  runs
)
