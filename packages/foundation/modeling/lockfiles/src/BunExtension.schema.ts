/**
 * The bun-specific residue a `bun.lock` records beside its packages: the default and named catalogs, the dependency
 * overrides and the trusted dependencies, attached to `Lockfile.extension`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A dependency specifier or nested npm-style override rules, including the self rule `.`.
 *
 * @category models
 */
export type BunOverrideValue = string | { readonly [dependency: string]: BunOverrideValue }

const OverrideValue: S.Codec<BunOverrideValue> = S.Union([
  S.String,
  S.Record(
    S.String,
    S.suspend((): S.Codec<BunOverrideValue> => OverrideValue)
  )
]).pipe(
  $I.annotate("OverrideValue", {
    description: "A dependency specifier or nested npm-style override rules, including the self rule '.'."
  })
)

/**
 * Extension data specific to bun lockfiles, attached to `Lockfile.extension` when the format is `"bun"`.
 *
 * **Details**
 *
 * - `catalog` — the default (unnamed) catalog.
 * - `catalogs` — named catalog definitions.
 * - `overrides` — dependency specifiers and nested npm-style override rules.
 * - `trustedDependencies` — packages allowed to run install scripts.
 *
 * **Example** (Preserve a parent-scoped override)
 *
 * ```ts
 * import { BunExtension } from "@beep/lockfiles/BunExtension"
 *
 * const extension = BunExtension.make({ overrides: { parent: { child: "^2.0.0" } } })
 * extension.overrides // => { parent: { child: "^2.0.0" } }
 * ```
 *
 * @see {@link BunExtension.Encoded} for fields such as `_tag` and `catalog`
 * @category models
 */
export class BunExtension extends S.Opaque<BunExtension, { readonly brand: unique symbol }>()(
  // literal-case: LockfileFormat member matching the bun lockfile format
  S.TaggedStruct("bun", {
    catalog: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Default unnamed catalog entries preserved from the bun lockfile."
      })
    ),
    catalogs: S.optionalKey(S.Record(S.String, S.Record(S.String, S.Unknown))).pipe(
      S.annotateKey({
        description: "Catalog definitions preserved from the bun lockfile, keyed by catalog name."
      })
    ),
    overrides: S.optionalKey(S.Record(S.String, OverrideValue)).pipe(
      S.annotateKey({
        description:
          "Dependency override rules preserved from the bun lockfile, including nested and version-scoped rules."
      })
    ),
    trustedDependencies: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Packages the bun lockfile allows to run install scripts."
      })
    )
  }).pipe(
    $I.annotate("BunExtension", {
      description:
        'Extension data specific to bun lockfiles, attached to `Lockfile.extension` when the format is `"bun"`.'
    })
  )
) {
  /**
   * Decodes an encoded {@link BunExtension} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(BunExtension)

  /**
   * Encodes a {@link BunExtension} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(BunExtension)

  /**
   * Structural equivalence over two {@link BunExtension} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(BunExtension)

  /**
   * Guards whether an unknown value is a {@link BunExtension}.
   *
   * @category predicates
   */
  static readonly is = S.is(BunExtension)
}

export declare namespace BunExtension {
  /**
   * `BunExtension` as it is encoded.
   *
   * @see {@link BunExtension} for the schema that checks fields such as `_tag` and `catalog`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "bun"
    readonly catalog?: { readonly [x: string]: unknown }
    readonly catalogs?: { readonly [x: string]: { readonly [x: string]: unknown } }
    readonly overrides?: { readonly [x: string]: BunOverrideValue }
    readonly trustedDependencies?: ReadonlyArray<string>
  }
}
