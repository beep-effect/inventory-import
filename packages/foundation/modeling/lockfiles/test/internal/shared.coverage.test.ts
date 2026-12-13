/**
 * Coverage tests for shared internal lockfile parsing helpers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { unsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"

import {
  importerDependencies,
  requireLockfileVersion,
  splitPeerSuffix,
  validationFailure
} from "../../src/internal/shared.ts"

it.effect(
  "suffix splitting preserves unbalanced groups and accepts a suffix with no plain version",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.deepStrictEqual(splitPeerSuffix("(a@1)(b@2)"), { plain: "", peerSuffix: "(a@1)(b@2)" })
    assert.deepStrictEqual(splitPeerSuffix("a@1)"), { plain: "a@1)" })
    assert.deepStrictEqual(
      importerDependencies({ dependencies: { "": "*", bad: "" } }, (specifier) => ({ specifier })),
      []
    )
  })
)

it.effect(
  "nonfinite direct version-gate input fails typed with a printable fallback",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const result = yield* Effect.result(requireLockfileVersion("npm", Number.POSITIVE_INFINITY))
    assertFailure(
      result,
      validationFailure(
        unsupportedLockfileVersion({
          format: "npm",
          lockfileVersion: Number.POSITIVE_INFINITY,
          minimumSupported: 3,
          message: "npm lockfileVersion null is not supported: @beep/lockfiles parses npm lockfileVersion 3 and newer"
        })
      )
    )
  })
)
