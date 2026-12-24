/**
 * Schemas and constants for generated package-local Oxlint boundary overrides and live refresh state.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The package folder relative to the repository root piloted for generated Oxlint boundary overrides.
 *
 * @category constants
 */
export const catalogDomainPackageDir = "packages/catalog/domain"

/**
 * The generated Oxlint configuration path relative to the repository root for `@inventory/catalog-domain`.
 *
 * @category constants
 */
export const catalogDomainConfigFile = "packages/catalog/domain/.oxlintrc.json"

/**
 * The diagnostic message attached to restricted package patterns generated from the boundary law.
 *
 * @category constants
 */
export const catalogDomainRuleMessage =
  "Denied by workspace boundary law (packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts)."

const outcomeFields = {
  file: S.String.pipe(S.annotateKey({ description: "Generated Oxlint config path relative to repository root" })),
  deniedCount: S.Natural.pipe(S.annotateKey({ description: "Number of denied workspace package names emitted" })),
  elapsed: S.DurationFromMillis.pipe(S.annotateKey({ description: "Time taken to compute and sync the override" }))
}

/**
 * Result of synchronizing the catalog-domain Oxlint boundary override on disk
 *
 * @see {@link BoundaryOverrideSyncOutcome.Encoded} for the input alternatives including `Created.Encoded` and `Updated.Encoded`
 * @category models
 */
export const BoundaryOverrideSyncOutcome = S.TaggedUnion({
  Created: outcomeFields,
  Updated: outcomeFields,
  Unchanged: outcomeFields
}).pipe(
  $I.annotate("BoundaryOverrideSyncOutcome", {
    description: "Result of synchronizing the catalog-domain Oxlint boundary override on disk"
  }),
  withStatics((schema) => ({
    /**
     * Whether synchronization wrote new bytes to disk (`Created` or `Updated`).
     *
     * @category predicates
     */
    changed: schema.match({
      Created: () => true,
      Updated: () => true,
      Unchanged: () => false
    }),
    /**
     * Formats the synchronization outcome as one CLI output line.
     *
     * @category formatting
     */
    syncSentence: schema.match({
      Created: ({ file, deniedCount, elapsed }): Line =>
        out(
          `lint boundaries sync: created ${file} (${deniedCount} denied packages, ${Math.round(Duration.toMillis(elapsed))} ms)`
        ),
      Updated: ({ file, deniedCount, elapsed }): Line =>
        out(
          `lint boundaries sync: updated ${file} (${deniedCount} denied packages, ${Math.round(Duration.toMillis(elapsed))} ms)`
        ),
      Unchanged: ({ file, deniedCount, elapsed }): Line =>
        out(
          `lint boundaries sync OK  ${file} unchanged (${deniedCount} denied packages, ${Math.round(Duration.toMillis(elapsed))} ms)`
        )
    })
  }))
)

export type BoundaryOverrideSyncOutcome = typeof BoundaryOverrideSyncOutcome.Type

export declare namespace BoundaryOverrideSyncOutcome {
  /**
   * Narrows `BoundaryOverrideSyncOutcome` to records whose `_tag` is `"Created"`.
   *
   * @category models
   */
  export type Created = Extract<BoundaryOverrideSyncOutcome, { readonly _tag: "Created" }>
  /**
   * The wire representation of the `Created` case of `BoundaryOverrideSyncOutcome`.
   *
   * @category models
   */
  export namespace Created {
    /**
     * The `Created` case of `BoundaryOverrideSyncOutcome` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Created"
      readonly file: string
      readonly deniedCount: number
      readonly elapsed: number
    }
  }
  /**
   * Narrows `BoundaryOverrideSyncOutcome` to records whose `_tag` is `"Updated"`.
   *
   * @category models
   */
  export type Updated = Extract<BoundaryOverrideSyncOutcome, { readonly _tag: "Updated" }>
  /**
   * The wire representation of the `Updated` case of `BoundaryOverrideSyncOutcome`.
   *
   * @category models
   */
  export namespace Updated {
    /**
     * The `Updated` case of `BoundaryOverrideSyncOutcome` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Updated"
      readonly file: string
      readonly deniedCount: number
      readonly elapsed: number
    }
  }
  /**
   * Narrows `BoundaryOverrideSyncOutcome` to records whose `_tag` is `"Unchanged"`.
   *
   * @category models
   */
  export type Unchanged = Extract<BoundaryOverrideSyncOutcome, { readonly _tag: "Unchanged" }>
  /**
   * The wire representation of the `Unchanged` case of `BoundaryOverrideSyncOutcome`.
   *
   * @category models
   */
  export namespace Unchanged {
    /**
     * The `Unchanged` case of `BoundaryOverrideSyncOutcome` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchanged"
      readonly file: string
      readonly deniedCount: number
      readonly elapsed: number
    }
  }
  /**
   * The encoded form accepted by the `BoundaryOverrideSyncOutcome` schema.
   *
   * @see {@link BoundaryOverrideSyncOutcome} for the schema that distinguishes the cases including `Created.Encoded` and `Updated.Encoded`
   * @category models
   */
  export type Encoded = Created.Encoded | Updated.Encoded | Unchanged.Encoded
}

/**
 * Classification-relevant fields of one workspace manifest
 *
 * @see {@link BoundaryManifestEntry.Encoded} for fields such as `dir` and `name`
 * @category models
 */
export class BoundaryManifestEntry extends S.Opaque<BoundaryManifestEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String.pipe(S.annotateKey({ description: "Workspace folder path relative to the repository root" })),
    name: S.String.pipe(
      S.annotateKey({ description: "Package name from package.json, when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    family: S.String.pipe(
      S.annotateKey({ description: "Beep family classification from package.json, when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    context: S.String.pipe(
      S.annotateKey({ description: "Beep bounded context name from package.json, when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    layer: S.String.pipe(
      S.annotateKey({ description: "Beep architectural layer from package.json, when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("BoundaryManifestEntry", { description: "Classification-relevant fields of one workspace manifest" })
  )
) {}

export declare namespace BoundaryManifestEntry {
  /**
   * The encoded value of `BoundaryManifestEntry`, written out.
   *
   * @see {@link BoundaryManifestEntry} for the schema that checks fields such as `dir` and `name`
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly name?: string
    readonly family?: string
    readonly context?: string
    readonly layer?: string
  }
}

/**
 * Canonical workspace inventory snapshot used to detect manifest changes relevant to boundary overrides
 *
 * @see {@link BoundaryManifestSnapshot.Encoded} for the `rootWorkspaces` and `packages` fields
 * @see {@link BoundaryManifestEntry} for the fields recorded for each package
 * @category models
 */
export class BoundaryManifestSnapshot extends S.Opaque<BoundaryManifestSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    rootWorkspaces: S.Array(S.String).pipe(
      S.annotateKey({ description: "Sorted workspace patterns declared by the root package.json" })
    ),
    packages: S.Array(BoundaryManifestEntry).pipe(
      S.annotateKey({ description: "Sorted classification-relevant entries for all discovered workspaces" })
    )
  }).pipe(
    $I.annotate("BoundaryManifestSnapshot", {
      description:
        "Canonical workspace inventory snapshot used to detect manifest changes relevant to boundary overrides"
    })
  )
) {
  /** Structural equivalence between two manifest snapshots. */
  static readonly equals = S.toEquivalence(BoundaryManifestSnapshot)
}

export declare namespace BoundaryManifestSnapshot {
  /**
   * The encoded value of `BoundaryManifestSnapshot`, written out.
   *
   * @see {@link BoundaryManifestSnapshot} for the schema that checks the `rootWorkspaces` and `packages` fields
   * @category models
   */
  export interface Encoded {
    readonly rootWorkspaces: ReadonlyArray<string>
    readonly packages: ReadonlyArray<BoundaryManifestEntry.Encoded>
  }
}

/**
 * Outcome of handling one file-change event in the boundary-override refresh controller
 *
 * @see {@link BoundaryRefreshResult.Encoded} for the input alternatives including `IgnoredPath.Encoded` and `ManifestUnchanged.Encoded`
 * @see {@link BoundaryOverrideSyncOutcome} for the result of synchronizing the configuration
 * @category models
 */
export const BoundaryRefreshResult = S.TaggedUnion({
  IgnoredPath: {
    path: S.String.pipe(S.annotateKey({ description: "Repository-relative path that is not a boundary manifest" }))
  },
  ManifestUnchanged: {
    path: S.String.pipe(
      S.annotateKey({ description: "Manifest path whose classification-relevant state did not change" })
    )
  },
  ConfigUnchanged: {
    path: S.String.pipe(S.annotateKey({ description: "Manifest path whose change produced identical config bytes" })),
    outcome: BoundaryOverrideSyncOutcome.pipe(
      S.annotateKey({ description: "Synchronization outcome confirming config bytes were unchanged" })
    )
  },
  ConfigUpdated: {
    path: S.String.pipe(S.annotateKey({ description: "Manifest path that triggered an override config change" })),
    outcome: BoundaryOverrideSyncOutcome.pipe(
      S.annotateKey({ description: "Synchronization outcome written to disk" })
    ),
    notified: S.Boolean.pipe(
      S.annotateKey({ description: "Whether an LSP configuration-change notification was sent" })
    )
  },
  SkippedUnreadable: {
    path: S.String.pipe(S.annotateKey({ description: "Manifest path whose JSON was temporarily unreadable" })),
    reason: S.String.pipe(S.annotateKey({ description: "Read or decode error summary" }))
  }
}).pipe(
  $I.annotate("BoundaryRefreshResult", {
    description: "Outcome of handling one file-change event in the boundary-override refresh controller"
  })
)

export type BoundaryRefreshResult = typeof BoundaryRefreshResult.Type

export declare namespace BoundaryRefreshResult {
  /**
   * Narrows `BoundaryRefreshResult` to records whose `_tag` is `"IgnoredPath"`.
   *
   * @category models
   */
  export type IgnoredPath = Extract<BoundaryRefreshResult, { readonly _tag: "IgnoredPath" }>
  /**
   * The wire representation of the `IgnoredPath` case of `BoundaryRefreshResult`.
   *
   * @category models
   */
  export namespace IgnoredPath {
    /**
     * The `IgnoredPath` case of `BoundaryRefreshResult` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "IgnoredPath"
      readonly path: string
    }
  }
  /**
   * Narrows `BoundaryRefreshResult` to records whose `_tag` is `"ManifestUnchanged"`.
   *
   * @category models
   */
  export type ManifestUnchanged = Extract<BoundaryRefreshResult, { readonly _tag: "ManifestUnchanged" }>
  /**
   * The wire representation of the `ManifestUnchanged` case of `BoundaryRefreshResult`.
   *
   * @category models
   */
  export namespace ManifestUnchanged {
    /**
     * The `ManifestUnchanged` case of `BoundaryRefreshResult` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ManifestUnchanged"
      readonly path: string
    }
  }
  /**
   * Narrows `BoundaryRefreshResult` to records whose `_tag` is `"ConfigUnchanged"`.
   *
   * @category models
   */
  export type ConfigUnchanged = Extract<BoundaryRefreshResult, { readonly _tag: "ConfigUnchanged" }>
  /**
   * The wire representation of the `ConfigUnchanged` case of `BoundaryRefreshResult`.
   *
   * @category models
   */
  export namespace ConfigUnchanged {
    /**
     * The `ConfigUnchanged` case of `BoundaryRefreshResult` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfigUnchanged"
      readonly path: string
      readonly outcome: BoundaryOverrideSyncOutcome.Encoded
    }
  }
  /**
   * Narrows `BoundaryRefreshResult` to records whose `_tag` is `"ConfigUpdated"`.
   *
   * @category models
   */
  export type ConfigUpdated = Extract<BoundaryRefreshResult, { readonly _tag: "ConfigUpdated" }>
  /**
   * The wire representation of the `ConfigUpdated` case of `BoundaryRefreshResult`.
   *
   * @category models
   */
  export namespace ConfigUpdated {
    /**
     * The `ConfigUpdated` case of `BoundaryRefreshResult` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfigUpdated"
      readonly path: string
      readonly outcome: BoundaryOverrideSyncOutcome.Encoded
      readonly notified: boolean
    }
  }
  /**
   * Narrows `BoundaryRefreshResult` to records whose `_tag` is `"SkippedUnreadable"`.
   *
   * @category models
   */
  export type SkippedUnreadable = Extract<BoundaryRefreshResult, { readonly _tag: "SkippedUnreadable" }>
  /**
   * The wire representation of the `SkippedUnreadable` case of `BoundaryRefreshResult`.
   *
   * @category models
   */
  export namespace SkippedUnreadable {
    /**
     * The `SkippedUnreadable` case of `BoundaryRefreshResult` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SkippedUnreadable"
      readonly path: string
      readonly reason: string
    }
  }
  /**
   * The encoded form accepted by the `BoundaryRefreshResult` schema.
   *
   * @see {@link BoundaryRefreshResult} for the schema that distinguishes the cases including `IgnoredPath.Encoded` and `ManifestUnchanged.Encoded`
   * @category models
   */
  export type Encoded =
    | IgnoredPath.Encoded
    | ManifestUnchanged.Encoded
    | ConfigUnchanged.Encoded
    | ConfigUpdated.Encoded
    | SkippedUnreadable.Encoded
}

/**
 * Details of an override config file change passed to an LSP notification callback
 *
 * @see {@link BoundaryConfigChange.Encoded} for fields such as `file` and `uri`
 * @category models
 */
export class BoundaryConfigChange extends S.Opaque<BoundaryConfigChange, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "Generated config file path relative to repository root" })),
    uri: S.String.pipe(S.annotateKey({ description: "File URI of the generated config file" })),
    created: S.Boolean.pipe(S.annotateKey({ description: "Whether the file was newly created rather than updated" })),
    deniedCount: S.Natural.pipe(S.annotateKey({ description: "Number of denied package names in the new config" }))
  }).pipe(
    $I.annotate("BoundaryConfigChange", {
      description: "Details of an override config file change passed to an LSP notification callback"
    })
  )
) {}

export declare namespace BoundaryConfigChange {
  /**
   * The encoded value of `BoundaryConfigChange`, written out.
   *
   * @see {@link BoundaryConfigChange} for the schema that checks fields such as `file` and `uri`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly uri: string
    readonly created: boolean
    readonly deniedCount: number
  }
}
