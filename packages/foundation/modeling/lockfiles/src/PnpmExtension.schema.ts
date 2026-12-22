/**
 * The pnpm-specific residue a `pnpm-lock.yaml` header records: catalogs, overrides and settings, attached to
 * `Lockfile.extension`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { BunExtension } from "./BunExtension.schema.ts"
import { $I } from "./internal/identity.ts"
import { lockfileStatics } from "./internal/statics.ts"

/**
 * A pnpm catalog entry's declared specifier and the version it resolved to.
 *
 * **Example** (Validate a catalog pin)
 *
 * ```ts
 * import { PnpmCatalogPin } from "@beep/lockfiles/PnpmExtension"
 *
 * PnpmCatalogPin.is({ specifier: "^4.0.0", version: "4.0.2" }) // => true
 * ```
 *
 * @see {@link PnpmCatalogPin.Encoded} for the `specifier` and `version` fields
 * @category models
 */
export class PnpmCatalogPin extends S.Opaque<PnpmCatalogPin, { readonly brand: unique symbol }>()(
  S.Struct({
    specifier: S.String.pipe(
      S.annotateKey({
        description: "Dependency specifier declared by the catalog entry."
      })
    ),
    version: S.String.pipe(
      S.annotateKey({
        description: "Pinned version resolved for the catalog entry."
      })
    )
  }).pipe(
    $I.annotate("PnpmCatalogPin", {
      description: "A pnpm catalog entry's declared specifier and the version it resolved to."
    })
  )
) {
  /**
   * Decodes an encoded {@link PnpmCatalogPin} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PnpmCatalogPin)

  /**
   * Encodes a {@link PnpmCatalogPin} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PnpmCatalogPin)

  /**
   * Structural equivalence over two {@link PnpmCatalogPin} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PnpmCatalogPin)

  /**
   * Guards whether an unknown value is a {@link PnpmCatalogPin}.
   *
   * @category predicates
   */
  static readonly is = S.is(PnpmCatalogPin)
}

export declare namespace PnpmCatalogPin {
  /**
   * `PnpmCatalogPin` as it is encoded.
   *
   * @see {@link PnpmCatalogPin} for the schema that checks the `specifier` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly specifier: string
    readonly version: string
  }
}

/**
 * Catalog names mapped to package versions or specifier/version pairs preserved from the pnpm lockfile.
 *
 * **Details**
 *
 * Exported so consumers can type against the lockfile's own `catalogs:` record shape instead of re-declaring it.
 *
 * **Example** (Validate catalog entries)
 *
 * ```ts
 * import { PnpmCatalogs } from "@beep/lockfiles/PnpmExtension"
 *
 * PnpmCatalogs.is({ default: { effect: { specifier: "^4.0.0", version: "4.0.2" } } }) // => true
 * ```
 *
 * @see {@link PnpmCatalogs.Encoded} for dependency pins grouped by catalog and package
 * @see {@link PnpmCatalogPin} for the pin recorded for a package in a catalog
 * @category models
 */
export const PnpmCatalogs = S.Record(S.String, S.Record(S.String, S.Union([S.String, PnpmCatalogPin]))).pipe(
  $I.annotate("PnpmCatalogs", {
    description: "Catalog names mapped to package versions or specifier/version pairs preserved from the pnpm lockfile."
  }),
  withStatics(lockfileStatics)
)

export type PnpmCatalogs = typeof PnpmCatalogs.Type

export declare namespace PnpmCatalogs {
  /**
   * `PnpmCatalogs` as it is encoded.
   *
   * @see {@link PnpmCatalogs} for the schema that checks dependency pins grouped by catalog and package
   * @category models
   */
  export type Encoded = {
    readonly [x: string]: {
      readonly [x: string]: string | PnpmCatalogPin.Encoded
    }
  }
}

/**
 * Extension data specific to pnpm lockfiles, attached to `Lockfile.extension` when the format is `"pnpm"`.
 *
 * **Details**
 *
 * - `catalogs` — pnpm catalog definitions ({@link PnpmCatalogs}).
 * - `overrides` — the version override map recorded in the lockfile header.
 * - `settings` — pnpm settings recorded in the lockfile header.
 * - `publishDirTargets` — normalized declared publish directories mapped to workspace importer paths.
 *
 * **Example** (Construct pnpm header metadata)
 *
 * ```ts
 * import { PnpmExtension } from "@beep/lockfiles/PnpmExtension"
 *
 * const extension = PnpmExtension.make({ overrides: { effect: "4.0.2" } })
 * extension._tag // => "pnpm"
 * ```
 *
 * @see {@link PnpmExtension.Encoded} for fields such as `_tag` and `publishDirTargets`
 * @category models
 */
export class PnpmExtension extends S.Opaque<PnpmExtension, { readonly brand: unique symbol }>()(
  // literal-case: LockfileFormat member matching the pnpm lockfile format
  S.TaggedStruct("pnpm", {
    publishDirTargets: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Normalized declared publish-directory targets mapped to their workspace importer paths."
      })
    ),
    catalogs: S.optionalKey(PnpmCatalogs).pipe(
      S.annotateKey({
        description:
          "Catalog definitions recorded in the lockfile, mapping catalog and package names to pinned versions or specifier/version pairs."
      })
    ),
    overrides: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Dependency version overrides recorded in the pnpm lockfile header."
      })
    ),
    settings: S.optionalKey(
      S.Struct({
        autoInstallPeers: S.optionalKey(S.Boolean).pipe(
          S.annotateKey({
            description: "Whether pnpm automatically installs peer dependencies."
          })
        ),
        excludeLinksFromLockfile: S.optionalKey(S.Boolean).pipe(
          S.annotateKey({
            description: "Whether pnpm excludes workspace links from the lockfile."
          })
        )
      })
    ).pipe(
      S.annotateKey({
        description: "Peer auto-installation and link-exclusion settings recorded in the pnpm lockfile header."
      })
    )
  }).pipe(
    $I.annotate("PnpmExtension", {
      description:
        'Extension data specific to pnpm lockfiles, attached to `Lockfile.extension` when the format is `"pnpm"`.'
    })
  )
) {
  /**
   * Decodes an encoded {@link PnpmExtension} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PnpmExtension)

  /**
   * Encodes a {@link PnpmExtension} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PnpmExtension)

  /**
   * Structural equivalence over two {@link PnpmExtension} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PnpmExtension)

  /**
   * Guards whether an unknown value is a {@link PnpmExtension}.
   *
   * @category predicates
   */
  static readonly is = S.is(PnpmExtension)
}

export declare namespace PnpmExtension {
  /**
   * `PnpmExtension` as it is encoded.
   *
   * @see {@link PnpmExtension} for the schema that checks fields such as `_tag` and `publishDirTargets`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "pnpm"
    readonly publishDirTargets?: { readonly [x: string]: string }
    readonly catalogs?: PnpmCatalogs.Encoded
    readonly overrides?: { readonly [x: string]: string }
    readonly settings?: {
      readonly autoInstallPeers?: boolean
      readonly excludeLinksFromLockfile?: boolean
    }
  }
}

/**
 * Format-specific lockfile extension metadata for pnpm or bun.
 *
 * **Example** (Validate a pnpm extension)
 *
 * ```ts
 * import { LockfileExtension, PnpmExtension } from "@beep/lockfiles/PnpmExtension"
 *
 * LockfileExtension.is(PnpmExtension.make({})) // => true
 * ```
 *
 * @see {@link LockfileExtension.Encoded} for the input alternatives `PnpmExtension.Encoded` and `BunExtension.Encoded`
 * @see {@link BunExtension} for the metadata kept for Bun
 * @see {@link PnpmExtension} for the metadata kept for pnpm
 * @category models
 */
export const LockfileExtension = S.Union([PnpmExtension, BunExtension]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("LockfileExtension", {
    description: "Format-specific lockfile extension metadata for pnpm or bun."
  }),
  withStatics(lockfileStatics)
)

export type LockfileExtension = typeof LockfileExtension.Type

export declare namespace LockfileExtension {
  /**
   * `LockfileExtension` as it is encoded.
   *
   * @see {@link LockfileExtension} for the schema that distinguishes the cases `PnpmExtension.Encoded` and `BunExtension.Encoded`
   * @category models
   */
  export type Encoded = PnpmExtension.Encoded | BunExtension.Encoded
}
