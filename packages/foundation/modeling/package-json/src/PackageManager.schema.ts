/**
 * The `packageManager` field model: a `PackageManager` class parsing `"pnpm@10.33.0+sha512.abc"` into `name` /
 * `version` / `integrity` (a genuine `Option` — absence is computed on by `PackageManager.hasIntegrity`), with a
 * `PackageManager.FromString` string codec.
 *
 * **Details**
 *
 * The field carries the corepack pin triple and shares both strict pieces with `@beep/npm-spec`'s
 * `PackageManagerPin`: the integrity half is `CorepackIntegrityHash`, and the version half is `@beep/semver`'s
 * `SemVer.PinnableVersionString`. The first `+` after the version always begins the integrity component, so build
 * metadata is never accepted in the version slot.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { CorepackIntegrityHash } from "@beep/npm-spec/IntegrityHash"
import { withStatics } from "@beep/schema/SchemaUtils"
import { SemVer } from "@beep/semver/SemVer"

import { $I } from "./internal/identity.ts"
import { wireCodecStatics } from "./internal/wire.ts"

const PACKAGE_MANAGER_NAME_RE = /^[a-z]+$/

const invalid: {
  (input: string, message: string): Effect.Effect<never, SchemaIssue.InvalidValue>
  (message: string): (input: string) => Effect.Effect<never, SchemaIssue.InvalidValue>
} = dual(2, (input: string, message: string): Effect.Effect<never, SchemaIssue.InvalidValue> =>
  Effect.fail(new SchemaIssue.InvalidValue({ message }, input))
)

/**
 * A structured `packageManager` value with `name`, `version` and an optional `integrity` hash.
 *
 * **Details**
 *
 * Models the `<name>@<version>[+<integrity>]` triple in its `package.json` field form. Shares
 * {@link SemVer.PinnableVersionString} and {@link CorepackIntegrityHash} with `@beep/npm-spec`'s `PackageManagerPin`, while
 * accepting any lowercase manager name so real published manifests remain representable.
 *
 * **Example** (Construct a package manager pin without integrity)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { PackageManager } from "@beep/package-json/PackageManager"
 *
 * const pm = PackageManager.make({ name: "pnpm", version: "10.33.0", integrity: O.none() })
 * pm.hasIntegrity // => false
 * ```
 *
 * @see {@link PackageManager.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class PackageManager extends S.Class<PackageManager, { readonly brand: unique symbol }>($I.id("PackageManager"))(
  {
    /** The package-manager name (e.g. `pnpm`). Any lowercase name. */
    name: S.String.pipe(
      S.annotateKey({
        description: "The package-manager name (e.g. `pnpm`). Any lowercase name."
      })
    ),
    /** Exact SemVer 2.0.0 version without build metadata or surrounding whitespace. */
    version: SemVer.PinnableVersionString,
    /** The optional corepack `<algo>.<hex>` integrity hash. */
    integrity: S.Option(CorepackIntegrityHash).pipe(
      S.annotateKey({
        description:
          "The optional integrity hash (e.g. `sha512.abc`): `@beep/npm-spec`'s `CorepackIntegrityHash`, the shared restriction of the `IntegrityHash` brand to the corepack `<algo>.<hex>` form."
      })
    )
  },
  {
    description: "A structured `packageManager` value with `name`, `version` and an optional `integrity` hash."
  }
) {
  static readonly is = S.is(PackageManager)
  static readonly decodeEffect = S.decodeEffect(PackageManager)
  static readonly encodeEffect = S.encodeEffect(PackageManager)
  static readonly equivalence = S.toEquivalence(PackageManager)

  /**
   * Schema transformation between the `"name@version+integrity"` string and a {@link PackageManager}.
   *
   * **Details**
   *
   * Decoding splits on the first `@`, then on the first `+` — which always begins the integrity, never semver build
   * metadata — and validates each component. Encoding prints the canonical string, byte-identical to any accepted
   * input.
   *
   * **Example** (Decode a package manager string)
   *
   * ```ts
   * import { PackageManager } from "@beep/package-json/PackageManager"
   *
   * void PackageManager.FromString.decodeEffect("pnpm@10.33.0")
   * ```
   *
   * @category converting
   */
  static readonly FromString = S.String.pipe(
    S.decodeTo(
      S.instanceOf(PackageManager),
      SchemaTransformation.transformEffect({
        decode: (input: string): Effect.Effect<PackageManager, SchemaIssue.Issue> =>
          Str.indexOf("@")(input).pipe(
            O.match({
              onNone: (): Effect.Effect<{ readonly name: string; readonly rest: string }, SchemaIssue.Issue> =>
                invalid(input, `Invalid packageManager format: "${input}"`),
              onSome: (at): Effect.Effect<{ readonly name: string; readonly rest: string }, SchemaIssue.Issue> =>
                Effect.succeed({ name: Str.slice(0, at)(input), rest: Str.slice(at + 1)(input) })
            }),
            Effect.flatMap(({ name, rest }) => {
              if (!PACKAGE_MANAGER_NAME_RE.test(name)) {
                return invalid(input, `Invalid packageManager name: "${name}"`)
              }
              const plus = Str.indexOf("+")(rest)
              const version = O.match(plus, {
                onNone: () => rest,
                onSome: (at) => Str.slice(0, at)(rest)
              })
              if (!SemVer.isPinnable(version)) {
                return invalid(input, `Invalid packageManager version: "${version}"`)
              }
              return O.match(plus, {
                onNone: () => Effect.succeed(PackageManager.make({ name, version, integrity: O.none() })),
                onSome: (at): Effect.Effect<PackageManager, SchemaIssue.Issue> => {
                  const rawIntegrity = Str.slice(at + 1)(rest)
                  return Result.match(CorepackIntegrityHash.decodeResult(rawIntegrity), {
                    onFailure: () => invalid(input, `Invalid packageManager integrity: "${rawIntegrity}"`),
                    onSuccess: (hash) => Effect.succeed(PackageManager.make({ name, version, integrity: O.some(hash) }))
                  })
                }
              })
            })
          ),
        encode: (pm: PackageManager) =>
          pm.integrity.pipe(
            O.match({
              onNone: () => `${pm.name}@${pm.version}`,
              onSome: (integrity) => `${pm.name}@${pm.version}+${integrity}`
            }),
            Effect.succeed
          )
      })
    ),
    withStatics(wireCodecStatics)
  )

  /**
   * Whether an integrity hash is present.
   *
   * **Example** (Detect a pin without an integrity hash)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PackageManager } from "@beep/package-json/PackageManager"
   *
   * PackageManager.make({ name: "pnpm", version: "10.33.0", integrity: O.none() }).hasIntegrity // => false
   * ```
   *
   * @category predicates
   */
  get hasIntegrity(): boolean {
    return O.isSome(this.integrity)
  }
}

export declare namespace PackageManager {
  /**
   * `PackageManager` as it is encoded.
   *
   * @see {@link PackageManager} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly integrity: O.Option<CorepackIntegrityHash.Encoded>
  }
}
