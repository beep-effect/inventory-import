import { assert, describe, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Comparator, InvalidComparatorError } from "@beep/semver/Comparator"
import { ComparatorOperator } from "@beep/semver/ComparatorOperator"
import type { InvalidVersionError } from "@beep/semver/SemVer"
import { SemVer } from "@beep/semver/SemVer"

describe("Comparator", () => {
  describe("parse", () => {
    it.effect(
      "parses operator and version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError> {
        const c = yield* Comparator.parse(">=1.2.3")
        assert.strictEqual(c.operator, ">=")
        assert.strictEqual(c.version.toString(), "1.2.3")
      })
    )

    it.effect(
      "defaults to = when no operator is given",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError> {
        const c = yield* Comparator.parse("1.2.3")
        assert.strictEqual(c.operator, "=")
      })
    )

    it.effect(
      "rejects wildcards and range sugar",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Comparator> {
        const error = yield* Effect.flip(Comparator.parse(">=1.x"))
        assert.instanceOf(error, InvalidComparatorError)
        assert.instanceOf(error, InvalidComparatorError)
        assert.strictEqual(error.input, ">=1.x")
      })
    )

    it.effect(
      "rejects doubled operators",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Comparator> {
        const error = yield* Effect.flip(Comparator.parse(">>1.0.0"))
        assert.instanceOf(error, InvalidComparatorError)
      })
    )
  })

  describe("FromString", () => {
    it.effect(
      "decodes and encodes canonically",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const c = yield* S.decodeEffect(Comparator.FromString)("<=2.0.0")
        assert.instanceOf(c, Comparator)
        const encoded = yield* S.encodeUnknownEffect(Comparator.FromString)(c)
        assert.strictEqual(encoded, "<=2.0.0")
      })
    )

    it.effect.prop(
      "round-trips decode(encode(c))",
      [Comparator],
      Effect.fnUntraced(function* ([c]): Effect.fn.Return<void, S.SchemaError> {
        const encoded = yield* S.encodeUnknownEffect(Comparator.FromString)(c)
        const decoded = yield* S.decodeEffect(Comparator.FromString)(encoded)
        assert.isTrue(Eq.equals(decoded, c), `expected ${decoded.toString()} to equal ${c.toString()}`)
        assert.deepStrictEqual([...decoded.version.build], [...c.version.build])
      })
    )
  })

  describe("test", () => {
    it.effect(
      "evaluates every operator against SemVer precedence",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError | InvalidVersionError> {
        const v = yield* SemVer.parse("1.5.0")
        assert.isTrue((yield* Comparator.parse(">=1.0.0")).test(v))
        assert.isTrue((yield* Comparator.parse(">1.0.0")).test(v))
        assert.isTrue((yield* Comparator.parse("<2.0.0")).test(v))
        assert.isTrue((yield* Comparator.parse("<=1.5.0")).test(v))
        assert.isTrue((yield* Comparator.parse("1.5.0")).test(v))
        assert.isFalse((yield* Comparator.parse(">2.0.0")).test(v))
        assert.isFalse((yield* Comparator.parse("=1.0.0")).test(v))
      })
    )

    it.effect(
      "ignores build metadata when matching",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError | InvalidVersionError> {
        const c = yield* Comparator.parse("1.5.0+abc")
        const parsed = yield* SemVer.parse("1.5.0+xyz")
        assert.isTrue(c.test(parsed))
      })
    )
  })

  describe("toString", () => {
    it.effect(
      "prints the operator with = implicit",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError> {
        assert.strictEqual((yield* Comparator.parse(">=1.2.3")).toString(), ">=1.2.3")
        assert.strictEqual((yield* Comparator.parse("=1.2.3")).toString(), "1.2.3")
        assert.strictEqual((yield* Comparator.parse("1.2.3")).toString(), "1.2.3")
      })
    )
  })

  describe("Result parity: parse is parseResult behind Effect.fromResult, asserted both ways per row", () => {
    const rows: ReadonlyArray<readonly [label: string, input: string]> = [
      ["an implicit equals", "1.2.3"],
      ["an explicit equals", "=1.2.3"],
      ["greater-or-equal", ">=1.2.3"],
      ["strictly less", "<1.2.3"],
      ["a prerelease operand", ">=1.2.3-rc.1"],
      ["an unknown operator", "~>1.2.3"],
      ["a missing operand", ">="],
      ["the empty string", ""]
    ]

    for (const [label, input] of rows) {
      it.effect(
        `parse and parseResult agree on ${label}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const viaEffect = yield* Effect.result(Comparator.parse(input))
          assert.deepStrictEqual(Comparator.parseResult(input), viaEffect)
        })
      )
    }

    it("parseResult succeeds with a real Comparator", () => {
      const result = Comparator.parseResult(">=1.2.3")
      Result.match(result, {
        onFailure: () => assert.fail("expected a successful parse"),
        onSuccess: (value) => {
          assert.instanceOf(value, Comparator)
          assert.strictEqual(value.operator, ">=")
          assert.strictEqual(value.version.toString(), "1.2.3")
        }
      })
    })

    it("parseResult carries the typed failure, not a throw", () => {
      const result = Comparator.parseResult("~>1.2.3")
      Result.match(result, {
        onSuccess: () => assert.fail("expected a typed parse failure"),
        onFailure: (error) => {
          assert.instanceOf(error, InvalidComparatorError)
          assert.strictEqual(error.input, "~>1.2.3")
        }
      })
    })
  })
})

describe("Comparator operator domain", () => {
  it("keeps all five annotated operator literals and validates the field", () => {
    assert.deepStrictEqual(ComparatorOperator.literals, ["=", ">", ">=", "<", "<="])
    assert.strictEqual(ComparatorOperator.ast.annotations?.identifier, "@beep/semver/ComparatorOperator")
    for (const operator of ComparatorOperator.literals) {
      assert.isTrue(S.is(ComparatorOperator)(operator))
      const comparator = Comparator.make({ operator, version: SemVer.of(1, 0, 0) })
      assert.strictEqual(comparator.operator, operator)
    }
    assert.isFalse(S.is(ComparatorOperator)("~"))
    const result = S.decodeUnknownResult(Comparator)({ operator: "~", version: SemVer.of(1, 0, 0) })
    assertFailure(result, result.pipe(Result.flip, Result.getOrThrow))
  })
})
