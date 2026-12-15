import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"

import type { ConfigCodec as ConfigCodecShape } from "@beep/config-file/ConfigCodec"
import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import type { ConfigSaveError, ConfigUpdateError, ConfigWriteError } from "@beep/config-file/ConfigFile"
import {
  ConfigDefaultPathMissingError,
  ConfigFile,
  ConfigFileNotFoundError,
  ConfigFileWriteError
} from "@beep/config-file/ConfigFile"
import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { UnknownValue } from "@beep/schema/Wire"

import { TestFailure } from "./support/TestFailure.ts"
import type { RecordingFs } from "./support/recordingFs.ts"
import { hostileFs, recordingFs } from "./support/recordingFs.ts"

class AppShape extends S.Class<AppShape, { readonly brand: unique symbol }>("AppShape")({ port: S.Finite }) {}
class AppConfig extends ConfigFile.Service<AppConfig, AppShape>()("test/WriteConfig") {}

interface LayerRequest {
  readonly host: RecordingFs
  readonly defaultPath: O.Option<string>
  readonly codec: ConfigCodecShape
}

const layerFor = ({ host, defaultPath, codec }: LayerRequest) =>
  ConfigFile.layer(AppConfig, {
    schema: AppShape,
    codec,
    resolvers: [ConfigResolver.explicitPath("/app/.apprc")],
    strategy: MergeStrategy.firstMatch<AppShape>(),
    ...O.match(defaultPath, {
      onNone: () => ({}),
      onSome: (path) => ({ defaultPath: Effect.succeed(path) })
    })
  }).pipe(Layer.provide(Layer.mergeAll(host.layer, Path.layer)))

describe("ConfigFile.write", () => {
  {
    const host = recordingFs({ "/explicit": MemoryFileSystem.directory() })
    it.layer(layerFor({ host: host, defaultPath: O.none(), codec: JsonCodec }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "encodes and writes to an explicit path without creating directories",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          yield* cfg.write(AppShape.make({ port: 9090 }), "/explicit/.apprc")

          assertSome(O.flatMap(host.volume.text("/explicit/.apprc"), UnknownValue.FromJson.decodeOption), {
            port: 9090
          })
          assert.deepStrictEqual(host.mkdirs, [], "write never mkdirs, unlike save, so /explicit pre-exists")
        })
      )
    })
  }

  it.layer(layerFor({ host: hostileFs(), defaultPath: O.none(), codec: JsonCodec }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "fails with ConfigFileWriteError when the filesystem rejects the write",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const error = yield* Effect.flip(cfg.write(AppShape.make({ port: 1 }), "/ro/.apprc"))

          assert.instanceOf(error, ConfigFileWriteError)
          assert.isTrue(ConfigFileWriteError.is(error))
          assert.strictEqual(error.path, "/ro/.apprc")
          const cause = error.cause
          assert.instanceOf(
            cause,
            PlatformError.PlatformError,
            "the filesystem failure survives structurally, not String(e)"
          )
          assert.instanceOf(cause.reason, PlatformError.SystemError)
          assert.propertyVal(cause.reason, "description", "EROFS: read-only file system")
          assert.propertyVal(cause.reason, "pathOrDescriptor", "/ro/.apprc")
        })
      )
    }
  )

  {
    const host = recordingFs({})
    const brokenCodec: ConfigCodecShape = {
      name: "broken",
      parse: JsonCodec.parse,
      stringify: () =>
        Effect.fail(
          ConfigCodecError.make({
            codec: "broken",
            operation: "Stringify",
            cause: TestFailure.make({ message: "nope" })
          })
        )
    }
    it.layer(layerFor({ host: host, defaultPath: O.none(), codec: brokenCodec }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "fails with ConfigCodecError when the codec cannot stringify",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const error = yield* Effect.flip(cfg.write(AppShape.make({ port: 1 }), "/x/.apprc"))

          assert.instanceOf(error, ConfigCodecError)
          assert.instanceOf(error, ConfigCodecError)
          assert.deepStrictEqual(host.volume.paths(), [], "a failed stringify writes no partial file")
        })
      )
    })
  }
})

describe("ConfigFile.save", () => {
  {
    const host = recordingFs({})
    it.layer(layerFor({ host: host, defaultPath: O.some("/srv/app/config/.apprc"), codec: JsonCodec }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "creates the parent directory, writes, and returns the path",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const written = yield* cfg.save(AppShape.make({ port: 7070 }))

          assert.strictEqual(written, "/srv/app/config/.apprc")
          assert.deepStrictEqual(host.mkdirs, ["/srv/app/config"])
          assertSome(O.flatMap(host.volume.text("/srv/app/config/.apprc"), UnknownValue.FromJson.decodeOption), {
            port: 7070
          })
        })
      )
    })
  }

  {
    const host = recordingFs({})
    it.layer(layerFor({ host: host, defaultPath: O.none(), codec: JsonCodec }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "fails with ConfigDefaultPathMissingError when no defaultPath is configured",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const error = yield* Effect.flip(cfg.save(AppShape.make({ port: 1 })))

          assert.instanceOf(error, ConfigDefaultPathMissingError)
          assert.instanceOf(error, ConfigDefaultPathMissingError)
          assert.notInstanceOf(
            error,
            ConfigFileWriteError,
            "its own tag, not a ConfigFileWriteError with a fabricated path"
          )
          assert.deepStrictEqual(host.mkdirs, [])
          assert.deepStrictEqual(host.volume.paths(), [])
        })
      )
    })
  }

  {
    const host = recordingFs({})
    it.layer(layerFor({ host: host, defaultPath: O.none(), codec: JsonCodec }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "routes the missing-defaultPath failure by tag",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const label = yield* cfg.save(AppShape.make({ port: 1 })).pipe(
            Effect.as("saved"),
            Effect.catchTags({
              ConfigDefaultPathMissingError: () => Effect.succeed("no-default-path"),
              ConfigFileWriteError: () => Effect.succeed("unwritable"),
              ConfigCodecError: () => Effect.succeed("bad-syntax"),
              ConfigValidationError: () => Effect.succeed("bad-shape")
            })
          )

          assert.strictEqual(label, "no-default-path")
        })
      )
    })
  }
})

describe("ConfigFile.update", () => {
  {
    const host = recordingFs({ "/app/.apprc": `{"port":1}` })
    it.layer(layerFor({ host: host, defaultPath: O.some("/app/.apprc"), codec: JsonCodec }), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "loads, transforms, saves, and returns the updated value",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
            const cfg = yield* AppConfig
            const updated = yield* cfg.update((current) => AppShape.make({ port: current.port + 1 }))

            assert.strictEqual(updated.port, 2)
            assertSome(O.flatMap(host.volume.text("/app/.apprc"), UnknownValue.FromJson.decodeOption), { port: 2 })
          })
        )
      }
    )
  }

  {
    const host = recordingFs({})
    it.layer(layerFor({ host: host, defaultPath: O.some("/app/.apprc"), codec: JsonCodec }), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "uses defaultValue when nothing is found, then saves it",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
            const cfg = yield* AppConfig
            const updated = yield* cfg.update(
              (current) => AppShape.make({ port: current.port + 1 }),
              AppShape.make({ port: 10 })
            )

            assert.strictEqual(updated.port, 11)
            assertSome(O.flatMap(host.volume.text("/app/.apprc"), UnknownValue.FromJson.decodeOption), { port: 11 })
          })
        )
      }
    )
  }

  {
    const host = recordingFs({})
    it.layer(layerFor({ host: host, defaultPath: O.some("/app/.apprc"), codec: JsonCodec }), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "propagates ConfigFileNotFoundError when nothing is found and no defaultValue is given",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
            const cfg = yield* AppConfig
            const error = yield* Effect.flip(cfg.update((current) => current))

            assert.isTrue(ConfigFileNotFoundError.is(error))
            assert.deepStrictEqual(
              host.volume.paths(),
              [],
              "update failed before reaching save, so nothing was written"
            )
          })
        )
      }
    )
  }
})

describe("ConfigFile write-path error-union narrowing (type-level)", () => {
  it.layer(layerFor({ host: recordingFs({}), defaultPath: O.none(), codec: JsonCodec }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "narrows each write-path method's error channel: the typed bindings fail the typecheck if one widens",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig

          const writing: Effect.Effect<void, ConfigWriteError> = cfg.write(AppShape.make({ port: 1 }), "/typed/.apprc")
          const saving: Effect.Effect<string, ConfigSaveError> = cfg.save(AppShape.make({ port: 1 }))
          const updating: Effect.Effect<AppShape, ConfigUpdateError> = cfg.update((current) => current)

          assert.isTrue(
            Effect.isEffect(writing),
            "write has no NotFound or DefaultPathMissing error: the path is explicit"
          )
          assert.isTrue(Effect.isEffect(saving), "save has no ConfigFileNotFoundError: it never discovers anything")
          assert.isTrue(Effect.isEffect(updating), "update loads, so it inherits the whole load union plus save's")
        })
      )
    }
  )
})

describe("ConfigFile.layer with an empty resolver chain", () => {
  {
    const host = recordingFs({})
    const writeOnlyLayer = ConfigFile.layer(AppConfig, {
      schema: AppShape,
      codec: JsonCodec,
      resolvers: [],
      strategy: MergeStrategy.firstMatch<AppShape>(),
      defaultPath: Effect.succeed("/write-only/.apprc")
    }).pipe(Layer.provide(Layer.mergeAll(host.layer, Path.layer)))
    it.layer(writeOnlyLayer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "saves via defaultPath alone when resolvers is empty; RR defaults to never rather than unknown",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const written = yield* cfg.save(AppShape.make({ port: 42 }))

          assert.strictEqual(
            written,
            "/write-only/.apprc",
            "a write-only service, discovery off and save via defaultPath, is supported"
          )
          assert.deepStrictEqual(host.mkdirs, ["/write-only"])
          assertSome(O.flatMap(host.volume.text("/write-only/.apprc"), UnknownValue.FromJson.decodeOption), {
            port: 42
          })
        })
      )
    })
  }
})

describe("ConfigFile.update: concurrency", () => {
  const yieldingFs = (seed: MemoryFileSystem.Seed) =>
    MemoryFileSystem.makeSync(seed, {
      faults: (base) => {
        const readFileString: FileSystem.FileSystem["readFileString"] = (path, encoding) =>
          Effect.tap(base.readFileString(path, encoding), () => Effect.yieldNow)
        return { readFileString }
      }
    })

  {
    const host = yieldingFs({ "/app/.apprc": `{"port":0}` })
    const layer = ConfigFile.layer(AppConfig, {
      schema: AppShape,
      codec: JsonCodec,
      resolvers: [ConfigResolver.explicitPath("/app/.apprc")],
      strategy: MergeStrategy.firstMatch<AppShape>(),
      defaultPath: Effect.succeed("/app/.apprc")
    }).pipe(Layer.provide(Layer.mergeAll(host.layer, Path.layer)))
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "two concurrent updates both land; neither write is lost",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const bump = cfg.update((current) => AppShape.make({ port: current.port + 1 }))
          yield* Effect.all([bump, bump], { concurrency: 2 })

          // Both increments must survive: unserialized, both fibers read 0 across the yieldingFs read and write 1.
          assertSome(O.flatMap(host.volume.text("/app/.apprc"), UnknownValue.FromJson.decodeOption), { port: 2 })
        })
      )
    })
  }
})
