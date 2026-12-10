import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { InvalidRangeError } from "@beep/semver/Range"
import { Range } from "@beep/semver/Range"
import { InvalidVersionError, SemVer } from "@beep/semver/SemVer"

import {
  comparisonPairs,
  incrementTests,
  invalidVersions,
  rangeTests,
  validVersions
} from "./spec-compliance.fixtures.ts"

describe("SemVer 2.0.0 spec compliance", () => {
  describe("valid versions", () => {
    it.effect.each(validVersions)(
      "parses and round-trips %s",
      Effect.fnUntraced(function* (input): Effect.fn.Return<void, InvalidVersionError> {
        const version = yield* SemVer.parse(input)
        const roundtripped = yield* SemVer.parse(version.toString())
        assert.strictEqual(version.compare(roundtripped), 0)
        assert.deepStrictEqual([...roundtripped.build], [...version.build])
      })
    )
  })

  describe("invalid versions", () => {
    it.effect.each([...invalidVersions])(
      "rejects $input ($reason)",
      Effect.fnUntraced(function* (candidate): Effect.fn.Return<void, SemVer> {
        const error = yield* Effect.flip(SemVer.parse(candidate.input))
        assert.instanceOf(error, InvalidVersionError)
      })
    )
  })

  describe("precedence (§11)", () => {
    it.effect.each([...comparisonPairs])(
      "%s < %s",
      Effect.fnUntraced(function* ([lower, higher]): Effect.fn.Return<void, InvalidVersionError> {
        const a = yield* SemVer.parse(lower)
        const b = yield* SemVer.parse(higher)
        assert.strictEqual(a.compare(b), -1)
        assert.strictEqual(b.compare(a), 1)
      })
    )
  })
})

describe("range satisfaction", () => {
  it.effect.each([...rangeTests])(
    "test(%s, %s) === %s",
    Effect.fnUntraced(function* ([rangeStr, versionStr, expected]): Effect.fn.Return<
      void,
      InvalidRangeError | InvalidVersionError
    > {
      const range = yield* Range.parse(rangeStr)
      const version = yield* SemVer.parse(versionStr)
      assert.strictEqual(range.test(version), expected)
    })
  )
})

describe("increment operations", () => {
  it.effect.each([...incrementTests])(
    "%s bump %s => %s",
    Effect.fnUntraced(function* ([initial, operation, expected]): Effect.fn.Return<void, InvalidVersionError> {
      const version = yield* SemVer.parse(initial)
      assert.strictEqual(version.bump[operation]().toString(), expected)
    })
  )
})

describe("build metadata (§10)", () => {
  it.effect(
    "does not affect precedence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidVersionError> {
      const a = yield* SemVer.parse("1.0.0+a")
      const b = yield* SemVer.parse("1.0.0+b")
      assert.strictEqual(a.compare(b), 0)
    })
  )

  it.effect(
    "does not affect range matching",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidRangeError | InvalidVersionError> {
      const range = yield* Range.parse(">=1.0.0+different")
      const parsed = yield* SemVer.parse("1.0.0+build")
      assert.isTrue(range.test(parsed))
    })
  )
})
