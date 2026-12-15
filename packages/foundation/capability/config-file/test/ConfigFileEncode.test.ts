import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as PubSub from "effect/PubSub"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { ConfigCodec as ConfigCodecShape } from "@beep/config-file/ConfigCodec"
import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigEventPayload, ConfigEvents } from "@beep/config-file/ConfigEvent"
import type { ConfigEncodeOptions, ConfigFileShape, ConfigWriteError } from "@beep/config-file/ConfigFile"
import { ConfigFile, ConfigValidationError } from "@beep/config-file/ConfigFile"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import { TomlCodec } from "@beep/config-file/TomlCodec"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { UnknownValue } from "@beep/schema/Wire"

import { TestFailure } from "./support/TestFailure.ts"
import { deliberatelyInvalid } from "./support/deliberatelyInvalid.ts"

const platformWithTargetDirs = (): Layer.Layer<FileSystem.FileSystem | Path.Path> =>
  Layer.mergeAll(
    MemoryFileSystem.layerWith({
      "/out": MemoryFileSystem.directory(),
      "/x": MemoryFileSystem.directory(),
      "/legacy": MemoryFileSystem.directory()
    }),
    Path.layer
  )

class Doc extends S.Class<Doc, { readonly brand: unique symbol }>("Doc")({ name: S.String, port: S.Finite }) {}
class DocConfig extends ConfigFile.Service<DocConfig, Doc>()("test/EncodeConfig") {}

const layerFor = (codec: ConfigCodecShape) =>
  ConfigFile.layer(DocConfig, {
    schema: Doc,
    codec,
    resolvers: [],
    strategy: MergeStrategy.firstMatch<Doc>()
  }).pipe(Layer.provideMerge(platformWithTargetDirs()))

const HEADER = "#:schema https://example/schema.json"
const value = Doc.make({ name: "svc", port: 8080 })

interface EncodeAndWrite {
  readonly target: string
  readonly options: ConfigEncodeOptions.Encoded
}

interface EncodedAndWritten {
  readonly encoded: string
  readonly written: string
}

const encodeAndWrite = Effect.fn("encodeAndWrite")(function* ({
  target,
  options
}: EncodeAndWrite): Effect.fn.Return<
  EncodedAndWritten,
  ConfigWriteError | PlatformError.PlatformError,
  DocConfig | FileSystem.FileSystem
> {
  const cfg = yield* DocConfig
  const fs = yield* FileSystem.FileSystem
  const encoded = yield* cfg.encode(value, options)
  yield* cfg.write(value, target, options)
  const written = yield* fs.readFileString(target)
  return { encoded, written }
})

describe("ConfigFile.encode", () => {
  const broken: ConfigCodecShape = {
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
  const eventful = Layer.mergeAll(
    ConfigEvents.layer,
    ConfigFile.layer(DocConfig, {
      schema: Doc,
      codec: broken,
      resolvers: [],
      strategy: MergeStrategy.firstMatch<Doc>(),
      events: ConfigEvents
    }).pipe(Layer.provide(platformWithTargetDirs()))
  )

  it.layer(layerFor(TomlCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "produces byte-for-byte what write puts on disk (TOML)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const { encoded, written } = yield* encodeAndWrite({ target: "/out/config.toml", options: {} })
        assert.strictEqual(encoded, written, "write never mkdirs, so platformWithTargetDirs pre-creates /out")
        assert.include(encoded, "port = 8080", "a content control, so an empty-string pair cannot pass")
      })
    )
  })

  it.layer(layerFor(JsonCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "produces byte-for-byte what write puts on disk (JSON)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const { encoded, written } = yield* encodeAndWrite({ target: "/out/config.json", options: {} })
        assert.strictEqual(encoded, written, "provideMerge lets the test body read the volume the service writes")
        assertSuccess(UnknownValue.FromJson.decodeUnknownResult(encoded), {
          name: "svc",
          port: 8080
        })
      })
    )
  })

  it.layer(layerFor(TomlCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "prepends the header verbatim, one newline, then the document: on both paths",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const cfg = yield* DocConfig
        const bare = yield* cfg.encode(value, {})
        const { encoded, written } = yield* encodeAndWrite({ target: "/out/config.toml", options: { header: HEADER } })
        assert.strictEqual(encoded, `${HEADER}\n${bare}`)
        assert.strictEqual(written, encoded)
        assert.isTrue(
          Str.startsWith(`${HEADER}\n`)(encoded),
          "exactly one newline separates the header from the document"
        )
        assert.isFalse(Str.startsWith(`${HEADER}\n\n`)(encoded))
      })
    )
  })

  it.layer(layerFor(TomlCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "does not double the newline when the header already ends in one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const cfg = yield* DocConfig
        const bare = yield* cfg.encode(value, {})
        const withNewline = yield* cfg.encode(value, {
          header: `${HEADER}\n`
        })
        const without = yield* cfg.encode(value, { header: HEADER })
        assert.strictEqual(withNewline, `${HEADER}\n${bare}`)
        assert.strictEqual(withNewline, without)
      })
    )
  })

  it.layer(layerFor(JsonCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "fails with ConfigValidationError whose path is none for an invalid value",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const cfg = yield* DocConfig
        const bogus = deliberatelyInvalid<Doc>({
          name: "svc",
          port: "not-a-number"
        })
        const error = yield* Effect.flip(cfg.encode(bogus, {}))
        assert.instanceOf(
          error,
          ConfigValidationError,
          "deliberatelyInvalid skips the constructor, so the schema encode must reject it"
        )
        assert.isTrue(ConfigValidationError.is(error))
        assertNone(error.path)
      })
    )
  })

  it.layer(layerFor(broken), { timeout: "30 seconds" })((it) => {
    it.effect(
      "a stringify failure carries no path from encode but the target path from write",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const cfg = yield* DocConfig
        const fromEncode = yield* Effect.flip(cfg.encode(value, {}))
        const fromWrite = yield* Effect.flip(cfg.write(value, "/x/config.json"))

        assert.instanceOf(fromEncode, ConfigCodecError)
        assert.isTrue(ConfigCodecError.is(fromEncode))
        assert.isUndefined(fromEncode.path)
        assert.instanceOf(fromWrite, ConfigCodecError)
        assert.isTrue(ConfigCodecError.is(fromWrite))
        assert.strictEqual(fromWrite.path, "/x/config.json")
      })
    )
  })

  it.layer(eventful, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a stringify failure emits StringifyFailed from write but nothing at all from encode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | DocConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* DocConfig

        yield* Effect.flip(cfg.encode(value, {}))
        const afterEncode = yield* PubSub.takeUpTo(sub, Number.MAX_SAFE_INTEGER)

        yield* Effect.flip(cfg.write(value, "/x/config.json"))
        const afterWrite = yield* PubSub.takeUpTo(sub, Number.MAX_SAFE_INTEGER)

        assert.lengthOf(afterEncode, 0)
        assert.lengthOf(afterWrite, 1)
        const published = yield* A.head(afterWrite).pipe(Effect.fromOption)
        assert.isTrue(
          ConfigEventPayload.guards.StringifyFailed(published.event),
          "write still publishes, so an empty afterEncode is not a dead subscription"
        )
      })
    )
  })

  it.layer(layerFor(JsonCodec), { timeout: "30 seconds" })((it) => {
    it.effect(
      "write keeps its two-argument form and encode's error type excludes the write error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig | FileSystem.FileSystem | Path.Path> {
        const cfg = yield* DocConfig
        const _write: ConfigFileShape<Doc>["write"] = cfg.write
        const _encode: ConfigFileShape<Doc>["encode"] = cfg.encode
        yield* _write(value, "/legacy/config.json")
        const fs = yield* FileSystem.FileSystem
        const argument1 = UnknownValue.FromJson.decodeUnknownResult
        const readFileString1 = yield* fs.readFileString("/legacy/config.json")
        assertSuccess(argument1(readFileString1), {
          name: "svc",
          port: 8080
        })
        const _encode1 = yield* _encode(value, {})
        const readFileString2 = yield* fs.readFileString("/legacy/config.json")
        assert.strictEqual(_encode1, readFileString2)
      })
    )
  })
})
