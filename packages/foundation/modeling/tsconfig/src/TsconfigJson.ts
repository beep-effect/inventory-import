/**
 * The `tsconfig.json` document schema, its sub-object schemas (`Reference`, `WatchOptions`, `TypeAcquisition`), and
 * the JSONC codec (`TsconfigJsonFromString`).
 *
 * **Details**
 *
 * Every parse goes through `@beep/jsonc`'s `Jsonc.fromString`. The three `watchOptions` value enums live here;
 * `CompilerOptions.ts` owns `compilerOptions` only.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Types from "effect/Types"

import { Jsonc } from "@beep/jsonc/Jsonc"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ClosedCompilerOptions, CompilerOptions } from "./CompilerOptions.ts"
import { caseInsensitiveLiterals } from "./internal/caseInsensitiveLiterals.ts"
import { $I } from "./internal/identity.ts"

// literal-case: TypeScript watchOptions.watchFile values
const WatchFileKit = LiteralKit([
  "fixedpollinginterval",
  "prioritypollinginterval",
  "dynamicprioritypolling",
  "fixedchunksizepolling",
  "usefsevents",
  "usefseventsonparentdirectory"
]).pipe($I.annotate("WatchFileKit", { description: "The strategy for watching individual source files." }))

// literal-case: TypeScript watchOptions.watchDirectory values
const WatchDirectoryKit = LiteralKit([
  "usefsevents",
  "fixedpollinginterval",
  "dynamicprioritypolling",
  "fixedchunksizepolling"
]).pipe($I.annotate("WatchDirectoryKit", { description: "The strategy for watching source directories." }))

// literal-case: TypeScript watchOptions.fallbackPolling values
const FallbackPollingKit = LiteralKit(["fixedinterval", "priorityinterval", "dynamicpriority", "fixedchunksize"]).pipe(
  $I.annotate("FallbackPollingKit", {
    description: "The polling strategy used when filesystem events are unavailable."
  })
)

/**
 * The strategy for watching individual source files.
 *
 * **Details**
 *
 * Decoding accepts case-insensitive literals; encoding uses their canonical lowercase spelling.
 *
 * **Example** (Normalize watchFile casing)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { WatchFile } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(WatchFile)("UseFsEvents")
 * ```
 *
 * @see {@link WatchFile.Encoded} for the watch file supplied as a string
 * @category models
 */
export const WatchFile = caseInsensitiveLiterals(WatchFileKit).pipe(
  $I.annotate("WatchFile", { description: "The strategy for watching individual source files." })
)

export type WatchFile = typeof WatchFile.Type
export declare namespace WatchFile {
  /**
   * `WatchFile` as it is encoded.
   *
   * @see {@link WatchFile} for the schema that checks the watch file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The strategy for watching source directories.
 *
 * **Details**
 *
 * Decoding accepts case-insensitive literals; encoding uses their canonical lowercase spelling.
 *
 * **Example** (Normalize watchDirectory casing)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { WatchDirectory } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(WatchDirectory)("FixedPollingInterval")
 * ```
 *
 * @see {@link WatchDirectory.Encoded} for the watch directory supplied as a string
 * @category models
 */
export const WatchDirectory = caseInsensitiveLiterals(WatchDirectoryKit).pipe(
  $I.annotate("WatchDirectory", { description: "The strategy for watching source directories." })
)

export type WatchDirectory = typeof WatchDirectory.Type
export declare namespace WatchDirectory {
  /**
   * `WatchDirectory` as it is encoded.
   *
   * @see {@link WatchDirectory} for the schema that checks the watch directory supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The polling strategy used when filesystem events are unavailable.
 *
 * **Details**
 *
 * Decoding accepts case-insensitive literals; encoding uses their canonical lowercase spelling.
 *
 * **Example** (Normalize fallbackPolling casing)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { FallbackPolling } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(FallbackPolling)("DynamicPriority")
 * ```
 *
 * @see {@link FallbackPolling.Encoded} for the fallback polling supplied as a string
 * @category models
 */
export const FallbackPolling = caseInsensitiveLiterals(FallbackPollingKit).pipe(
  $I.annotate("FallbackPolling", {
    description: "The polling strategy used when filesystem events are unavailable."
  })
)

export type FallbackPolling = typeof FallbackPolling.Type
export declare namespace FallbackPolling {
  /**
   * `FallbackPolling` as it is encoded.
   *
   * @see {@link FallbackPolling} for the schema that checks the fallback polling supplied as a string
   * @category models
   */
  export type Encoded = string
}

const referenceFields = {
  path: S.String.check(S.isMinLength(1)).pipe(
    S.annotateKey({ description: "The non-empty path to a referenced TypeScript project." })
  )
}

/**
 * A referenced TypeScript project with additional reference metadata preserved.
 *
 * **Details**
 *
 * One `references[]` entry: `path` is required and non-empty; every other key is preserved verbatim.
 *
 * **Example** (Preserve project reference metadata)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Reference } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(Reference)({ path: "./core", custom: true })
 * ```
 *
 * @see {@link Reference.Encoded} for the input field `path`
 * @category models
 */
export const Reference = S.StructWithRest(S.Struct(referenceFields), [S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("Reference", {
    description: "A referenced TypeScript project with additional reference metadata preserved."
  })
)

export type Reference = typeof Reference.Type
export declare namespace Reference {
  /**
   * The decoded `references[]` entry shape.
   *
   * @category models
   */
  export type Type = Reference
  /**
   * The encoded (on-disk JSON) `references[]` entry shape.
   *
   * @see {@link Reference} for the schema that checks the input field `path`
   * @category models
   */
  export type Encoded = Types.Simplify<{ readonly path: string } & { readonly [x: string]: unknown }>
}

const watchOptionsFields = {
  watchFile: S.optionalKey(WatchFile).pipe(
    S.annotateKey({ description: "The strategy for watching individual files." })
  ),
  watchDirectory: S.optionalKey(WatchDirectory).pipe(
    S.annotateKey({ description: "The strategy for watching directories." })
  ),
  fallbackPolling: S.optionalKey(FallbackPolling).pipe(
    S.annotateKey({
      description: "The polling fallback when filesystem events are unavailable."
    })
  ),
  synchronousWatchDirectory: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Updates directory watchers synchronously."
    })
  ),
  excludeDirectories: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Directory patterns excluded from watching." })
  ),
  excludeFiles: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "File patterns excluded from watching." })
  )
}

/**
 * Optional filesystem watch settings with unknown keys preserved.
 *
 * **Details**
 *
 * Models `watchOptions` with {@link WatchFile}, {@link WatchDirectory}, {@link FallbackPolling}, booleans, string arrays, and a passthrough record.
 *
 * **Example** (Normalize watch settings and preserve unknown keys)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { WatchOptions } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(WatchOptions)({ watchFile: "UseFsEvents", force: true })
 * ```
 *
 * @see {@link WatchOptions.Encoded} for the input fields `watchFile` and `watchDirectory`
 * @category models
 */
export const WatchOptions = S.StructWithRest(S.Struct(watchOptionsFields), [S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("WatchOptions", { description: "Optional filesystem watch settings with unknown keys preserved." })
)

export type WatchOptions = typeof WatchOptions.Type
export declare namespace WatchOptions {
  /**
   * The decoded `watchOptions` shape.
   *
   * @category models
   */
  export type Type = WatchOptions
  /**
   * The encoded (on-disk JSON) `watchOptions` shape.
   *
   * @see {@link WatchOptions} for the schema that checks the input fields `watchFile` and `watchDirectory`
   * @category models
   */
  export type Encoded = Types.Simplify<
    {
      readonly watchFile?: string
      readonly watchDirectory?: string
      readonly fallbackPolling?: string
      readonly synchronousWatchDirectory?: boolean
      readonly excludeDirectories?: ReadonlyArray<string>
      readonly excludeFiles?: ReadonlyArray<string>
    } & { readonly [x: string]: unknown }
  >
}

const typeAcquisitionFields = {
  enable: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Enables automatic type acquisition." })),
  include: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Type packages included in automatic acquisition." })
  ),
  exclude: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Type packages excluded from automatic acquisition." })
  ),
  disableFilenameBasedTypeAcquisition: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Disables type acquisition inferred from filenames."
    })
  )
}

/**
 * Automatic type-acquisition settings with unknown keys preserved.
 *
 * **Example** (Decode automatic type acquisition settings)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TypeAcquisition } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(TypeAcquisition)({ enable: true, include: ["node"], custom: "retained" })
 * ```
 *
 * @see {@link TypeAcquisition.Encoded} for the input fields `enable` and `include`
 * @category models
 */
export const TypeAcquisition = S.StructWithRest(S.Struct(typeAcquisitionFields), [S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("TypeAcquisition", {
    description: "Automatic type-acquisition settings with unknown keys preserved."
  })
)

export type TypeAcquisition = typeof TypeAcquisition.Type
export declare namespace TypeAcquisition {
  /**
   * The decoded `typeAcquisition` shape.
   *
   * @category models
   */
  export type Type = TypeAcquisition
  /**
   * The encoded (on-disk JSON) `typeAcquisition` shape.
   *
   * @see {@link TypeAcquisition} for the schema that checks the input fields `enable` and `include`
   * @category models
   */
  export type Encoded = Types.Simplify<
    {
      readonly enable?: boolean
      readonly include?: ReadonlyArray<string>
      readonly exclude?: ReadonlyArray<string>
      readonly disableFilenameBasedTypeAcquisition?: boolean
    } & { readonly [x: string]: unknown }
  >
}

const tsconfigJsonFields = {
  compilerOptions: S.optionalKey(CompilerOptions).pipe(
    S.annotateKey({ description: "The compilation options for this project." })
  ),
  extends: S.optionalKey(S.Union([S.String, S.Array(S.String)])).pipe(
    S.annotateKey({
      description: "The base configuration path or ordered list of base configurations."
    })
  ),
  files: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The source files explicitly included in compilation." })
  ),
  include: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Source-file patterns included in compilation." })
  ),
  exclude: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Source-file patterns excluded from compilation." })
  ),
  references: Reference.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The projects referenced by this configuration." })
  ),
  watchOptions: S.optionalKey(WatchOptions).pipe(S.annotateKey({ description: "The filesystem watch settings." })),
  typeAcquisition: S.optionalKey(TypeAcquisition).pipe(
    S.annotateKey({ description: "The automatic type-acquisition settings." })
  ),
  compileOnSave: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Requests compilation when a file is saved." })
  ),
  $schema: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The schema URI associated with this configuration." })
  )
}

/**
 * A tsconfig.json document with optional typed fields and unknown keys preserved.
 *
 * **Details**
 *
 * Every typed top-level field is optional, plus a passthrough record so unrecognized keys (`buildOptions`, `ts-node`)
 * survive decode and re-encode untouched.
 *
 * **Example** (Round trip an unrecognized top-level setting)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TsconfigJson } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(TsconfigJson)({ compileOnSave: true, "ts-node": { transpileOnly: true } })
 * ```
 *
 * @see {@link TsconfigJson.Encoded} for the input fields `compilerOptions` and `extends`
 * @category models
 */
export const TsconfigJson = S.StructWithRest(S.Struct(tsconfigJsonFields), [S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("TsconfigJson", {
    description: "A tsconfig.json document with optional typed fields and unknown keys preserved."
  }),
  withStatics((schema) => ({
    /**
     * Structural equivalence over two `TsconfigJson` documents.
     *
     * **Example** (Compare two documents)
     *
     * ```ts
     * import { TsconfigJson } from "@beep/tsconfig/TsconfigJson"
     *
     * TsconfigJson.equivalence({ compileOnSave: true }, { compileOnSave: true })
     * ```
     *
     * @category predicates
     */
    equivalence: S.toEquivalence(schema)
  }))
)

export type TsconfigJson = typeof TsconfigJson.Type
export declare namespace TsconfigJson {
  /**
   * The decoded `tsconfig.json` shape: every typed field optional, plus passthrough for unknown keys.
   *
   * @category models
   */
  export type Type = TsconfigJson
  /**
   * The encoded (on-disk JSON) `tsconfig.json` shape.
   *
   * @see {@link TsconfigJson} for the schema that checks the input fields `compilerOptions` and `extends`
   * @category models
   */
  export type Encoded = Types.Simplify<
    {
      readonly compilerOptions?: CompilerOptions.Encoded
      readonly extends?: string | ReadonlyArray<string>
      readonly files?: ReadonlyArray<string>
      readonly include?: ReadonlyArray<string>
      readonly exclude?: ReadonlyArray<string>
      readonly references?: ReadonlyArray<Reference.Encoded>
      readonly watchOptions?: WatchOptions.Encoded
      readonly typeAcquisition?: TypeAcquisition.Encoded
      readonly compileOnSave?: boolean
      readonly $schema?: string
    } & { readonly [x: string]: unknown }
  >
}

/**
 * A tsconfig.json document closed to its typed fields at every level: an unknown key is an excess property.
 *
 * **Details**
 *
 * The closed view of {@link TsconfigJson}: every typed top-level field and every nested section (`compilerOptions`,
 * `references[]`, `watchOptions`, `typeAcquisition`) has no passthrough record. Decoding with
 * `onExcessProperty: "error"` rejects unrecognized keys.
 *
 * **Example** (Reject an unknown top-level key)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ClosedTsconfigJson } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(ClosedTsconfigJson)({ compileOnSave: true }, { onExcessProperty: "error" })
 * ```
 *
 * @see {@link ClosedTsconfigJson.Encoded} for fields such as `compilerOptions` and `extends`
 * @category models
 */
export class ClosedTsconfigJson extends S.Opaque<ClosedTsconfigJson, { readonly brand: unique symbol }>()(
  S.Struct({
    ...tsconfigJsonFields,
    compilerOptions: S.optionalKey(ClosedCompilerOptions).pipe(
      S.annotateKey({
        description: "The compilation options for this project, closed to the typed options."
      })
    ),
    references: S.Struct(referenceFields).pipe(
      $I.annotate("ClosedReference", {
        description: "A referenced TypeScript project with no passthrough: an unknown key is an excess property."
      }),
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "The projects referenced by this configuration, each closed to `path`."
      })
    ),
    watchOptions: S.optionalKey(
      S.Struct(watchOptionsFields).pipe(
        $I.annotate("ClosedWatchOptions", {
          description: "The typed watch options with no passthrough: an unknown key is an excess property."
        })
      )
    ).pipe(
      S.annotateKey({
        description: "The filesystem watch settings, closed to the typed options."
      })
    ),
    typeAcquisition: S.optionalKey(
      S.Struct(typeAcquisitionFields).pipe(
        $I.annotate("ClosedTypeAcquisition", {
          description: "The typed type-acquisition settings with no passthrough: an unknown key is an excess property."
        })
      )
    ).pipe(
      S.annotateKey({
        description: "The automatic type-acquisition settings, closed to the typed options."
      })
    )
  }).pipe(
    $I.annotate("ClosedTsconfigJson", {
      description:
        "A tsconfig.json document closed to its typed fields at every level: an unknown key is an excess property."
    })
  )
) {}

export declare namespace ClosedTsconfigJson {
  /**
   * The decoded closed `tsconfig.json` shape: every typed field optional, no index signature at any level.
   *
   * @category models
   */
  export type Type = ClosedTsconfigJson
  /**
   * The encoded (on-disk JSON) closed `tsconfig.json` shape.
   *
   * @see {@link ClosedTsconfigJson} for the schema that checks fields such as `compilerOptions` and `extends`
   * @category models
   */
  export interface Encoded {
    readonly compilerOptions?: ClosedCompilerOptions.Encoded
    readonly extends?: string | ReadonlyArray<string>
    readonly files?: ReadonlyArray<string>
    readonly include?: ReadonlyArray<string>
    readonly exclude?: ReadonlyArray<string>
    readonly references?: ReadonlyArray<{ readonly path: string }>
    readonly watchOptions?: {
      readonly watchFile?: string
      readonly watchDirectory?: string
      readonly fallbackPolling?: string
      readonly synchronousWatchDirectory?: boolean
      readonly excludeDirectories?: ReadonlyArray<string>
      readonly excludeFiles?: ReadonlyArray<string>
    }
    readonly typeAcquisition?: {
      readonly enable?: boolean
      readonly include?: ReadonlyArray<string>
      readonly exclude?: ReadonlyArray<string>
      readonly disableFilenameBasedTypeAcquisition?: boolean
    }
    readonly compileOnSave?: boolean
    readonly $schema?: string
  }
}

/**
 * A JSONC string codec for a validated tsconfig.json document.
 *
 * **Details**
 *
 * Bound once at module top level so every decode shares the compiled schema.
 *
 * **Example** (Decode comments and a trailing comma)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TsconfigJsonFromString } from "@beep/tsconfig/TsconfigJson"
 *
 * S.decodeResult(TsconfigJsonFromString)('{ // editor configuration\n "compileOnSave": true, }')
 * ```
 *
 * @see {@link TsconfigJsonFromString.Encoded} for the JSONC text accepted as input
 * @see {@link TsconfigJson} for the validated document returned by decoding
 * @category models
 */
export const TsconfigJsonFromString: S.Codec<TsconfigJson, string> = Jsonc.fromString().pipe(
  S.decodeTo(TsconfigJson),
  $I.annotate("TsconfigJsonFromString", {
    description: "A JSONC string codec for a validated tsconfig.json document."
  })
)

export type TsconfigJsonFromString = typeof TsconfigJsonFromString.Type
export declare namespace TsconfigJsonFromString {
  /**
   * `TsconfigJsonFromString` as it is encoded.
   *
   * @see {@link TsconfigJsonFromString} for the codec that decodes JSONC text into a validated document
   * @category models
   */
  export type Encoded = string
}

/**
 * Raised when a tsconfig.json document fails to parse or decode.
 *
 * **Details**
 *
 * `path` is the file path when the failure is file-bound, and the empty string otherwise.
 *
 * **Example** (Construct file-bound and in-memory parse errors)
 *
 * ```ts
 * import { TsconfigParseError } from "@beep/tsconfig/TsconfigJson"
 *
 * const fileError = TsconfigParseError.make({ path: "tsconfig.json", cause: new Error("Invalid input") })
 * const memoryError = TsconfigParseError.make({ path: "", cause: new Error("Invalid input") })
 * void [fileError.message, memoryError.message]
 * ```
 *
 * @see {@link TsconfigParseError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class TsconfigParseError extends S.TaggedError<TsconfigParseError, { readonly brand: unique symbol }>(
  $I.id("TsconfigParseError")
)(
  "TsconfigParseError",
  {
    /** The file path that failed to parse, or `""` when not file-bound. */
    path: S.String.pipe(
      S.annotateKey({
        description: 'The file path that failed to parse, or `""` when not file-bound.'
      })
    ),
    /** The underlying decode failure. */
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The underlying decode failure." }))
  },
  {
    description: "Raised when a tsconfig.json document fails to parse or decode."
  }
) {
  /**
   * Guards whether an unknown value is a {@link TsconfigParseError}.
   *
   * **Example** (Guard a parse error)
   *
   * ```ts
   * import { TsconfigParseError } from "@beep/tsconfig/TsconfigJson"
   *
   * TsconfigParseError.is(TsconfigParseError.make({ path: "tsconfig.json", cause: new Error("bad") }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(TsconfigParseError)

  /**
   * Encodes a {@link TsconfigParseError} as an `Effect`.
   *
   * **Example** (Encode a parse error)
   *
   * ```ts
   * import { TsconfigParseError } from "@beep/tsconfig/TsconfigJson"
   *
   * void TsconfigParseError.encodeEffect(TsconfigParseError.make({ path: "tsconfig.json", cause: new Error("bad") }))
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(TsconfigParseError)

  /**
   * Formats the parse failure message, including the file path when it is non-empty.
   *
   * **Example** (Inspect path-sensitive failure messages)
   *
   * ```ts
   * import { TsconfigParseError } from "@beep/tsconfig/TsconfigJson"
   *
   * const fileError = TsconfigParseError.make({ path: "tsconfig.json", cause: new Error("Invalid input") })
   * const memoryError = TsconfigParseError.make({ path: "", cause: new Error("Invalid input") })
   * void [fileError.message, memoryError.message]
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return Str.isNonEmpty(this.path)
      ? `failed to parse tsconfig.json at "${this.path}"`
      : "failed to parse tsconfig.json"
  }
}

export declare namespace TsconfigParseError {
  /**
   * `TsconfigParseError` as it is encoded.
   *
   * @see {@link TsconfigParseError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TsconfigParseError"
    readonly path: string
    readonly cause: S.Json
  }
}
