/**
 * The XDG Base Directory environment, read once at layer construction, and the
 * platform the native-directory decisions are taken against.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, flow, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { HostProcessPlatform } from "@beep/utils/HostProcess"

import { AbsolutePath, isAbsolutePosix, isAbsoluteWin32 } from "./Absolute.ts"
import { $I } from "./internal/identity.ts"

/**
 * The operating system the path decisions are taken against.
 *
 * **Details**
 *
 * The members are Node's `process.platform` values, modeled as a schema rather
 * than borrowed from the ambient `NodeJS.Platform` type so the package's public
 * surface names nothing it does not own.
 *
 * **Example** (Validate an operating system)
 *
 * ```ts
 * import { XdgPlatform } from "@beep/xdg/Xdg"
 *
 * XdgPlatform.is.win32("win32") // => true
 * ```
 *
 * @see {@link XdgPlatform.Encoded} for the accepted xdg platform values
 * @category models
 */
// literal-case: Node's process.platform values, which the host reports as written
export const XdgPlatform = LiteralKit([
  "aix",
  "android",
  "darwin",
  "freebsd",
  "haiku",
  "linux",
  "openbsd",
  "sunos",
  "win32",
  "cygwin",
  "netbsd"
]).pipe($I.annotate("XdgPlatform", { description: "The operating system the path decisions are taken against." }))

export type XdgPlatform = typeof XdgPlatform.Type

export declare namespace XdgPlatform {
  /**
   * {@link XdgPlatform} as it is encoded.
   *
   * @see {@link XdgPlatform} for the schema that checks the accepted xdg platform values
   * @category models
   */
  export type Encoded = XdgPlatform
}

/**
 * The platform every native-directory decision is taken against.
 *
 * **Details**
 *
 * Reads `HostProcessPlatform` from `@beep/utils/HostProcess`, which defaults
 * to `process.platform`. A platform outside {@link XdgPlatform} (or no
 * `process` at all, as in a browser or a worker, where the reference reads
 * `"browser"`) behaves as Linux: XDG is the convention, with no native
 * override. A test pins macOS or Windows semantics with
 * `Effect.provideService(HostProcessPlatform, "win32")`.
 *
 * **Example** (Pin Windows semantics)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { HostProcessPlatform } from "@beep/utils/HostProcess"
 * import { currentPlatform } from "@beep/xdg/Xdg"
 *
 * Effect.runSync(currentPlatform.pipe(Effect.provideService(HostProcessPlatform, "win32"))) // => "win32"
 * Effect.runSync(currentPlatform.pipe(Effect.provideService(HostProcessPlatform, "browser"))) // => "linux"
 * ```
 *
 * @category getters
 */
export const currentPlatform: Effect.Effect<XdgPlatform> = Effect.map(HostProcessPlatform, (platform) =>
  A.headNonEmpty(A.append(A.getSomes([O.liftPredicate(platform, XdgPlatform.is)]), XdgPlatform.Enum.linux))
)

/**
 * Indicates that the environment cannot satisfy XDG directory resolution.
 *
 * **Details**
 *
 * Raised only for `HOME`, when it is unset, empty or relative, and for a
 * variable whose `ConfigProvider` cannot be read: every other XDG variable is
 * optional by construction, and its absence is a resolved default rather than
 * a failure. `cause` carries the underlying `ConfigError` structurally.
 *
 * **Example** (Inspect the missing HOME failure)
 *
 * ```ts
 * import { XdgEnvError } from "@beep/xdg/Xdg"
 *
 * const error = XdgEnvError.make({ variable: "HOME", cause: "missing environment value" })
 * error.message // => "The HOME environment variable is not set to an absolute path"
 * ```
 *
 * @see {@link XdgEnvError.Encoded} for fields such as `_tag` and `variable`
 * @category errors
 */
export class XdgEnvError extends S.TaggedError<XdgEnvError, { readonly brand: unique symbol }>($I.id("XdgEnvError"))(
  "XdgEnvError",
  {
    variable: S.String.pipe(
      S.annotateKey({
        description: "The environment variable that was required and not found as an absolute path."
      })
    ),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Indicates that the environment cannot satisfy XDG directory resolution." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Describes the failed environment lookup.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { XdgEnvError } from "@beep/xdg/Xdg"
   *
   * XdgEnvError.make({ variable: "HOME", cause: "unset" }).message // => "The HOME environment variable is not set to an absolute path"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `The ${this.variable} environment variable is not set to an absolute path`
  }
}

export declare namespace XdgEnvError {
  /**
   * {@link XdgEnvError} as it is encoded.
   *
   * @see {@link XdgEnvError} for the schema that checks fields such as `_tag` and `variable`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "XdgEnvError"
    readonly variable: string
    readonly cause: S.Json
  }
}

/**
 * The XDG Base Directory environment, resolved.
 *
 * **Details**
 *
 * Every field but `home` and the two search lists is an `Option`, because the
 * variable it is read from is optional: an unset or invalid variable is
 * `Option.none()`, and on the encoded side an absent key.
 *
 * `configDirs` and `dataDirs` are the colon-separated system search paths, split
 * and defaulted per the spec (`/etc/xdg` and `/usr/local/share:/usr/share`).
 * They are what make a config lookup a genuine ordered search rather than a
 * single stat.
 *
 * **Example** (Inspect resolved system search paths)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { XdgPaths } from "@beep/xdg/Xdg"
 *
 * const paths = XdgPaths.make({ home: "/srv/ada", configDirs: ["/etc/xdg"], dataDirs: ["/usr/share"] })
 * paths.configDirs // => ["/etc/xdg"]
 * O.isNone(paths.configHome) // => true
 * ```
 *
 * @see {@link XdgPaths.Encoded} for fields such as `home` and `configHome`
 * @category models
 */
export class XdgPaths extends S.Opaque<XdgPaths, { readonly brand: unique symbol }>()(
  S.Struct({
    home: S.String.pipe(
      S.annotateKey({ description: "`$HOME`. The one variable that must be set, to an absolute path." })
    ),
    configHome: S.String.pipe(
      S.annotateKey({ description: "`$XDG_CONFIG_HOME`." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    dataHome: S.String.pipe(
      S.annotateKey({ description: "`$XDG_DATA_HOME`." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cacheHome: S.String.pipe(
      S.annotateKey({ description: "`$XDG_CACHE_HOME`." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stateHome: S.String.pipe(
      S.annotateKey({ description: "`$XDG_STATE_HOME`." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    runtimeDir: S.String.pipe(
      S.annotateKey({ description: "`$XDG_RUNTIME_DIR`. Absent on most non-Linux systems." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    appData: S.String.pipe(
      S.annotateKey({ description: "`%APPDATA%`, on Windows." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    localAppData: S.String.pipe(
      S.annotateKey({ description: "`%LOCALAPPDATA%`, on Windows." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    configDirs: S.Array(S.String).pipe(
      S.annotateKey({ description: '`$XDG_CONFIG_DIRS`, split on `:`. Defaults to `["/etc/xdg"]`.' })
    ),
    dataDirs: S.Array(S.String).pipe(
      S.annotateKey({
        description: '`$XDG_DATA_DIRS`, split on `:`. Defaults to `["/usr/local/share", "/usr/share"]`.'
      })
    )
  }).pipe($I.annotate("XdgPaths", { description: "The XDG Base Directory environment, resolved." }))
) {}

export declare namespace XdgPaths {
  /**
   * {@link XdgPaths} as it is encoded.
   *
   * @see {@link XdgPaths} for the schema that checks fields such as `home` and `configHome`
   * @category models
   */
  export interface Encoded {
    readonly home: string
    readonly configHome?: string
    readonly dataHome?: string
    readonly cacheHome?: string
    readonly stateHome?: string
    readonly runtimeDir?: string
    readonly appData?: string
    readonly localAppData?: string
    readonly configDirs: ReadonlyArray<string>
    readonly dataDirs: ReadonlyArray<string>
  }
}

const defaultConfigDirs: ReadonlyArray<string> = ["/etc/xdg"]

const defaultDataDirs: ReadonlyArray<string> = ["/usr/local/share", "/usr/share"]

const splitDirs: {
  (raw: O.Option<string>, fallback: ReadonlyArray<string>): ReadonlyArray<string>
  (fallback: ReadonlyArray<string>): (raw: O.Option<string>) => ReadonlyArray<string>
} = dual(2, (raw: O.Option<string>, fallback: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.match(A.flatMap(A.fromOption(raw), flow(Str.split(":"), A.filter(isAbsolutePosix))), {
    onEmpty: () => fallback,
    onNonEmpty: identity
  })
)

const asEnvError: {
  <A>(config: Config.Config<A>, variable: string): Effect.Effect<A, XdgEnvError>
  (variable: string): <A>(config: Config.Config<A>) => Effect.Effect<A, XdgEnvError>
} = dual(2, <A>(config: Config.Config<A>, variable: string): Effect.Effect<A, XdgEnvError> =>
  Effect.mapError(config, (cause) => XdgEnvError.make({ variable, cause }))
)

const readValid: {
  (variable: string, valid: P.Predicate<string>): Effect.Effect<O.Option<string>, XdgEnvError>
  (valid: P.Predicate<string>): (variable: string) => Effect.Effect<O.Option<string>, XdgEnvError>
} = dual(2, (variable: string, valid: P.Predicate<string>): Effect.Effect<O.Option<string>, XdgEnvError> =>
  Config.String(variable).pipe(Config.option, Config.map(O.filter(valid)), asEnvError(variable))
)

/**
 * The resolved XDG environment the {@link Xdg} service holds.
 *
 * **Details**
 *
 * The same fields as {@link XdgPaths}: `yield* Xdg` gives the resolved
 * environment, and an `XdgPaths` value can be served as it is.
 *
 * @category services
 */
export interface XdgShape {
  /** `$HOME`, an absolute path. */
  readonly home: string
  /** `$XDG_CONFIG_HOME`, when it is an absolute path. */
  readonly configHome: O.Option<string>
  /** `$XDG_DATA_HOME`, when it is an absolute path. */
  readonly dataHome: O.Option<string>
  /** `$XDG_CACHE_HOME`, when it is an absolute path. */
  readonly cacheHome: O.Option<string>
  /** `$XDG_STATE_HOME`, when it is an absolute path. */
  readonly stateHome: O.Option<string>
  /** `$XDG_RUNTIME_DIR`, when it is an absolute path. */
  readonly runtimeDir: O.Option<string>
  /** `%APPDATA%`, when it is an absolute Windows path. */
  readonly appData: O.Option<string>
  /** `%LOCALAPPDATA%`, when it is an absolute Windows path. */
  readonly localAppData: O.Option<string>
  /** `$XDG_CONFIG_DIRS`, split on `:`, its absolute entries kept. */
  readonly configDirs: ReadonlyArray<string>
  /** `$XDG_DATA_DIRS`, split on `:`, its absolute entries kept. */
  readonly dataDirs: ReadonlyArray<string>
}

/**
 * XDG Base Directory environment resolution.
 *
 * **Details**
 *
 * The service is the resolved environment: it is read once, at layer
 * construction, and `yield* Xdg` gives you a record of paths. The only
 * failure, an unset `HOME`, happens once, where the layer is built.
 *
 * **Example** (Read a fixed XDG environment)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Xdg, XdgPaths } from "@beep/xdg/Xdg"
 *
 * const fixed = Xdg.layerFrom(XdgPaths.make({ home: "/srv/test", configDirs: ["/etc/xdg"], dataDirs: [] }))
 * Xdg.pipe(Effect.map((paths) => paths.home), Effect.provide(fixed), Effect.runSync) // => "/srv/test"
 * ```
 *
 * @category services
 */
export class Xdg extends Context.Service<Xdg, XdgShape>()($I.id("Xdg")) {
  /**
   * Read the XDG environment through Effect's `Config`.
   *
   * **Details**
   *
   * Reads from the ambient `ConfigProvider`, which defaults to `process.env`.
   * A test drives it with `ConfigProvider.layer(ConfigProvider.fromUnknown({…}))`
   * and never mutates the real environment.
   *
   * **Gotchas**
   *
   * The absolute-only rule covers `HOME` too, with a different outcome: an
   * invalid `$XDG_*`, `APPDATA` or `LOCALAPPDATA` value is ignored, but `HOME`
   * is required, so an unset, empty or relative `HOME` (a POSIX or Windows
   * absolute path is accepted) fails the layer with an `XdgEnvError` instead of
   * resolving every `AppDirs` fallback against the working directory.
   * `XdgBase`, which is HOME-optional, treats a relative `HOME` as absent.
   *
   * Per the XDG spec, `$XDG_CONFIG_DIRS` and `$XDG_DATA_DIRS` keep only their
   * absolute entries, and a list with none left (`""`, `":::"` or
   * `"etc:share"`) takes the default: it never means "no system directories".
   *
   * An unset or invalid variable is ignored, but a `ConfigProvider` that cannot
   * be read (one backed by a directory or a `.env` file) still fails the layer
   * with an `XdgEnvError` naming the variable, rather than being treated as unset.
   *
   * **Example** (Read the environment from a fixed provider)
   *
   * ```ts
   * import * as ConfigProvider from "effect/ConfigProvider"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { Xdg } from "@beep/xdg/Xdg"
   *
   * const provider = ConfigProvider.layer(ConfigProvider.fromUnknown({ HOME: "/srv/ada", XDG_CONFIG_DIRS: "etc:share" }))
   * const live = Xdg.layer.pipe(Layer.provide(provider))
   * Xdg.pipe(Effect.map((paths) => paths.configDirs), Effect.provide(live), Effect.runSync) // => ["/etc/xdg"]
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Xdg, XdgEnvError> = Layer.effect(
    Xdg,
    Effect.gen(function* () {
      const home: XdgShape["home"] = yield* asEnvError(Config.schema(AbsolutePath, "HOME"), "HOME")
      const configHome: XdgShape["configHome"] = yield* readValid("XDG_CONFIG_HOME", isAbsolutePosix)
      const dataHome: XdgShape["dataHome"] = yield* readValid("XDG_DATA_HOME", isAbsolutePosix)
      const cacheHome: XdgShape["cacheHome"] = yield* readValid("XDG_CACHE_HOME", isAbsolutePosix)
      const stateHome: XdgShape["stateHome"] = yield* readValid("XDG_STATE_HOME", isAbsolutePosix)
      const runtimeDir: XdgShape["runtimeDir"] = yield* readValid("XDG_RUNTIME_DIR", isAbsolutePosix)
      const appData: XdgShape["appData"] = yield* readValid("APPDATA", isAbsoluteWin32)
      const localAppData: XdgShape["localAppData"] = yield* readValid("LOCALAPPDATA", isAbsoluteWin32)
      const rawConfigDirs = yield* readValid("XDG_CONFIG_DIRS", Str.isNonEmpty)
      const rawDataDirs = yield* readValid("XDG_DATA_DIRS", Str.isNonEmpty)
      const configDirs: XdgShape["configDirs"] = splitDirs(rawConfigDirs, defaultConfigDirs)
      const dataDirs: XdgShape["dataDirs"] = splitDirs(rawDataDirs, defaultDataDirs)
      return Xdg.of({
        home,
        configHome,
        dataHome,
        cacheHome,
        stateHome,
        runtimeDir,
        appData,
        localAppData,
        configDirs,
        dataDirs
      })
    })
  )

  /**
   * Serve fixed paths instead of reading the environment.
   *
   * **Details**
   *
   * The test layer, and the escape hatch for an application that resolves its
   * environment some other way. It needs no filesystem.
   *
   * **Example** (Provide fixed XDG paths for tests)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Xdg, XdgPaths } from "@beep/xdg/Xdg"
   *
   * const fixed = Xdg.layerFrom(XdgPaths.make({ home: "/srv/test", configDirs: ["/etc/xdg"], dataDirs: [] }))
   * Xdg.pipe(Effect.map((paths) => paths.configDirs), Effect.provide(fixed), Effect.runSync) // => ["/etc/xdg"]
   * ```
   *
   * @category layers
   */
  static layerFrom(paths: XdgShape): Layer.Layer<Xdg> {
    return Layer.succeed(Xdg, paths)
  }
}
