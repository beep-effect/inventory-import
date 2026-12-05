import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ComparatorOperator } from "@beep/semver/ComparatorOperator"

import { PartialParts, desugarCaret, desugarHyphen, desugarTilde, desugarXRange } from "../../src/internal/desugar.ts"
import { formatComparator } from "../../src/internal/grammar.ts"
import type { ComparatorParts } from "../../src/internal/order.ts"

const unwritten: PartialParts.Encoded = { major: null, minor: null, patch: null, prerelease: [], build: [] }
const partial = (written: Partial<PartialParts.Encoded>): PartialParts.Encoded => ({ ...unwritten, ...written })
const print = (parts: ReadonlyArray<ComparatorParts>) => A.join(A.map(parts, formatComparator), " ")

describe("desugar coverage", () => {
  it.effect("expands every tilde and caret compatibility boundary", () =>
    Effect.sync(() => {
      const tilde: ReadonlyArray<readonly [PartialParts.Encoded, string]> = [
        [partial({ major: null }), ">=0.0.0"],
        [partial({ major: 1 }), ">=1.0.0 <2.0.0-0"],
        [partial({ major: 1, minor: 2 }), ">=1.2.0 <1.3.0-0"],
        [partial({ major: 1, minor: 2, patch: 3 }), ">=1.2.3 <1.3.0-0"]
      ]
      const caret: ReadonlyArray<readonly [PartialParts.Encoded, string]> = [
        [partial({ major: null }), ">=0.0.0"],
        [partial({ major: 1 }), ">=1.0.0 <2.0.0-0"],
        [partial({ major: 1, minor: 2, patch: 3 }), ">=1.2.3 <2.0.0-0"],
        [partial({ major: 0 }), ">=0.0.0 <1.0.0-0"],
        [partial({ major: 0, minor: 2, patch: 3 }), ">=0.2.3 <0.3.0-0"],
        [partial({ major: 0, minor: 0 }), ">=0.0.0 <0.1.0-0"],
        [partial({ major: 0, minor: 0, patch: 3 }), ">=0.0.3 <0.0.4-0"],
        [partial({ major: 0, minor: 0, patch: 0 }), ">=0.0.0 <0.0.1-0"]
      ]
      for (const [input, expected] of tilde) assert.strictEqual(print(desugarTilde(input)), expected)
      for (const [input, expected] of caret) assert.strictEqual(print(desugarCaret(input)), expected)
      const suffix = { ...partial({ major: 1, minor: 2, patch: 3 }), prerelease: ["rc", 1], build: ["build"] }
      assert.strictEqual(print(desugarTilde(suffix)), ">=1.2.3-rc.1 <1.3.0-0")
      assert.strictEqual(print(desugarCaret(suffix)), ">=1.2.3-rc.1 <2.0.0-0")
    })
  )

  it.effect("expands every operator across full, minor-wildcard and patch-wildcard versions", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [ComparatorOperator | null, string, string, string]> = [
        [null, "1.2.3", ">=1.0.0 <2.0.0-0", ">=1.2.0 <1.3.0-0"],
        ["=", "1.2.3", ">=1.0.0 <2.0.0-0", ">=1.2.0 <1.3.0-0"],
        [">", ">1.2.3", ">=2.0.0", ">=1.3.0"],
        [">=", ">=1.2.3", ">=1.0.0", ">=1.2.0"],
        ["<", "<1.2.3", "<1.0.0-0", "<1.2.0-0"],
        ["<=", "<=1.2.3", "<2.0.0-0", "<1.3.0-0"]
      ]
      for (const [operator, full, minor, patch] of cases) {
        assert.strictEqual(print(desugarXRange(operator, partial({ major: 1, minor: 2, patch: 3 }))), full)
        assert.strictEqual(print(desugarXRange(operator, partial({ major: 1 }))), minor)
        assert.strictEqual(print(desugarXRange(partial({ major: 1, minor: 2 }))(operator)), patch)
        const wildcard = operator === "<" || operator === ">" ? "<0.0.0-0" : ">=0.0.0"
        assert.strictEqual(print(desugarXRange(operator, partial({ major: null }))), wildcard)
        assert.strictEqual(print(desugarXRange(partial({ major: null }))(operator)), wildcard)
      }
      assert.strictEqual(
        print(
          desugarXRange(null, { ...partial({ major: 1, minor: 2, patch: 3 }), prerelease: ["rc", 1], build: ["007"] })
        ),
        "1.2.3-rc.1+007"
      )
    })
  )

  it.effect("expands full and partial hyphen bounds, preserving prereleases and dropping builds", () =>
    Effect.sync(() => {
      const bounds: ReadonlyArray<readonly [PartialParts.Encoded, string]> = [
        [partial({ major: 2, minor: 3, patch: 4 }), ">=1.2.3 <=2.3.4"],
        [partial({ major: 2, minor: 3 }), ">=1.2.3 <2.4.0-0"],
        [partial({ major: 2 }), ">=1.2.3 <3.0.0-0"],
        [partial({ major: null }), ">=1.2.3"]
      ]
      for (const [upper, expected] of bounds) {
        assert.strictEqual(print(desugarHyphen(partial({ major: 1, minor: 2, patch: 3 }), upper)), expected)
        assert.strictEqual(print(desugarHyphen(upper)(partial({ major: 1, minor: 2, patch: 3 }))), expected)
      }
      assert.strictEqual(print(desugarHyphen(partial({ major: null }), partial({ major: null }))), ">=0.0.0")
      assert.strictEqual(
        print(
          desugarHyphen(
            { ...partial({ major: 1, minor: 2, patch: 3 }), prerelease: ["a"], build: ["ignored"] },
            { ...partial({ major: 2, minor: 3, patch: 4 }), prerelease: ["b"], build: ["ignored"] }
          )
        ),
        ">=1.2.3-a <=2.3.4-b"
      )
    })
  )
})

describe("desugar round-3 regressions", () => {
  it.effect("caret floors discard numeric and prerelease suffixes after a wildcard", () =>
    Effect.sync(() => {
      for (const [input, expected] of [
        [partial({ major: 1, minor: null, patch: 3 }), ">=1.0.0 <2.0.0-0"],
        [{ ...partial({ major: 1, minor: null, patch: 0 }), prerelease: ["alpha"] }, ">=1.0.0 <2.0.0-0"],
        [partial({ major: 0, minor: null, patch: 5 }), ">=0.0.0 <1.0.0-0"],
        [partial({ major: 1, minor: null, patch: 2 }), ">=1.0.0 <2.0.0-0"],
        [partial({ major: 0, minor: null, patch: 2 }), ">=0.0.0 <1.0.0-0"]
      ] satisfies ReadonlyArray<readonly [PartialParts.Encoded, string]>) {
        assert.strictEqual(print(desugarCaret(input)), expected)
      }
    })
  )

  it.effect("hyphen floors stop at the first wildcard and omit a wildcard-major floor", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [PartialParts.Encoded, PartialParts.Encoded, string]> = [
        [partial({ major: 1, minor: null, patch: 3 }), partial({ major: 2 }), ">=1.0.0 <3.0.0-0"],
        [partial({ major: null, minor: 1, patch: 3 }), partial({ major: 2 }), "<3.0.0-0"],
        [partial({ major: null, minor: 2 }), partial({ major: 1, minor: 0, patch: 0 }), "<=1.0.0"],
        [partial({ major: null, minor: 2, patch: 3 }), partial({ major: 2, minor: 0, patch: 0 }), "<=2.0.0"],
        [partial({ major: null, minor: 2, patch: 3 }), partial({ major: 2, minor: 1 }), "<2.2.0-0"],
        [partial({ major: 1, minor: null, patch: 2 }), partial({ major: 2, minor: 0, patch: 0 }), ">=1.0.0 <=2.0.0"],
        [
          { ...partial({ major: 1, minor: null, patch: 0 }), prerelease: ["alpha"] },
          partial({ major: 2 }),
          ">=1.0.0 <3.0.0-0"
        ],
        [{ ...partial({ major: 1, minor: 2 }), prerelease: ["alpha"] }, partial({ major: 2 }), ">=1.2.0 <3.0.0-0"],
        [partial({ major: null, minor: 2, patch: 3 }), partial({ major: null }), ">=0.0.0"],
        [partial({ major: 1, minor: null, patch: 2 }), partial({ major: null }), ">=1.0.0"]
      ]
      for (const [lower, upper, expected] of cases) {
        assert.strictEqual(print(desugarHyphen(lower, upper)), expected)
        assert.strictEqual(print(desugarHyphen(upper)(lower)), expected)
      }
    })
  )

  it.effect(
    "PartialParts is an annotated structural schema without early component validation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const value = {
        major: null,
        minor: 1.5,
        patch: Number.MAX_SAFE_INTEGER + 1,
        prerelease: ["alpha", 0],
        build: ["001"]
      }
      assert.strictEqual(S.is(PartialParts)(value), true)
      const decoded = yield* S.decodeEffect(PartialParts)(value)
      assert.deepStrictEqual<unknown>(decoded, value)
      const value1 = yield* S.encodeEffect(PartialParts)(decoded)
      assert.deepStrictEqual(value1, value)
      assert.strictEqual(S.is(PartialParts)({ ...value, major: "x" }), false)
      assert.strictEqual(PartialParts.ast.annotations?.identifier, "@beep/semver/PartialParts")
      assert.isString(PartialParts.ast.annotations?.description)
      for (const field of [
        PartialParts.fields.major,
        PartialParts.fields.minor,
        PartialParts.fields.patch,
        PartialParts.fields.prerelease,
        PartialParts.fields.build
      ]) {
        assert.isString(field.ast.context?.annotations?.description)
      }
    })
  )
})
