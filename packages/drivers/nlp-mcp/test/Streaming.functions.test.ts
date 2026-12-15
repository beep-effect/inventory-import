import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { DatasetResult } from "@beep/nlp-mcp/Streaming/DatasetLoader"
import {
  DatasetLoadError,
  isUrl,
  loadJson,
  loadJsonl,
  loadLines,
  loadText
} from "@beep/nlp-mcp/Streaming/DatasetLoader"
import type { JsonlLineError } from "@beep/nlp-mcp/Streaming/Jsonl"
import { readJsonl, streamJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
import { processFile } from "@beep/nlp-mcp/Streaming/Pipeline"
import {
  StreamingAllowedRoots,
  computeStats,
  countLines,
  fileExists,
  getFileSize,
  head,
  readLines,
  sampleLines,
  streamLines,
  tail
} from "@beep/nlp-mcp/Streaming/TextStream"
import { StreamingToolkitHandlersLive } from "@beep/nlp-mcp/StreamingHandlers"
import { StreamingToolkit } from "@beep/nlp-mcp/StreamingTools"

const FileLayer = Layer.merge(NodeFileSystem.layer, NodePath.layer)

/** What the file and dataset functions here can fail with, and a refused load that loaded after all. */
type FunctionFailure = PlatformError.PlatformError | JsonlLineError | DatasetLoadError | DatasetResult<string>

/** What a call of the streaming toolkit here can fail with: the call itself, or a stream that gave no result. */
type CallFailure =
  | AiError.AiError
  | Cause.NoSuchElementError
  | Tool.HandlerError<(typeof StreamingToolkit.tools)[keyof typeof StreamingToolkit.tools]>

const inTempDir = Effect.fnUntraced(function* <Value, Failure, Services>(
  use: (dir: string) => Effect.Effect<Value, Failure, Services>
): Effect.fn.Return<
  Value,
  Failure | PlatformError.PlatformError,
  Services | FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const scratch = yield* fs.makeTempDirectoryScoped()
  const dir = yield* fs.realPath(scratch)
  return yield* use(dir).pipe(Effect.provideService(StreamingAllowedRoots, [dir]))
})

describe("streaming functions", () => {
  it.layer(FileLayer)("streaming function dispatch", (it) => {
    it.effect(
      "supports data-last text and JSONL operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FunctionFailure,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        yield* inTempDir(
          Effect.fnUntraced(function* (
            dir: string
          ): Effect.fn.Return<void, FunctionFailure, FileSystem.FileSystem | Path.Path> {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const textFile = path.join(dir, "lines.txt")
            const jsonlFile = path.join(dir, "records.jsonl")
            yield* fs.writeFileString(textFile, " alpha \nbeta\n")
            yield* fs.writeFileString(jsonlFile, '{"id":1}\ninvalid\n{"id":2}\n')

            const lines = yield* readLines({ trim: true })(textFile)
            const streamedLines = yield* Stream.runCollect(streamLines({ trim: true })(textFile))
            const lineCount = yield* countLines({})(textFile)
            const stats = yield* computeStats({})(textFile)
            const records = yield* readJsonl({ skipInvalid: true })(jsonlFile)
            const streamedRecords = yield* Stream.runCollect(streamJsonl({ skipInvalid: true })(jsonlFile))

            deepStrictEqual(lines, ["alpha", "beta"])
            deepStrictEqual(streamedLines, ["alpha", "beta"])
            strictEqual(lineCount, 2)
            strictEqual(stats.totalLines, 2)
            deepStrictEqual(records, [{ id: 1 }, { id: 2 }])
            deepStrictEqual(streamedRecords, [{ id: 1 }, { id: 2 }])
          })
        )
      })
    )
  })

  it.layer(StreamingToolkitHandlersLive.pipe(Layer.provideMerge(Layer.mergeAll(FileLayer, FetchHttpClient.layer))), {
    timeout: "30 seconds"
  })("streaming pattern validation", (it) => {
    it.effect(
      "returns structured failures for malformed and oversized caller-supplied regexes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        CallFailure,
        Tool.HandlersFor<typeof StreamingToolkit.tools> | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path
      > {
        const toolkit = yield* StreamingToolkit
        const patterns = ["[", Str.repeat(1_001)("a")]
        yield* Effect.forEach(
          patterns,
          Effect.fnUntraced(function* (pattern: string): Effect.fn.Return<void, CallFailure> {
            const stream = yield* toolkit.handle("stream_filter_lines", { path: "unused.txt", pattern })
            const results = yield* Stream.runCollect(stream)
            const first = yield* Effect.fromOption(A.head(results))
            assertTrue(first.isFailure)
          }),
          { concurrency: 1, discard: true }
        )
      })
    )
  })

  it.layer(Layer.mergeAll(FileLayer, FetchHttpClient.layer))("local dataset loading", (it) => {
    it.effect(
      "loads text, lines, JSON and JSONL datasets and runs a line pipeline from a local file",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FunctionFailure,
        FileSystem.FileSystem | HttpClient.HttpClient | Path.Path | Scope.Scope
      > {
        yield* inTempDir(
          Effect.fnUntraced(function* (
            dir: string
          ): Effect.fn.Return<void, FunctionFailure, FileSystem.FileSystem | HttpClient.HttpClient | Path.Path> {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const textFile = path.join(dir, "lines.txt")
            const jsonFile = path.join(dir, "record.json")
            const jsonlFile = path.join(dir, "records.jsonl")
            yield* fs.writeFileString(textFile, " Alpha, One \n\nBeta  Two\ngamma\n")
            yield* fs.writeFileString(jsonFile, '{"id":1}')
            yield* fs.writeFileString(jsonlFile, '{"id":1}\n{"id":2}\n')

            const text = yield* loadText(textFile, {})
            const lines = yield* loadLines(textFile, { skipEmpty: true, trim: true })
            const json = yield* loadJson(jsonFile, {})
            const jsonl = yield* loadJsonl(jsonlFile, {})
            const processed = yield* processFile(
              textFile,
              ["trim", "normalizeWhitespace", "removePunctuation", "lowercase"],
              { skipEmpty: true }
            )
            const first = yield* head(textFile, { n: 1 })
            const last = yield* tail(textFile, { n: 1 })
            const sample = yield* sampleLines(textFile, 10, {})
            const exists = yield* fileExists(textFile)
            const size = yield* getFileSize(textFile)
            const refused = yield* Effect.flip(loadText("http://127.0.0.1/private.txt", {}))

            strictEqual(text.meta.sourceType, "file")
            deepStrictEqual(lines.data, ["Alpha, One", "Beta  Two", "gamma"])
            deepStrictEqual(json.data, { id: 1 })
            strictEqual(jsonl.meta.format, "jsonl")
            deepStrictEqual(processed.results, ["alpha one", "beta two", "gamma"])
            deepStrictEqual(first, [" Alpha, One "])
            deepStrictEqual(last, ["gamma"])
            assertTrue(A.length(sample) >= 3)
            assertTrue(exists)
            assertTrue(size > 0)
            assertTrue(isUrl("https://example.test/data.txt"))
            assertFalse(isUrl(textFile))
            assertTrue(S.is(DatasetLoadError)(refused))
          })
        )
      })
    )
  })
})
