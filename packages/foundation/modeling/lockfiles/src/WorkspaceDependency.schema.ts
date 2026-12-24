/**
 * A directed dependency edge between two workspace packages, as the lockfile records it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DependencyField } from "@beep/npm-spec/DependencySection"

import { $I } from "./internal/identity.ts"

/**
 * A directed dependency edge between two workspace packages as recorded in the lockfile.
 *
 * **Details**
 *
 * - `from` — the workspace package declaring the dependency. For pnpm this is the importer path until
 *   `Lockfile#withImporterNames` rewrites it.
 * - `to` — the workspace package depended upon.
 * - `depType` — which dependency map holds the edge, spelled with `DependencyField`.
 * - `constraint` — the declared specifier (for example `"workspace:*"`, `"^1.0.0"`).
 *
 * **Example** (Construct a workspace dependency edge)
 *
 * ```ts
 * import { WorkspaceDependency } from "@beep/lockfiles/WorkspaceDependency"
 *
 * const edge = WorkspaceDependency.make({
 *   from: "@acme/app",
 *   to: "@acme/lib",
 *   depType: "dependencies",
 *   constraint: "workspace:*"
 * })
 * edge.constraint // => "workspace:*"
 * ```
 *
 * @see {@link WorkspaceDependency.Encoded} for fields such as `from` and `to`
 * @see {@link DependencyField} for the manifest section that introduced the dependency
 * @category models
 */
export class WorkspaceDependency extends S.Class<WorkspaceDependency, { readonly brand: unique symbol }>(
  $I.id("WorkspaceDependency")
)(
  {
    from: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "Workspace package declaring the dependency; pnpm initially uses its importer path until rewritten with its manifest name."
      })
    ),
    to: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Workspace package depended upon by the declaring package."
      })
    ),
    depType: DependencyField.pipe(
      S.annotateKey({
        description: "Dependency section containing this workspace edge, such as `dependencies` or `devDependencies`."
      })
    ),
    constraint: S.String.pipe(
      S.annotateKey({
        description: "Declared dependency specifier for this workspace edge, such as `workspace:*` or `^1.0.0`."
      })
    )
  },
  {
    description: "A directed dependency edge between two workspace packages as recorded in the lockfile."
  }
) {
  /**
   * Decodes an encoded {@link WorkspaceDependency} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(WorkspaceDependency)

  /**
   * Decodes an unknown value into a {@link WorkspaceDependency} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(WorkspaceDependency)

  /**
   * Encodes a {@link WorkspaceDependency} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(WorkspaceDependency)

  /**
   * Structural equivalence over two {@link WorkspaceDependency} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(WorkspaceDependency)

  /**
   * Guards whether an unknown value is a {@link WorkspaceDependency}.
   *
   * @category predicates
   */
  static readonly is = S.is(WorkspaceDependency)

  /**
   * This edge with its endpoints renamed, keeping its section and constraint.
   *
   * **Example** (Rename both ends of an edge)
   *
   * ```ts
   * import { WorkspaceDependency } from "@beep/lockfiles/WorkspaceDependency"
   *
   * const edge = WorkspaceDependency.make({
   *   from: "packages/app",
   *   to: "packages/lib",
   *   depType: "dependencies",
   *   constraint: "workspace:*"
   * })
   * edge.withEndpoints({ from: "@acme/app", to: "@acme/lib" }).to // => "@acme/lib"
   * ```
   *
   * @category combinators
   */
  withEndpoints(endpoints: { readonly from: string; readonly to: string }): WorkspaceDependency {
    return endpoints.from === this.from && endpoints.to === this.to
      ? this
      : WorkspaceDependency.make({
          from: endpoints.from,
          to: endpoints.to,
          depType: this.depType,
          constraint: this.constraint
        })
  }
}

export declare namespace WorkspaceDependency {
  /**
   * `WorkspaceDependency` as it is encoded.
   *
   * @see {@link WorkspaceDependency} for the schema that checks fields such as `from` and `to`
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly to: string
    readonly depType: DependencyField.Encoded
    readonly constraint: string
  }
}
