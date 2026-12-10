import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import { InvalidPackageManagerPinError, PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
import type { InvalidVersionError } from "@beep/semver/SemVer"
import { SemVer } from "@beep/semver/SemVer"

it.effect(
  "reports each invalid component and rejects constructed build metadata",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageManagerPin | InvalidVersionError> {
    for (const [input, reason, detail] of [
      ["pnpm", "Format", "expected <name>@<version>[+<integrity>]"],
      ["other@1.0.0", "Name", "name must be one of npm, pnpm, yarn, bun"],
      [
        "pnpm@ 1.0.0",
        "Version",
        "version must be an exact SemVer version (ranges, partial versions and dist-tags are not pinnable)"
      ],
      ["pnpm@1.0.0+broken", "Integrity", "integrity must be a corepack <algo>.<hex> hash"]
    ] as const) {
      const error = yield* Effect.flip(PackageManagerPin.parse(input))
      assert.strictEqual(error.reason, reason)
      assert.strictEqual(error.message, `Invalid package-manager pin "${input}": ${detail}`)
      assert.strictEqual(InvalidPackageManagerPinError.make({ input, reason }).message, error.message)
    }
    const version = yield* SemVer.parse("1.0.0+build")
    const result = PackageManagerPin.decodeResult({ name: "pnpm", version })
    result.pipe(Result.isFailure, assertTrue)
  })
)
