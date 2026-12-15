/**
 * The bridge from XDG directories into `@beep/config-file` discovery: resolvers
 * for the XDG search path and the native config directory, and the default save
 * path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import type { ConfigResolver } from "@beep/config-file/ConfigResolver"
import { Walker } from "@beep/walker/Walker"

import { AppDirs } from "./AppDirs.ts"
import { NativeDirs } from "./NativeDirs.schema.ts"
import { Xdg, currentPlatform } from "./Xdg.ts"

const resolver = (options: {
  readonly filename: string
}): ConfigResolver<AppDirs | FileSystem.FileSystem | Path.Path> => ({
  name: "xdg",
  resolve: Effect.gen(function* () {
    const appDirs = yield* AppDirs
    const path = yield* Path.Path
    const fs = yield* FileSystem.FileSystem
    const candidates = A.map(appDirs.dirs.configSearchPath, (dir) => path.join(dir, options.filename))
    return yield* Walker.firstMatch(candidates, (candidate) => fs.exists(candidate))
  })
})

const nativeResolver = (options: {
  readonly namespace: string
  readonly filename: string
}): ConfigResolver<Xdg | FileSystem.FileSystem | Path.Path> => ({
  name: "native",
  resolve: Effect.gen(function* () {
    const paths = yield* Xdg
    const platform = yield* currentPlatform
    const path = yield* Path.Path
    const fs = yield* FileSystem.FileSystem
    return yield* O.match(NativeDirs.resolve({ platform, namespace: options.namespace, paths, path }), {
      onNone: () => Effect.succeedNone,
      onSome: (native) =>
        Walker.firstMatch([path.join(native.config, options.filename)], (candidate) => fs.exists(candidate))
    })
  })
})

const savePath = Effect.fn("XdgConfig.savePath")(function* (
  filename: string
): Effect.fn.Return<string, never, AppDirs | Path.Path> {
  const appDirs = yield* AppDirs
  const path = yield* Path.Path
  return path.join(appDirs.dirs.config, filename)
})

/**
 * The bridge from XDG directories into `@beep/config-file`.
 *
 * **Example** (Construct a config discovery resolver)
 *
 * ```ts
 * import { XdgConfig } from "@beep/xdg/XdgConfig"
 *
 * XdgConfig.resolver({ filename: "config.json" }).name // => "xdg"
 * ```
 *
 * @category constructors
 */
export abstract class XdgConfig {
  /**
   * Search the app's XDG config search path for `filename`.
   *
   * **Details**
   *
   * Probes the app's own config directory first, then each `$XDG_CONFIG_DIRS`
   * entry namespaced: `~/.config/myapp/rc`, then `/etc/xdg/myapp/rc`.
   *
   * The scan runs through `Walker.firstMatch`, so a failure on one candidate means
   * "this candidate did not match" and the search continues to the next: an unreadable
   * `/etc/xdg` never hides a readable `~/.config`. Not-found and cannot-look stay
   * indistinguishable to the caller, which is the resolver contract: `resolve`'s
   * error channel is `never`.
   *
   * Place it before {@link XdgConfig.nativeResolver} in a chain, so an
   * existing `~/.config/<app>` still wins over the OS-native directory.
   *
   * **Example** (Construct an ordered XDG search)
   *
   * ```ts
   * import { XdgConfig } from "@beep/xdg/XdgConfig"
   *
   * XdgConfig.resolver({ filename: "config.json" }).name // => "xdg"
   * ```
   *
   * @category constructors
   */
  static readonly resolver = resolver

  /**
   * Probe the OS-native config directory for `filename`.
   *
   * **Details**
   *
   * Resolves the native config directory for `namespace`
   * (`~/Library/Application Support/<ns>` on macOS, `%APPDATA%\<ns>` on Windows)
   * and checks whether `filename` is there. On Linux and everywhere else
   * `NativeDirs.resolve` yields `Option.none()`, so this resolver returns
   * `Option.none()` without probing at all: the XDG resolver already owns
   * `~/.config` there.
   *
   * The single candidate still goes through `Walker.firstMatch`, as in
   * {@link XdgConfig.resolver}: a probe that cannot look counts as no match,
   * so `resolve`'s error channel stays `never`.
   *
   * Takes `namespace` rather than reading it off `AppDirs`: the native
   * directory is a property of the OS convention, not of however the app happened
   * to configure its XDG directories, and a caller may well probe a different
   * namespace than the one their `AppDirs` was built for.
   *
   * **Example** (Construct native configuration discovery)
   *
   * ```ts
   * import { XdgConfig } from "@beep/xdg/XdgConfig"
   *
   * XdgConfig.nativeResolver({ namespace: "myapp", filename: "config.json" }).name // => "native"
   * ```
   *
   * @category constructors
   */
  static readonly nativeResolver = nativeResolver

  /**
   * The default save target for a config file: `<app config dir>/<filename>`.
   *
   * **Details**
   *
   * Drops straight into `ConfigFileOptions.defaultPath`, whose slot is typed
   * `Effect<string, never, RR>`. That infallible channel is the whole reason
   * `AppDirs` resolves at layer-construction time.
   *
   * It does not create the directory: `ConfigFile.save` already makes the
   * parent of whatever path it is given.
   *
   * **Example** (Construct the default config save path)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { XdgConfig } from "@beep/xdg/XdgConfig"
   *
   * Effect.isEffect(XdgConfig.savePath("config.json")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly savePath = savePath
}
