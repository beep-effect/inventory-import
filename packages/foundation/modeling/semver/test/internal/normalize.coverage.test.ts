import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { ComparatorOperator } from "@beep/semver/ComparatorOperator"

import { normalizeSets } from "../../src/internal/normalize.ts"
import { ComparatorParts } from "../../src/internal/order.ts"

interface Written {
  readonly operator: ComparatorOperator
  readonly major?: number
  readonly prerelease?: ReadonlyArray<string | number>
  readonly build?: ReadonlyArray<string>
}

const comparator = (written: Written): ComparatorParts => {
  const { operator, ...version } = { major: 1, prerelease: [], build: [], ...written }
  return ComparatorParts.make({ operator, version: { minor: 0, patch: 0, ...version } })
}

describe("comparator normalization coverage", () => {
  it.effect("sorts all operator weights, then version precedence, without merging OR branches", () =>
    Effect.sync(() => {
      const lower = comparator({ operator: ">=", major: 1 })
      const higher = comparator({ operator: ">=", major: 2 })
      const greater = comparator({ operator: ">" })
      const equal = comparator({ operator: "=" })
      const less = comparator({ operator: "<" })
      const lessEqual = comparator({ operator: "<=" })
      assert.deepStrictEqual(normalizeSets([[lessEqual, less, equal, greater, higher, lower], [equal], []]), [
        [lower, higher, greater, equal, less, lessEqual],
        [equal],
        []
      ])
      assert.deepStrictEqual(normalizeSets([]), [])
    })
  )

  it.effect(
    "deduplicates metadata-only differences, retains the first spelling, and distinguishes prereleases and operators",
    () =>
      Effect.sync(() => {
        const stable = comparator({ operator: "=", major: 1, prerelease: [], build: ["first"] })
        const alpha = comparator({ operator: "=", major: 1, prerelease: ["alpha", 1], build: ["first"] })
        const beta = comparator({ operator: "=", major: 1, prerelease: ["beta"] })
        const greater = comparator({ operator: ">", major: 1, prerelease: ["alpha", 1] })
        const input = [
          stable,
          comparator({ operator: "=", major: 1, prerelease: [], build: ["second"] }),
          beta,
          alpha,
          comparator({ operator: "=", major: 1, prerelease: ["alpha", 1], build: ["second"] }),
          greater
        ]
        assert.deepStrictEqual(normalizeSets([input, [stable]]), [[greater, alpha, beta, stable], [stable]])
        assert.strictEqual(input.length, 6)
        assert.deepStrictEqual(stable.version.build, ["first"])
      })
  )
})
