import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigEvents } from "@beep/config-file/ConfigEvent"
import type { ConfigLoadError } from "@beep/config-file/ConfigFile"
import {
  ConfigDefaultPathMissingError,
  ConfigFile,
  ConfigFileNotFoundError,
  ConfigFileReadError,
  ConfigFileWriteError,
  ConfigValidationError
} from "@beep/config-file/ConfigFile"
import { ConfigMatch } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { $I } from "../src/internal/identity.ts"

class Document extends S.Class<Document, { readonly brand: unique symbol }>($I.id("CoverageDocument"))(
  { port: S.Finite },
  { description: "A document holding one port." }
) {}
class PositiveDocument extends S.Class<PositiveDocument, { readonly brand: unique symbol }>(
  $I.id("CoveragePositiveDocument")
)({ port: S.Finite.check(S.isGreaterThan(0)) }, { description: "A document holding one port above zero." }) {}
class Service extends ConfigFile.Service<Service, Document>()("coverage/ConfigFile") {}
class PositiveService extends ConfigFile.Service<PositiveService, PositiveDocument>()("coverage/PositiveConfigFile") {}
const platform = Layer.mergeAll(MemoryFileSystem.layer, Path.layer)

const countingLayer = (validations: Ref.Ref<number>) =>
  ConfigFile.testLayer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    files: R.singleton("nested/config.json", '{"port":4242}'),
    validate: (value) => validations.pipe(Ref.update(Num.increment), Effect.as(value))
  })

interface Seeding {
  readonly validations: Ref.Ref<number>
  readonly scope: Scope.Closeable
}

const loadSeeded = Effect.fnUntraced(function* ({
  validations,
  scope
}: Seeding): Effect.fn.Return<
  string,
  ConfigLoadError | Cause.NoSuchElementError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const context = yield* validations.pipe(countingLayer, Layer.buildWithScope(scope))
  const config = Context.get(context, Service)
  const sources = yield* config.discover
  assert.lengthOf(sources, 1)
  const source = yield* A.head(sources).pipe(Effect.fromOption)
  assert.strictEqual(path.basename(source.path), "config.json")
  const exists = yield* fs.exists(source.path)
  assert.isTrue(exists)
  const loaded = yield* config.load
  assert.deepStrictEqual(loaded, Document.make({ port: 4242 }))
  const count = yield* Ref.get(validations)
  assert.strictEqual(count, 2)
  return source.path
})

it.layer(platform, { timeout: "30 seconds" })((it) => {
  describe("seeded config lifecycle", () => {
    it.effect(
      "seeds nested files, validates them and removes the directory at release",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const validations = yield* Ref.make(0)
        const seeded = yield* Effect.acquireUseRelease(
          Scope.make(),
          (scope) => loadSeeded({ validations, scope }),
          Scope.close
        )
        const fileExists = yield* fs.exists(seeded)
        assert.isFalse(fileExists)
        const rootExists = yield* fs.exists(path.dirname(path.dirname(seeded)))
        assert.isFalse(rootExists)
      })
    )
  })
})

it.layer(
  ConfigFile.testLayer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    files: {}
  }).pipe(Layer.provide(platform)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "an empty seed reports not found and rejects save without a default path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Service> {
      const config = yield* Service
      const loadError = yield* Effect.flip(config.load)
      assert.isTrue(ConfigFileNotFoundError.is(loadError))
      const saveError = yield* Effect.flip(config.save(Document.make({ port: 1 })))
      assert.isTrue(ConfigDefaultPathMissingError.is(saveError))
    })
  )
})

it.layer(
  ConfigFile.testLayer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    files: R.singleton("config.json", '{"port":1}'),
    validate: () => Effect.fail(ConfigValidationError.make({ path: O.some("custom"), issue: "rejected" }))
  }).pipe(Layer.provide(platform)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "seeded validation can reject decoded content",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Service> {
      const config = yield* Service
      const error = yield* Effect.flip(config.load)
      assert.isTrue(ConfigValidationError.is(error))
      assert.strictEqual(error.message, 'Config validation failed at "custom"')
    })
  )
})

it.layer(
  ConfigFile.layer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    resolvers: [],
    events: ConfigEvents
  }).pipe(Layer.provideMerge(platform)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "an optional event key without a supplied service does not prevent writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Service | FileSystem.FileSystem | Path.Path> {
      const config = yield* Service
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("/app")
      yield* config.write(Document.make({ port: 3 }), "/app/config.json")
      const read = yield* ConfigFile.read("/app/config.json", { schema: Document, codec: JsonCodec })
      assert.deepStrictEqual(read, Document.make({ port: 3 }))
    })
  )
})

it.effect(
  "error messages retain paths, plural candidate counts and in-memory validation context",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.strictEqual(
      ConfigFileReadError.make({ path: "/read", cause: "denied" }).message,
      'Failed to read config file at "/read"'
    )
    assert.strictEqual(
      ConfigFileWriteError.make({ path: "/write", cause: "denied" }).message,
      'Failed to write config file at "/write"'
    )
    assert.strictEqual(
      ConfigDefaultPathMissingError.make({}).message,
      "No `defaultPath` configured: `save` and `update` require ConfigFileOptions.defaultPath"
    )
    assert.strictEqual(
      ConfigValidationError.make({ path: O.none(), issue: "invalid" }).message,
      "Config validation failed"
    )
    assertNone(ConfigValidationError.make({ path: O.none(), issue: "invalid" }).schemaIssue)
    assert.strictEqual(
      ConfigFileNotFoundError.make({ searched: ["one", "two"], candidates: ["/a", "/b"] }).message,
      "No config file found (searched: one, two; candidate paths checked: 2)"
    )
  })
)

it.layer(
  ConfigFile.layer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    resolvers: [
      {
        name: "match-only",
        resolve: Effect.succeedSome("/matched.json"),
        resolveMatch: Effect.succeedSome(ConfigMatch.make({ path: "/matched.json", dir: "/" }))
      }
    ]
  }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith({ "/matched.json": '{"port":7}' }), Path.layer))),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "discovery uses match-only resolver metadata and loadOrDefault uses the found value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Service> {
      const config = yield* Service
      const loadedOrDefault = yield* config.loadOrDefault(Document.make({ port: 99 }))
      assert.deepStrictEqual(loadedOrDefault, Document.make({ port: 7 }))
      const sources = yield* config.discover
      assert.deepStrictEqual(sources, [
        {
          path: "/matched.json",
          resolver: "match-only",
          match: ConfigMatch.make({ path: "/matched.json", dir: "/" }),
          value: Document.make({ port: 7 })
        }
      ])
    })
  )
})

const previouslyPathed = ConfigCodecError.make({
  codec: "custom",
  operation: "Parse",
  cause: "bad",
  path: "/original"
})

it.layer(MemoryFileSystem.layerWith({ "/input": "bad" }), { timeout: "30 seconds" })((it) => {
  it.effect(
    "a codec's existing path survives one-shot reading",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem> {
      const error = yield* Effect.flip(
        ConfigFile.read("/input", {
          schema: Document,
          codec: { name: "custom", parse: () => Effect.fail(previouslyPathed), stringify: JsonCodec.stringify }
        })
      )
      assert.strictEqual(error, previouslyPathed)
      assert.strictEqual(error.message, "custom parse failed")
    })
  )
})

it.layer(
  ConfigFile.layer(PositiveService, {
    schema: PositiveDocument,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    resolvers: []
  }).pipe(Layer.provide(platform)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "write reports schema encode rejection as validation rather than codec failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, PositiveService> {
      const config = yield* PositiveService
      const error = yield* Effect.flip(
        config.write(PositiveDocument.make({ port: 0 }, { disableChecks: true }), "/unwritten")
      )
      assert.isTrue(ConfigValidationError.is(error))
      assert.strictEqual(error.message, 'Config validation failed at "/unwritten"')
    })
  )
})

const deniedDirectory = MemoryFileSystem.failure("PermissionDenied", { method: "makeDirectory", path: "/blocked" })

it.layer(
  ConfigFile.layer(Service, {
    schema: Document,
    codec: JsonCodec,
    strategy: MergeStrategy.firstMatch(),
    resolvers: [],
    defaultPath: Effect.succeed("/blocked/config.json")
  }).pipe(
    Layer.provide(
      Layer.mergeAll(
        MemoryFileSystem.layerWith({}, { faults: { makeDirectory: () => Effect.fail(deniedDirectory) } }),
        Path.layer
      )
    )
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "save preserves the directory creation failure and destination",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Service> {
      const config = yield* Service
      const error = yield* Effect.flip(config.save(Document.make({ port: 1 })))
      assert.instanceOf(error, ConfigFileWriteError)
      assert.strictEqual(error.cause, deniedDirectory)
      assert.strictEqual(error.path, "/blocked/config.json")
    })
  )
})

it.effect(
  "not-found messages omit candidate counts when custom resolvers report no probe paths",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.strictEqual(
      ConfigFileNotFoundError.make({ searched: ["custom"], candidates: [] }).message,
      "No config file found (searched: custom)"
    )
  })
)
