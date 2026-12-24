/**
 * A command-line tool to resolve: its name, how to learn its version, where it must be found, and what to do when its
 * global and project-local copies disagree.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { getSomesStruct } from "@beep/utils/Option"

import { $I } from "./internal/identity.ts"

/**
 * Where a tool must be found for a resolution to succeed: anywhere, globally, project-locally, or in both places.
 *
 * **Example** (Require a project-local copy)
 *
 * ```ts
 * import { ToolSource } from "@beep/commands/Tool"
 *
 * ToolSource.Enum.Local
 * // => "Local"
 * ```
 *
 * @see {@link ToolSource.Encoded} for the input alternatives including `"Any"` and `"Global"`
 * @category models
 */
export const ToolSource = LiteralKit(["Any", "Global", "Local", "Both"]).pipe(
  $I.annotate("ToolSource", {
    description:
      "Where a tool must be found for a resolution to succeed: anywhere, globally, project-locally, or in both places."
  })
)

export type ToolSource = typeof ToolSource.Type

export declare namespace ToolSource {
  /**
   * {@link ToolSource} as it is encoded.
   *
   * @see {@link ToolSource} for the schema that distinguishes the cases including `"Any"` and `"Global"`
   * @category models
   */
  export type Encoded = "Any" | "Global" | "Local" | "Both"
}

/**
 * What to do when the global and project-local copies report different versions.
 *
 * **Example** (Refuse a version mismatch)
 *
 * ```ts
 * import { MismatchPolicy } from "@beep/commands/Tool"
 *
 * MismatchPolicy.is.Fail("Fail")
 * // => true
 * ```
 *
 * @see {@link MismatchPolicy.Encoded} for the input alternatives including `"PreferLocal"` and `"PreferGlobal"`
 * @category models
 */
export const MismatchPolicy = LiteralKit(["PreferLocal", "PreferGlobal", "Fail"]).pipe(
  $I.annotate("MismatchPolicy", {
    description: "What to do when the global and project-local copies report different versions."
  })
)

export type MismatchPolicy = typeof MismatchPolicy.Type

export declare namespace MismatchPolicy {
  /**
   * {@link MismatchPolicy} as it is encoded.
   *
   * @see {@link MismatchPolicy} for the schema that distinguishes the cases including `"PreferLocal"` and `"PreferGlobal"`
   * @category models
   */
  export type Encoded = "PreferLocal" | "PreferGlobal" | "Fail"
}

/**
 * Ask the tool for its version with a flag and read the answer out of stdout.
 *
 * **Details**
 *
 * `flag` is split on spaces into arguments. `pattern` is a regular-expression source whose first capture group is the
 * version; without one, the first `major.minor.patch` in the output is read.
 *
 * **Example** (Probe with a custom pattern)
 *
 * ```ts
 * import { VersionFlag } from "@beep/commands/Tool"
 *
 * VersionFlag.make({ flag: "version", pattern: "v(\\d+)" }).flag
 * // => "version"
 * ```
 *
 * @see {@link VersionFlag.Encoded} for fields such as `_tag` and `flag`
 * @category models
 */
export class VersionFlag extends S.Opaque<VersionFlag, { readonly brand: unique symbol }>()(
  S.TaggedStruct("VersionFlag", {
    flag: S.String.pipe(
      S.annotateKey({ description: 'The flag to pass, e.g. `"--version"`. Split on spaces into argv.' })
    ),
    pattern: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "A regular-expression source whose **first capture group** is the version." })
    )
  }).pipe(
    $I.annotate("VersionFlag", {
      description: "Ask the tool for its version with a flag and read the answer out of stdout."
    })
  )
) {}

export declare namespace VersionFlag {
  /**
   * {@link VersionFlag} as it is encoded.
   *
   * @see {@link VersionFlag} for the schema that checks fields such as `_tag` and `flag`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionFlag"
    readonly flag: string
    readonly pattern?: string
  }
}

/**
 * Ask the tool for JSON and read the version from a dotted path within it.
 *
 * **Example** (Probe a JSON report)
 *
 * ```ts
 * import { VersionJson } from "@beep/commands/Tool"
 *
 * VersionJson.make({ flag: "info --json", path: "deno.version" }).path
 * // => "deno.version"
 * ```
 *
 * @see {@link VersionJson.Encoded} for fields such as `_tag` and `flag`
 * @category models
 */
export class VersionJson extends S.Opaque<VersionJson, { readonly brand: unique symbol }>()(
  S.TaggedStruct("VersionJson", {
    flag: S.String.pipe(
      S.annotateKey({ description: 'The flag(s) to pass, e.g. `"info --json"`. Split on spaces into argv.' })
    ),
    path: S.String.pipe(S.annotateKey({ description: 'Dotted path to the version, e.g. `"deno.version"`.' }))
  }).pipe(
    $I.annotate("VersionJson", {
      description: "Ask the tool for JSON and read the version from a dotted path within it."
    })
  )
) {}

export declare namespace VersionJson {
  /**
   * {@link VersionJson} as it is encoded.
   *
   * @see {@link VersionJson} for the schema that checks fields such as `_tag` and `flag`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionJson"
    readonly flag: string
    readonly path: string
  }
}

/**
 * Do not ask for a version; presence is the only question.
 *
 * **Example** (Probe for presence only)
 *
 * ```ts
 * import { VersionNone, VersionProbe } from "@beep/commands/Tool"
 *
 * VersionProbe.guards.VersionNone(VersionNone.make({}))
 * // => true
 * ```
 *
 * @see {@link VersionNone.Encoded} for the `_tag` field
 * @category models
 */
export class VersionNone extends S.Opaque<VersionNone, { readonly brand: unique symbol }>()(
  S.TaggedStruct("VersionNone", {}).pipe(
    $I.annotate("VersionNone", { description: "Do not ask for a version; presence is the only question." })
  )
) {}

export declare namespace VersionNone {
  /**
   * {@link VersionNone} as it is encoded.
   *
   * @see {@link VersionNone} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionNone"
  }
}

/**
 * How to learn a tool's version.
 *
 * **Example** (Tell a presence-only probe)
 *
 * ```ts
 * import { VersionNone, VersionProbe } from "@beep/commands/Tool"
 *
 * VersionProbe.guards.VersionNone(VersionNone.make({}))
 * // => true
 * ```
 *
 * @see {@link VersionProbe.Encoded} for the input alternatives including `VersionFlag.Encoded` and `VersionJson.Encoded`
 * @category models
 */
export const VersionProbe = S.Union([VersionFlag, VersionJson, VersionNone]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("VersionProbe", { description: "How to learn a tool's version." })
)

export type VersionProbe = typeof VersionProbe.Type

export declare namespace VersionProbe {
  /**
   * {@link VersionProbe} as it is encoded.
   *
   * @see {@link VersionProbe} for the schema that distinguishes the cases including `VersionFlag.Encoded` and `VersionJson.Encoded`
   * @category models
   */
  export type Encoded = VersionFlag.Encoded | VersionJson.Encoded | VersionNone.Encoded
}

/** What {@link Tool.named} may set beside the name: the version probe, the source and the mismatch policy. */
interface ToolOverrides {
  readonly version?: VersionProbe | undefined
  readonly source?: ToolSource | undefined
  readonly onMismatch?: MismatchPolicy | undefined
}

/**
 * A CLI tool to resolve, and the constraints resolution must satisfy.
 *
 * **Details**
 *
 * Built without the optional fields, a tool asks `--version`, may be found anywhere, and prefers its project-local
 * copy when the two disagree.
 *
 * **Example** (Describe a tool)
 *
 * ```ts
 * import { Tool } from "@beep/commands/Tool"
 *
 * Tool.make({ name: "biome" }).source
 * // => "Any"
 * ```
 *
 * @see {@link Tool.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class Tool extends S.Opaque<Tool, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: 'The executable name, e.g. `"biome"`.' })),
    version: VersionProbe.pipe(
      S.withConstructorDefault(Effect.sync(() => VersionFlag.make({ flag: "--version" }))),
      S.annotateKey({ description: "How to learn its version." })
    ),
    source: ToolSource.pipe(
      S.withConstructorDefault(Effect.succeed(ToolSource.Enum.Any)),
      S.annotateKey({ description: "Where it must be found." })
    ),
    onMismatch: MismatchPolicy.pipe(
      S.withConstructorDefault(Effect.succeed(MismatchPolicy.Enum.PreferLocal)),
      S.annotateKey({ description: "What to do when the two locations disagree on the version." })
    )
  }).pipe($I.annotate("Tool", { description: "A CLI tool to resolve, and the constraints resolution must satisfy." }))
) {
  /**
   * A tool by its name, with any of its other fields set.
   *
   * @category constructors
   */
  static readonly named: {
    /**
     * Data-first: the name, then the overrides.
     *
     * **Example** (Name a tool that must be project-local)
     *
     * ```ts
     * import { Tool } from "@beep/commands/Tool"
     *
     * Tool.named("biome", { source: "Local" }).source
     * // => "Local"
     * ```
     */
    (name: string, overrides?: ToolOverrides): Tool
    /**
     * Data-last: the overrides first, the name after.
     *
     * **Example** (Name a tool in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { Tool } from "@beep/commands/Tool"
     *
     * pipe("biome", Tool.named({ onMismatch: "Fail" })).onMismatch
     * // => "Fail"
     * ```
     */
    (overrides?: ToolOverrides): (name: string) => Tool
  } = dual(
    (args) => P.isString(args[0]),
    (name: string, overrides?: ToolOverrides): Tool =>
      Tool.make({
        name,
        ...getSomesStruct({
          version: O.fromNullishOr(overrides?.version),
          source: O.fromNullishOr(overrides?.source),
          onMismatch: O.fromNullishOr(overrides?.onMismatch)
        })
      })
  )
}

export declare namespace Tool {
  /**
   * {@link Tool} as it is encoded.
   *
   * @see {@link Tool} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: VersionProbe.Encoded
    readonly source: ToolSource.Encoded
    readonly onMismatch: MismatchPolicy.Encoded
  }
}
