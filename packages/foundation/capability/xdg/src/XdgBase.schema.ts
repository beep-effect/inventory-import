/**
 * The XDG Base Directory variables with their spec defaults: a pure resolver
 * plus `Config` wrappers that read one base directory from the ambient
 * `ConfigProvider`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { constant, dual, flow } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AbsolutePosixPath, isAbsolutePosix } from "./Absolute.ts"
import { $I } from "./internal/identity.ts"

/**
 * The five XDG base directories: the four *_HOME kinds and the runtime directory.
 *
 * **Example** (Validate a base directory kind)
 *
 * ```ts
 * import { XdgBaseKind } from "@beep/xdg/XdgBase"
 *
 * XdgBaseKind.is.State("State") // => true
 * ```
 *
 * @see {@link XdgBaseKind.Encoded} for the accepted xdg base kind values
 * @category models
 */
export const XdgBaseKind = LiteralKit(["Config", "Data", "Cache", "State", "Runtime"]).pipe(
  $I.annotate("XdgBaseKind", {
    description: "The five XDG base directories: the four *_HOME kinds and the runtime directory."
  })
)

export type XdgBaseKind = typeof XdgBaseKind.Type

export declare namespace XdgBaseKind {
  /**
   * {@link XdgBaseKind} as it is encoded.
   *
   * @see {@link XdgBaseKind} for the schema that checks the accepted xdg base kind values
   * @category models
   */
  export type Encoded = XdgBaseKind
}

/**
 * The environment one base directory is resolved from: its variable and `$HOME`.
 *
 * **Example** (Describe an environment with only HOME)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { XdgBaseEnv } from "@beep/xdg/XdgBase"
 *
 * XdgBaseEnv.make({ home: O.some("/srv/ada") }).value // => O.none()
 * ```
 *
 * @see {@link XdgBaseEnv.Encoded} for the `value` and `home` fields
 * @category models
 */
export class XdgBaseEnv extends S.Opaque<XdgBaseEnv, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(
      S.annotateKey({ description: "The kind's variable, when it is set." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    home: S.String.pipe(
      S.annotateKey({ description: "`$HOME`, when it is set." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("XdgBaseEnv", {
      description: "The environment one base directory is resolved from: its variable and `$HOME`."
    })
  )
) {}

export declare namespace XdgBaseEnv {
  /**
   * {@link XdgBaseEnv} as it is encoded.
   *
   * @see {@link XdgBaseEnv} for the schema that checks the `value` and `home` fields
   * @category models
   */
  export interface Encoded {
    readonly value?: string
    readonly home?: string
  }
}

const variableOf = XdgBaseKind.match({
  Config: constant("XDG_CONFIG_HOME"),
  Data: constant("XDG_DATA_HOME"),
  Cache: constant("XDG_CACHE_HOME"),
  State: constant("XDG_STATE_HOME"),
  Runtime: constant("XDG_RUNTIME_DIR")
})

const defaultUnderHome = XdgBaseKind.match({
  Config: constant(O.some(".config")),
  Data: constant(O.some(".local/share")),
  Cache: constant(O.some(".cache")),
  State: constant(O.some(".local/state")),
  Runtime: O.none<string>
})

const systemdNormalizedHome = flow(
  Str.split("/"),
  A.filter((segment: string) => Str.isNonEmpty(segment) && segment !== "."),
  A.dropWhile((segment: string) => segment === ".."),
  A.join("/")
)

const underHome: {
  (home: string, suffix: string): string
  (suffix: string): (home: string) => string
} = dual(2, (home: string, suffix: string): string =>
  O.match(O.liftPredicate(systemdNormalizedHome(home), Str.isNonEmpty), {
    onNone: () => `/${suffix}`,
    onSome: (normalized) => `/${normalized}/${suffix}`
  })
)

const absolute = O.filter(isAbsolutePosix)

const resolve: {
  /**
   * Data-first: the kind and its environment in one call.
   *
   * **Example** (Resolve the config directory directly)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { XdgBase, XdgBaseEnv } from "@beep/xdg/XdgBase"
   *
   * XdgBase.resolve("Config", XdgBaseEnv.make({ home: O.some("/srv/ada"), value: O.none() })) // => O.some("/srv/ada/.config")
   * ```
   */
  (kind: XdgBaseKind, env: XdgBaseEnv): O.Option<string>
  /**
   * Data-last: the environment first, giving a function over the kind.
   *
   * **Example** (Resolve the cache directory from one environment)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { XdgBase, XdgBaseEnv } from "@beep/xdg/XdgBase"
   *
   * const inHome = XdgBase.resolve(XdgBaseEnv.make({ home: O.some("/srv/ada"), value: O.none() }))
   * inHome("Cache") // => O.some("/srv/ada/.cache")
   * ```
   */
  (env: XdgBaseEnv): (kind: XdgBaseKind) => O.Option<string>
} = dual(2, (kind: XdgBaseKind, env: XdgBaseEnv): O.Option<string> =>
  env.value.pipe(
    absolute,
    O.orElse(() =>
      defaultUnderHome(kind).pipe(O.flatMap((suffix) => env.home.pipe(absolute, O.map(underHome(suffix)))))
    )
  )
)

const lenient = (name: string): Config.Config<O.Option<string>> => Config.option(Config.String(name))

const dir = (kind: XdgBaseKind): Config.Config<O.Option<string>> =>
  Config.all({ value: lenient(variableOf(kind)), home: lenient("HOME") }).pipe(
    Config.map(({ value, home }) => resolve(kind, XdgBaseEnv.make({ value, home })))
  )

const requireUnderHome: {
  (kind: XdgBaseKind, suffix: string): Config.Config<string>
  (suffix: string): (kind: XdgBaseKind) => Config.Config<string>
} = dual(2, (kind: XdgBaseKind, suffix: string): Config.Config<string> =>
  lenient(variableOf(kind)).pipe(
    Config.map(absolute),
    Config.flatMap(
      O.match({
        onNone: () => Config.schema(AbsolutePosixPath, "HOME").pipe(Config.map(underHome(suffix))),
        onSome: (value: string) => Config.succeed(value)
      })
    )
  )
)

const require = (kind: XdgBaseKind): Config.Config<string> =>
  O.match(defaultUnderHome(kind), {
    onNone: () => Config.schema(AbsolutePosixPath, variableOf(kind)),
    onSome: (suffix) => requireUnderHome(kind, suffix)
  })

/**
 * One XDG base directory, resolved the way the spec says.
 *
 * **Details**
 *
 * The variable wins when it holds an absolute path. Empty, whitespace-only and
 * relative values are invalid by the spec and are ignored, as `systemd-path`
 * ignores them. Without a valid variable the four `*_HOME` kinds fall back to
 * `$HOME/.config`, `$HOME/.local/share`, `$HOME/.cache` and
 * `$HOME/.local/state`; the runtime directory has no default.
 *
 * `$HOME` is optional here. A missing or relative `$HOME` makes the default
 * absent rather than failing, so `dir` can answer "no directory" and leave
 * the decision to the caller; `require` turns that answer into a
 * `ConfigError` that names the variable.
 *
 * **Example** (Resolve the state directory from fixed values)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { XdgBase, XdgBaseEnv } from "@beep/xdg/XdgBase"
 *
 * XdgBase.resolve("State", XdgBaseEnv.make({ home: O.some("/srv/ada"), value: O.some("relative/state") })) // => O.some("/srv/ada/.local/state")
 * ```
 *
 * @category getters
 */
export abstract class XdgBase {
  /**
   * The environment variable a base directory kind is read from.
   *
   * **Example** (Name the state variable)
   *
   * ```ts
   * import { XdgBase } from "@beep/xdg/XdgBase"
   *
   * XdgBase.variable("State") // => "XDG_STATE_HOME"
   * ```
   *
   * @category getters
   */
  static readonly variable: (kind: XdgBaseKind) => string = variableOf

  /**
   * Resolve one base directory from a variable value and `$HOME`.
   *
   * **Details**
   *
   * Pure: no environment read, no filesystem, no platform. The variable value
   * is used verbatim when it is absolute; otherwise the spec default is built
   * under an absolute `$HOME`. `Option.none()` means there is no directory:
   * the runtime directory without a valid `$XDG_RUNTIME_DIR`, or any kind
   * without a valid value and without an absolute `$HOME`.
   *
   * **Example** (Fall back to the spec default)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { XdgBase, XdgBaseEnv } from "@beep/xdg/XdgBase"
   *
   * const env = XdgBaseEnv.make({ home: O.some("/srv/ada"), value: O.none() })
   * XdgBase.resolve("Config", env) // => O.some("/srv/ada/.config")
   * XdgBase.resolve("Runtime", env) // => O.none()
   * ```
   *
   * @category getters
   */
  static readonly resolve = resolve

  /**
   * Read one base directory through `Config`, absent when it cannot be resolved.
   *
   * **Details**
   *
   * Reads the kind's variable and `$HOME` from the ambient `ConfigProvider`
   * and applies {@link XdgBase.resolve}. Missing variables are not failures;
   * only a provider that cannot be read fails.
   *
   * **Example** (Read the data directory from a fixed provider)
   *
   * ```ts
   * import * as ConfigProvider from "effect/ConfigProvider"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { XdgBase } from "@beep/xdg/XdgBase"
   *
   * const provider = ConfigProvider.fromUnknown({ HOME: "/srv/ada" })
   * Effect.runSync(XdgBase.dir("Data").parse(provider)) // => O.some("/srv/ada/.local/share")
   * ```
   *
   * @category constructors
   */
  static readonly dir = dir

  /**
   * Read one base directory through `Config`, failing when it cannot be resolved.
   *
   * **Details**
   *
   * The same resolution as {@link XdgBase.dir}. When it finds nothing, the
   * failure is the `ConfigError` of a strict read of `$HOME` (or of
   * `$XDG_RUNTIME_DIR` for the runtime kind), so the message names the missing
   * or relative variable.
   *
   * **Example** (Require the state directory)
   *
   * ```ts
   * import * as ConfigProvider from "effect/ConfigProvider"
   * import * as Effect from "effect/Effect"
   *
   * import { XdgBase } from "@beep/xdg/XdgBase"
   *
   * const provider = ConfigProvider.fromUnknown({ XDG_STATE_HOME: "/var/state" })
   * Effect.runSync(XdgBase.require("State").parse(provider)) // => "/var/state"
   * ```
   *
   * @category constructors
   */
  static readonly require = require
}
