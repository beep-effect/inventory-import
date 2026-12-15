/**
 * The fallbacks of `Xdg`: colon-only search paths and an unknown host platform.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { HostProcessPlatform } from "@beep/utils/HostProcess"
import type { XdgEnvError } from "@beep/xdg/Xdg"
import { currentPlatform, Xdg } from "@beep/xdg/Xdg"

describe("Xdg fallback coverage", () => {
  it.effect(
    "defaults colon-only search paths instead of returning an empty list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XdgEnvError> {
      const live = Xdg.layer.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ HOME: "/home/test", XDG_CONFIG_DIRS: ":::", XDG_DATA_DIRS: ":" })
          )
        )
      )
      const paths = yield* Effect.provide(Xdg, live)
      assert.deepStrictEqual(paths.configDirs, ["/etc/xdg"])
      assert.deepStrictEqual(paths.dataDirs, ["/usr/local/share", "/usr/share"])
    })
  )

  it.effect(
    "uses Linux conventions when the host reports no process or an unknown platform",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const on = (platform: string) => currentPlatform.pipe(Effect.provideService(HostProcessPlatform, platform))
      assert.strictEqual(yield* on("browser"), "linux")
      assert.strictEqual(yield* on("unknown-os"), "linux")
      assert.strictEqual(yield* on("darwin"), "darwin")
      assert.strictEqual(yield* on("win32"), "win32")
    })
  )
})
