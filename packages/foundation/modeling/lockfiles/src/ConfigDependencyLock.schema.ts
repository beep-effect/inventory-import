/**
 * One config dependency a `pnpm-lock.yaml` records, with the integrity its env preamble records for it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * One config dependency a `pnpm-lock.yaml` records, with the integrity pnpm recorded for it — read from the lockfile's env preamble by `PnpmEnvLockfile.configDependencies`.
 *
 * **Details**
 *
 * pnpm 11 and 12 record each `configDependencies` entry of `pnpm-workspace.yaml` as the root importer's
 * `configDependencies` in the env preamble document, and its integrity in the preamble's `packages:` section. A
 * workspace that writes its `configDependencies` as bare versions keeps the integrity only here, which makes the
 * lockfile the checksum store for its config dependencies, as it is for `PackageManagerLock`.
 *
 * - `name` — the config dependency's package name.
 * - `specifier` — the specifier pnpm recorded, verbatim. pnpm records the bare version even when `pnpm-workspace.yaml`
 *   declares the legacy inline `<version>+<integrity>` form.
 * - `version` — the exact version pnpm resolved the specifier to.
 * - `integrity` — the SRI integrity (`sha512-<base64>`) of `<name>@<version>`.
 *
 * **Example** (Inspect a config dependency checksum)
 *
 * ```ts
 * import { ConfigDependencyLock } from "@beep/lockfiles/ConfigDependencyLock"
 *
 * const dependency = ConfigDependencyLock.make({
 *   name: "@acme/config",
 *   specifier: "1.0.0",
 *   version: "1.0.0",
 *   integrity: "sha512-YWJj"
 * })
 * dependency.integrity // => "sha512-YWJj"
 * ```
 *
 * @see {@link ConfigDependencyLock.Encoded} for fields such as `name` and `specifier`
 * @category models
 */
export class ConfigDependencyLock extends S.Opaque<ConfigDependencyLock, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({
        description: "Config dependency package recorded in the pnpm lockfile's env preamble."
      })
    ),
    specifier: S.String.pipe(
      S.annotateKey({
        description:
          "Config dependency specifier recorded verbatim by pnpm, without the legacy inline integrity suffix."
      })
    ),
    version: S.String.pipe(
      S.annotateKey({
        description: "Exact config dependency version resolved by pnpm."
      })
    ),
    integrity: S.String.pipe(
      S.annotateKey({
        description: "SRI checksum recorded in the env preamble for the resolved config dependency package."
      })
    )
  }).pipe(
    $I.annotate("ConfigDependencyLock", {
      description:
        "One config dependency a `pnpm-lock.yaml` records, with the integrity pnpm recorded for it — read from the lockfile's env preamble by `PnpmEnvLockfile.configDependencies`."
    })
  )
) {
  /**
   * Decodes an encoded {@link ConfigDependencyLock} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ConfigDependencyLock)

  /**
   * Encodes a {@link ConfigDependencyLock} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ConfigDependencyLock)

  /**
   * Structural equivalence over two {@link ConfigDependencyLock} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(ConfigDependencyLock)

  /**
   * Guards whether an unknown value is a {@link ConfigDependencyLock}.
   *
   * @category predicates
   */
  static readonly is = S.is(ConfigDependencyLock)
}

export declare namespace ConfigDependencyLock {
  /**
   * `ConfigDependencyLock` as it is encoded.
   *
   * @see {@link ConfigDependencyLock} for the schema that checks fields such as `name` and `specifier`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly specifier: string
    readonly version: string
    readonly integrity: string
  }
}
