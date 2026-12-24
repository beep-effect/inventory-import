/**
 * The tagged classification of the change between two SemVer versions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { SemVer } from "./SemVer.ts"
import { $I } from "./internal/identity.ts"

const arraysEqual: {
  (a: ReadonlyArray<string | number>, b: ReadonlyArray<string | number>): boolean
  (b: ReadonlyArray<string | number>): (a: ReadonlyArray<string | number>) => boolean
} = dual(
  2,
  (a: ReadonlyArray<string | number>, b: ReadonlyArray<string | number>): boolean =>
    a.length === b.length && A.every(a, (v, i) => v === b[i])
)

const classifyDiff: {
  (a: SemVer, b: SemVer): "major" | "minor" | "patch" | "prerelease" | "build" | "none"
  (b: SemVer): (a: SemVer) => "major" | "minor" | "patch" | "prerelease" | "build" | "none"
} = dual(2, (a: SemVer, b: SemVer): "major" | "minor" | "patch" | "prerelease" | "build" | "none" => {
  if (a.major !== b.major) return "major"
  if (a.minor !== b.minor) return "minor"
  if (a.patch !== b.patch) return "patch"
  if (!arraysEqual(a.prerelease, b.prerelease)) return "prerelease"
  if (!arraysEqual(a.build, b.build)) return "build"
  return "none"
})

/**
 * The difference between two SemVer versions: the classification of the change plus signed numeric deltas. A `Schema.TaggedClass`, so a serialized diff carries a `_tag` discriminator.
 *
 * **Details**
 *
 * The `type` field is the highest-precedence field that differs: `"major"`,
 * `"minor"`, `"patch"`, `"prerelease"` (only prerelease identifiers differ),
 * `"build"` (only build metadata differs) or `"none"`.
 *
 * **Example** (Classify a major version change and its delta)
 *
 * ```ts
 * import { SemVer } from "@beep/semver/SemVer";
 * import { VersionDiff } from "@beep/semver/VersionDiff";
 *
 * const diff = VersionDiff.between(SemVer.of(1, 2, 3), SemVer.of(2, 0, 0));
 * `${diff.type}: ${diff.major}` // => "major: 1"
 * ```
 *
 * @see {@link VersionDiff.Encoded} for fields such as `_tag` and `type`
 * @category models
 */
export class VersionDiff extends S.TaggedClass<VersionDiff, { readonly brand: unique symbol }>($I.id("VersionDiff"))(
  "VersionDiff",
  {
    /** The highest-precedence field that differs between `from` and `to`; see the class doc for the classification order. */
    // literal-case: the release types as node-semver names them
    type: S.Literals(["major", "minor", "patch", "prerelease", "build", "none"]).pipe(
      S.annotateKey({
        description:
          "The highest-precedence field that differs between `from` and `to`; see the class doc for the classification order."
      })
    ),
    /** The earlier version being compared. */
    from: SemVer.pipe(S.annotateKey({ description: "The earlier version being compared." })),
    /** The later version being compared. */
    to: SemVer.pipe(S.annotateKey({ description: "The later version being compared." })),
    /** Signed delta of the major component (`to.major - from.major`). */
    major: S.Finite.pipe(
      S.annotateKey({
        description: "Signed delta of the major component (`to.major - from.major`)."
      })
    ),
    /** Signed delta of the minor component (`to.minor - from.minor`). */
    minor: S.Finite.pipe(
      S.annotateKey({
        description: "Signed delta of the minor component (`to.minor - from.minor`)."
      })
    ),
    /** Signed delta of the patch component (`to.patch - from.patch`). */
    patch: S.Finite.pipe(
      S.annotateKey({
        description: "Signed delta of the patch component (`to.patch - from.patch`)."
      })
    )
  },
  {
    description:
      "The difference between two SemVer versions: the classification of the change plus signed numeric deltas. A `Schema.TaggedClass`, so a serialized diff carries a `_tag` discriminator."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(this)

  /**
   * Compute the diff from `a` to `b`.
   *
   * @category constructors
   */
  static readonly between: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Measure signed component deltas)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     * import { VersionDiff } from "@beep/semver/VersionDiff";
     *
     * const diff = VersionDiff.between(SemVer.of(1, 2, 3), SemVer.of(2, 0, 0));
     * `${diff.type}: ${diff.major}` // => "major: 1"
     * ```
     */
    (a: SemVer, b: SemVer): VersionDiff
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Measure signed component deltas, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     * import { VersionDiff } from "@beep/semver/VersionDiff";
     *
     * const diff = VersionDiff.between(SemVer.of(2, 0, 0))(SemVer.of(1, 2, 3));
     * `${diff.type}: ${diff.major}` // => "major: 1"
     * ```
     */
    (b: SemVer): (a: SemVer) => VersionDiff
  } = dual(2, (a: SemVer, b: SemVer): VersionDiff =>
    VersionDiff.make({
      type: classifyDiff(a, b),
      from: a,
      to: b,
      major: b.major - a.major,
      minor: b.minor - a.minor,
      patch: b.patch - a.patch
    })
  )

  /**
   * Human-readable summary, e.g. `major (1.2.3 → 2.0.0)`.
   *
   * **Example** (Format a version difference)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import { VersionDiff } from "@beep/semver/VersionDiff";
   *
   * const diff = VersionDiff.between(SemVer.of(1, 2, 3), SemVer.of(2, 0, 0));
   * diff.toString() // => "major (1.2.3 \u2192 2.0.0)"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return `${this.type} (${this.from.toString()} → ${this.to.toString()})`
  }
}
export declare namespace VersionDiff {
  /**
   * `VersionDiff` as it is encoded.
   *
   * @see {@link VersionDiff} for the schema that checks fields such as `_tag` and `type`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionDiff"
    readonly type: "major" | "minor" | "patch" | "prerelease" | "build" | "none"
    readonly from: {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }
    readonly to: {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }
    readonly major: number
    readonly minor: number
    readonly patch: number
  }
}
