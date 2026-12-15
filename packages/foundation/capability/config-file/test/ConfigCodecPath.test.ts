import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as S from "effect/Schema"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigFile } from "@beep/config-file/ConfigFile"
import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { $I } from "../src/internal/identity.ts"
import { TestFailure } from "./support/TestFailure.ts"

const platform = (files: MemoryFileSystem.Seed): Layer.Layer<FileSystem.FileSystem | Path.Path> =>
  Layer.mergeAll(MemoryFileSystem.layerWith(files), Path.layer)

class Doc extends S.Opaque<Doc, { readonly brand: unique symbol }>()(
  S.Struct({ from: S.String }).pipe(
    $I.annotate("CodecPathDoc", { description: "A document naming where it came from." })
  )
) {}

class DocConfig extends ConfigFile.Service<DocConfig, Doc>()("test/CodecPathConfig") {}

const discovery = ConfigFile.layer(DocConfig, {
  schema: Doc,
  codec: JsonCodec,
  strategy: MergeStrategy.firstMatch<Doc>(),
  resolvers: [
    ConfigResolver.upwardWalk({
      filenames: [".app.json", "app.json"],
      cwd: "/repo/pkg"
    })
  ],
  defaultPath: Effect.succeed("/repo/out.json")
})

class WriteConfig extends ConfigFile.Service<WriteConfig, Doc>()("test/CodecPathWriteConfig") {}

const UnserializableCodec = {
  name: "json",
  parse: JsonCodec.parse,
  stringify: () =>
    Effect.fail(
      ConfigCodecError.make({
        codec: "json",
        operation: "Stringify",
        cause: TestFailure.make({ message: "nope" })
      })
    )
}

const writing = ConfigFile.layer(WriteConfig, {
  schema: Doc,
  codec: UnserializableCodec,
  strategy: MergeStrategy.firstMatch<Doc>(),
  resolvers: []
})

describe("ConfigCodecError.path", () => {
  it.layer(discovery.pipe(Layer.provide(platform({ "/repo/pkg/app.json": "{ not json" }))), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "names the discovered file that failed to parse",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig> {
          const config = yield* DocConfig
          const error = yield* Effect.flip(config.load)
          assert.instanceOf(error, ConfigCodecError)
          assert.isTrue(ConfigCodecError.is(error))
          assert.strictEqual(
            error.path,
            "/repo/pkg/app.json",
            "discovery named no path, so the field says which candidate was malformed"
          )
          assert.strictEqual(
            error.message,
            "json parse failed",
            "the path rides in the field only, so a wrapper naming the file prints it once"
          )
          assert.instanceOf(
            error.cause,
            S.SchemaError,
            "attaching the path keeps the original cause structurally, not stringified"
          )
        })
      )
    }
  )

  it.layer(platform({ "/repo/app.json": "{ not json" }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "names the file for the one-shot ConfigFile.read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const error = yield* Effect.flip(ConfigFile.read("/repo/app.json", { schema: Doc, codec: JsonCodec }))
        assert.instanceOf(error, ConfigCodecError)
        assert.isTrue(ConfigCodecError.is(error))
        assert.strictEqual(error.path, "/repo/app.json")
        assert.instanceOf(error.cause, S.SchemaError)
      })
    )
  })

  it.layer(writing.pipe(Layer.provide(platform({}))), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "names the target a stringify failure was headed for",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, WriteConfig> {
        const config = yield* WriteConfig
        const error = yield* Effect.flip(config.write(Doc.make({ from: "ok" }), "/repo/written.json"))
        assert.instanceOf(error, ConfigCodecError)
        assert.isTrue(ConfigCodecError.is(error))
        assert.strictEqual(error.path, "/repo/written.json")
        assert.instanceOf(error.cause, TestFailure)
        assert.propertyVal(error.cause, "message", "nope")
      })
    )
  })

  it.effect(
    "is absent when a codec is driven directly, outside the pipeline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const error = yield* JsonCodec.parse("{ not json").pipe(Effect.asVoid, Effect.flip)
      assert.instanceOf(error, ConfigCodecError)
      assert.isTrue(ConfigCodecError.is(error))
      assert.isUndefined(error.path)
      assert.strictEqual(error.message, "json parse failed")
    })
  )
})
