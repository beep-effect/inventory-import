import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"

import type { ConfigLoadError } from "@beep/config-file/ConfigFile"
import { ConfigFile, ConfigValidationError } from "@beep/config-file/ConfigFile"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

class AppShape extends S.Class<AppShape, { readonly brand: unique symbol }>("AppShape")({ port: S.Finite }) {}
class AppConfig extends ConfigFile.Service<AppConfig, AppShape>()("test/SeededConfig") {}

const InMemoryPlatform = Layer.mergeAll(MemoryFileSystem.layer, Path.layer)

const seededLayer = ConfigFile.testLayer(AppConfig, {
  schema: AppShape,
  codec: JsonCodec,
  strategy: MergeStrategy.firstMatch<AppShape>(),
  files: { ".apprc": `{"port":4242}` }
})

const loadSeeded = Effect.fnUntraced(function* (): Effect.fn.Return<
  string,
  ConfigLoadError | Cause.NoSuchElementError | PlatformError.PlatformError,
  AppConfig | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const cfg = yield* AppConfig
  const sources = yield* cfg.discover
  assert.lengthOf(sources, 1)
  const source = yield* A.head(sources).pipe(Effect.fromOption)
  assert.strictEqual(path.basename(source.path), ".apprc")
  const exists = yield* fs.exists(source.path)
  assert.isTrue(exists)
  const value = yield* cfg.load
  assert.strictEqual(value.port, 4242)
  assert.instanceOf(value, AppShape, "the real decode ran, not a stub: a plain object would fail here")
  return source.path
})

const inScope = Effect.fnUntraced(function* (
  scope: Scope.Closeable
): Effect.fn.Return<
  string,
  ConfigLoadError | Cause.NoSuchElementError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const context = yield* Layer.buildWithScope(seededLayer, scope)
  return yield* loadSeeded().pipe(Effect.provideContext(context))
})

describe("ConfigFile.testLayer over the in-memory filesystem's scoped temp directories", () => {
  it.layer(InMemoryPlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "seeds files, runs the real pipeline over them, and cleans up on scope close",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const seededPath = yield* Effect.acquireUseRelease(Scope.make(), inScope, Scope.close)
        const exists = yield* fs.exists(seededPath)
        assert.isFalse(exists, "the inner scope was released before this deletion check")
        const dirExists = yield* fs.exists(path.dirname(seededPath))
        assert.isFalse(dirExists, "the finalizer removed the whole temp directory, not just the file")
      })
    )
  })

  it.layer(
    ConfigFile.testLayer(AppConfig, {
      schema: AppShape,
      codec: JsonCodec,
      strategy: MergeStrategy.firstMatch<AppShape>(),
      files: { ".apprc": `{"port":"not-a-number"}` }
    }).pipe(Layer.provide(InMemoryPlatform)),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "surfaces a real schema decode failure as ConfigValidationError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.isTrue(
          ConfigValidationError.is(error),
          "no options.validate is set, so this comes from the real schema decode, which a stub cannot produce"
        )
      })
    )
  })
})
