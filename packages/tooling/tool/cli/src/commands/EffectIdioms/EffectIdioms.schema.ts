/**
 * Schemas for the generated Effect module index: the needs a module answers,
 * one installed public module, and the index of every installed module that
 * answers at least one need.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import type * as SemVer from "effect/SemVer"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A need a program has that an installed Effect module answers, such as scheduling, resilience or storage; each need is one slice of the module index.
 *
 * @see {@link EffectNeed.Encoded} for the input alternatives including `"time"` and `"resilience"`
 * @category models
 */
// literal-case: typed on the command line (`beep effect-idioms lookup <need>`) and the names of the generated slice files
export const EffectNeed = LiteralKit([
  "time",
  "resilience",
  "concurrency",
  "caching",
  "collections",
  "mutable-state",
  "numbers",
  "text",
  "comparison",
  "streaming",
  "files-processes",
  "network",
  "storage",
  "config",
  "crypto",
  "observability",
  "cli",
  "ai",
  "distributed",
  "modeling",
  "wiring",
  "testing"
]).pipe(
  $I.annotate("EffectNeed", {
    description:
      "A need a program has that an installed Effect module answers, such as scheduling, resilience or storage; each need is one slice of the module index."
  })
)

export type EffectNeed = typeof EffectNeed.Type
export declare namespace EffectNeed {
  /**
   * The encoded form accepted by the `EffectNeed` schema.
   *
   * @see {@link EffectNeed} for the schema that distinguishes the cases including `"time"` and `"resilience"`
   * @category models
   */
  export type Encoded =
    | "time"
    | "resilience"
    | "concurrency"
    | "caching"
    | "collections"
    | "mutable-state"
    | "numbers"
    | "text"
    | "comparison"
    | "streaming"
    | "files-processes"
    | "network"
    | "storage"
    | "config"
    | "crypto"
    | "observability"
    | "cli"
    | "ai"
    | "distributed"
    | "modeling"
    | "wiring"
    | "testing"
}

/**
 * One public module of an installed Effect package: its import specifier, owning package and version, and the first sentence of its module documentation when it ships one.
 *
 * @see {@link EffectInstalledModule.Encoded} for fields such as `specifier` and `packageName`
 * @category models
 */
export class EffectInstalledModule extends S.Opaque<EffectInstalledModule, { readonly brand: unique symbol }>()(
  S.Struct({
    specifier: S.NonEmptyString.annotateKey({ description: "The public import specifier" }),
    packageName: S.NonEmptyString.annotateKey({ description: "The owning package" }),
    version: S.SemVer.annotateKey({ description: "The installed version of the owning package" }),
    summary: S.Option(S.String).annotateKey({ description: "The summary shipped with the module, if any" })
  }).pipe(
    $I.annotate("EffectInstalledModule", {
      description:
        "One public module of an installed Effect package: its import specifier, owning package and version, and the first sentence of its module documentation when it ships one."
    })
  )
) {}

export declare namespace EffectInstalledModule {
  /**
   * EffectInstalledModule in its encoded form.
   *
   * @see {@link EffectInstalledModule} for the schema that checks fields such as `specifier` and `packageName`
   * @category models
   */
  export interface Encoded {
    readonly specifier: string
    readonly packageName: string
    readonly version: SemVer.SemVer
    readonly summary: O.Option<string>
  }
}

/**
 * One row of the Effect module index: an installed module, the needs it answers, and the `@beep/*` workspace package that is the repo's chosen home for that need, when one is.
 *
 * @see {@link EffectModuleEntry.Encoded} for fields such as `specifier` and `packageName`
 * @see {@link EffectNeed} for the needs assigned to a module
 * @category models
 */
export class EffectModuleEntry extends S.Opaque<EffectModuleEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    specifier: S.NonEmptyString.annotateKey({ description: "The public import specifier" }),
    packageName: S.NonEmptyString.annotateKey({ description: "The owning package" }),
    version: S.SemVer.annotateKey({ description: "The installed version of the owning package" }),
    summary: S.Option(S.String).annotateKey({ description: "The summary shipped with the module, if any" }),
    needs: S.NonEmptyArray(EffectNeed.annotateKey({ description: "One need the module answers" })).annotateKey({
      description: "The needs this module answers"
    }),
    overlay: S.Option(S.NonEmptyString).annotateKey({
      description: "The workspace package wrapping this module, if any"
    })
  }).pipe(
    $I.annotate("EffectModuleEntry", {
      description:
        "One row of the Effect module index: an installed module, the needs it answers, and the `@beep/*` workspace package that is the repo's chosen home for that need, when one is."
    })
  )
) {}

export declare namespace EffectModuleEntry {
  /**
   * EffectModuleEntry in its encoded form.
   *
   * @see {@link EffectModuleEntry} for the schema that checks fields such as `specifier` and `packageName`
   * @category models
   */
  export interface Encoded {
    readonly specifier: string
    readonly packageName: string
    readonly version: SemVer.SemVer
    readonly summary: O.Option<string>
    readonly needs: A.NonEmptyReadonlyArray<EffectNeed.Encoded>
    readonly overlay: O.Option<string>
  }
}

/**
 * An installed module the index leaves out on purpose, with the one-line reason.
 *
 * @see {@link EffectModuleExclusion.Encoded} for the `specifier` and `reason` fields
 * @category models
 */
export class EffectModuleExclusion extends S.Opaque<EffectModuleExclusion, { readonly brand: unique symbol }>()(
  S.Struct({
    specifier: S.NonEmptyString.annotateKey({ description: "The public import specifier" }),
    reason: S.NonEmptyString.annotateKey({ description: "Why the module is excluded" })
  }).pipe(
    $I.annotate("EffectModuleExclusion", {
      description: "An installed module the index leaves out on purpose, with the one-line reason."
    })
  )
) {}

export declare namespace EffectModuleExclusion {
  /**
   * EffectModuleExclusion in its encoded form.
   *
   * @see {@link EffectModuleExclusion} for the schema that checks the `specifier` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly specifier: string
    readonly reason: string
  }
}

/**
 * Every installed Effect module the index lists, sorted by specifier, the modules it excludes, and the effect version they came from.
 *
 * @see {@link EffectModuleIndex.Encoded} for fields such as `effectVersion` and `modules`
 * @see {@link EffectModuleExclusion} for why a module can be omitted
 * @see {@link EffectModuleEntry} for the fields of a listed module
 * @category models
 */
export class EffectModuleIndex extends S.Opaque<EffectModuleIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    effectVersion: S.SemVer.annotateKey({ description: "The installed effect version" }),
    modules: S.Array(EffectModuleEntry).annotateKey({ description: "The listed modules in specifier order" }),
    excluded: S.Array(EffectModuleExclusion).annotateKey({ description: "The excluded modules in specifier order" })
  }).pipe(
    $I.annotate("EffectModuleIndex", {
      description:
        "Every installed Effect module the index lists, sorted by specifier, the modules it excludes, and the effect version they came from."
    })
  )
) {}

export declare namespace EffectModuleIndex {
  /**
   * EffectModuleIndex in its encoded form.
   *
   * @see {@link EffectModuleIndex} for the schema that checks fields such as `effectVersion` and `modules`
   * @category models
   */
  export interface Encoded {
    readonly effectVersion: SemVer.SemVer
    readonly modules: ReadonlyArray<EffectModuleEntry.Encoded>
    readonly excluded: ReadonlyArray<EffectModuleExclusion.Encoded>
  }
}

/**
 * Every public leaf module of the installed effect package and one entry per installed `@effect/*` catalog package, sorted by specifier, before any need is assigned.
 *
 * @see {@link EffectInstalledModules.Encoded} for the `effectVersion` and `modules` fields
 * @see {@link EffectInstalledModule} for the details recorded for each installed module
 * @category models
 */
export class EffectInstalledModules extends S.Opaque<EffectInstalledModules, { readonly brand: unique symbol }>()(
  S.Struct({
    effectVersion: S.SemVer.annotateKey({ description: "The installed effect version" }),
    modules: S.Array(EffectInstalledModule).annotateKey({ description: "The public modules found in node_modules" })
  }).pipe(
    $I.annotate("EffectInstalledModules", {
      description:
        "Every public leaf module of the installed effect package and one entry per installed `@effect/*` catalog package, sorted by specifier, before any need is assigned."
    })
  )
) {}

export declare namespace EffectInstalledModules {
  /**
   * EffectInstalledModules in its encoded form.
   *
   * @see {@link EffectInstalledModules} for the schema that checks the `effectVersion` and `modules` fields
   * @category models
   */
  export interface Encoded {
    readonly effectVersion: SemVer.SemVer
    readonly modules: ReadonlyArray<EffectInstalledModule.Encoded>
  }
}

/**
 * The curated tables the module index joins with what is installed: the needs of each listed module, the excluded modules with their reasons, and the `@beep/*` overlay of a listed module.
 *
 * @see {@link EffectModuleTables.Encoded} for fields such as `needs` and `exclusions`
 * @see {@link EffectInstalledModules} for the installed modules the tables must cover
 * @see {@link EffectModuleIndex} for the index built from the tables
 * @category models
 */
export class EffectModuleTables extends S.Opaque<EffectModuleTables, { readonly brand: unique symbol }>()(
  S.Struct({
    needs: S.Record(
      S.String,
      S.NonEmptyArray(EffectNeed.annotateKey({ description: "One need the module answers" })).annotateKey({
        description: "Needs assigned to an import specifier"
      })
    ).annotateKey({ description: "Modules to list, keyed by specifier" }),
    exclusions: S.Record(
      S.String,
      S.NonEmptyString.annotateKey({ description: "Why this module is excluded" })
    ).annotateKey({ description: "Exclusions keyed by specifier" }),
    overlay: S.Record(
      S.String,
      S.NonEmptyString.annotateKey({ description: "The wrapping workspace package name" })
    ).annotateKey({ description: "Workspace overlays keyed by specifier" })
  }).pipe(
    $I.annotate("EffectModuleTables", {
      description:
        "The curated tables the module index joins with what is installed: the needs of each listed module, the excluded modules with their reasons, and the `@beep/*` overlay of a listed module."
    })
  )
) {}

export declare namespace EffectModuleTables {
  /**
   * EffectModuleTables in its encoded form.
   *
   * @see {@link EffectModuleTables} for the schema that checks fields such as `needs` and `exclusions`
   * @category models
   */
  export interface Encoded {
    readonly needs: R.ReadonlyRecord<string, A.NonEmptyReadonlyArray<EffectNeed.Encoded>>
    readonly exclusions: R.ReadonlyRecord<string, string>
    readonly overlay: R.ReadonlyRecord<string, string>
  }
}

/** The installed effect manifest fields that determine its public modules. */
/**
 * What package.json gives one export: a path, `null` for a blocked one, or an object of conditions (effect 4.2's
 * types-only `./ui/html/*` exports), which names no runtime module and so has no target here.
 */
const ExportTarget = S.Union([S.String, S.Null, S.Record(S.String, S.String)]).pipe(
  S.decodeTo(S.Option(S.String), {
    decode: SchemaGetter.transform((target) => (P.isString(target) ? O.some(target) : O.none<string>())),
    encode: SchemaGetter.transform(O.getOrNull)
  })
)

/**
 * The installed effect version and public export map.
 *
 * @see {@link EffectRootManifest.Encoded} for the `version` and `exports` fields
 * @category models
 */
export class EffectRootManifest extends S.Opaque<EffectRootManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.SemVerFromString.annotateKey({ description: "The package version in package.json" }),
    exports: S.Record(
      S.String,
      ExportTarget.annotateKey({ description: "The target path, or no target for a blocked or types-only export" })
    ).annotateKey({ description: "Public export targets keyed by subpath or pattern" })
  }).pipe(
    $I.annotate("EffectRootManifest", {
      description: "The installed effect version and public export map."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(EffectRootManifest)
}
export declare namespace EffectRootManifest {
  /**
   * The encoded form accepted by the `EffectRootManifest` schema, with `version`, `exports`.
   *
   * @see {@link EffectRootManifest} for the schema that checks the `version` and `exports` fields
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly exports: R.ReadonlyRecord<string, string | null | R.ReadonlyRecord<string, string>>
  }
}

/**
 * The installed scoped package version, its optional description, and the os and cpu a platform binary names.
 *
 * **Details**
 *
 * The installed scoped package manifest fields used for its index entry.
 *
 * @see {@link EffectPackageManifest.Encoded} for fields such as `version` and `description`
 * @category models
 */
export class EffectPackageManifest extends S.Opaque<EffectPackageManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.SemVerFromString.annotateKey({ description: "The package version in package.json" }),
    description: S.String.pipe(
      S.annotateKey({ description: "The package description used when source has no summary" }),
      S.OptionFromOptionalKey
    ),
    os: S.Array(S.String).pipe(
      S.annotateKey({ description: "The operating systems a platform binary package installs on" }),
      S.OptionFromOptionalKey
    ),
    cpu: S.Array(S.String).pipe(
      S.annotateKey({ description: "The processor architectures a platform binary package installs on" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("EffectPackageManifest", {
      description:
        "The installed scoped package version, its optional description, and the os and cpu a platform binary names."
    })
  )
) {}
export declare namespace EffectPackageManifest {
  /**
   * The encoded form accepted by the `EffectPackageManifest` schema.
   *
   * @see {@link EffectPackageManifest} for the schema that checks fields such as `version` and `description`
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly description?: string
    readonly os?: ReadonlyArray<string>
    readonly cpu?: ReadonlyArray<string>
  }
}

/**
 * An exports-map pattern key, taken apart at its star
 *
 * **Details**
 *
 * An exports-map key with one `*`, taken apart: what comes before the star and what after.
 *
 * @see {@link ExportPatternParts.Encoded} for the `base` and `trailer` fields
 * @see {@link ExportPattern} for how the schema splits an export key
 * @category models
 */
export class ExportPatternParts extends S.Opaque<ExportPatternParts, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.String.pipe(S.annotateKey({ description: "The key before its star" })),
    trailer: S.String.pipe(S.annotateKey({ description: "The key after its star" }))
  }).pipe($I.annotate("ExportPatternParts", { description: "An exports-map pattern key, taken apart at its star" }))
) {}

export declare namespace ExportPatternParts {
  /**
   * The encoded value of `ExportPatternParts`, written out.
   *
   * @see {@link ExportPatternParts} for the schema that checks the `base` and `trailer` fields
   * @category models
   */
  export interface Encoded {
    readonly base: string
    readonly trailer: string
  }
}

/** A pattern key taken apart, once its one star is checked. */
const patternPartsOf = (key: string): ExportPatternParts.Encoded => {
  const [base, trailer = ""] = Str.split("*")(key)
  return { base, trailer }
}

/**
 * An exports-map pattern key, read for its base and trailer
 *
 * **Details**
 *
 * An exports-map key with exactly one `*` (`./*`, `./internal/*.js`), decoded into its base and trailer; encoded, the
 * key as written. A key with no star, or two, is an exact key, not one of these.
 *
 * **Example** (Splitting a wildcard export into its fixed parts)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ExportPattern } from "./EffectIdioms.schema.ts"
 *
 * const pattern = await Effect.runPromise(S.decodeEffect(ExportPattern)("./*.js"))
 * const fields = [pattern.base, pattern.trailer]
 * fields
 * // => ["./", ".js"]
 * ```
 *
 * @see {@link ExportPattern.Encoded} for the export pattern supplied as a string
 * @see {@link ExportPatternParts} for the parts returned by the decoder
 * @category models
 */
export const ExportPattern = S.String.check(
  S.isPattern(/^[^*]*\*[^*]*$/, { expected: "an exports key with exactly one star" })
).pipe(
  S.decodeTo(ExportPatternParts, {
    decode: SchemaGetter.transform(patternPartsOf),
    encode: SchemaGetter.transform(({ base, trailer }: ExportPatternParts.Encoded) => `${base}*${trailer}`)
  }),
  $I.annotate("ExportPattern", { description: "An exports-map pattern key, read for its base and trailer" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type ExportPattern = typeof ExportPattern.Type

export declare namespace ExportPattern {
  /**
   * The encoded value of `ExportPattern`, written out.
   *
   * @see {@link ExportPattern} for the schema that checks the export pattern supplied as a string
   * @category models
   */
  export type Encoded = string
}

const tableSpecifier = S.String.pipe(S.annotateKey({ description: "The import specifier the problem names" }))

/**
 * One way the curated tables disagree with what is installed
 *
 * **Details**
 *
 * One way the curated tables disagree with the installed modules: a module neither table places, a module both do, a
 * needs or exclusion key that is not installed, or an overlay key the index does not list.
 *
 * @see {@link TableProblem.Encoded} for the input alternatives including `Unplaced.Encoded` and `Doubled.Encoded`
 * @see {@link EffectInstalledModules} for the set of modules used for comparison
 * @see {@link EffectModuleTables} for the tables being checked
 * @category models
 */
export const TableProblem = S.TaggedUnion({
  Unplaced: { specifier: tableSpecifier },
  Doubled: { specifier: tableSpecifier },
  Stale: { specifier: tableSpecifier },
  StaleOverlay: { specifier: tableSpecifier }
}).pipe(
  $I.annotate("TableProblem", { description: "One way the curated tables disagree with what is installed" }),
  withStatics((schema) => ({
    /**
     * The line a table problem is said in.
     *
     * **Example** (A stale module's sentence)
     *
     * ```ts
     * import { TableProblem } from "./EffectIdioms.schema.ts"
     *
     * TableProblem.tableProblemSentence(TableProblem.cases.Stale.make({ specifier: "effect/Gone" }))
     * // => "stale: effect/Gone is not installed"
     * ```
     *
     * @category formatting
     */
    tableProblemSentence: schema.match({
      Unplaced: ({ specifier }) => `unplaced: ${specifier} is in neither the needs nor the exclusion table`,
      Doubled: ({ specifier }) => `doubled: ${specifier} is in both the needs and the exclusion table`,
      Stale: ({ specifier }) => `stale: ${specifier} is not installed`,
      StaleOverlay: ({ specifier }) => `stale overlay: ${specifier} is not a listed module`
    })
  }))
)

export type TableProblem = typeof TableProblem.Type

export declare namespace TableProblem {
  /**
   * Narrows `TableProblem` to records whose `_tag` is `"Unplaced"`. Read the decoded payload from `specifier`.
   *
   * @category models
   */
  export type Unplaced = Extract<TableProblem, { readonly _tag: "Unplaced" }>
  /**
   * The wire representation of the `Unplaced` case of `TableProblem` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unplaced {
    /**
     * The `Unplaced` case of `TableProblem` in its serialized form, with `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unplaced"
      readonly specifier: string
    }
  }
  /**
   * Narrows `TableProblem` to records whose `_tag` is `"Doubled"`. Read the decoded payload from `specifier`.
   *
   * @category models
   */
  export type Doubled = Extract<TableProblem, { readonly _tag: "Doubled" }>
  /**
   * The wire representation of the `Doubled` case of `TableProblem` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Doubled {
    /**
     * The `Doubled` case of `TableProblem` in its serialized form, with `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Doubled"
      readonly specifier: string
    }
  }
  /**
   * Narrows `TableProblem` to records whose `_tag` is `"Stale"`. Read the decoded payload from `specifier`.
   *
   * @category models
   */
  export type Stale = Extract<TableProblem, { readonly _tag: "Stale" }>
  /**
   * The wire representation of the `Stale` case of `TableProblem` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stale {
    /**
     * The `Stale` case of `TableProblem` in its serialized form, with `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stale"
      readonly specifier: string
    }
  }
  /**
   * Narrows `TableProblem` to records whose `_tag` is `"StaleOverlay"`. Read the decoded payload from `specifier`.
   *
   * @category models
   */
  export type StaleOverlay = Extract<TableProblem, { readonly _tag: "StaleOverlay" }>
  /**
   * The wire representation of the `StaleOverlay` case of `TableProblem` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StaleOverlay {
    /**
     * The `StaleOverlay` case of `TableProblem` in its serialized form, with `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StaleOverlay"
      readonly specifier: string
    }
  }
  /**
   * The encoded form accepted by the `TableProblem` schema.
   *
   * @see {@link TableProblem} for the schema that distinguishes the cases including `Unplaced.Encoded` and `Doubled.Encoded`
   * @category models
   */
  export type Encoded = Unplaced.Encoded | Doubled.Encoded | Stale.Encoded | StaleOverlay.Encoded
}
