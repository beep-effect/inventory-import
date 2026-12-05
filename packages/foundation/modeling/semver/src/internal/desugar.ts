/**
 * Range sugar (caret, tilde, X-ranges and hyphen ranges) expanded into plain comparators, as node-semver reads
 * it. It works on structural parts; the `Range` schema builds its classes from the result.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import type { ComparatorOperator } from "../ComparatorOperator.schema.ts"
import { $I } from "./identity.ts"
import { ComparatorParts, VersionParts, versionConstructor } from "./order.ts"

/**
 * Plain partial version parts preserving numeric and null intermediate components for range desugaring.
 *
 * **Example** (Recognize a wildcard component)
 *
 * ```ts
 * import * as S from "effect/Schema";
 * import { PartialParts } from "./desugar.ts";
 *
 * S.is(PartialParts)({ major: 1, minor: null, patch: null, prerelease: [], build: [] }) // => true
 * ```
 *
 * @category models
 */
export class PartialParts extends S.Opaque<PartialParts, { readonly brand: unique symbol }>()(
  S.Struct({
    ...VersionParts.fields,
    major: S.NullOr(S.Finite).pipe(
      S.annotateKey({
        description: "The numeric major component, or null for a wildcard or omission."
      })
    ),
    minor: S.NullOr(S.Finite).pipe(
      S.annotateKey({
        description: "The numeric minor component, or null for a wildcard or omission."
      })
    ),
    patch: S.NullOr(S.Finite).pipe(
      S.annotateKey({
        description: "The numeric patch component, or null for a wildcard or omission."
      })
    )
  }).pipe(
    $I.annotate("PartialParts", {
      description:
        "Plain partial version parts preserving numeric and null intermediate components for range desugaring."
    })
  )
) {}
export declare namespace PartialParts {
  /**
   * `PartialParts` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly major: number | null
    readonly minor: number | null
    readonly patch: number | null
    readonly prerelease: ReadonlyArray<string | number>
    readonly build: ReadonlyArray<string>
  }
}

const sv = versionConstructor((fields): VersionParts => VersionParts.make(fields))

const comp: {
  (operator: ComparatorOperator, version: VersionParts): ComparatorParts
  (version: VersionParts): (operator: ComparatorOperator) => ComparatorParts
} = dual(2, (operator: ComparatorOperator, version: VersionParts): ComparatorParts =>
  ComparatorParts.make({ operator, version })
)

const everyStableVersion = (): ReadonlyArray<ComparatorParts> => [comp(">=", sv(0, 0, 0))]

const admitNoVersion = (): ReadonlyArray<ComparatorParts> => [comp("<", sv(0, 0, 0, [0]))]

/**
 * Desugar a tilde range (`~1.2.3`, `~1.2`, `~1`) into a `>=`/`<` comparator
 * pair that allows patch-level changes when a minor version is specified,
 * and minor-level changes when it is not.
 *
 * **Example** (Expand a patch-compatible tilde range)
 *
 * ```ts
 * import * as A from "effect/Array";
 * import { pipe } from "effect/Function";
 * import { desugarTilde } from "./desugar.ts";
 *
 * const comparators = desugarTilde({ major: 1, minor: 2, patch: 3, prerelease: [], build: [] });
 * const bounds = pipe(
 *   comparators,
 *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
 *   A.join(" ")
 * );
 * bounds // => ">=1.2.3 <1.3.0"
 * ```
 *
 * @category converting
 */
export const desugarTilde = (p: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  if (p.major === null) return everyStableVersion()
  const major = p.major
  const minor = p.minor
  const patch = p.patch ?? 0

  if (minor === null) {
    return [comp(">=", sv(major, 0, 0)), comp("<", sv(major + 1, 0, 0, [0]))]
  }

  return [comp(">=", sv(major, minor, patch, p.prerelease)), comp("<", sv(major, minor + 1, 0, [0]))]
}

/**
 * Desugar a caret range (`^1.2.3`) into a `>=`/`<` comparator pair per npm's
 * compatibility rules: changes are allowed in the rightmost of
 * major/minor/patch that is non-zero (so `^0.2.3` allows patch bumps only,
 * `^0.0.3` allows none).
 *
 * **Example** (Expand a caret range below version one)
 *
 * ```ts
 * import * as A from "effect/Array";
 * import { pipe } from "effect/Function";
 * import { desugarCaret } from "./desugar.ts";
 *
 * const comparators = desugarCaret({ major: 0, minor: 2, patch: 3, prerelease: [], build: [] });
 * const bounds = pipe(
 *   comparators,
 *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
 *   A.join(" ")
 * );
 * bounds // => ">=0.2.3 <0.3.0"
 * ```
 *
 * @category converting
 */
export const desugarCaret = (p: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  if (p.major === null) return everyStableVersion()
  const major = p.major
  const minor = p.minor
  const patch = p.patch

  const lower = minor === null ? sv(major, 0, 0) : sv(major, minor, patch ?? 0, p.prerelease)

  if (major !== 0) {
    return [comp(">=", lower), comp("<", sv(major + 1, 0, 0, [0]))]
  }

  if (minor === null) {
    return [comp(">=", lower), comp("<", sv(1, 0, 0, [0]))]
  }

  if (minor !== 0) {
    return [comp(">=", lower), comp("<", sv(0, minor + 1, 0, [0]))]
  }

  if (patch === null) {
    return [comp(">=", lower), comp("<", sv(0, 1, 0, [0]))]
  }

  if (patch !== 0) {
    return [comp(">=", lower), comp("<", sv(0, 0, patch + 1, [0]))]
  }

  return [comp(">=", lower), comp("<", sv(0, 0, 1, [0]))]
}

const desugarWildcardMajor = (operator: ComparatorOperator | null): ReadonlyArray<ComparatorParts> => {
  const isStrictAgainstWildcard = operator === "<" || operator === ">"
  return isStrictAgainstWildcard ? admitNoVersion() : everyStableVersion()
}

const lowestPrereleaseOfCore = (v: VersionParts): VersionParts => sv(v.major, v.minor, v.patch, [0])

const wildcardExpansions: Readonly<
  Record<ComparatorOperator, (floor: VersionParts, ceiling: VersionParts) => ReadonlyArray<ComparatorParts>>
> = {
  "=": (floor, ceiling) => [comp(">=", floor), comp("<", lowestPrereleaseOfCore(ceiling))],
  ">": (_floor, ceiling) => [comp(">=", ceiling)],
  ">=": (floor) => [comp(">=", floor)],
  "<": (floor) => [comp("<", lowestPrereleaseOfCore(floor))],
  "<=": (_floor, ceiling) => [comp("<", lowestPrereleaseOfCore(ceiling))]
}

/**
 * Desugar an X-range (`1.x`, `1.2.x`, `*`) or a fully-specified
 * operator-prefixed version into its equivalent comparator set. A fully
 * specified version with no operator (or `=`) desugars to a single `=`
 * comparator; wildcards expand to the bounding `>=`/`<` pair implied by the
 * given `operator`.
 *
 * @category converting
 */
export const desugarXRange: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Expand a wildcard minor version, data-last)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { desugarXRange } from "./desugar.ts";
   *
   * const comparators = desugarXRange({ major: 1, minor: null, patch: null, prerelease: [], build: [] })(null);
   * const bounds = pipe(
   *   comparators,
   *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
   *   A.join(" ")
   * );
   * bounds // => ">=1.0.0 <2.0.0"
   * ```
   */
  (p: PartialParts.Encoded): (operator: ComparatorOperator | null) => ReadonlyArray<ComparatorParts>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Expand a wildcard minor version)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { desugarXRange } from "./desugar.ts";
   *
   * const comparators = desugarXRange(null, { major: 1, minor: null, patch: null, prerelease: [], build: [] });
   * const bounds = pipe(
   *   comparators,
   *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
   *   A.join(" ")
   * );
   * bounds // => ">=1.0.0 <2.0.0"
   * ```
   */
  (operator: ComparatorOperator | null, p: PartialParts.Encoded): ReadonlyArray<ComparatorParts>
} = dual(2, (operator: ComparatorOperator | null, p: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  const { major, minor, patch } = p

  if (major !== null && minor !== null && patch !== null) {
    return [comp(operator ?? "=", sv(major, minor, patch, p.prerelease, p.build))]
  }

  if (major === null) return desugarWildcardMajor(operator)

  const expand = wildcardExpansions[operator ?? "="]
  return minor === null
    ? expand(sv(major, 0, 0), sv(major + 1, 0, 0))
    : expand(sv(major, minor, 0), sv(major, minor + 1, 0))
})

const hyphenFloor = (lower: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  const { major, minor, patch } = lower
  if (major === null) return []
  if (minor === null) return [comp(">=", sv(major, 0, 0))]
  return [comp(">=", patch === null ? sv(major, minor, 0) : sv(major, minor, patch, lower.prerelease))]
}

const hyphenCeiling = (upper: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  const { major, minor, patch } = upper
  if (major === null) return []
  if (minor === null) return [comp("<", sv(major + 1, 0, 0, [0]))]
  return [
    patch === null ? comp("<", sv(major, minor + 1, 0, [0])) : comp("<=", sv(major, minor, patch, upper.prerelease))
  ]
}

/**
 * Desugar a hyphen range (`1.2.3 - 2.3.4`) into a comparator pair: `>=` the
 * lower bound and, for the upper bound, `<=` when it is fully specified or
 * `<` the next unspecified component when it is partial (`1.2.3 - 2.3` →
 * `>=1.2.3 <2.4.0-0`).
 *
 * @category converting
 */
export const desugarHyphen: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Expand a hyphen range with a partial upper bound, data-last)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { desugarHyphen } from "./desugar.ts";
   *
   * const lower = { major: 1, minor: 2, patch: 3, prerelease: [], build: [] };
   * const upper = { major: 2, minor: 3, patch: null, prerelease: [], build: [] };
   * const comparators = desugarHyphen(upper)(lower);
   * const bounds = pipe(
   *   comparators,
   *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
   *   A.join(" ")
   * );
   * bounds // => ">=1.2.3 <2.4.0"
   * ```
   */
  (upper: PartialParts.Encoded): (lower: PartialParts.Encoded) => ReadonlyArray<ComparatorParts>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Expand a hyphen range with a partial upper bound)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { desugarHyphen } from "./desugar.ts";
   *
   * const lower = { major: 1, minor: 2, patch: 3, prerelease: [], build: [] };
   * const upper = { major: 2, minor: 3, patch: null, prerelease: [], build: [] };
   * const comparators = desugarHyphen(lower, upper);
   * const bounds = pipe(
   *   comparators,
   *   A.map(({ operator, version }) => `${operator}${version.major}.${version.minor}.${version.patch}`),
   *   A.join(" ")
   * );
   * bounds // => ">=1.2.3 <2.4.0"
   * ```
   */
  (lower: PartialParts.Encoded, upper: PartialParts.Encoded): ReadonlyArray<ComparatorParts>
} = dual(2, (lower: PartialParts.Encoded, upper: PartialParts.Encoded): ReadonlyArray<ComparatorParts> => {
  const comparators = [...hyphenFloor(lower), ...hyphenCeiling(upper)]
  return A.isReadonlyArrayEmpty(comparators) ? everyStableVersion() : comparators
})
