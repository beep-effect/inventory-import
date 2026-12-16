/**
 * `XdgConfig`: the XDG search-path resolver, the native resolver and the save
 * path, against an in-memory file system.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { ConfigLoadError, ConfigSaveError } from "@beep/config-file/ConfigFile"
import { ConfigFile } from "@beep/config-file/ConfigFile"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import { providedBy } from "@beep/layer-tests/ProvidedBy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { UnknownValue } from "@beep/schema/Wire"
import { HostProcessPlatform } from "@beep/utils/HostProcess"
import { AppDirs } from "@beep/xdg/AppDirs"
import type { XdgPlatform } from "@beep/xdg/Xdg"
import { Xdg, XdgPaths } from "@beep/xdg/Xdg"
import { XdgConfig } from "@beep/xdg/XdgConfig"

const paths = XdgPaths.make({
  home: "/srv/ada",
  configHome: O.some("/srv/ada/.config"),
  configDirs: ["/etc/xdg", "/opt/xdg"],
  dataDirs: ["/usr/share"]
})

interface Fixture {
  readonly present: ReadonlyArray<string>
  readonly files: R.ReadonlyRecord<string, string>
  readonly denied: ReadonlyArray<string>
  readonly platform: XdgPlatform
}

const nothing: Fixture = { present: [], files: {}, denied: [], platform: "linux" }

const harness = (fixture: Fixture) => {
  const probed = MutableRef.make<ReadonlyArray<string>>([])
  const fileSystem = MemoryFileSystem.layerWith(
    R.fromEntries(
      A.map(
        A.appendAll(fixture.present, fixture.denied),
        (target) => [target, A.headNonEmpty(A.append(A.getSomes([R.get(fixture.files, target)]), ""))] as const
      )
    ),
    {
      faults: (unfaulted) => {
        const exists: FileSystem.FileSystem["exists"] = (target) =>
          Effect.andThen(
            Effect.sync(() => MutableRef.update(probed, A.append(target))),
            A.contains(fixture.denied, target)
              ? Effect.fail(MemoryFileSystem.failure("PermissionDenied", { method: "exists", path: target }))
              : unfaulted.exists(target)
          )
        return { exists }
      }
    }
  )
  const base = Layer.mergeAll(
    Path.layer,
    fileSystem,
    Layer.succeed(HostProcessPlatform)(fixture.platform),
    Xdg.layerFrom(paths)
  )
  return { probed, layer: Layer.provideMerge(AppDirs.layer({ namespace: "myapp" }), base) }
}

const xdgResolver = XdgConfig.resolver({ filename: "rc.json" })

const nativeResolver = XdgConfig.nativeResolver({ namespace: "myapp", filename: "rc.json" })

describe("XdgConfig.resolver", () => {
  it.effect(
    "finds the file in the app's own config directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(harness({ ...nothing, present: ["/srv/ada/.config/myapp/rc.json"] }).layer)
      )
      assertSome(found, "/srv/ada/.config/myapp/rc.json")
    })
  )

  it.effect(
    "falls through to a system config dir",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(harness({ ...nothing, present: ["/etc/xdg/myapp/rc.json"] }).layer)
      )
      assertSome(found, "/etc/xdg/myapp/rc.json")
    })
  )

  it.effect(
    "finds a file present only in the last system dir",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(harness({ ...nothing, present: ["/opt/xdg/myapp/rc.json"] }).layer)
      )
      assertSome(found, "/opt/xdg/myapp/rc.json")
    })
  )

  it.effect(
    "earlier entries in XDG_CONFIG_DIRS win over later ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(harness({ ...nothing, present: ["/etc/xdg/myapp/rc.json", "/opt/xdg/myapp/rc.json"] }).layer)
      )
      assertSome(found, "/etc/xdg/myapp/rc.json")
    })
  )

  it.effect(
    "the app's own directory beats every system dir",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(
          harness({
            ...nothing,
            present: ["/srv/ada/.config/myapp/rc.json", "/etc/xdg/myapp/rc.json", "/opt/xdg/myapp/rc.json"]
          }).layer
        )
      )
      assertSome(found, "/srv/ada/.config/myapp/rc.json")
    })
  )

  it.effect(
    "short-circuits: candidates after the first hit are never probed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { probed, layer } = harness({ ...nothing, present: ["/srv/ada/.config/myapp/rc.json"] })
      yield* xdgResolver.resolve.pipe(providedBy(layer))
      assert.deepStrictEqual(MutableRef.get(probed), ["/srv/ada/.config/myapp/rc.json"])
    })
  )

  it.effect(
    "an unreadable candidate does not hide a readable one behind it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(
        providedBy(
          harness({ ...nothing, denied: ["/srv/ada/.config/myapp/rc.json"], present: ["/etc/xdg/myapp/rc.json"] }).layer
        )
      )
      assertSome(found, "/etc/xdg/myapp/rc.json")
    })
  )

  it.effect(
    "is none when the file is nowhere on the search path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* xdgResolver.resolve.pipe(providedBy(harness(nothing).layer))
      assertNone(found)
    })
  )
})

describe("XdgConfig.nativeResolver", () => {
  it.effect(
    "probes the macOS Application Support directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* nativeResolver.resolve.pipe(
        providedBy(
          harness({ ...nothing, present: ["/srv/ada/Library/Application Support/myapp/rc.json"], platform: "darwin" })
            .layer
        )
      )
      assertSome(found, "/srv/ada/Library/Application Support/myapp/rc.json")
    })
  )

  it.effect(
    "returns none on linux without probing: XDG already owns ~/.config there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { probed, layer } = harness(nothing)
      const found = yield* nativeResolver.resolve.pipe(providedBy(layer))
      assertNone(found)
      assert.deepStrictEqual(MutableRef.get(probed), [])
    })
  )

  it.effect(
    "absorbs an unreadable native config file into none, even though the denied file is present",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const found = yield* nativeResolver.resolve.pipe(
        providedBy(
          harness({ ...nothing, denied: ["/srv/ada/Library/Application Support/myapp/rc.json"], platform: "darwin" })
            .layer
        )
      )
      assertNone(found)
    })
  )
})

class AppShape extends S.Class<AppShape, { readonly brand: unique symbol }>("AppShape")({ port: S.Finite }) {}

declare namespace AppShape {
  interface Encoded {
    readonly port: number
  }
}

class AppConfig extends ConfigFile.Service<AppConfig, AppShape>()("test/AppConfig") {}

describe("XdgConfig.savePath", () => {
  it.effect(
    "joins the filename onto the app's config directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const target = yield* XdgConfig.savePath("rc.json").pipe(providedBy(harness(nothing).layer))
      assert.strictEqual(target, "/srv/ada/.config/myapp/rc.json")
    })
  )

  it.effect(
    "drops into ConfigFile's defaultPath, whose slot demands a never channel",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConfigLoadError | ConfigSaveError> {
      const configLayer = ConfigFile.layer(AppConfig, {
        schema: AppShape,
        codec: JsonCodec,
        strategy: MergeStrategy.firstMatch<AppShape>(),
        resolvers: [XdgConfig.resolver({ filename: "rc.json" })],
        defaultPath: XdgConfig.savePath("rc.json")
      })
      const { layer } = harness({
        ...nothing,
        present: ["/srv/ada/.config/myapp/rc.json"],
        files: R.singleton("/srv/ada/.config/myapp/rc.json", `{"port":4242}`)
      })
      const saved = yield* Effect.gen(function* () {
        const config = yield* AppConfig
        const loaded = yield* config.load
        assert.strictEqual(loaded.port, 4242)
        const target = yield* config.save(AppShape.make({ port: 8080 }))
        const volume = yield* MemoryFileSystem.Volume
        assertSome(O.flatMap(volume.text(target), UnknownValue.FromJson.decodeOption), { port: 8080 })
        return target
      }).pipe(providedBy(Layer.provideMerge(configLayer, layer)))
      assert.strictEqual(saved, "/srv/ada/.config/myapp/rc.json")
    })
  )
})
