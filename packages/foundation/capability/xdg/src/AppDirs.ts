/**
 * App-namespaced XDG directories: the five-rung precedence per kind, the
 * runtime directory, the config and data search paths, and on-demand creation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AbsolutePath } from "./Absolute.ts"
import { NativeDirs } from "./NativeDirs.schema.ts"
import type { XdgPlatform, XdgShape } from "./Xdg.ts"
import { Xdg, currentPlatform } from "./Xdg.ts"
import { $I } from "./internal/identity.ts"

const quoted = (text: string): string =>
  Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(text), identity)

/**
 * An invalid application directory namespace.
 *
 * **Details**
 *
 * Indicates that an application namespace is not a single non-empty path
 * component. `AppDirs.layer` dies with it: a namespace can only come from code.
 *
 * **Example** (Describe an invalid namespace)
 *
 * ```ts
 * import { AppDirsNamespaceError } from "@beep/xdg/AppDirs"
 *
 * const error = AppDirsNamespaceError.make({ message: "AppDirs.layer: `namespace` must not be empty" })
 * error.message // => "AppDirs.layer: `namespace` must not be empty"
 * ```
 *
 * @see {@link AppDirsNamespaceError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class AppDirsNamespaceError extends S.TaggedError<AppDirsNamespaceError, { readonly brand: unique symbol }>(
  $I.id("AppDirsNamespaceError")
)(
  "AppDirsNamespaceError",
  {
    message: S.String.pipe(
      S.annotateKey({ description: "Explains why the namespace cannot name an application directory." })
    )
  },
  { description: "An invalid application directory namespace." }
) {
  static readonly is = S.is(this)
}

export declare namespace AppDirsNamespaceError {
  /**
   * {@link AppDirsNamespaceError} as it is encoded.
   *
   * @see {@link AppDirsNamespaceError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AppDirsNamespaceError"
    readonly message: string
  }
}

/**
 * The four directory kinds XDG separates, plus the runtime directory.
 *
 * **Example** (Validate directory kinds)
 *
 * ```ts
 * import { AppDirKind } from "@beep/xdg/AppDirs"
 *
 * AppDirKind.is.runtime("runtime") // => true
 * ```
 *
 * @see {@link AppDirKind.Encoded} for the accepted app dir kind values
 * @category models
 */
// literal-case: each member names a property of ResolvedAppDirs, NativeDirs and AppDirOverrides
export const AppDirKind = LiteralKit(["config", "data", "cache", "state", "runtime"]).pipe(
  $I.annotate("AppDirKind", { description: "The four directory kinds XDG separates, plus the runtime directory." })
)

export type AppDirKind = typeof AppDirKind.Type

export declare namespace AppDirKind {
  /**
   * {@link AppDirKind} as it is encoded.
   *
   * @see {@link AppDirKind} for the schema that checks the accepted app dir kind values
   * @category models
   */
  export type Encoded = AppDirKind
}

const LadderKind = AppDirKind.omit(["runtime"])

type LadderKind = typeof LadderKind.Type

/**
 * Indicates that an application directory could not be created.
 *
 * **Details**
 *
 * The only way `AppDirs` fails. Resolution cannot fail (it happens once, at
 * layer construction, from an environment that is already resolved), so this
 * error means exactly one thing: the `mkdir -p` did not work. `directory` says
 * which kind, `path` says where, and `cause` carries the underlying
 * `PlatformError` structurally.
 *
 * **Example** (Inspect a directory creation failure)
 *
 * ```ts
 * import { AppDirsError } from "@beep/xdg/AppDirs"
 *
 * const error = AppDirsError.make({ directory: "config", path: "/app/config", cause: "permission denied" })
 * error.message // => "Failed to create the config directory at \"/app/config\""
 * ```
 *
 * @see {@link AppDirsError.Encoded} for fields such as `_tag` and `directory`
 * @category errors
 */
export class AppDirsError extends S.TaggedError<AppDirsError, { readonly brand: unique symbol }>($I.id("AppDirsError"))(
  "AppDirsError",
  {
    directory: AppDirKind.pipe(S.annotateKey({ description: "Which directory kind failed." })),
    path: S.String.pipe(S.annotateKey({ description: "The path that could not be created." })),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Indicates that an application directory could not be created." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Describes the failed directory creation.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { AppDirsError } from "@beep/xdg/AppDirs"
   *
   * AppDirsError.make({ directory: "data", path: "/app/data", cause: "denied" }).message // => "Failed to create the data directory at \"/app/data\""
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Failed to create the ${this.directory} directory at "${this.path}"`
  }
}

export declare namespace AppDirsError {
  /**
   * {@link AppDirsError} as it is encoded.
   *
   * @see {@link AppDirsError} for the schema that checks fields such as `_tag` and `directory`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AppDirsError"
    readonly directory: AppDirKind.Encoded
    readonly path: string
    readonly cause: S.Json
  }
}

/**
 * Indicates that a per-kind directory override is not an absolute path.
 *
 * **Details**
 *
 * Like an invalid namespace, a relative override can only come from code, so
 * it is a defect at layer construction rather than a typed error: used as
 * given it would win rung 1 and resolve against the working directory.
 * `directory` names the kind and `path` the rejected value. When several
 * overrides are relative, the first in {@link AppDirKind} order is reported.
 *
 * **Example** (Describe a relative override)
 *
 * ```ts
 * import { AppDirsOverrideError } from "@beep/xdg/AppDirs"
 *
 * const error = AppDirsOverrideError.make({ directory: "cache", path: "cache" })
 * error.message // => "AppDirs.layer: the cache override must be an absolute path, received \"cache\""
 * ```
 *
 * @see {@link AppDirsOverrideError.Encoded} for fields such as `_tag` and `directory`
 * @see {@link AppDirOverrides} for where the caller sets the rejected path
 * @see {@link AppDirsNamespaceError} for failures specific to the namespace
 * @category errors
 */
export class AppDirsOverrideError extends S.TaggedError<AppDirsOverrideError, { readonly brand: unique symbol }>(
  $I.id("AppDirsOverrideError")
)(
  "AppDirsOverrideError",
  {
    directory: AppDirKind.pipe(S.annotateKey({ description: "Which directory kind carried the relative override." })),
    path: S.String.pipe(S.annotateKey({ description: "The rejected override value." }))
  },
  { description: "Indicates that a per-kind directory override is not an absolute path." }
) {
  static readonly is = S.is(this)

  /**
   * Describes the rejected override.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { AppDirsOverrideError } from "@beep/xdg/AppDirs"
   *
   * AppDirsOverrideError.make({ directory: "config", path: "./config" }).message // => "AppDirs.layer: the config override must be an absolute path, received \"./config\""
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `AppDirs.layer: the ${this.directory} override must be an absolute path, received ${quoted(this.path)}`
  }
}

export declare namespace AppDirsOverrideError {
  /**
   * {@link AppDirsOverrideError} as it is encoded.
   *
   * @see {@link AppDirsOverrideError} for the schema that checks fields such as `_tag` and `directory`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AppDirsOverrideError"
    readonly directory: AppDirKind.Encoded
    readonly path: string
  }
}

/**
 * The fully resolved, app-namespaced directories.
 *
 * **Details**
 *
 * `runtime` is `Option.none()` unless `$XDG_RUNTIME_DIR` is set or
 * `dirs.runtime` overrides it. There is no defensible fallback for a runtime
 * directory (it must be user-owned, mode 0700 and cleaned on logout), so
 * inventing one would be a lie. `configSearchPath` is where to look for
 * configuration, in priority order: the app's own config directory, then each
 * `$XDG_CONFIG_DIRS` entry namespaced. It is what makes `XdgConfig.resolver`
 * a real search rather than a single stat.
 *
 * **Example** (Inspect ordered configuration candidates)
 *
 * ```ts
 * import { ResolvedAppDirs } from "@beep/xdg/AppDirs"
 *
 * const dirs = ResolvedAppDirs.make({
 *   config: "/app/config",
 *   data: "/app/data",
 *   cache: "/app/cache",
 *   state: "/app/state",
 *   configSearchPath: ["/app/config", "/etc/xdg/myapp"],
 *   dataSearchPath: ["/app/data"]
 * })
 * dirs.configSearchPath // => ["/app/config", "/etc/xdg/myapp"]
 * ```
 *
 * @see {@link ResolvedAppDirs.Encoded} for fields such as `config` and `data`
 * @category models
 */
export class ResolvedAppDirs extends S.Opaque<ResolvedAppDirs, { readonly brand: unique symbol }>()(
  S.Struct({
    config: S.String.pipe(S.annotateKey({ description: "The app's configuration directory." })),
    data: S.String.pipe(S.annotateKey({ description: "The app's data directory." })),
    cache: S.String.pipe(S.annotateKey({ description: "The app's cache directory." })),
    state: S.String.pipe(S.annotateKey({ description: "The app's state directory." })),
    runtime: S.String.pipe(
      S.annotateKey({ description: "The app's runtime directory." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    configSearchPath: S.Array(S.String).pipe(
      S.annotateKey({ description: "Where to look for configuration, in priority order." })
    ),
    dataSearchPath: S.Array(S.String).pipe(
      S.annotateKey({ description: "Where to look for data files, in priority order." })
    )
  }).pipe($I.annotate("ResolvedAppDirs", { description: "The fully resolved, app-namespaced directories." }))
) {}

export declare namespace ResolvedAppDirs {
  /**
   * {@link ResolvedAppDirs} as it is encoded.
   *
   * @see {@link ResolvedAppDirs} for the schema that checks fields such as `config` and `data`
   * @category models
   */
  export interface Encoded {
    readonly config: string
    readonly data: string
    readonly cache: string
    readonly state: string
    readonly runtime?: string
    readonly configSearchPath: ReadonlyArray<string>
    readonly dataSearchPath: ReadonlyArray<string>
  }
}

/**
 * Per-kind absolute directory overrides. Each wins outright over every other rung.
 *
 * **Gotchas**
 *
 * Each path must be absolute (POSIX, a drive root or a UNC share) and is then
 * used verbatim, unnormalized. `AppDirs.layer` checks its `dirs` at layer
 * construction and dies with an {@link AppDirsOverrideError} on a relative
 * one, as it does on an invalid namespace.
 *
 * **Example** (Make directory overrides)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { AppDirOverrides } from "@beep/xdg/AppDirs"
 *
 * const overrides = AppDirOverrides.make({ config: O.some("/app/config") })
 * overrides.config // => O.some("/app/config")
 * overrides.cache // => O.none()
 * ```
 *
 * @see {@link AppDirOverrides.Encoded} for fields such as `config` and `data`
 * @see {@link AbsolutePath} for the path required for each override
 * @category models
 */
export class AppDirOverrides extends S.Opaque<AppDirOverrides, { readonly brand: unique symbol }>()(
  S.Struct({
    config: AbsolutePath.pipe(
      S.annotateKey({ description: "The config directory path, absolute and used verbatim." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    data: AbsolutePath.pipe(
      S.annotateKey({ description: "The data directory path, absolute and used verbatim." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cache: AbsolutePath.pipe(
      S.annotateKey({ description: "The cache directory path, absolute and used verbatim." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    state: AbsolutePath.pipe(
      S.annotateKey({ description: "The state directory path, absolute and used verbatim." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    runtime: AbsolutePath.pipe(
      S.annotateKey({ description: "The runtime directory path, absolute and used verbatim." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("AppDirOverrides", {
      description: "Per-kind absolute directory overrides. Each wins outright over every other rung."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace AppDirOverrides {
  /**
   * {@link AppDirOverrides} as it is encoded.
   *
   * @see {@link AppDirOverrides} for the schema that checks fields such as `config` and `data`
   * @category models
   */
  export interface Encoded {
    readonly config?: string
    readonly data?: string
    readonly cache?: string
    readonly state?: string
    readonly runtime?: string
  }
}

/**
 * Options for resolving application directories through the five-level precedence.
 *
 * **Details**
 *
 * `AppDirs.layer` takes the encoded form, so write `fallbackDir: ".myapp"`
 * and omit `dirs` when unused. `namespace` is one path component: non-empty
 * and free of path separators, since a namespace containing `..` or `/` would
 * resolve the app's directories outside `$HOME`; it is checked as a defect at
 * layer construction. `native` uses the OS-native directories where the
 * platform has them (darwin and win32), and is only consulted when no XDG
 * variable and no explicit override applies.
 *
 * **Gotchas**
 *
 * The last two rungs, `$HOME/<fallbackDir>` and then `$HOME/.<namespace>`,
 * are not the XDG spec's per-kind defaults (`~/.config`, `~/.local/share`, …):
 * all four kinds collapse to the one directory. A CLI wanting spec defaults
 * passes them as `dirs` overrides.
 *
 * **Example** (Make application directory options)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { AppDirsOptions } from "@beep/xdg/AppDirs"
 *
 * const options = AppDirsOptions.make({ namespace: "myapp", native: O.some(true) })
 * options.fallbackDir // => O.none()
 * ```
 *
 * @see {@link AppDirsOptions.Encoded} for fields such as `namespace` and `native`
 * @see {@link AppDirsNamespaceError} for how an invalid namespace is reported
 * @see {@link AppDirOverrides} for the directories a caller can replace
 * @category models
 */
export class AppDirsOptions extends S.Opaque<AppDirsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    namespace: S.String.pipe(
      S.annotateKey({
        description: "The application namespace, one path component, validated as a defect during layer construction."
      })
    ),
    native: S.Boolean.pipe(
      S.annotateKey({ description: "Use the OS-native directories where the platform has them. Defaults to false." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fallbackDir: S.String.pipe(
      S.annotateKey({ description: "A single dot-directory under HOME that all four kinds collapse to." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    dirs: AppDirOverrides.pipe(
      S.annotateKey({ description: "Per-kind absolute overrides, checked at layer construction." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("AppDirsOptions", {
      description: "Options for resolving application directories through the five-level precedence."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace AppDirsOptions {
  /**
   * {@link AppDirsOptions} as it is encoded.
   *
   * @see {@link AppDirsOptions} for the schema that checks fields such as `namespace` and `native`
   * @category models
   */
  export interface Encoded {
    readonly namespace: string
    readonly native?: boolean
    readonly fallbackDir?: string
    readonly dirs?: AppDirOverrides.Encoded
  }
}

const searchPath = (input: {
  readonly own: string
  readonly systemDirs: ReadonlyArray<string>
  readonly namespace: string
  readonly path: Path.Path
}): ReadonlyArray<string> =>
  A.prepend(
    A.map(input.systemDirs, (dir) => input.path.join(dir, input.namespace)),
    input.own
  )

const resolveAll = (input: {
  readonly options: AppDirsOptions.Encoded
  readonly paths: XdgShape
  readonly platform: XdgPlatform
  readonly path: Path.Path
}): ResolvedAppDirs => {
  const { options, paths, platform, path } = input
  const namespace = options.namespace
  const overrides = O.fromUndefinedOr(options.dirs)
  const native = pipe(
    O.fromUndefinedOr(options.native),
    O.filter((native: boolean) => native),
    O.flatMap(() => NativeDirs.resolve({ platform, namespace, paths, path }))
  )
  const xdgHome = LadderKind.match({
    config: () => paths.configHome,
    data: () => paths.dataHome,
    cache: () => paths.cacheHome,
    state: () => paths.stateHome
  })
  const forKind = (kind: LadderKind): string =>
    A.headNonEmpty(
      A.append(
        A.getSomes([
          O.flatMap(overrides, (dirs) => O.fromUndefinedOr(dirs[kind])),
          O.map(xdgHome(kind), (home) => path.join(home, namespace)),
          O.map(native, (dirs) => dirs[kind]),
          O.map(O.fromUndefinedOr(options.fallbackDir), (fallback) => path.join(paths.home, fallback))
        ]),
        path.join(paths.home, `.${namespace}`)
      )
    )
  const config = forKind("config")
  const data = forKind("data")
  return ResolvedAppDirs.make({
    config,
    data,
    cache: forKind("cache"),
    state: forKind("state"),
    runtime: overrides.pipe(
      O.flatMap((dirs) => O.fromUndefinedOr(dirs.runtime)),
      O.orElse(() => O.map(paths.runtimeDir, (dir) => path.join(dir, namespace)))
    ),
    configSearchPath: searchPath({ own: config, systemDirs: paths.configDirs, namespace, path }),
    dataSearchPath: searchPath({ own: data, systemDirs: paths.dataDirs, namespace, path })
  })
}

const NamespaceComponent = S.String.check(
  S.isPattern(/^[^/\\]*$/, {
    description: "A namespace contains neither forward slashes nor backslashes.",
    expected: "a namespace without separators"
  }),
  S.makeFilter((value: string) => value !== "." && value !== "..", {
    description: "A namespace is neither the current nor parent directory component.",
    expected: "a namespace without traversal"
  })
).pipe(
  $I.annotate("NamespaceComponent", { description: "A namespace confined to one path component." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const badNamespace = (namespace: string): O.Option<AppDirsNamespaceError> => {
  if (Str.isEmpty(namespace)) {
    return O.some(AppDirsNamespaceError.make({ message: "AppDirs.layer: `namespace` must not be empty" }))
  }
  if (NamespaceComponent.is(namespace)) return O.none()
  return O.some(
    AppDirsNamespaceError.make({
      message: `AppDirs.layer: \`namespace\` must be a single path component, received ${quoted(namespace)}`
    })
  )
}

const badOverride = (dirs: O.Option<AppDirOverrides.Encoded>): O.Option<AppDirsOverrideError> =>
  A.findFirst(AppDirKind.literals, (directory) =>
    pipe(
      O.flatMap(dirs, (overrides) => O.fromUndefinedOr(overrides[directory])),
      O.filter((path) => !AbsolutePath.is(path)),
      O.map((path) => AppDirsOverrideError.make({ directory, path }))
    )
  )

/**
 * App-namespaced directory resolution and on-demand creation.
 *
 * **Details**
 *
 * `dirs` is a value, not an `Effect`: the environment is fixed when the
 * layer is built, so resolution happens there, exactly once. Reading a path
 * cannot fail and cannot be observed to do IO. Only the `ensure*` operations
 * touch the filesystem, and they are the only fallible members.
 *
 * @category services
 */
export interface AppDirsShape {
  /** The namespace these directories were resolved for. */
  readonly namespace: string
  /** The resolved directories. Reading them cannot fail. */
  readonly dirs: ResolvedAppDirs
  /** Create every directory that exists in the resolution, and return them all. */
  readonly ensure: Effect.Effect<ResolvedAppDirs, AppDirsError>
  /** Create the config directory if it does not exist, and return it. */
  readonly ensureConfig: Effect.Effect<string, AppDirsError>
  /** Create the data directory if it does not exist, and return it. */
  readonly ensureData: Effect.Effect<string, AppDirsError>
  /** Create the cache directory if it does not exist, and return it. */
  readonly ensureCache: Effect.Effect<string, AppDirsError>
  /** Create the state directory if it does not exist, and return it. */
  readonly ensureState: Effect.Effect<string, AppDirsError>
  /**
   * Create the runtime directory if there is one, and return it: `Option.none()`
   * when no runtime directory is configured, and then nothing is created and
   * nothing fails.
   */
  readonly ensureRuntime: Effect.Effect<O.Option<string>, AppDirsError>
}

/**
 * App-namespaced XDG directories, with on-demand creation.
 *
 * **Gotchas**
 *
 * `AppDirs.layer` is a layer-returning function: calling it twice builds two
 * independent services. Bind its result to a const and provide that const.
 *
 * **Example** (Resolve the directories against a fixed environment)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Layer from "effect/Layer"
 * import * as Path from "effect/Path"
 *
 * import { AppDirs } from "@beep/xdg/AppDirs"
 * import { Xdg, XdgPaths } from "@beep/xdg/Xdg"
 *
 * const xdg = Xdg.layerFrom(XdgPaths.make({ home: "/srv/ada", configDirs: ["/etc/xdg"], dataDirs: [] }))
 * const live = AppDirs.layer({ namespace: "myapp" }).pipe(
 *   Layer.provide(Layer.mergeAll(xdg, FileSystem.layerNoop({}), Path.layer))
 * )
 * AppDirs.pipe(Effect.map((appDirs) => appDirs.dirs.configSearchPath), Effect.provide(live), Effect.runSync) // => ["/srv/ada/.myapp", "/etc/xdg/myapp"]
 * ```
 *
 * @category services
 */
export class AppDirs extends Context.Service<AppDirs, AppDirsShape>()($I.id("AppDirs")) {
  /**
   * Resolve the namespace's directories against the ambient {@link Xdg}
   * environment and platform.
   *
   * **Details**
   *
   * The error channel is `never`. The one failure that could happen during
   * resolution, an unset `HOME`, surfaces on `Xdg.layer` as an `XdgEnvError`,
   * before an `AppDirs` exists at all. An invalid namespace dies with an
   * {@link AppDirsNamespaceError}, and a relative override with an
   * {@link AppDirsOverrideError}.
   *
   * **Example** (Construct an application directory layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { AppDirs } from "@beep/xdg/AppDirs"
   *
   * Layer.isLayer(AppDirs.layer({ namespace: "myapp", native: true })) // => true
   * ```
   *
   * @category layers
   */
  static layer(options: AppDirsOptions.Encoded): Layer.Layer<AppDirs, never, Xdg | FileSystem.FileSystem | Path.Path> {
    return Layer.effect(
      AppDirs,
      Effect.gen(function* () {
        yield* badNamespace(options.namespace).pipe(
          O.orElse(() => badOverride(O.fromUndefinedOr(options.dirs))),
          O.match({
            onNone: () => Effect.void,
            onSome: (invalid) => Effect.die(invalid)
          })
        )

        const paths = yield* Xdg
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const platform = yield* currentPlatform

        const resolved = resolveAll({ options, paths, platform, path })

        const makeDir: {
          (kind: AppDirKind, target: string): Effect.Effect<string, AppDirsError>
          (target: string): (kind: AppDirKind) => Effect.Effect<string, AppDirsError>
        } = dual(2, (kind: AppDirKind, target: string): Effect.Effect<string, AppDirsError> =>
          fs.makeDirectory(target, { recursive: true }).pipe(
            Effect.mapError((cause) => AppDirsError.make({ directory: kind, path: target, cause })),
            Effect.as(target)
          )
        )

        const makeRuntime = O.match(resolved.runtime, {
          onNone: (): Effect.Effect<O.Option<string>, AppDirsError> => Effect.succeedNone,
          onSome: (target): Effect.Effect<O.Option<string>, AppDirsError> => Effect.asSome(makeDir("runtime", target))
        })

        const namespace: AppDirsShape["namespace"] = options.namespace
        const dirs: AppDirsShape["dirs"] = resolved
        const ensureConfig: AppDirsShape["ensureConfig"] = makeDir("config", resolved.config).pipe(
          Effect.withSpan("AppDirs.ensureConfig")
        )
        const ensureData: AppDirsShape["ensureData"] = makeDir("data", resolved.data).pipe(
          Effect.withSpan("AppDirs.ensureData")
        )
        const ensureCache: AppDirsShape["ensureCache"] = makeDir("cache", resolved.cache).pipe(
          Effect.withSpan("AppDirs.ensureCache")
        )
        const ensureState: AppDirsShape["ensureState"] = makeDir("state", resolved.state).pipe(
          Effect.withSpan("AppDirs.ensureState")
        )
        const ensureRuntime: AppDirsShape["ensureRuntime"] = makeRuntime.pipe(Effect.withSpan("AppDirs.ensureRuntime"))
        const ensure: AppDirsShape["ensure"] = Effect.gen(function* () {
          yield* makeDir("config", resolved.config)
          yield* makeDir("data", resolved.data)
          yield* makeDir("cache", resolved.cache)
          yield* makeDir("state", resolved.state)
          yield* makeRuntime
          return resolved
        }).pipe(Effect.withSpan("AppDirs.ensure"))

        return AppDirs.of({
          namespace,
          dirs,
          ensure,
          ensureConfig,
          ensureData,
          ensureCache,
          ensureState,
          ensureRuntime
        })
      })
    )
  }
}
