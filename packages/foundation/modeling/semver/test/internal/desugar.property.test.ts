import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ComparatorOperator } from "@beep/semver/ComparatorOperator"

import { PartialParts, desugarCaret, desugarHyphen, desugarTilde, desugarXRange } from "../../src/internal/desugar.ts"
import { formatRange, parseRange } from "../../src/internal/grammar.ts"
import type { ComparatorParts } from "../../src/internal/order.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Component = S.Int.check(S.isBetween({ minimum: 0, maximum: 1000000 }))
class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  PartialParts.mapFields((fields) => ({
    ...fields,
    major: Component,
    minor: Component,
    patch: Component,
    prerelease: S.Array(S.Never),
    build: S.Array(S.Never),
    depth: S.Literals([0, 1, 2, 3])
  }))
) {}
const parts = (sample: Sample): PartialParts.Encoded => ({
  major: sample.depth >= 1 ? sample.major : null,
  minor: sample.depth >= 2 ? sample.minor : null,
  patch: sample.depth >= 3 ? sample.patch : null,
  prerelease: [],
  build: []
})
const spelling = (sample: Sample): string =>
  sample.depth < 1
    ? "*"
    : sample.depth < 2
      ? `${sample.major}`
      : sample.depth < 3
        ? `${sample.major}.${sample.minor}`
        : `${sample.major}.${sample.minor}.${sample.patch}`
const faithful: {
  (expanded: ReadonlyArray<ComparatorParts>): (input: string) => void
  (input: string, expanded: ReadonlyArray<ComparatorParts>): void
} = dual(2, (input: string, expanded: ReadonlyArray<ComparatorParts>): void => {
  const expected = { ok: true as const, value: [expanded] }
  assert.deepStrictEqual(parseRange(input), expected)
  const canonical = formatRange([expanded])
  const parsed = parseRange(canonical)
  assert.deepStrictEqual(parsed, expected)
  if (parsed.ok) {
    assert.strictEqual(formatRange(parsed.value), canonical)
    assert.deepStrictEqual(parseRange(formatRange(parsed.value)), parsed)
  }
})

describe("desugar property floor", () => {
  it.effect.prop(
    "tilde expansion has faithful and idempotent primitive formatting",
    [Arbitrary.schema(Sample)],
    ([sample]) =>
      Effect.sync(() => {
        const value = parts(sample)
        faithful(`~${spelling(sample)}`, desugarTilde(value))
      }),
    runs
  )
  it.effect.prop(
    "caret expansion has faithful and idempotent primitive formatting",
    [Arbitrary.schema(Sample)],
    ([sample]) =>
      Effect.sync(() => {
        const value = parts(sample)
        faithful(`^${spelling(sample)}`, desugarCaret(value))
      }),
    runs
  )
  it.effect.prop(
    "X-range expansion agrees with the dialect for every operator",
    [Arbitrary.schema(Sample), ComparatorOperator.pipe(S.NullOr, Arbitrary.schema)],
    ([sample, operator]) =>
      Effect.sync(() => {
        const value = parts(sample)
        const expanded = desugarXRange(operator, value)
        faithful(
          O.fromNullOr(operator).pipe(
            O.match({
              onNone: () => spelling(sample),
              onSome: (written) => `${written}${spelling(sample)}`
            })
          ),
          expanded
        )
        assert.deepStrictEqual(desugarXRange(value)(operator), expanded)
      }),
    runs
  )
  it.effect.prop(
    "hyphen expansion preserves both bounds and canonical primitive fidelity",
    [Arbitrary.schema(Sample), Arbitrary.schema(Sample)],
    ([lowerSample, upperSample]) =>
      Effect.sync(() => {
        const lower = parts(lowerSample)
        const upper = parts(upperSample)
        const expanded = desugarHyphen(lower, upper)
        faithful(`${spelling(lowerSample)} - ${spelling(upperSample)}`, expanded)
        assert.deepStrictEqual(desugarHyphen(upper)(lower), expanded)
      }),
    runs
  )
})
