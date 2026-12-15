/**
 * `NativeDirs.resolve` over the platform matrix, with no platform IO.
 *
 * @packageDocumentation
 */

import { describe, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import { NativeDirs } from "@beep/xdg/NativeDirs"
import type { XdgPlatform } from "@beep/xdg/Xdg"
import { XdgPaths } from "@beep/xdg/Xdg"

const plain = XdgPaths.make({ home: "/srv/ada", configDirs: ["/etc/xdg"], dataDirs: ["/usr/share"] })

const resolve = Effect.fnUntraced(function* (input: {
  readonly platform: XdgPlatform
  readonly paths: XdgPaths
}): Effect.fn.Return<O.Option<NativeDirs>, never, Path.Path> {
  const path = yield* Path.Path
  return NativeDirs.resolve({ platform: input.platform, namespace: "myapp", paths: input.paths, path })
})

describe("NativeDirs.resolve", () => {
  layer(Path.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "maps darwin onto Application Support and Caches; cache alone does not collapse",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const resolved = yield* resolve({ platform: "darwin", paths: plain })
        assertSome(
          resolved,
          NativeDirs.make({
            config: "/srv/ada/Library/Application Support/myapp",
            data: "/srv/ada/Library/Application Support/myapp",
            state: "/srv/ada/Library/Application Support/myapp",
            cache: "/srv/ada/Library/Caches/myapp"
          })
        )
      })
    )

    it.effect(
      "maps win32 onto APPDATA and LOCALAPPDATA when both are set",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const paths = XdgPaths.make({
          home: "/srv/ada",
          appData: O.some("/R"),
          localAppData: O.some("/L"),
          configDirs: ["/etc/xdg"],
          dataDirs: ["/usr/share"]
        })
        const resolved = yield* resolve({ platform: "win32", paths })
        assertSome(
          resolved,
          NativeDirs.make({ config: "/R/myapp", data: "/R/myapp", cache: "/L/myapp/Cache", state: "/L/myapp" })
        )
      })
    )

    it.effect(
      "falls back to AppData/Roaming and AppData/Local when neither variable is set",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const resolved = yield* resolve({ platform: "win32", paths: plain })
        assertSome(
          resolved,
          NativeDirs.make({
            config: "/srv/ada/AppData/Roaming/myapp",
            data: "/srv/ada/AppData/Roaming/myapp",
            cache: "/srv/ada/AppData/Local/myapp/Cache",
            state: "/srv/ada/AppData/Local/myapp"
          })
        )
      })
    )

    it.effect(
      "falls back per variable: LOCALAPPDATA alone does not switch off the roaming fallback",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const paths = XdgPaths.make({
          home: "/srv/ada",
          localAppData: O.some("/L"),
          configDirs: ["/etc/xdg"],
          dataDirs: ["/usr/share"]
        })
        const resolved = yield* resolve({ platform: "win32", paths })
        assertSome(
          resolved,
          NativeDirs.make({
            config: "/srv/ada/AppData/Roaming/myapp",
            data: "/srv/ada/AppData/Roaming/myapp",
            cache: "/L/myapp/Cache",
            state: "/L/myapp"
          })
        )
      })
    )

    it.effect(
      "has no native mapping on linux, where XDG is the native convention",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const linux = yield* resolve({ platform: "linux", paths: plain })
        assertNone(linux)
      })
    )

    it.effect(
      "has no native mapping on other unix platforms",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
        const freebsd = yield* resolve({ platform: "freebsd", paths: plain })
        assertNone(freebsd)
        const openbsd = yield* resolve({ platform: "openbsd", paths: plain })
        assertNone(openbsd)
        const sunos = yield* resolve({ platform: "sunos", paths: plain })
        assertNone(sunos)
      })
    )
  })
})
