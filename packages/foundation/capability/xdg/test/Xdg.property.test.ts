/**
 * The `Xdg` schemas round-trip, and the search-path split is idempotent.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { XdgShape } from "@beep/xdg/Xdg"
import { Xdg, XdgEnvError, XdgPaths, XdgPlatform } from "@beep/xdg/Xdg"

import { fcRuns } from "./support/fcRuns.ts"
import { providedBy } from "./support/layers.ts"
import { roundTrips } from "./support/roundTrips.ts"

const parse = Effect.fnUntraced(function* (text: string): Effect.fn.Return<XdgShape, XdgEnvError> {
  return yield* Xdg.useSync(identity).pipe(
    providedBy(
      Xdg.layer.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ HOME: "/srv/test", XDG_CONFIG_DIRS: text, XDG_DATA_DIRS: text })
          )
        )
      )
    )
  )
})

const Parts = S.Struct({ absolute: S.Boolean, body: S.String }).pipe(S.Array, Arbitrary.schema)

describe("Xdg schema laws", () => {
  roundTrips({ name: "XdgPlatform", schema: XdgPlatform })
  roundTrips({ name: "XdgPaths", schema: XdgPaths })
  roundTrips({ name: "XdgEnvError", schema: XdgEnvError })

  it.effect.prop(
    "search-path normalization is idempotent and keeps every absolute entry in order",
    [Parts],
    Effect.fnUntraced(function* ([parts]): Effect.fn.Return<void, XdgEnvError> {
      const mixedEntries = A.join(
        A.map(parts, ({ absolute, body }) => (absolute ? `/${body}` : body)),
        ":"
      )
      const parsed = yield* parse(mixedEntries)
      const entries = A.filter(Str.split(mixedEntries, ":"), Str.startsWith("/"))
      assert.deepStrictEqual(parsed.configDirs, A.isReadonlyArrayEmpty(entries) ? ["/etc/xdg"] : entries)
      assert.deepStrictEqual(
        parsed.dataDirs,
        A.isReadonlyArrayEmpty(entries) ? ["/usr/local/share", "/usr/share"] : entries
      )
      const configText = A.join(parsed.configDirs, ":")
      const reparsedConfig = yield* parse(configText)
      assert.deepStrictEqual(reparsedConfig.configDirs, parsed.configDirs)
      assert.strictEqual(A.join(reparsedConfig.configDirs, ":"), configText)
      const dataText = A.join(parsed.dataDirs, ":")
      const reparsedData = yield* parse(dataText)
      assert.deepStrictEqual(reparsedData.dataDirs, parsed.dataDirs)
      assert.strictEqual(A.join(reparsedData.dataDirs, ":"), dataText)
    }),
    { arbitrary: fcRuns(100) }
  )
})
