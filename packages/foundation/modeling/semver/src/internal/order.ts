/**
 * The precedence rules of SemVer 2.0.0, in one place: every module of the package compares versions through
 * these functions, over structural parts, so the parser and the `SemVer` class can both use them without a cycle.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { ComparatorOperator } from "../ComparatorOperator.schema.ts"
import { $I } from "./identity.ts"

/**
 * Plain structural version parts shared by the parser and comparison pipeline before final SemVer validation.
 *
 * **Details**
 *
 * Numeric prerelease identifiers are numbers; alphanumeric prerelease identifiers and all build identifiers are strings. Empty arrays represent absent prerelease or build suffixes.
 *
 * **Example** (Recognize structural parser output)
 *
 * ```ts
 * import * as S from "effect/Schema";
 * import { VersionParts } from "./order.ts";
 *
 * S.is(VersionParts)({ major: 1, minor: 2, patch: 3, prerelease: [], build: [] }); // true
 * ```
 *
 * @see {@link VersionParts.Encoded} for fields such as `major` and `minor`
 * @category models
 */
export class VersionParts extends S.Opaque<VersionParts, { readonly brand: unique symbol }>()(
  S.Struct({
    major: S.Finite.pipe(S.annotateKey({ description: "The numeric major component before final SemVer validation." })),
    minor: S.Finite.pipe(S.annotateKey({ description: "The numeric minor component before final SemVer validation." })),
    patch: S.Finite.pipe(S.annotateKey({ description: "The numeric patch component before final SemVer validation." })),
    prerelease: S.Array(S.Union([S.String, S.Finite])).pipe(
      S.annotateKey({
        description: "Ordered numeric or text prerelease identifiers; empty for a stable release."
      })
    ),
    build: S.Array(S.String).pipe(
      S.annotateKey({ description: "Ordered build identifiers, ignored by version precedence." })
    )
  }).pipe(
    $I.annotate("VersionParts", {
      description:
        "Plain structural version parts shared by the parser and comparison pipeline before final SemVer validation."
    })
  )
) {}
export declare namespace VersionParts {
  /**
   * `VersionParts` as it is encoded.
   *
   * @see {@link VersionParts} for the schema that checks fields such as `major` and `minor`
   * @category models
   */
  export interface Encoded {
    readonly major: number
    readonly minor: number
    readonly patch: number
    readonly prerelease: ReadonlyArray<string | number>
    readonly build: ReadonlyArray<string>
  }
}

/**
 * A plain structural comparator pairing an operator with its version bound.
 *
 * **Details**
 *
 * Pairs a {@link ComparatorOperator} with the {@link VersionParts} value used as its comparison bound.
 *
 * **Example** (Recognize a structural comparator)
 *
 * ```ts
 * import * as S from "effect/Schema";
 * import { ComparatorParts } from "./order.ts";
 *
 * S.is(ComparatorParts)({ operator: ">=", version: { major: 1, minor: 0, patch: 0, prerelease: [], build: [] } }); // true
 * ```
 *
 * @see {@link ComparatorParts.Encoded} for the `operator` and `version` fields
 * @category models
 */
export class ComparatorParts extends S.Opaque<ComparatorParts, { readonly brand: unique symbol }>()(
  S.Struct({
    operator: ComparatorOperator.pipe(
      S.annotateKey({ description: "The relational operator applied to the version bound." })
    ),
    version: VersionParts.pipe(
      S.annotateKey({
        description: "The structural comparison bound before final SemVer validation."
      })
    )
  }).pipe(
    $I.annotate("ComparatorParts", {
      description: "A plain structural comparator pairing an operator with its version bound."
    })
  )
) {}
export declare namespace ComparatorParts {
  /**
   * `ComparatorParts` as it is encoded.
   *
   * @see {@link ComparatorParts} for the schema that checks the `operator` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly operator: "=" | ">" | ">=" | "<" | "<="
    readonly version: {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }
  }
}

/**
 * Builds the positional, dual version constructor shared by `SemVer.of` and range desugaring.
 *
 * **Details**
 *
 * The returned function takes `major, minor, patch` plus optional prerelease and build identifiers (both default to empty) and hands the assembled fields to `make`. When called without `major` (its third argument is not a number) it returns a function awaiting `major`.
 *
 * **Example** (Build structural version parts positionally)
 *
 * ```ts
 * import { VersionParts, versionConstructor } from "./order.ts"
 *
 * const of = versionConstructor((fields) => VersionParts.make(fields))
 * of(1, 2, 3, ["rc", 1]).prerelease // => ["rc", 1]
 * of(2, 3)(1).major // => 1
 * ```
 *
 * @category constructors
 */
export const versionConstructor = <A>(
  make: (fields: VersionParts.Encoded) => A
): {
  (
    major: number,
    minor: number,
    patch: number,
    prerelease?: ReadonlyArray<string | number>,
    build?: ReadonlyArray<string>
  ): A
  (
    minor: number,
    patch: number,
    prerelease?: ReadonlyArray<string | number>,
    build?: ReadonlyArray<string>
  ): (major: number) => A
} =>
  dual(
    (args) => P.isNumber(args[2]),
    (
      major: number,
      minor: number,
      patch: number,
      prerelease?: ReadonlyArray<string | number>,
      build?: ReadonlyArray<string>
    ): A => make({ major, minor, patch, prerelease: identifiersOf(prerelease), build: identifiersOf(build) })
  )

/** The identifiers given, or none: a version written without them has no prerelease or build. */
const identifiersOf = <X>(given: ReadonlyArray<X> | undefined): ReadonlyArray<X> =>
  O.match(O.fromUndefinedOr(given), { onNone: A.empty<X>, onSome: A.copy<X> })

const sign = (n: number): -1 | 0 | 1 => (n < 0 ? -1 : n > 0 ? 1 : 0)

const compareNumber: {
  (b: number): (a: number) => -1 | 0 | 1
  (a: number, b: number): -1 | 0 | 1
} = dual(2, (a: number, b: number): -1 | 0 | 1 => (a === b ? 0 : a > b ? 1 : -1))

const compareCodeUnits: {
  (b: string): (a: string) => -1 | 0 | 1
  (a: string, b: string): -1 | 0 | 1
} = dual(2, (a: string, b: string): -1 | 0 | 1 => (a < b ? -1 : a > b ? 1 : 0))

const compareSequences: {
  <I>(b: ReadonlyArray<I>, compare: (x: I, y: I) => number): (a: ReadonlyArray<I>) => -1 | 0 | 1
  <I>(a: ReadonlyArray<I>, b: ReadonlyArray<I>, compare: (x: I, y: I) => number): -1 | 0 | 1
} = dual(3, <I>(a: ReadonlyArray<I>, b: ReadonlyArray<I>, compare: (x: I, y: I) => number): -1 | 0 | 1 => {
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const cmp = compare(A.getUnsafe(a, i), A.getUnsafe(b, i))
    if (cmp !== 0) return sign(cmp)
  }
  return compareNumber(a.length, b.length)
})

/**
 * Compares two prerelease identifiers per SemVer 2.0.0 §11.
 *
 * **Details**
 *
 * Numeric identifiers always have lower precedence than alphanumeric ones; numerics compare numerically, alphanumerics lexically. The sign determines ordering; comparing two numeric identifiers returns their difference rather than a normalized ordering value.
 *
 * @category combinators
 */
export const comparePrereleaseIdentifier: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compare numeric and alphanumeric identifiers, data-last)
   *
   * ```ts
   * import { comparePrereleaseIdentifier } from "./order.ts"
   *
   * comparePrereleaseIdentifier(10)(2) // => -8
   * comparePrereleaseIdentifier(1, "alpha") // => -1
   * comparePrereleaseIdentifier("beta")("alpha") // => -1
   * ```
   */
  (b: string | number): (a: string | number) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compare numeric and alphanumeric identifiers)
   *
   * ```ts
   * import { comparePrereleaseIdentifier } from "./order.ts"
   *
   * comparePrereleaseIdentifier(2, 10) // => -8
   * comparePrereleaseIdentifier(1, "alpha") // => -1
   * comparePrereleaseIdentifier("beta")("alpha") // => -1
   * ```
   */
  (a: string | number, b: string | number): number
} = dual(2, (a: string | number, b: string | number): number => {
  if (P.isNumber(a)) return P.isNumber(b) ? a - b : -1
  return P.isString(b) ? compareCodeUnits(a, b) : 1
})

const comparePrerelease: {
  (b: ReadonlyArray<string | number>): (a: ReadonlyArray<string | number>) => -1 | 0 | 1
  (a: ReadonlyArray<string | number>, b: ReadonlyArray<string | number>): -1 | 0 | 1
} = dual(2, (a: ReadonlyArray<string | number>, b: ReadonlyArray<string | number>): -1 | 0 | 1 =>
  A.isReadonlyArrayEmpty(a) || A.isReadonlyArrayEmpty(b)
    ? compareNumber(b.length, a.length)
    : compareSequences(a, b, comparePrereleaseIdentifier)
)

/**
 * Compares two versions per SemVer 2.0.0 precedence (§11).
 *
 * **Details**
 *
 * Build metadata is ignored (§10). Major, minor, and patch components are compared first. A release sorts after a prerelease of the same core version; prerelease identifiers are compared in sequence, with the shorter sequence sorting first when its identifiers all match.
 *
 * @category combinators
 */
export const compareParts: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Order a prerelease before a release, data-last)
   *
   * ```ts
   * import { compareParts, VersionParts } from "./order.ts"
   *
   * const release = VersionParts.make({ major: 1, minor: 2, patch: 3, prerelease: [], build: ["first"] })
   * compareParts(release)({ ...release, prerelease: ["alpha"] }) // => -1
   * compareParts(release, { ...release, build: ["second"] }) // => 0
   * ```
   */
  (b: VersionParts.Encoded): (a: VersionParts.Encoded) => -1 | 0 | 1
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Order a prerelease before a release)
   *
   * ```ts
   * import { compareParts, VersionParts } from "./order.ts"
   *
   * const release = VersionParts.make({ major: 1, minor: 2, patch: 3, prerelease: [], build: ["first"] })
   * compareParts({ ...release, prerelease: ["alpha"] }, release) // => -1
   * compareParts(release, { ...release, build: ["second"] }) // => 0
   * ```
   */
  (a: VersionParts.Encoded, b: VersionParts.Encoded): -1 | 0 | 1
} = dual(2, (a: VersionParts.Encoded, b: VersionParts.Encoded): -1 | 0 | 1 => {
  const major = compareNumber(a.major, b.major)
  if (major !== 0) return major
  const minor = compareNumber(a.minor, b.minor)
  if (minor !== 0) return minor
  const patch = compareNumber(a.patch, b.patch)
  return patch === 0 ? comparePrerelease(a.prerelease, b.prerelease) : patch
})

/**
 * Compares build metadata lexically, identifier by identifier.
 *
 * **Details**
 *
 * Versions without build metadata sort before versions with it. This is a total-order tiebreaker outside the SemVer spec (which ignores build metadata), used only by `SemVer.OrderWithBuild`. If matching identifiers exhaust one array first, the shorter array sorts first.
 *
 * @category combinators
 */
export const compareBuild: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Break ties using build identifiers, data-last)
   *
   * ```ts
   * import { compareBuild } from "./order.ts"
   *
   * compareBuild(["build"])([]) // => -1
   * compareBuild(["10"], ["2"]) // => -1
   * compareBuild(["build", "1"], ["build"]) // => 1
   * ```
   */
  (b: ReadonlyArray<string>): (a: ReadonlyArray<string>) => -1 | 0 | 1
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Break ties using build identifiers)
   *
   * ```ts
   * import { compareBuild } from "./order.ts"
   *
   * compareBuild([], ["build"]) // => -1
   * compareBuild(["10"], ["2"]) // => -1
   * compareBuild(["build", "1"], ["build"]) // => 1
   * ```
   */
  (a: ReadonlyArray<string>, b: ReadonlyArray<string>): -1 | 0 | 1
} = dual(2, (a: ReadonlyArray<string>, b: ReadonlyArray<string>): -1 | 0 | 1 =>
  compareSequences(a, b, compareCodeUnits)
)
