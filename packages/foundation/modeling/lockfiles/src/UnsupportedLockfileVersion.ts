/**
 * The typed cause a lockfile below its format's supported version fails with.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

// literal-case: package manager CLI and lockfile format names
const GatedFormat = LiteralKit(["npm", "pnpm"]).pipe(
  $I.annotate("GatedFormat", { description: "Lockfile formats with a minimum supported version." })
)

class UnsupportedLockfileVersionSchema extends S.Opaque<
  UnsupportedLockfileVersionSchema,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("UnsupportedLockfileVersion", {
    format: GatedFormat.pipe(
      S.annotateKey({
        description: "Gated npm or pnpm format that rejected the recorded version."
      })
    ),
    lockfileVersion: S.Union([S.String, S.Finite]).pipe(
      S.annotateKey({
        description:
          "Recorded format version, preserved verbatim; a non-finite number fails boundary validation before the gate."
      })
    ),
    minimumSupported: S.Finite.pipe(
      S.annotateKey({
        description: "Lowest format version supported by the rejecting parser."
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "Human-readable explanation of the unsupported version."
      })
    )
  }).pipe(
    $I.annotate("UnsupportedLockfileVersionSchema", {
      description: "Complete structural cause for a rejected npm or pnpm lockfile version."
    })
  )
) {
  static readonly is = S.is(UnsupportedLockfileVersionSchema)
}

/**
 * The cause a `LockfileParseError` carries when a lockfile predates the supported format version.
 *
 * **Details**
 *
 * `@beep/lockfiles` parses pnpm `lockfileVersion` 9+ and npm `lockfileVersion` 3+. An older format fails typed at
 * `stage: "Validation"`, and the failure carries this record rather than an engine error, so a consumer can tell an
 * outdated lockfile from a malformed one without parsing prose.
 *
 * `message` is for humans and its wording is not contract; discriminate on `_tag` through
 * {@link isUnsupportedLockfileVersion}. bun and yarn are ungated (neither records a comparable format-version line), so
 * `format` is narrowed to `"npm"` and `"pnpm"`.
 *
 * @see {@link isUnsupportedLockfileVersion} for narrowing an open parse-error cause
 * @category models
 */
export interface UnsupportedLockfileVersion {
  readonly _tag: "UnsupportedLockfileVersion"
  readonly format: "npm" | "pnpm"
  readonly lockfileVersion: string | number
  readonly minimumSupported: number
  readonly message: string
}

class UnsupportedLockfileVersionRecord extends S.Opaque<
  UnsupportedLockfileVersionRecord,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("UnsupportedLockfileVersion", {
    format: GatedFormat,
    lockfileVersion: S.Union([S.String, S.declare(P.isNumber)]),
    minimumSupported: S.Finite,
    message: S.String
  }).pipe(
    $I.annotate("UnsupportedLockfileVersionRecord", {
      description:
        "Constructible structural cause for a rejected npm or pnpm lockfile version, including non-finite inputs."
    })
  )
) {}

/**
 * Construct an {@link UnsupportedLockfileVersion} cause record through its tagged schema.
 *
 * **Example** (Build an unsupported-version cause)
 *
 * ```ts
 * import { isUnsupportedLockfileVersion, unsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"
 *
 * const cause = unsupportedLockfileVersion({
 *   format: "npm",
 *   lockfileVersion: 2,
 *   minimumSupported: 3,
 *   message: "npm lockfileVersion 2 is not supported"
 * })
 * isUnsupportedLockfileVersion(cause) // => true
 * ```
 *
 * @category constructors
 */
export const unsupportedLockfileVersion = (input: {
  readonly format: "npm" | "pnpm"
  readonly lockfileVersion: string | number
  readonly minimumSupported: number
  readonly message: string
}): UnsupportedLockfileVersion => UnsupportedLockfileVersionRecord.make(input)

/**
 * Whether a `LockfileParseError.cause` is an {@link UnsupportedLockfileVersion}.
 *
 * **Details**
 *
 * `LockfileParseError.cause` is `Schema.Defect` because it carries whatever the delegated jsonc, yaml, or JSON engines
 * produce, which is open. Narrowing is a predicate rather than a closed union.
 *
 * **Gotchas**
 *
 * The `_tag` must be an own property: a foreign throwable that inherits the tag from its prototype is not this record.
 *
 * **Example** (Distinguish unsupported lockfile versions from malformed input)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { Lockfile } from "@beep/lockfiles/Lockfile"
 * import { isUnsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"
 *
 * const text = '{"lockfileVersion":2,"packages":{}}'
 * const parsed = Lockfile.parse(text, { format: "npm" }).pipe(
 *   Effect.catchTag("LockfileParseError", (error) =>
 *     isUnsupportedLockfileVersion(error.cause)
 *       ? Effect.fail(`upgrade: ${error.cause.format} needs lockfileVersion ${error.cause.minimumSupported}+`)
 *       : Effect.fail("malformed lockfile")
 *   )
 * )
 *
 * parsed.pipe(Effect.flip, Effect.runSync) // => "upgrade: npm needs lockfileVersion 3+"
 * ```
 *
 * @category predicates
 */
export const isUnsupportedLockfileVersion = (cause: unknown): cause is UnsupportedLockfileVersion =>
  P.isObjectKeyword(cause) &&
  !P.isFunction(cause) &&
  "_tag" in cause &&
  R.has(cause, "_tag") &&
  UnsupportedLockfileVersionSchema.is(cause)
