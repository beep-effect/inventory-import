/**
 * Range sugar (caret, tilde, X-ranges and hyphen ranges) expanded into plain comparators, as node-semver reads
 * it. It works on structural parts; the `Range` schema builds its classes from the result.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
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
 * @see {@link PartialParts.Encoded} for fields such as `major` and `minor`
 * @see {@link VersionParts} for the shared prerelease and build fields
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
   * @see {@link PartialParts} for the schema that checks fields such as `major` and `minor`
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

/** A component the range wrote, or none where it left a wildcard or nothing. */
const known = O.fromNullOr

/** The lower bound of a range that names its major and minor: its patch, or zero where it names none. */
const floorOf: {
  (p: PartialParts.Encoded, major: number, minor: number): VersionParts
  (major: number, minor: number): (p: PartialParts.Encoded) => VersionParts
} = dual(3, (p: PartialParts.Encoded, major: number, minor: number): VersionParts =>
  O.match(known(p.patch), {
    onNone: () => sv(major, minor, 0, p.prerelease),
    onSome: (patch) => sv(major, minor, patch, p.prerelease)
  })
)

/**
 * The first version a caret range refuses: the next major, or below major zero the next minor, or below minor zero
 * the next patch (the next minor where no patch is written).
 */
const caretCeiling: {
  (patch: O.Option<number>, major: number, minor: number): VersionParts
  (major: number, minor: number): (patch: O.Option<number>) => VersionParts
} = dual(3, (patch: O.Option<number>, major: number, minor: number): VersionParts =>
  major !== 0
    ? sv(major + 1, 0, 0, [0])
    : minor !== 0
      ? sv(0, minor + 1, 0, [0])
      : O.match(patch, { onNone: () => sv(0, 1, 0, [0]), onSome: (written) => sv(0, 0, written + 1, [0]) })
)

const everyStableVersion = (): ReadonlyArray<ComparatorParts> => [comp(">=", sv(0, 0, 0))]

const admitNoVersion = (): ReadonlyArray<ComparatorParts> => [comp("<", sv(0, 0, 0, [0]))]

const desugarBelowCeiling: {
  (p: PartialParts.Encoded, ceilingOf: (major: number, minor: number) => VersionParts): ReadonlyArray<ComparatorParts>
  (
    ceilingOf: (major: number, minor: number) => VersionParts
  ): (p: PartialParts.Encoded) => ReadonlyArray<ComparatorParts>
} = dual(
  2,
  (
    p: PartialParts.Encoded,
    ceilingOf: (major: number, minor: number) => VersionParts
  ): ReadonlyArray<ComparatorParts> =>
    O.match(known(p.major), {
      onNone: everyStableVersion,
      onSome: (major) =>
        O.match(known(p.minor), {
          onNone: () => [comp(">=", sv(major, 0, 0)), comp("<", sv(major + 1, 0, 0, [0]))],
          onSome: (minor) => [comp(">=", floorOf(p, major, minor)), comp("<", ceilingOf(major, minor))]
        })
    })
)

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
export const desugarTilde = (p: PartialParts.Encoded): ReadonlyArray<ComparatorParts> =>
  desugarBelowCeiling(p, (major, minor) => sv(major, minor + 1, 0, [0]))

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
export const desugarCaret = (p: PartialParts.Encoded): ReadonlyArray<ComparatorParts> =>
  desugarBelowCeiling(p, (major, minor) => caretCeiling(known(p.patch), major, minor))

const desugarWildcardMajor = (operator: ComparatorOperator | null): ReadonlyArray<ComparatorParts> => {
  const isStrictAgainstWildcard = operator === "<" || operator === ">"
  return isStrictAgainstWildcard ? admitNoVersion() : everyStableVersion()
}

/** The expansion of the operator written, or of `=` where none is: a bare range means exactly its versions. */
const expansionOf = (
  operator: ComparatorOperator | null
): ((floor: VersionParts, ceiling: VersionParts) => ReadonlyArray<ComparatorParts>) =>
  O.match(known(operator), { onNone: () => wildcardExpansions["="], onSome: (written) => wildcardExpansions[written] })

/** The comparator of the operator written, or of `=` where none is: a bare version means exactly that version. */
const writtenComparator: {
  (operator: ComparatorOperator | null, version: VersionParts): ComparatorParts
  (version: VersionParts): (operator: ComparatorOperator | null) => ComparatorParts
} = dual(2, (operator: ComparatorOperator | null, version: VersionParts): ComparatorParts =>
  O.match(known(operator), { onNone: () => comp("=", version), onSome: (written) => comp(written, version) })
)

const lowestPrereleaseOfCore = (v: VersionParts): VersionParts => sv(v.major, v.minor, v.patch, [0])

const wildcardExpansions: R.ReadonlyRecord<
  ComparatorOperator,
  (floor: VersionParts, ceiling: VersionParts) => ReadonlyArray<ComparatorParts>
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
  const expand = expansionOf(operator)
  return O.match(known(p.major), {
    onNone: () => desugarWildcardMajor(operator),
    onSome: (major) =>
      O.match(known(p.minor), {
        onNone: () => expand(sv(major, 0, 0), sv(major + 1, 0, 0)),
        onSome: (minor) =>
          O.match(known(p.patch), {
            onNone: () => expand(sv(major, minor, 0), sv(major, minor + 1, 0)),
            onSome: (patch) => [writtenComparator(operator, sv(major, minor, patch, p.prerelease, p.build))]
          })
      })
  })
})

const hyphenFloor = (lower: PartialParts.Encoded): ReadonlyArray<ComparatorParts> =>
  O.match(known(lower.major), {
    onNone: () => [],
    onSome: (major) =>
      O.match(known(lower.minor), {
        onNone: () => [comp(">=", sv(major, 0, 0))],
        onSome: (minor) => [
          comp(
            ">=",
            O.match(known(lower.patch), {
              onNone: () => sv(major, minor, 0),
              onSome: (patch) => sv(major, minor, patch, lower.prerelease)
            })
          )
        ]
      })
  })

const hyphenCeiling = (upper: PartialParts.Encoded): ReadonlyArray<ComparatorParts> =>
  O.match(known(upper.major), {
    onNone: () => [],
    onSome: (major) =>
      O.match(known(upper.minor), {
        onNone: () => [comp("<", sv(major + 1, 0, 0, [0]))],
        onSome: (minor) => [
          O.match(known(upper.patch), {
            onNone: () => comp("<", sv(major, minor + 1, 0, [0])),
            onSome: (patch) => comp("<=", sv(major, minor, patch, upper.prerelease))
          })
        ]
      })
  })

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
