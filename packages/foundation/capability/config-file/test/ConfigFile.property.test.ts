import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as S from "effect/Schema"

import {
  ConfigDefaultPathMissingError,
  ConfigFileNotFoundError,
  ConfigFileReadError,
  ConfigFileWriteError,
  ConfigValidationError
} from "@beep/config-file/ConfigFile"
import { ConfigFile } from "@beep/config-file/ConfigFile"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

describe("ConfigFile schema properties", () => {
  roundTrips({ name: "ConfigFileNotFoundError", schema: ConfigFileNotFoundError })
  roundTrips({ name: "ConfigFileReadError", schema: ConfigFileReadError })
  roundTrips({ name: "ConfigFileWriteError", schema: ConfigFileWriteError })
  roundTrips({ name: "ConfigDefaultPathMissingError", schema: ConfigDefaultPathMissingError })
  roundTrips({ name: "ConfigValidationError", schema: ConfigValidationError })
})

class JsonConfig extends ConfigFile.Service<JsonConfig, S.Json>()("property/JsonConfig") {}
const jsonPlatform = Layer.mergeAll(MemoryFileSystem.layer, Path.layer)
it.layer(
  ConfigFile.layer(JsonConfig, {
    schema: S.Json,
    codec: JsonCodec,
    resolvers: [],
    strategy: MergeStrategy.firstMatch()
  }).pipe(Layer.provideMerge(jsonPlatform)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect.prop(
    "ConfigFile encode/write/read preserves schema values and its formatting is idempotent",
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      unknown,
      JsonConfig | FileSystem.FileSystem | Path.Path
    > {
      const config = yield* JsonConfig
      const fs = yield* FileSystem.FileSystem
      const encoded = yield* config.encode(value, {})
      yield* config.write(value, "/property.json")
      const readFileString2 = yield* fs.readFileString("/property.json")
      assert.strictEqual(readFileString2, encoded)
      const parsed = yield* ConfigFile.read("/property.json", { schema: S.Json, codec: JsonCodec })
      assert.isTrue(S.toEquivalence(S.Json)(parsed, value))
      const encoded3 = yield* config.encode(parsed, {})
      assert.strictEqual(encoded3, encoded)
      yield* config.write(parsed, "/property.json")
      const argument = S.toEquivalence(S.Json)
      const loadedFrom = yield* config.loadFrom("/property.json")
      assert.isTrue(argument(loadedFrom, parsed))
    }),
    runs
  )
})
