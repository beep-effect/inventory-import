/**
 * One workspace importer's declared dependencies, keyed by its root-relative path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { ImporterDependency } from "./ImporterDependency.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One workspace importer's declared dependencies, as the lockfile records them.
 *
 * **Details**
 *
 * - `path` — the importer path relative to the workspace root, `"."` for the root package (never empty). This is the
 *   stable join key: `Lockfile#importer` looks importers up by it, and `Lockfile#withImporterNames` leaves importers
 *   untouched because the path — not a package name — keys them.
 * - `dependencies` — each declared dependency as an {@link ImporterDependency}.
 *
 * Populated by the pnpm, bun and npm parsers. yarn does not record importers, so a yarn lockfile always yields an empty
 * `importers` array.
 *
 * **Example** (Construct the root importer)
 *
 * ```ts
 * import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
 *
 * const importer = LockfileImporter.make({ path: ".", dependencies: [] })
 * importer.path // => "."
 * ```
 *
 * @see {@link LockfileImporter.Encoded} for the `path` and `dependencies` fields
 * @category models
 */
export class LockfileImporter extends S.Class<LockfileImporter, { readonly brand: unique symbol }>(
  $I.id("LockfileImporter")
)(
  {
    path: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Importer path relative to the workspace root, with `.` identifying the root package."
      })
    ),
    dependencies: S.Array(ImporterDependency).pipe(
      S.annotateKey({
        description:
          "Dependencies declared by this importer across its runtime, development, peer and optional sections."
      })
    )
  },
  {
    description: "One workspace importer's declared dependencies, as the lockfile records them."
  }
) {
  /**
   * Decodes an encoded {@link LockfileImporter} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(LockfileImporter)

  /**
   * Decodes an unknown value into a {@link LockfileImporter} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(LockfileImporter)

  /**
   * Encodes a {@link LockfileImporter} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LockfileImporter)

  /**
   * Structural equivalence over two {@link LockfileImporter} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LockfileImporter)

  /**
   * Guards whether an unknown value is a {@link LockfileImporter}.
   *
   * @category predicates
   */
  static readonly is = S.is(LockfileImporter)

  /**
   * The first declared dependency with the given name, in section order (`dependencies`, `devDependencies`,
   * `peerDependencies`, `optionalDependencies`).
   *
   * **Example** (Look up a declared dependency)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
   *
   * const importer = LockfileImporter.make({ path: ".", dependencies: [] })
   * O.isNone(importer.dependency("effect")) // => true
   * ```
   *
   * @category getters
   */
  dependency(name: string): O.Option<ImporterDependency> {
    return A.findFirst(this.dependencies, (dependency) => dependency.name === name)
  }
}

export declare namespace LockfileImporter {
  /**
   * `LockfileImporter` as it is encoded.
   *
   * @see {@link LockfileImporter} for the schema that checks the `path` and `dependencies` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly dependencies: ReadonlyArray<ImporterDependency.Encoded>
  }
}
