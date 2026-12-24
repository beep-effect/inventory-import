/**
 * The package manager a `pnpm-lock.yaml` pins, with the integrity its env preamble records for it and its native
 * packages.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The package manager a `pnpm-lock.yaml` pins, with the integrity pnpm recorded for it — read from the lockfile's env preamble by `PnpmEnvLockfile.packageManager`.
 *
 * **Details**
 *
 * pnpm records the package manager a workspace declares in `devEngines.packageManager` as the root importer's
 * `packageManagerDependencies` in the env preamble document, and resolves it like any other dependency: the preamble's
 * `packages:` section carries its integrity, and pnpm refuses to run a manager whose identity does not match. That
 * makes the lockfile, not the `+sha512.<hex>` suffix on the declared version, the checksum store for the manager
 * itself.
 *
 * - `name` — the package-manager package, always `"pnpm"`.
 * - `specifier` — the declared specifier, verbatim. It may still carry the corepack-style `+sha512.<hex>` suffix the
 *   manifest declared it with.
 * - `version` — the exact version pnpm resolved the specifier to.
 * - `integrity` — the SRI integrity (`sha512-<base64>`) of `pnpm@<version>`.
 * - `nativeIntegrity` — SRI integrity per native package, keyed by package name with no version
 *   (`"@pnpm/exe.linux-x64"`): every package the lockfile records as an optional dependency of `pnpm@<version>`. pnpm
 *   12 records one `@pnpm/exe.<target>` entry per platform there; pnpm 11 records none, so the record is empty — pnpm
 *   11 hangs its platform binaries off a separate `@pnpm/exe` wrapper entry instead, which this model does not carry.
 *
 * **Example** (Inspect the pinned manager version)
 *
 * ```ts
 * import { PackageManagerLock } from "@beep/lockfiles/PackageManagerLock"
 *
 * const manager = PackageManagerLock.make({
 *   name: "pnpm",
 *   specifier: "12.7.0",
 *   version: "12.7.0",
 *   integrity: "sha512-YWJj",
 *   nativeIntegrity: {}
 * })
 * manager.version // => "12.7.0"
 * ```
 *
 * @see {@link PackageManagerLock.Encoded} for fields such as `name` and `specifier`
 * @category models
 */
export class PackageManagerLock extends S.Opaque<PackageManagerLock, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: package manager CLI name recorded in pnpm-lock.yaml
    name: S.tag("pnpm").pipe(
      S.annotateKey({
        description: "Package manager pinned by the env preamble, always `pnpm`."
      })
    ),
    specifier: S.String.pipe(
      S.annotateKey({
        description:
          "Declared package manager specifier recorded verbatim, potentially retaining a corepack-style integrity suffix."
      })
    ),
    version: S.String.pipe(
      S.annotateKey({
        description: "Exact pnpm package version resolved in the lockfile's env preamble."
      })
    ),
    integrity: S.String.pipe(
      S.annotateKey({
        description: "SRI checksum recorded for the resolved pnpm package in the lockfile's env preamble."
      })
    ),
    nativeIntegrity: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description:
          "SRI checksums for pnpm's recorded optional native packages, keyed by unversioned package name; empty for pnpm 11."
      })
    )
  }).pipe(
    $I.annotate("PackageManagerLock", {
      description:
        "The package manager a `pnpm-lock.yaml` pins, with the integrity pnpm recorded for it — read from the lockfile's env preamble by `PnpmEnvLockfile.packageManager`."
    })
  )
) {
  /**
   * Decodes an encoded {@link PackageManagerLock} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PackageManagerLock)

  /**
   * Encodes a {@link PackageManagerLock} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PackageManagerLock)

  /**
   * Structural equivalence over two {@link PackageManagerLock} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PackageManagerLock)

  /**
   * Guards whether an unknown value is a {@link PackageManagerLock}.
   *
   * @category predicates
   */
  static readonly is = S.is(PackageManagerLock)
}

export declare namespace PackageManagerLock {
  /**
   * `PackageManagerLock` as it is encoded.
   *
   * @see {@link PackageManagerLock} for the schema that checks fields such as `name` and `specifier`
   * @category models
   */
  export interface Encoded {
    readonly name: "pnpm"
    readonly specifier: string
    readonly version: string
    readonly integrity: string
    readonly nativeIntegrity: { readonly [x: string]: string }
  }
}
