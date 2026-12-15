/**
 * The fallbacks of `Xdg`: colon-only search paths and an unknown host platform.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"

import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { HostProcessPlatform } from "@beep/utils/HostProcess"
import type { XdgEnvError } from "@beep/xdg/Xdg"
import { Xdg, currentPlatform } from "@beep/xdg/Xdg"

describe("Xdg fallback coverage", () => {
  it.effect(
    "defaults colon-only search paths instead of returning an empty list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XdgEnvError> {
      const live = Xdg.layer.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ HOME: "/srv/test", XDG_CONFIG_DIRS: ":::", XDG_DATA_DIRS: ":" })
          )
        )
      )
      const paths = yield* Xdg.useSync(identity).pipe(providedBy(live))
      assert.deepStrictEqual(paths.configDirs, ["/etc/xdg"])
      assert.deepStrictEqual(paths.dataDirs, ["/usr/local/share", "/usr/share"])
    })
  )

  it.effect(
    "uses Linux conventions when the host reports no process or an unknown platform",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const on = (platform: string) => currentPlatform.pipe(Effect.provideService(HostProcessPlatform, platform))
      for (const [reported, expected] of [
        ["browser", "linux"],
        ["unknown-os", "linux"],
        ["darwin", "darwin"],
        ["win32", "win32"]
      ] as const) {
        const platform = yield* on(reported)
        assert.strictEqual(platform, expected)
      }
    })
  )
})
