/**
 * The OS-native application directories for one namespace, and the pure map
 * from a platform and an environment onto them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"

import type { XdgShape } from "./Xdg.ts"
import { XdgPlatform } from "./Xdg.ts"
import { $I } from "./internal/identity.ts"

/**
 * The OS-native application directories for one namespace.
 *
 * **Details**
 *
 * On platforms without OS-level separation of these concerns, `config`, `data`
 * and `state` collapse to the same directory (`~/Library/Application Support/<ns>`
 * on macOS) while `cache` stays distinct.
 *
 * **Example** (Inspect shared support directories)
 *
 * ```ts
 * import { NativeDirs } from "@beep/xdg/NativeDirs"
 *
 * const dirs = NativeDirs.make({ config: "/app/support", data: "/app/support", cache: "/app/cache", state: "/app/support" })
 * dirs.config === dirs.state // => true
 * ```
 *
 * @see {@link NativeDirs.Encoded} for fields such as `config` and `data`
 * @category models
 */
export class NativeDirs extends S.Opaque<NativeDirs, { readonly brand: unique symbol }>()(
  S.Struct({
    config: S.String.pipe(S.annotateKey({ description: "Where configuration lives." })),
    data: S.String.pipe(S.annotateKey({ description: "Where application data lives." })),
    cache: S.String.pipe(S.annotateKey({ description: "Where discardable cached data lives." })),
    state: S.String.pipe(S.annotateKey({ description: "Where persistent-but-regenerable state lives." }))
  }).pipe($I.annotate("NativeDirs", { description: "The OS-native application directories for one namespace." }))
) {
  /**
   * Map a platform and an environment onto the native directories for a namespace.
   *
   * **Details**
   *
   * Pure: no filesystem, no environment, no `process.platform`. Every input
   * is a parameter, which is what makes the whole platform matrix testable
   * without any platform IO. Paths are joined through the supplied `Path`, so a
   * win32 `Path` layer yields win32 separators.
   *
   * - **darwin**: `config`, `data` and `state` under `~/Library/Application Support/<ns>`;
   *   `cache` under `~/Library/Caches/<ns>`.
   * - **win32**: `config` and `data` under `%APPDATA%/<ns>`; `cache` under
   *   `%LOCALAPPDATA%/<ns>/Cache`; `state` under `%LOCALAPPDATA%/<ns>`. When the
   *   variables are unset, `%APPDATA%` falls back to `<home>/AppData/Roaming` and
   *   `%LOCALAPPDATA%` to `<home>/AppData/Local`.
   * - **everything else**: `Option.none()`. On Linux, XDG is the native
   *   convention, so there is no override to apply; returning `none` rather than
   *   a duplicate of the XDG answer is what lets a precedence ladder skip the
   *   rung cleanly instead of shadowing the rung below it.
   *
   * **Example** (Resolve macOS directories without filesystem access)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Path from "effect/Path"
   *
   * import { NativeDirs } from "@beep/xdg/NativeDirs"
   * import { XdgPaths } from "@beep/xdg/Xdg"
   *
   * const paths = XdgPaths.make({ home: "/srv/ada", configDirs: [], dataDirs: [] })
   * const native = Path.Path.pipe(
   *   Effect.map((path) => NativeDirs.resolve({ platform: "darwin", namespace: "myapp", paths, path })),
   *   Effect.provide(Path.layer),
   *   Effect.runSync
   * )
   * O.map(native, (dirs) => dirs.config) // => O.some("/srv/ada/Library/Application Support/myapp")
   * ```
   *
   * @category constructors
   */
  static resolve(input: {
    readonly platform: XdgPlatform
    readonly namespace: string
    readonly paths: XdgShape
    readonly path: Path.Path
  }): O.Option<NativeDirs> {
    const { platform, namespace, paths, path } = input
    return XdgPlatform.matchOrElse(
      platform,
      {
        darwin: (): O.Option<NativeDirs> => {
          const appSupport = path.join(paths.home, "Library", "Application Support", namespace)
          return O.some(
            NativeDirs.make({
              config: appSupport,
              data: appSupport,
              cache: path.join(paths.home, "Library", "Caches", namespace),
              state: appSupport
            })
          )
        },
        win32: (): O.Option<NativeDirs> => {
          const roaming = A.headNonEmpty(
            A.append(A.getSomes([paths.appData]), path.join(paths.home, "AppData", "Roaming"))
          )
          const local = A.headNonEmpty(
            A.append(A.getSomes([paths.localAppData]), path.join(paths.home, "AppData", "Local"))
          )
          return O.some(
            NativeDirs.make({
              config: path.join(roaming, namespace),
              data: path.join(roaming, namespace),
              cache: path.join(local, namespace, "Cache"),
              state: path.join(local, namespace)
            })
          )
        }
      },
      (): O.Option<NativeDirs> => O.none()
    )
  }
}

export declare namespace NativeDirs {
  /**
   * {@link NativeDirs} as it is encoded.
   *
   * @see {@link NativeDirs} for the schema that checks fields such as `config` and `data`
   * @category models
   */
  export interface Encoded {
    readonly config: string
    readonly data: string
    readonly cache: string
    readonly state: string
  }
}
