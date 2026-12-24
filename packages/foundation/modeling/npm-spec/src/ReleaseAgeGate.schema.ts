/**
 * Publish-time release-age gate vocabulary mirroring pnpm's `minimumReleaseAge` and `minimumReleaseAgeExclude`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { constVoid, dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

const MS_PER_MINUTE = 60_000

const decodePublishDateNativelyIncludingZonelessLocalTime = S.decodeOption(S.DateFromString)

/**
 * A source's partial contribution to a ReleaseAgeGate.
 *
 * **Details**
 *
 * Permissively accepts negative or fractional `ageMinutes` because {@link ReleaseAgeGate.combine} clamps values from
 * multiple config sources.
 *
 * **Example** (Decode a partial gate contribution)
 *
 * ```ts
 * import { PartialReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
 *
 * void PartialReleaseAgeGate.decodeEffect({ ageMinutes: -5 })
 * ```
 *
 * @see {@link PartialReleaseAgeGate.Encoded} for the `ageMinutes` and `exclude` fields
 * @category models
 */
export class PartialReleaseAgeGate extends S.Opaque<PartialReleaseAgeGate, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Minutes a release must age; absent means this source sets no age. */
    ageMinutes: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "Minutes a release must age; absent means this source sets no age."
      })
    ),
    /** Exempt package-name patterns; absent means this source adds no exemptions. */
    exclude: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Exempt package-name patterns; absent means this source adds no exemptions."
      })
    )
  }).pipe(
    $I.annotate("PartialReleaseAgeGate", {
      description: "A source's partial contribution to a ReleaseAgeGate."
    })
  )
) {
  /**
   * Decodes a {@link PartialReleaseAgeGate} in `Effect`.
   *
   * **Example** (Decode a partial contribution)
   *
   * ```ts
   * import { PartialReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * void PartialReleaseAgeGate.decodeEffect({ ageMinutes: 60 })
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PartialReleaseAgeGate)

  /**
   * Encodes an unknown {@link PartialReleaseAgeGate} in `Effect`.
   *
   * **Example** (Access the unknown encoder)
   *
   * ```ts
   * import { PartialReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * void PartialReleaseAgeGate.encodeUnknownEffect
   * ```
   *
   * @category converting
   */
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(PartialReleaseAgeGate)
}

export declare namespace PartialReleaseAgeGate {
  /**
   * `PartialReleaseAgeGate` as it is encoded.
   *
   * @see {@link PartialReleaseAgeGate} for the schema that checks the `ageMinutes` and `exclude` fields
   * @category models
   */
  export interface Encoded {
    readonly ageMinutes?: number
    readonly exclude?: ReadonlyArray<string>
  }
}

const AgeMinutes = S.Number.check(S.isGreaterThanOrEqualTo(0), S.isFinite()).pipe(
  $I.annotate("AgeMinutes", {
    description: "A non-negative, finite minute count; fractional minutes are allowed."
  })
)

type WildcardScan = readonly [nameIndex: number, patternIndex: number, starIndex: number, retryNameIndex: number]

const stepWildcard = (params: {
  readonly name: string
  readonly pattern: string
  readonly scan: WildcardScan
}): O.Option<WildcardScan> => {
  const [nameIndex, patternIndex, starIndex, retryNameIndex] = params.scan
  if (params.pattern[patternIndex] === "*") return O.some([nameIndex, patternIndex + 1, patternIndex, nameIndex])
  if (params.pattern[patternIndex] === params.name[nameIndex]) {
    return O.some([nameIndex + 1, patternIndex + 1, starIndex, retryNameIndex])
  }
  return starIndex === -1 ? O.none() : O.some([retryNameIndex + 1, starIndex + 1, starIndex, retryNameIndex + 1])
}

const ONLY_STARS = /^\**$/

const matchesWildcard = (params: { readonly name: string; readonly pattern: string }): boolean => {
  let scan: O.Option<WildcardScan> = O.some([0, 0, -1, 0])
  while (O.isSome(scan) && scan.value[0] < params.name.length) {
    scan = stepWildcard({ name: params.name, pattern: params.pattern, scan: scan.value })
  }
  return O.isSome(scan) && ONLY_STARS.test(Str.slice(scan.value[1])(params.pattern))
}

const matchesPattern: {
  (name: string, pattern: string): boolean
  (pattern: string): (name: string) => boolean
} = dual(
  2,
  (name: string, pattern: string): boolean =>
    pattern === name || (Str.includes("*")(pattern) && matchesWildcard({ name, pattern }))
)

const matchesExclude: {
  (name: string, patterns: ReadonlyArray<string>): boolean
  (patterns: ReadonlyArray<string>): (name: string) => boolean
} = dual(2, (name: string, patterns: ReadonlyArray<string>): boolean =>
  A.some(patterns, (pattern) => matchesPattern(name, pattern))
)

/**
 * Publish-time release-age gate controlling minimum age in minutes and exempt package patterns.
 *
 * **Details**
 *
 * Assemble from multiple config sources with {@link ReleaseAgeGate.combine} and apply to candidate versions with
 * {@link ReleaseAgeGate.filterVersions}.
 *
 * **Example** (Combine release-age settings and filter candidate versions)
 *
 * ```ts
 * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
 *
 * const gate = ReleaseAgeGate.combine({ ageMinutes: 1440 }, { exclude: ["@my-scope/*"] })
 * gate.filterVersions(
 *   ["1.0.0", "1.0.1"],
 *   { "1.0.0": "2020-01-01T00:00:00Z", "1.0.1": "2026-07-21T00:00:00Z" },
 *   "prettier",
 *   Date.parse("2026-07-21T12:00:00Z")
 * )
 * ```
 *
 * @see {@link ReleaseAgeGate.Encoded} for the `ageMinutes` and `exclude` fields
 * @category models
 */
export class ReleaseAgeGate extends S.Class<ReleaseAgeGate, { readonly brand: unique symbol }>($I.id("ReleaseAgeGate"))(
  {
    /** Minutes a published version must age before it is eligible (non-negative, finite). */
    ageMinutes: AgeMinutes.pipe(
      S.annotateKey({
        description: "Minutes a published version must age before it is eligible (non-negative, finite)."
      })
    ),
    /** Package-name patterns exempt from the gate (exact names or `*`-globs). */
    exclude: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Package-name patterns exempt from the gate (exact names or `*`-globs)."
      })
    )
  },
  {
    description: "Publish-time release-age gate controlling minimum age in minutes and exempt package patterns."
  }
) {
  /**
   * Decodes a {@link ReleaseAgeGate} in `Effect`.
   *
   * **Example** (Decode a release-age gate)
   *
   * ```ts
   * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * void ReleaseAgeGate.decodeEffect({ ageMinutes: 1440, exclude: [] })
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ReleaseAgeGate)

  /**
   * Encodes an unknown {@link ReleaseAgeGate} in `Effect`.
   *
   * **Example** (Access the unknown encoder)
   *
   * ```ts
   * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * void ReleaseAgeGate.encodeUnknownEffect
   * ```
   *
   * @category converting
   */
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(ReleaseAgeGate)

  /**
   * Combine partial contributions into one effective gate: strictest non-negative age wins and exclude sets union in
   * canonical lexicographical order.
   *
   * **Example** (Merge ages and exemptions)
   *
   * ```ts
   * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * ReleaseAgeGate.combine({ ageMinutes: 60, exclude: ["z", "a"] }, { ageMinutes: 120, exclude: ["a"] })
   * ```
   *
   * @category constructors
   */
  static combine(...contributions: ReadonlyArray<PartialReleaseAgeGate.Encoded>): ReleaseAgeGate {
    const ages = A.filterMap(contributions, (contribution) => {
      const age = contribution.ageMinutes
      return Result.fromOption(P.isNumber(age) && Number.isFinite(age) ? O.some(age) : O.none(), constVoid)
    })
    const ageMinutes = A.isReadonlyArrayNonEmpty(ages) ? Math.max(0, ...ages) : 0
    const exclude = pipe(
      A.flatMap(contributions, (contribution) => (P.isUndefined(contribution.exclude) ? [] : contribution.exclude)),
      HashSet.fromIterable,
      A.fromIterable,
      A.sort(Str.Order)
    )
    return ReleaseAgeGate.make({ ageMinutes, exclude })
  }

  /**
   * Whether a package name matches any of `patterns` under pnpm's `@pnpm/matcher` flat `*`-glob semantics.
   *
   * **Gotchas**
   *
   * `*` crosses `/`, so `*` matches `@scope/pkg` and `@scope/*` matches every package in a scope.
   *
   * @category predicates
   */
  static readonly matchesExclude: {
    /**
     * Data-first: test whether `name` matches any pattern in `patterns`.
     *
     * **Example** (Match scoped package names)
     *
     * ```ts
     * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
     *
     * ReleaseAgeGate.matchesExclude("@scope/pkg", ["*"])
     * ```
     */
    (name: string, patterns: ReadonlyArray<string>): boolean
    /**
     * Data-last: fix `patterns` and return a predicate over package names.
     *
     * **Example** (Match scoped package names in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
     *
     * pipe("@scope/pkg", ReleaseAgeGate.matchesExclude(["*"]))
     * ```
     */
    (patterns: ReadonlyArray<string>): (name: string) => boolean
  } = matchesExclude

  /**
   * Whether this gate exempts the given package name from the release-age check.
   *
   * **Example** (Check a gate exemption)
   *
   * ```ts
   * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * const gate = ReleaseAgeGate.combine({ ageMinutes: 60, exclude: ["@scope/*"] })
   * gate.isExcluded("@scope/pkg")
   * ```
   *
   * @category predicates
   */
  isExcluded(name: string): boolean {
    return matchesExclude(name, this.exclude)
  }

  /**
   * Filter candidate versions to those published at or before `now - ageMinutes * 60000`.
   *
   * **Details**
   *
   * Versions with missing or unparseable timestamps are dropped. Returns `versions` unchanged when the gate is inert
   * (`ageMinutes <= 0`) or `name` is excluded.
   *
   * **Example** (Drop unknown and recent publication times)
   *
   * ```ts
   * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
   *
   * const gate = ReleaseAgeGate.combine({ ageMinutes: 60 })
   * gate.filterVersions(
   *   ["1.0.0", "1.0.1", "1.0.2"],
   *   { "1.0.0": "2026-01-01T00:00:00Z", "1.0.1": "2026-01-01T01:30:00Z" },
   *   "example",
   *   Date.parse("2026-01-01T02:00:00Z")
   * )
   * ```
   *
   * @category combinators
   */
  get filterVersions(): {
    /**
     * Data-last: bind publish times, package name, and timestamp for a pipe.
     *
     * **Example** (Filter candidate versions in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
     *
     * const gate = ReleaseAgeGate.combine({ ageMinutes: 60 })
     * pipe(
     *   ["1.0.0", "1.0.1"],
     *   gate.filterVersions(
     *     { "1.0.0": "2026-01-01T00:00:00Z", "1.0.1": "2026-01-01T01:30:00Z" },
     *     "example",
     *     Date.parse("2026-01-01T02:00:00Z")
     *   )
     * )
     * ```
     */
    (
      times: R.ReadonlyRecord<string, string>,
      name: string,
      now: number
    ): (versions: ReadonlyArray<string>) => ReadonlyArray<string>
    /**
     * Data-first: filter candidate versions against publish times and the gate's cutoff.
     *
     * **Example** (Drop unknown and recent publication times)
     *
     * ```ts
     * import { ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"
     *
     * const gate = ReleaseAgeGate.combine({ ageMinutes: 60 })
     * gate.filterVersions(
     *   ["1.0.0", "1.0.1", "1.0.2"],
     *   { "1.0.0": "2026-01-01T00:00:00Z", "1.0.1": "2026-01-01T01:30:00Z" },
     *   "example",
     *   Date.parse("2026-01-01T02:00:00Z")
     * )
     * ```
     */
    (
      versions: ReadonlyArray<string>,
      times: R.ReadonlyRecord<string, string>,
      name: string,
      now: number
    ): ReadonlyArray<string>
  } {
    return dual(
      4,
      (
        versions: ReadonlyArray<string>,
        times: R.ReadonlyRecord<string, string>,
        name: string,
        now: number
      ): ReadonlyArray<string> => {
        if (this.ageMinutes <= 0 || this.isExcluded(name)) return versions
        const cutoff = now - this.ageMinutes * MS_PER_MINUTE
        return A.filter(versions, (version) =>
          O.exists(O.fromUndefinedOr(times[version]), (time) =>
            decodePublishDateNativelyIncludingZonelessLocalTime(time).pipe(
              O.flatMap(DateTime.make),
              O.exists((published) => DateTime.toEpochMillis(published) <= cutoff)
            )
          )
        )
      }
    )
  }
}

export declare namespace ReleaseAgeGate {
  /**
   * `ReleaseAgeGate` as it is encoded.
   *
   * @see {@link ReleaseAgeGate} for the schema that checks the `ageMinutes` and `exclude` fields
   * @category models
   */
  export interface Encoded {
    readonly ageMinutes: number
    readonly exclude: ReadonlyArray<string>
  }
}
