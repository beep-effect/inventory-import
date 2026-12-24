/**
 * The config file service: `ConfigFile.Service` and `ConfigFile.layer` discover, parse, validate, merge and persist one
 * schema-typed document, `ConfigFile.read` reads one known path, and `ConfigFile.testLayer` seeds files for tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as PubSub from "effect/PubSub"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { ConfigCodecError } from "./ConfigCodec.errors.ts"
import type { ConfigEvents, ConfigEventsShape } from "./ConfigEvent.ts"
import { ConfigEvent, ConfigEventPayload, ConfigSourceRef } from "./ConfigEvent.ts"
import type { ConfigResolver } from "./ConfigResolver.schema.ts"
import { ConfigMatch, ConfigProbe, ConfigResolver as Resolvers } from "./ConfigResolver.schema.ts"
import type { ConfigSource, MergeStrategy, NonEmptySources } from "./MergeStrategy.data.ts"
import { $I } from "./internal/identity.ts"

/**
 * Indicates that the resolver chain produced no configuration source.
 *
 * **Details**
 *
 * Its own tag, so "no config anywhere" is routable with `Effect.catchTag` separately from "the config I found is
 * broken": the most important distinction in the error set.
 *
 * `searched` names the resolvers probed, in order. `candidates` lists the paths the chain actually checked on disk, in
 * probe order across every resolver: the failure-path mirror of `ConfigMatch`.
 *
 * **Gotchas**
 *
 * One `searched` name can hide many paths: an `upwardWalk` with a `filenames` list probes every name at every
 * ancestor. Resolvers that omit the optional `resolveProbe` member contribute nothing to `candidates`, so the list can
 * be shorter than the true search (or empty for a fully hand-rolled chain); `searched` remains the complete resolver
 * list either way.
 *
 * **Example** (Inspect an exhausted resolver chain)
 *
 * ```ts
 * import { ConfigFileNotFoundError } from "@beep/config-file/ConfigFile"
 *
 * const error = ConfigFileNotFoundError.make({ searched: ["explicitPath"], candidates: ["./app.json"] })
 * error.message // => "No config file found (searched: explicitPath; candidate paths checked: 1)"
 * ```
 *
 * @see {@link ConfigFileNotFoundError.Encoded} for fields such as `_tag` and `searched`
 * @category errors
 */
export class ConfigFileNotFoundError extends S.TaggedError<ConfigFileNotFoundError, { readonly brand: unique symbol }>(
  $I.id("ConfigFileNotFoundError")
)(
  "ConfigFileNotFoundError",
  {
    searched: S.Array(S.String).pipe(
      S.annotateKey({ description: "The names of the resolvers that were probed, in order." })
    ),
    candidates: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The candidate paths the chain actually checked on disk, in probe order across every resolver."
      })
    )
  },
  { description: "Indicates that the resolver chain produced no configuration source." }
) {
  static readonly is = S.is(ConfigFileNotFoundError)

  /**
   * Summarizes the searched resolvers and includes the candidate count when paths were probed.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { ConfigFileNotFoundError } from "@beep/config-file/ConfigFile"
   *
   * ConfigFileNotFoundError.make({ searched: ["walk"], candidates: [] }).message
   * // => "No config file found (searched: walk)"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const count = this.candidates.length
    const probed = count === 0 ? "" : `; candidate paths checked: ${count}`
    return `No config file found (searched: ${A.join(this.searched, ", ")}${probed})`
  }
}

export declare namespace ConfigFileNotFoundError {
  /**
   * `ConfigFileNotFoundError` as it is encoded.
   *
   * @see {@link ConfigFileNotFoundError} for the schema that checks fields such as `_tag` and `searched`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigFileNotFoundError"
    readonly searched: ReadonlyArray<string>
    readonly candidates: ReadonlyArray<string>
  }
}

/**
 * Indicates that a config file could not be read from the filesystem.
 *
 * **Details**
 *
 * `cause` preserves the underlying filesystem failure structurally rather than flattening it to a string.
 *
 * **Example** (Inspect a file read failure)
 *
 * ```ts
 * import { ConfigFileReadError } from "@beep/config-file/ConfigFile"
 *
 * const error = ConfigFileReadError.make({ path: "./app.json", cause: "Permission denied" })
 * error.message // => 'Failed to read config file at "./app.json"'
 * ```
 *
 * @see {@link ConfigFileReadError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class ConfigFileReadError extends S.TaggedError<ConfigFileReadError, { readonly brand: unique symbol }>(
  $I.id("ConfigFileReadError")
)(
  "ConfigFileReadError",
  {
    path: S.String.pipe(S.annotateKey({ description: "The path that could not be read." })),
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  { description: "Indicates that a config file could not be read from the filesystem." }
) {
  static readonly is = S.is(ConfigFileReadError)

  /**
   * Identifies the config path whose filesystem read failed.
   *
   * @category formatting
   */
  override get message(): string {
    return `Failed to read config file at "${this.path}"`
  }
}

export declare namespace ConfigFileReadError {
  /**
   * `ConfigFileReadError` as it is encoded.
   *
   * @see {@link ConfigFileReadError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigFileReadError"
    readonly path: string
    readonly cause: S.Json
  }
}

/**
 * Indicates that a config file could not be written to the filesystem.
 *
 * **Example** (Inspect a file write failure)
 *
 * ```ts
 * import { ConfigFileWriteError } from "@beep/config-file/ConfigFile"
 *
 * const error = ConfigFileWriteError.make({ path: "./app.json", cause: "Permission denied" })
 * error.message // => 'Failed to write config file at "./app.json"'
 * ```
 *
 * @see {@link ConfigFileWriteError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class ConfigFileWriteError extends S.TaggedError<ConfigFileWriteError, { readonly brand: unique symbol }>(
  $I.id("ConfigFileWriteError")
)(
  "ConfigFileWriteError",
  {
    path: S.String.pipe(S.annotateKey({ description: "The path that could not be written." })),
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  { description: "Indicates that a config file could not be written to the filesystem." }
) {
  static readonly is = S.is(ConfigFileWriteError)

  /**
   * Identifies the config path whose filesystem write failed.
   *
   * @category formatting
   */
  override get message(): string {
    return `Failed to write config file at "${this.path}"`
  }
}

export declare namespace ConfigFileWriteError {
  /**
   * `ConfigFileWriteError` as it is encoded.
   *
   * @see {@link ConfigFileWriteError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigFileWriteError"
    readonly path: string
    readonly cause: S.Json
  }
}

/**
 * Indicates that `save` or `update` was called on a service configured without a `defaultPath`.
 *
 * **Details**
 *
 * It is distinct by tag from a real {@link ConfigFileWriteError}, so a caller can tell "no destination was configured"
 * from "the write failed". It carries no `path` field on purpose: the whole point of this failure is that there is no
 * path, and a {@link ConfigFileWriteError} with a made-up path would be a lie.
 *
 * **Example** (Inspect a missing save destination)
 *
 * ```ts
 * import { ConfigDefaultPathMissingError } from "@beep/config-file/ConfigFile"
 *
 * ConfigDefaultPathMissingError.make({}).message
 * // => "No `defaultPath` configured: `save` and `update` require ConfigFileOptions.defaultPath"
 * ```
 *
 * @see {@link ConfigDefaultPathMissingError.Encoded} for the `_tag` field
 * @category errors
 */
export class ConfigDefaultPathMissingError extends S.TaggedError<
  ConfigDefaultPathMissingError,
  { readonly brand: unique symbol }
>($I.id("ConfigDefaultPathMissingError"))(
  "ConfigDefaultPathMissingError",
  {},
  { description: "Indicates that `save` or `update` was called on a service configured without a `defaultPath`." }
) {
  static readonly is = S.is(ConfigDefaultPathMissingError)

  /**
   * Explains that saving and updating require a configured default destination.
   *
   * @category formatting
   */
  override get message(): string {
    return "No `defaultPath` configured: `save` and `update` require ConfigFileOptions.defaultPath"
  }
}

export declare namespace ConfigDefaultPathMissingError {
  /**
   * `ConfigDefaultPathMissingError` as it is encoded.
   *
   * @see {@link ConfigDefaultPathMissingError} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigDefaultPathMissingError"
  }
}

/**
 * Indicates that parsed config content did not satisfy the schema, or that a caller-supplied `validate` rejected it.
 *
 * **Details**
 *
 * `issue` carries the structured schema failure: at runtime a `SchemaIssue.Issue` tree, so every field a caller might
 * branch on survives. It is typed `unknown` because there is no `Schema` for `Issue`; read it through `schemaIssue`.
 * `path` names the offending file, and is `Option.none()` when `validate` was called on an in-memory value.
 *
 * **Example** (Inspect an in-memory validation failure)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ConfigValidationError } from "@beep/config-file/ConfigFile"
 *
 * ConfigValidationError.make({ path: O.none(), issue: "Invalid port" }).message // => "Config validation failed"
 * ConfigValidationError.make({ path: O.some("/app.json"), issue: "Invalid port" }).message
 * // => 'Config validation failed at "/app.json"'
 * ```
 *
 * @see {@link ConfigValidationError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class ConfigValidationError extends S.TaggedError<ConfigValidationError, { readonly brand: unique symbol }>(
  $I.id("ConfigValidationError")
)(
  "ConfigValidationError",
  {
    path: S.Option(S.String).pipe(
      S.annotateKey({ description: "The offending file, absent when `validate` was called on an in-memory value." })
    ),
    issue: S.Defect().pipe(S.annotateKey({ description: "The structured schema issue. Never a string." }))
  },
  {
    description:
      "Indicates that parsed config content did not satisfy the schema, or that a caller-supplied `validate` rejected it."
  }
) {
  static readonly is = S.is(ConfigValidationError)

  /**
   * Describes a validation failure, including the file path when one is present.
   *
   * @category formatting
   */
  override get message(): string {
    const at = O.match(this.path, { onNone: () => "", onSome: (p) => ` at "${p}"` })
    return `Config validation failed${at}`
  }

  /**
   * The carried failure narrowed to a `SchemaIssue.Issue`, or `None` when a caller-supplied `validate` failed with some
   * other value.
   *
   * **Details**
   *
   * A schema failure on the `ConfigFile.read` or `load` path always carries an `Issue`, so an importer that only passes
   * a schema can treat `None` as a defect. Wrap the issue in `S.SchemaError` to render the standard message.
   *
   * **Example** (Narrow a validate rejection)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { ConfigValidationError } from "@beep/config-file/ConfigFile"
   *
   * O.isNone(ConfigValidationError.make({ path: O.none(), issue: "rejected" }).schemaIssue) // => true
   * ```
   *
   * @category getters
   */
  get schemaIssue(): O.Option<SchemaIssue.Issue> {
    return O.liftPredicate(this.issue, SchemaIssue.isIssue)
  }
}

export declare namespace ConfigValidationError {
  /**
   * `ConfigValidationError` as it is encoded.
   *
   * @see {@link ConfigValidationError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigValidationError"
    readonly path: O.Option<string>
    readonly issue: S.Json
  }
}

/**
 * The failure modes of the full discovery-and-load path.
 *
 * @category models
 */
export type ConfigLoadError = ConfigFileNotFoundError | ConfigFileReadError | ConfigCodecError | ConfigValidationError

/**
 * The failure modes of reading one known path.
 *
 * **Details**
 *
 * Excludes {@link ConfigFileNotFoundError} on purpose: every method typed with this union either takes an explicit path
 * or treats "nothing found" as success.
 *
 * @category models
 */
export type ConfigReadError = ConfigFileReadError | ConfigCodecError | ConfigValidationError

/**
 * The failure modes of encoding and writing one known path.
 *
 * **Details**
 *
 * Excludes {@link ConfigFileNotFoundError} (the path is explicit, so there is nothing to discover) and
 * {@link ConfigDefaultPathMissingError}, because no default path is consulted.
 *
 * @category models
 */
export type ConfigWriteError = ConfigFileWriteError | ConfigCodecError | ConfigValidationError

/**
 * The failure modes of `encode`: everything on the write path except the write itself.
 *
 * **Details**
 *
 * Excludes {@link ConfigFileWriteError} (nothing touches the filesystem), so a `--dry-run` caller's error channel is
 * honest about that.
 *
 * @category models
 */
export type ConfigEncodeError = ConfigCodecError | ConfigValidationError

/**
 * Options shared by `encode` and `write`.
 *
 * **Details**
 *
 * `header` is text emitted verbatim in front of the serialized document, separated from it by exactly one newline. If
 * `header` already ends in `"\n"`, no further newline is added.
 *
 * **Gotchas**
 *
 * The caller owns the header's validity in the target format: `#` comment lines for TOML and YAML, `//` for JSONC.
 * JSON has no comment syntax, so a header on a JSON codec yields an unparseable file by construction; the service does
 * not check. The motivating case is a schema directive such as `#:schema https://example.com/config.schema.json` at
 * the top of a TOML file, which editors read for completion and validation.
 *
 * **Example** (Prefix a TOML schema directive)
 *
 * ```ts
 * import { ConfigEncodeOptions } from "@beep/config-file/ConfigFile"
 *
 * ConfigEncodeOptions.make({ header: "#:schema ./config.schema.json" }).header // => "#:schema ./config.schema.json"
 * ```
 *
 * @see {@link ConfigEncodeOptions.Encoded} for the `header` field
 * @category models
 */
export class ConfigEncodeOptions extends S.Opaque<ConfigEncodeOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    header: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Text emitted verbatim in front of the serialized document, separated by exactly one newline."
      })
    )
  }).pipe($I.annotate("ConfigEncodeOptions", { description: "Options shared by `encode` and `write`." }))
) {
  static readonly is = S.is(ConfigEncodeOptions)
}

export declare namespace ConfigEncodeOptions {
  /**
   * `ConfigEncodeOptions` as it is encoded.
   *
   * @see {@link ConfigEncodeOptions} for the schema that checks the `header` field
   * @category models
   */
  export interface Encoded {
    readonly header?: string
  }
}

/**
 * The failure modes of `save`.
 *
 * @category models
 */
export type ConfigSaveError = ConfigWriteError | ConfigDefaultPathMissingError

/**
 * The failure modes of `update`, which loads and then saves.
 *
 * @category models
 */
export type ConfigUpdateError = ConfigLoadError | ConfigFileWriteError | ConfigDefaultPathMissingError

/**
 * The config file service, generic over the decoded config type `A`.
 *
 * **Details**
 *
 * Error unions are narrowed per method: `loadOrDefault` cannot fail with {@link ConfigFileNotFoundError} because that
 * is the branch it handles, and `discover` treats an empty result as success.
 *
 * - `discover`: every source the resolver chain found, in priority order. Empty is success.
 * - `encode`: the serialized text of a value, written nowhere; pass `{}` for no options. Byte for byte what `write(value, path, options)` puts on
 *   disk, for `--dry-run` and "show me the file" callers. Emits no event. A codec failure here carries no `path`, and a
 *   validation failure's `path` is `Option.none()`: there is no file to name.
 * - `load`: discover, decode and merge the highest-priority config source.
 * - `loadFrom`: read, decode and validate one explicit path.
 * - `loadOrDefault`: like `load`, but yields `defaultValue` when nothing is found. `defaultValue` is returned as-is:
 *   neither the schema nor `validate` is applied to it.
 * - `save`: resolve `defaultPath`, make its parent directory, encode the value into it, and return the path written.
 * - `update`: load the current value, apply `fn`, save the result and return it. With `defaultValue` the load cannot
 *   fail with {@link ConfigFileNotFoundError}. Publishes `Updated` alone: the save inside it emits no `Saved`.
 * - `validate`: decode and validate an in-memory value.
 * - `write`: encode a value and write it to an explicit path. Does not create the parent directory: that is `save`'s
 *   job, and `write` targets a path the caller already vouched for.
 *
 * **Gotchas**
 *
 * A found-but-corrupt source aborts `discover` with a typed error rather than being skipped: skipping a corrupt file
 * would mean running on the wrong config.
 *
 * Concurrent `update` calls on one service instance are serialized across the whole load, transform and save, so
 * neither caller's change is lost to a stale read. It is not a file lock: another process writing the same path can
 * still clobber the result.
 *
 * @category services
 */
export interface ConfigFileShape<A> {
  readonly discover: Effect.Effect<ReadonlyArray<ConfigSource<A>>, ConfigReadError>
  /**
   * The serialized text of a value, written nowhere: byte for byte what `write` would put on disk.
   *
   * **Gotchas**
   *
   * Emits no event. A codec failure carries no `path`, and a validation failure's `path` is `Option.none()`.
   */
  readonly encode: {
    /**
     * Data-first: the value and the options.
     *
     * **Example** (Encode a value with no header)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.encode({ port: 8080 }, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: A, options: ConfigEncodeOptions.Encoded): Effect.Effect<string, ConfigEncodeError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Encode a value in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.encode({ header: "# app" })({ port: 8080 })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: ConfigEncodeOptions.Encoded): (value: A) => Effect.Effect<string, ConfigEncodeError>
  }
  readonly load: Effect.Effect<A, ConfigLoadError>
  readonly loadFrom: (path: string) => Effect.Effect<A, ConfigReadError>
  readonly loadOrDefault: (defaultValue: A) => Effect.Effect<A, ConfigReadError>
  readonly save: (value: A) => Effect.Effect<string, ConfigSaveError>
  /**
   * Loads the current value, applies `fn`, saves the result and returns it.
   *
   * **Gotchas**
   *
   * With `defaultValue` the load cannot fail with {@link ConfigFileNotFoundError}. Publishes `Updated` alone: the save
   * inside it emits no `Saved`.
   */
  readonly update: {
    /**
     * Data-first: the transform and the value to start from when nothing is found.
     *
     * **Example** (Bump the port, starting from a default)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.update((current) => ({ port: current.port + 1 }), { port: 8080 })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (fn: (current: A) => A, defaultValue?: A): Effect.Effect<A, ConfigUpdateError>
    /**
     * Data-last: the default first, then the transform.
     *
     * **Example** (Bump the port in two steps)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.update({ port: 8080 })((current) => ({ port: current.port + 1 }))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (defaultValue?: A): (fn: (current: A) => A) => Effect.Effect<A, ConfigUpdateError>
  }
  readonly validate: (value: unknown) => Effect.Effect<A, ConfigValidationError>
  /**
   * Encodes a value and writes it to an explicit path.
   *
   * **Gotchas**
   *
   * Does not create the parent directory: that is `save`'s job, and `write` targets a path the caller already vouched
   * for.
   */
  readonly write: {
    /**
     * Data-first: the value, the path and the options.
     *
     * **Example** (Write a value to a path)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.write({ port: 8080 }, "./app.config.json", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: A, path: string, options?: ConfigEncodeOptions.Encoded): Effect.Effect<void, ConfigWriteError>
    /**
     * Data-last: the path and the options first, for a pipe.
     *
     * **Example** (Write a value in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { ConfigFile, type ConfigFileShape } from "@beep/config-file/ConfigFile"
     *
     * const AppShape = S.Struct({ port: S.Finite })
     * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
     *
     * const program = Effect.gen(function* () {
     *   const config: ConfigFileShape<typeof AppShape.Type> = yield* AppConfig
     *   return yield* config.write("./app.config.json", {})({ port: 8080 })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (path: string, options?: ConfigEncodeOptions.Encoded): (value: A) => Effect.Effect<void, ConfigWriteError>
  }
}

/**
 * Options for `ConfigFile.layer`.
 *
 * **Details**
 *
 * `RR` is the union of the resolvers' requirements, and of `defaultPath`'s. It flows into the layer's `R` rather than
 * being cast away.
 *
 * - `codec`: how file content becomes an unknown document, and back.
 * - `defaultPath`: where `save` writes. When absent, `save` and `update` fail with
 *   {@link ConfigDefaultPathMissingError}.
 * - `events`: the opt-in event hook; pass the `ConfigEvents` class itself. A key, not an instance: the service is
 *   looked up in the ambient context at call time with `Effect.serviceOption`, so it never enters the layer's `R`.
 *   When omitted, emitting does not even perform the lookup.
 * - `parseOptions`: parse options threaded into every schema decode, chiefly `onExcessProperty`.
 * - `resolvers`: the resolver chain, in priority order.
 * - `schema`: the schema every discovered document is decoded through. `S.Codec<A, I>` rather than `S.Schema<A>`,
 *   because the encoded form `I` matters on the write path.
 * - `strategy`: how several discovered sources become one value.
 * - `validate`: an optional check run after schema decoding.
 *
 * **Gotchas**
 *
 * Publishing an event is never fatal. `PubSub.publish` has no error channel, but a consumer-supplied hub can still
 * throw: that defect is logged at debug level and dropped. Interruption is not caught.
 *
 * `onExcessProperty` defaults to `"ignore"` in core, so a document's unknown keys are dropped silently and a loader
 * cannot report a mistyped section. `{ onExcessProperty: "error" }` turns both into a {@link ConfigValidationError}
 * whose issue names the offending path. `validate` cannot express this: it runs on the decoded value, by which point
 * the excess keys are gone. Keys covered by a `S.StructWithRest` rest are not excess. Pair it with `errors: "all"`, so
 * a file with three mistakes reports all three in one run.
 *
 * @category models
 */
export interface ConfigFileOptions<A, I, RR> {
  readonly codec: ConfigCodec
  readonly defaultPath?: Effect.Effect<string, never, RR>
  readonly events?: Context.Key<ConfigEvents, ConfigEventsShape>
  readonly parseOptions?: SchemaAST.ParseOptions
  readonly resolvers: ReadonlyArray<ConfigResolver<RR>>
  readonly schema: S.Codec<A, I>
  readonly strategy: MergeStrategy<A>
  readonly validate?: (value: A) => Effect.Effect<A, ConfigValidationError>
}

/**
 * Options for `ConfigFile.testLayer`.
 *
 * **Details**
 *
 * It has no `resolvers`: `testLayer` makes one `ConfigResolver.staticDir` per seeded file, in `files` insertion order,
 * so the first key wins under `MergeStrategy.firstMatch`. `files` maps names relative to the temporary directory to
 * their raw contents; a name may contain separators (`"nested/.apprc"`), and the parent directory is created.
 *
 * It also has no `defaultPath`. Nothing in the temporary directory is a defensible default write target, so `save` and
 * `update` fail with {@link ConfigDefaultPathMissingError} under this layer. Exercise the write path with
 * `ConfigFile.layer` instead.
 *
 * @category models
 */
export interface ConfigFileTestOptions<A, I> {
  readonly codec: ConfigCodec
  readonly files: Record<string, string>
  readonly schema: S.Codec<A, I>
  readonly strategy: MergeStrategy<A>
  readonly validate?: (value: A) => Effect.Effect<A, ConfigValidationError>
}

/**
 * A schema `ConfigFile.read` can decode through: any schema with type `A`, encoded side `I` and no decoding services.
 *
 * **Details**
 *
 * `S.Opaque` schemas are not assignable to `S.Codec<Self, I>` (their `Rebuild` member rebuilds the branded struct, not
 * the opaque type), so a read typed on `S.Codec` would refuse them. This structural bound accepts plain codecs,
 * `S.Class` and `S.Opaque` schemas alike, and reads `A` and `I` from the schema's own `Type` and `Encoded`.
 *
 * @category models
 */
export interface ConfigReadSchema<A, I> extends S.Top {
  /** Decoding needs no services: a config read provides none. */
  readonly DecodingServices: never
  /** The encoded type the codec's document is read as. */
  readonly Encoded: I
  /** The decoded type. */
  readonly Type: A
}

/**
 * Options for `ConfigFile.read`.
 *
 * **Details**
 *
 * `codec` is an explicit argument, never inferred from the file extension or defaulted to JSON. Naming the codec at
 * the call site keeps the free-standing-codec tree-shaking guarantee: a consumer that only passes `JsonCodec` never
 * references the JSONC, YAML or TOML modules. `parseOptions` means the same as on {@link ConfigFileOptions}.
 *
 * @category models
 */
export interface ConfigReadOptions<A, I> {
  readonly codec: ConfigCodec
  readonly parseOptions?: SchemaAST.ParseOptions
  readonly schema: ConfigReadSchema<A, I>
}

/** A seeded test directory could not be made, filled or removed: the platform under the test is broken. */
class TestDirectoryDefect extends S.TaggedError<TestDirectoryDefect, { readonly brand: unique symbol }>(
  $I.id("TestDirectoryDefect")
)(
  "TestDirectoryDefect",
  {
    path: S.String,
    cause: S.Defect()
  },
  { description: "A seeded test directory could not be made, filled or removed." }
) {}

/** The service class factory: one uniquely keyed `Context.Service` per config schema. */
const Service =
  <Self, A>() =>
  <const Id extends string>(id: Id) =>
    Context.Service<Self, ConfigFileShape<A>>()(id)

/** Names the file on a codec failure that does not name one yet. */
const withCodecPath: {
  <E>(error: E, target: string): E | ConfigCodecError
  (target: string): <E>(error: E) => E | ConfigCodecError
} = dual(2, <E>(error: E, target: string): E | ConfigCodecError =>
  ConfigCodecError.is(error) && O.isNone(O.fromUndefinedOr(error.path))
    ? ConfigCodecError.make({ codec: error.codec, operation: error.operation, cause: error.cause, path: target })
    : error
)

/** Puts the header, when there is one, in front of the serialized document. */
const prependHeader: {
  (document: string, header: O.Option<string>): string
  (header: O.Option<string>): (document: string) => string
} = dual(2, (document: string, header: O.Option<string>): string =>
  O.match(header, {
    onNone: () => document,
    onSome: (text) => (Str.endsWith("\n")(text) ? `${text}${document}` : `${text}\n${document}`)
  })
)

/** The header of the encode options, when they were given and carry one. */
const headerOf = (encodeOptions: ConfigEncodeOptions.Encoded | undefined): O.Option<string> =>
  O.flatMapNullishOr(O.fromUndefinedOr(encodeOptions), (given) => given.header)

/** What one resolver contributed to a discovery: its source, or the candidates it missed. */
interface Discovery<A> {
  readonly source: O.Option<ConfigSource<A>>
  readonly misses: ReadonlyArray<string>
}

/** Everything a discovery pass found, and every candidate the resolvers that missed had checked. */
interface DiscoveryReport<A> {
  readonly sources: ReadonlyArray<ConfigSource<A>>
  readonly candidates: ReadonlyArray<string>
}

/** What the implementation is built from. */
interface ImplRequest<A, I, RR> {
  readonly options: ConfigFileOptions<A, I, RR>
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
  readonly resolverEnv: Context.Context<RR>
}

/** One encode: the value, the file it is for (none for a dry run) and the header to put in front. */
interface EncodeRequest<A> {
  readonly value: A
  readonly target: O.Option<string>
  readonly header: O.Option<string>
}

/** One update: the transform, and the value to start from when nothing is found. */
interface UpdateStep<A> {
  readonly fn: (current: A) => A
  readonly defaultValue: O.Option<A>
}

/** One encode and write to a known path. */
interface WriteRequest<A> {
  readonly value: A
  readonly target: string
  readonly header: O.Option<string>
}

/** Logs a defect a consumer's event hub raised, as a cause, without failing the load. */
const logEmitDefect = (cause: Cause.Cause<never>): Effect.Effect<void> =>
  Effect.logDebug("ConfigEvents.emit: consumer hub raised a defect", cause)

/** Builds every member of the service from the options and the platform it runs on. */
const makeImpl = <A, I, RR>(request: ImplRequest<A, I, RR>): ConfigFileShape<A> => {
  const { fs, options, path, resolverEnv } = request
  const events = O.fromUndefinedOr(options.events)
  const givenValidate = O.fromUndefinedOr(options.validate)
  const givenDefaultPath = O.fromUndefinedOr(options.defaultPath)

  const emit = (payload: ConfigEventPayload): Effect.Effect<void> =>
    O.match(events, {
      onNone: () => Effect.void,
      onSome: (key) =>
        Effect.serviceOption(key).pipe(
          Effect.flatMap(
            O.match({
              onNone: () => Effect.void,
              onSome: (service) =>
                Effect.flatMap(DateTime.now, (timestamp) =>
                  PubSub.publish(service.events, ConfigEvent.make({ timestamp, event: payload }))
                )
            })
          ),
          Effect.asVoid,
          Effect.catchDefect((defect) => logEmitDefect(Cause.die(defect)))
        )
    })

  const sourceRefs = (sources: ReadonlyArray<ConfigSource<A>>): ReadonlyArray<ConfigSourceRef> =>
    A.map(sources, (source) => ConfigSourceRef.make({ path: source.path, resolver: source.resolver }))

  const decode = (decodeRequest: {
    readonly parsed: unknown
    readonly at: O.Option<string>
  }): Effect.Effect<A, ConfigValidationError> =>
    S.decodeUnknownEffect(options.schema)(decodeRequest.parsed, options.parseOptions).pipe(
      Effect.catchTag("SchemaError", (error) =>
        Effect.fail(ConfigValidationError.make({ path: decodeRequest.at, issue: error.issue }))
      )
    )

  const runValidate = (value: A): Effect.Effect<A, ConfigValidationError> =>
    O.match(givenValidate, { onNone: () => Effect.succeed(value), onSome: (check) => check(value) })

  const loadFrom: ConfigFileShape<A>["loadFrom"] = Effect.fn("ConfigFile.loadFrom")(function* (
    target: string
  ): Effect.fn.Return<A, ConfigReadError> {
    const raw = yield* fs
      .readFileString(target)
      .pipe(Effect.mapError((cause) => ConfigFileReadError.make({ path: target, cause })))

    const parsed = yield* options.codec.parse(raw).pipe(
      Effect.mapError(withCodecPath(target)),
      Effect.tapError((error) =>
        emit(ConfigEventPayload.cases.ParseFailed.make({ path: target, codec: options.codec.name, error }))
      )
    )
    yield* emit(ConfigEventPayload.cases.Parsed.make({ path: target, codec: options.codec.name }))

    const validated = yield* decode({ parsed, at: O.some(target) }).pipe(
      Effect.flatMap(runValidate),
      Effect.tapError((error) => emit(ConfigEventPayload.cases.ValidationFailed.make({ path: target, error })))
    )
    yield* emit(ConfigEventPayload.cases.Validated.make({ path: target }))

    return validated
  })

  const probeResolver = (resolver: ConfigResolver<RR>): Effect.Effect<ConfigProbe> => {
    const givenProbe = O.fromUndefinedOr(resolver.resolveProbe)
    const givenMatch = O.fromUndefinedOr(resolver.resolveMatch)
    const bareMatch = Effect.map(
      resolver.resolve,
      O.map((target) => ConfigMatch.make({ path: target }))
    )
    const viaMatch = Effect.map(O.isSome(givenMatch) ? givenMatch.value : bareMatch, (match) =>
      ConfigProbe.make({ match, probed: [] })
    )
    return Effect.provide(O.isSome(givenProbe) ? givenProbe.value : viaMatch, resolverEnv)
  }

  const discoverOne = Effect.fnUntraced(function* (
    resolver: ConfigResolver<RR>
  ): Effect.fn.Return<Discovery<A>, ConfigReadError> {
    const probe = yield* probeResolver(resolver)
    if (O.isNone(probe.match)) return { source: O.none(), misses: probe.probed }
    const match = probe.match.value
    yield* emit(ConfigEventPayload.cases.Discovered.make({ path: match.path, resolver: resolver.name }))
    const value = yield* loadFrom(match.path)
    return { source: O.some({ path: match.path, resolver: resolver.name, match, value }), misses: [] }
  })

  const discoverAll = Effect.fn("ConfigFile.discover")(function* (): Effect.fn.Return<
    DiscoveryReport<A>,
    ConfigReadError
  > {
    const found = yield* Effect.forEach(options.resolvers, (resolver) => discoverOne(resolver), { concurrency: 1 })
    return {
      sources: A.getSomes(A.map(found, (discovery) => discovery.source)),
      candidates: A.flatMap(found, (discovery) => discovery.misses)
    }
  })

  const searched = A.map(options.resolvers, (resolver) => resolver.name)

  const mergeAndEmit = Effect.fnUntraced(function* (
    sources: NonEmptySources<A>
  ): Effect.fn.Return<A, ConfigValidationError> {
    const merged = yield* options.strategy.resolve(sources)
    const value = yield* S.decodeUnknownEffect(S.toType(options.schema))(merged, options.parseOptions).pipe(
      Effect.mapError((error) => ConfigValidationError.make({ path: O.none(), issue: error.issue }))
    )
    const refs = sourceRefs(sources)
    yield* emit(ConfigEventPayload.cases.Resolved.make({ sources: refs, strategy: options.strategy.name }))
    yield* emit(ConfigEventPayload.cases.Loaded.make({ sources: refs }))
    return value
  })

  const loadNow = Effect.fn("ConfigFile.load")(function* (): Effect.fn.Return<A, ConfigLoadError> {
    const { candidates, sources } = yield* discoverAll()
    if (!A.isReadonlyArrayNonEmpty(sources)) {
      yield* emit(ConfigEventPayload.cases.NotFound.make({}))
      return yield* ConfigFileNotFoundError.make({ searched, candidates })
    }
    return yield* mergeAndEmit(sources)
  })

  const loadOrDefault: ConfigFileShape<A>["loadOrDefault"] = Effect.fn("ConfigFile.loadOrDefault")(function* (
    defaultValue: A
  ): Effect.fn.Return<A, ConfigReadError> {
    const { sources } = yield* discoverAll()
    if (!A.isReadonlyArrayNonEmpty(sources)) {
      yield* emit(ConfigEventPayload.cases.NotFound.make({}))
      return defaultValue
    }
    return yield* mergeAndEmit(sources)
  })

  const validate: ConfigFileShape<A>["validate"] = Effect.fn("ConfigFile.validate")(function* (
    value: unknown
  ): Effect.fn.Return<A, ConfigValidationError> {
    const decoded = yield* decode({ parsed: value, at: O.none() })
    return yield* runValidate(decoded)
  })

  const encodeTo = Effect.fnUntraced(function* (
    encodeRequest: EncodeRequest<A>
  ): Effect.fn.Return<string, ConfigEncodeError> {
    const { header, target, value } = encodeRequest
    const encoded = yield* S.encodeEffect(options.schema)(value).pipe(
      Effect.catchTag("SchemaError", (error) =>
        Effect.fail(ConfigValidationError.make({ path: target, issue: error.issue }))
      )
    )
    const serialized = yield* options.codec
      .stringify(encoded)
      .pipe(
        Effect.mapError((error) =>
          O.match(target, { onNone: () => error, onSome: (file) => withCodecPath(error, file) })
        )
      )
    return prependHeader(serialized, header)
  })

  const encodeAndWrite = Effect.fnUntraced(function* (
    writeRequest: WriteRequest<A>
  ): Effect.fn.Return<void, ConfigWriteError> {
    const { header, target, value } = writeRequest
    const serialized = yield* encodeTo({ value, target: O.some(target), header }).pipe(
      Effect.tapError((error) =>
        ConfigCodecError.is(error)
          ? emit(ConfigEventPayload.cases.StringifyFailed.make({ codec: options.codec.name, error }))
          : Effect.void
      )
    )
    yield* fs
      .writeFileString(target, serialized)
      .pipe(Effect.mapError((cause) => ConfigFileWriteError.make({ path: target, cause })))
  })

  const encode: ConfigFileShape<A>["encode"] = dual(
    2,
    Effect.fn("ConfigFile.encode")(function* (
      value: A,
      encodeOptions: ConfigEncodeOptions.Encoded
    ): Effect.fn.Return<string, ConfigEncodeError> {
      return yield* encodeTo({ value, target: O.none(), header: headerOf(encodeOptions) })
    })
  )

  const saveWithoutEmitting = Effect.fnUntraced(function* (value: A): Effect.fn.Return<string, ConfigSaveError> {
    if (O.isNone(givenDefaultPath)) return yield* ConfigDefaultPathMissingError.make({})
    const target = yield* Effect.provide(givenDefaultPath.value, resolverEnv)
    yield* fs
      .makeDirectory(path.dirname(target), { recursive: true })
      .pipe(Effect.mapError((cause) => ConfigFileWriteError.make({ path: target, cause })))
    yield* encodeAndWrite({ value, target, header: O.none() })
    return target
  })

  const writeTo = Effect.fn("ConfigFile.write")(function* (
    writeRequest: WriteRequest<A>
  ): Effect.fn.Return<void, ConfigWriteError> {
    yield* encodeAndWrite(writeRequest)
    yield* emit(ConfigEventPayload.cases.Written.make({ path: writeRequest.target }))
  })

  const write: ConfigFileShape<A>["write"] = dual(
    (args) => P.isString(args[1]),
    (value: A, target: string, encodeOptions?: ConfigEncodeOptions.Encoded) =>
      writeTo({ value, target, header: headerOf(encodeOptions) })
  )

  const save: ConfigFileShape<A>["save"] = Effect.fn("ConfigFile.save")(function* (
    value: A
  ): Effect.fn.Return<string, ConfigSaveError> {
    const target = yield* saveWithoutEmitting(value)
    yield* emit(ConfigEventPayload.cases.Saved.make({ path: target }))
    return target
  })

  const updateLock = Semaphore.makeUnsafe(1)

  const updateOnce = Effect.fnUntraced(function* (step: UpdateStep<A>): Effect.fn.Return<A, ConfigUpdateError> {
    const current = O.isSome(step.defaultValue) ? yield* loadOrDefault(step.defaultValue.value) : yield* loadNow()
    const updated = step.fn(current)
    const target = yield* saveWithoutEmitting(updated)
    yield* emit(ConfigEventPayload.cases.Updated.make({ path: target }))
    return updated
  })

  const updateLocked = Effect.fn("ConfigFile.update")(function* (
    step: UpdateStep<A>
  ): Effect.fn.Return<A, ConfigUpdateError> {
    return yield* updateOnce(step).pipe(updateLock.withPermits(1))
  })

  const update: ConfigFileShape<A>["update"] = dual(
    (args) => P.isFunction(args[0]),
    (fn: (current: A) => A, defaultValue?: A) => updateLocked({ fn, defaultValue: O.fromUndefinedOr(defaultValue) })
  )

  const load: ConfigFileShape<A>["load"] = loadNow()
  const discover: ConfigFileShape<A>["discover"] = Effect.map(discoverAll(), (found) => found.sources)

  return { load, loadFrom, discover, loadOrDefault, validate, encode, write, save, update }
}

type RequirementsOf<Rs extends ConfigResolver<unknown>> =
  | Effect.Services<Rs["resolve"]>
  | Effect.Services<NonNullable<Rs["resolveMatch"]>>
  | Effect.Services<NonNullable<Rs["resolveProbe"]>>

/**
 * A key whose service is exactly `ConfigFileShape<A>`. The three-part intersection pins the shape: a key whose shape
 * adds members fails to match, because this layer could not supply them.
 */
type ConfigFileKey<Self, A, Shape extends ConfigFileShape<A>> = Context.Key<Self, Shape> &
  Context.Key<Self, ConfigFileShape<A>> &
  ([ConfigFileShape<NoInfer<A>>] extends [Shape] ? unknown : never)

/** The key seen as a key of exactly `ConfigFileShape<A>`, the service a layer builds. */
const shapeKey = <Self, A, Shape extends ConfigFileShape<A>>(
  key: ConfigFileKey<Self, A, Shape>
): Context.Key<Self, ConfigFileShape<A>> => key

/** The service a layer provides, built from the implementation's members, each named as the shape names it. */
const serviceOf = <A>(service: ConfigFileShape<A>): ConfigFileShape<A> => {
  const discover: ConfigFileShape<A>["discover"] = service.discover
  const encode: ConfigFileShape<A>["encode"] = service.encode
  const load: ConfigFileShape<A>["load"] = service.load
  const loadFrom: ConfigFileShape<A>["loadFrom"] = service.loadFrom
  const loadOrDefault: ConfigFileShape<A>["loadOrDefault"] = service.loadOrDefault
  const save: ConfigFileShape<A>["save"] = service.save
  const update: ConfigFileShape<A>["update"] = service.update
  const validate: ConfigFileShape<A>["validate"] = service.validate
  const write: ConfigFileShape<A>["write"] = service.write
  return { discover, encode, load, loadFrom, loadOrDefault, save, update, validate, write }
}

const layer: {
  <
    Self,
    A,
    I,
    RR = never,
    Shape extends ConfigFileShape<A> = ConfigFileShape<A>,
    const Rs extends ReadonlyArray<ConfigResolver<unknown>> = ReadonlyArray<ConfigResolver<RR>>
  >(
    tag: ConfigFileKey<Self, A, Shape>,
    options: Omit<ConfigFileOptions<A, I, RR>, "resolvers"> & { readonly resolvers: Rs }
  ): Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path | RR | RequirementsOf<Rs[number]>>
  <A, I, RR = never, const Rs extends ReadonlyArray<ConfigResolver<unknown>> = ReadonlyArray<ConfigResolver<RR>>>(
    options: Omit<ConfigFileOptions<A, I, RR>, "resolvers"> & { readonly resolvers: Rs }
  ): <Self, Shape extends ConfigFileShape<A> = ConfigFileShape<A>>(
    tag: ConfigFileKey<Self, A, Shape>
  ) => Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path | RR | RequirementsOf<Rs[number]>>
} = dual(
  2,
  <Self, A, I, RR = never, Shape extends ConfigFileShape<A> = ConfigFileShape<A>>(
    ConfigFile: ConfigFileKey<Self, A, Shape>,
    options: ConfigFileOptions<A, I, RR>
  ): Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path | RR> =>
    Layer.effect(
      shapeKey(ConfigFile),
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const resolverEnv = yield* Effect.context<RR>()
        return serviceOf(makeImpl({ options, fs, path, resolverEnv }))
      })
    )
)

/** Answers a platform failure of the seeded test directory with a named defect. */
const dieForDirectory =
  (directory: string) =>
  (cause: PlatformError.PlatformError): Effect.Effect<never> =>
    Effect.die(TestDirectoryDefect.make({ path: directory, cause }))

const testLayer: {
  <Self, A, I, Shape extends ConfigFileShape<A> = ConfigFileShape<A>>(
    tag: ConfigFileKey<Self, A, Shape>,
    options: ConfigFileTestOptions<A, I>
  ): Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path>
  <A, I>(
    options: ConfigFileTestOptions<A, I>
  ): <Self, Shape extends ConfigFileShape<A> = ConfigFileShape<A>>(
    tag: ConfigFileKey<Self, A, Shape>
  ) => Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  <Self, A, I, Shape extends ConfigFileShape<A> = ConfigFileShape<A>>(
    ConfigFile: ConfigFileKey<Self, A, Shape>,
    options: ConfigFileTestOptions<A, I>
  ): Layer.Layer<Self, never, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      shapeKey(ConfigFile),
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const resolverEnv = yield* Effect.context<FileSystem.FileSystem | Path.Path>()

        const dir = yield* fs
          .makeTempDirectory({ prefix: "effected-config-file-" })
          .pipe(Effect.catchTag("PlatformError", dieForDirectory("effected-config-file-")))
        yield* Effect.addFinalizer(() =>
          fs.remove(dir, { recursive: true }).pipe(Effect.catchTag("PlatformError", dieForDirectory(dir)))
        )

        yield* Effect.forEach(
          R.toEntries(options.files),
          ([name, content]) => {
            const target = path.join(dir, name)
            return fs
              .makeDirectory(path.dirname(target), { recursive: true })
              .pipe(
                Effect.andThen(fs.writeFileString(target, content)),
                Effect.catchTag("PlatformError", dieForDirectory(target))
              )
          },
          { concurrency: 1, discard: true }
        )

        const resolvers = A.map(R.keys(options.files), (name) => Resolvers.staticDir({ dir, filename: name }))
        const validateOption = O.match(O.fromUndefinedOr(options.validate), {
          onNone: () => ({}),
          onSome: (check) => ({ validate: check })
        })

        const service = makeImpl({
          options: {
            schema: options.schema,
            codec: options.codec,
            strategy: options.strategy,
            resolvers,
            ...validateOption
          },
          fs,
          path,
          resolverEnv
        })
        return serviceOf(service)
      })
    )
)

const read: {
  <A, I>(path: string, options: ConfigReadOptions<A, I>): Effect.Effect<A, ConfigReadError, FileSystem.FileSystem>
  <A, I>(options: ConfigReadOptions<A, I>): (path: string) => Effect.Effect<A, ConfigReadError, FileSystem.FileSystem>
} = dual(
  2,
  Effect.fn("ConfigFile.read")(function* <A, I>(
    path: string,
    options: ConfigReadOptions<A, I>
  ): Effect.fn.Return<A, ConfigReadError, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem

    const raw = yield* fs
      .readFileString(path)
      .pipe(Effect.mapError((cause) => ConfigFileReadError.make({ path, cause })))

    const parsed = yield* options.codec.parse(raw).pipe(Effect.mapError(withCodecPath(path)))

    return yield* S.decodeUnknownEffect(options.schema)(parsed, options.parseOptions).pipe(
      Effect.catchTag("SchemaError", (error) =>
        Effect.fail(ConfigValidationError.make({ path: O.some(path), issue: error.issue }))
      )
    )
  })
)

/**
 * The config file service: a per-schema service factory, its layers, and the one-shot `read`.
 *
 * **Details**
 *
 * - `Service<Self, A>()(id)` makes a uniquely keyed service class for one config schema.
 * - `layer(tag, options)` builds the live layer. Resolver requirements flow into the layer's `R`: the result is
 *   `Layer<Self, never, FileSystem | Path | RR>`, so the platform services and every resolver's needs are visible at
 *   the provide site.
 * - `testLayer(tag, options)` seeds `files` into a temporary directory, wires the real live implementation over them,
 *   and removes the directory when the layer's scope closes. It is not a mock: it runs the same implementation as
 *   `layer`, so tests exercise the actual codec, resolver and merge pipeline. The consumer supplies the `FileSystem`
 *   layer, and the directory is made through `FileSystem.makeTempDirectory`.
 * - `read(path, options)` reads, decodes and validates one explicit path: no service, no layer, no tag, no resolver
 *   chain and no write path. Its error channel is `ConfigReadError`, the same union `loadFrom` carries. Reach for
 *   `layer` the moment discovery or writing is wanted, rather than growing this.
 *
 * **Gotchas**
 *
 * `layer` is a layer-returning function, not a layer: calling it twice builds two independent service instances. Bind
 * its result to a const and provide that const.
 *
 * `tag` is a `Service` key whose service type is `ConfigFileShape<A>` for the schema's `A`. A key whose shape adds
 * members is a compile error, reported as an argument "not assignable to parameter of type 'never'", because the layer
 * could not supply them. The check cannot see through method-syntax parameter bivariance: a member redeclared as a
 * method with a wider parameter still compiles.
 *
 * **Example** (Build a JSON config layer for an explicit path)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import * as S from "effect/Schema"
 *
 * import { ConfigFile } from "@beep/config-file/ConfigFile"
 * import { ConfigResolver } from "@beep/config-file/ConfigResolver"
 * import { JsonCodec } from "@beep/config-file/JsonCodec"
 * import { MergeStrategy } from "@beep/config-file/MergeStrategy"
 *
 * const AppShape = S.Struct({ port: S.Finite })
 * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
 *
 * const AppConfigLive = ConfigFile.layer(AppConfig, {
 *   schema: AppShape,
 *   codec: JsonCodec,
 *   resolvers: [ConfigResolver.explicitPath("./app.config.json")],
 *   strategy: MergeStrategy.firstMatch<typeof AppShape.Type>()
 * })
 * Layer.isLayer(AppConfigLive) // => true
 * AppConfig.key // => "app/Config"
 * ```
 *
 * @category services
 */
export const ConfigFile = {
  Service,
  layer,
  testLayer,
  read
} as const
