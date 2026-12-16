import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { describe, it } from "@effect/vitest"
import { assertDefined, assertFalse, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"

import * as DatasetLoader from "@beep/nlp-mcp/Streaming/DatasetLoader"
import { StreamingAllowedRoots } from "@beep/nlp-mcp/Streaming/TextStream"
import { StreamingToolkitHandlersLive } from "@beep/nlp-mcp/StreamingHandlers"
import {
  CountOutput,
  CountWithErrorsOutput,
  DataOutput,
  FileInfoOutput,
  JsonlOutput,
  JsonlStatsOutput,
  LinesOutput,
  PipelineOutput,
  StreamingToolkit,
  TextStatsOutput
} from "@beep/nlp-mcp/StreamingTools"
import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../src/internal/identity.ts"

type StreamingTools = typeof StreamingToolkit.tools

type AnyStreamingTool = StreamingTools[keyof StreamingTools]

/** What a test here can fail with: a toolkit call, a missing result, a codec, the file system, or a load that loaded. */
type CallFailure =
  | AiError.AiError
  | Cause.NoSuchElementError
  | DatasetLoader.DatasetResult<string>
  | PlatformError.PlatformError
  | S.SchemaError
  | Tool.HandlerError<AnyStreamingTool>

interface HttpRequestCountShape {
  readonly requests: Ref.Ref<number>
}

class HttpRequestCount extends Context.Service<HttpRequestCount, HttpRequestCountShape>()($I.id("HttpRequestCount")) {}

const RecordingHttpClientLive = Layer.effect(HttpClient.HttpClient)(
  Effect.gen(function* () {
    const { requests } = yield* HttpRequestCount
    return HttpClient.make((request) =>
      Ref.update(requests, Num.increment).pipe(
        Effect.andThen(
          Effect.fail(
            new HttpClientError.HttpClientError({
              reason: new HttpClientError.TransportError({ request, description: "controlled transport failure" })
            })
          )
        )
      )
    )
  })
)

const HttpRequestCountLive = Layer.effect(HttpRequestCount)(
  Ref.make(0).pipe(Effect.map((requests) => HttpRequestCount.of({ requests })))
)

const RecordingTestLayer = StreamingToolkitHandlersLive.pipe(
  Layer.provideMerge(NodeFileSystem.layer),
  Layer.provideMerge(NodePath.layer),
  Layer.provideMerge(RecordingHttpClientLive),
  Layer.provideMerge(HttpRequestCountLive)
)

const TestLayer = StreamingToolkitHandlersLive.pipe(
  Layer.provideMerge(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer, FetchHttpClient.layer))
)

type FixtureServices = FileSystem.FileSystem | Path.Path | Scope.Scope

const firstResultOf = Effect.fnUntraced(function* (call: {
  readonly name: keyof StreamingTools
  readonly params: S.Json
}): Effect.fn.Return<Tool.HandlerResult<AnyStreamingTool>, CallFailure, Tool.HandlersFor<StreamingTools>> {
  const toolkit = yield* StreamingToolkit
  const stream = yield* toolkit.handle(call.name, call.params)
  const results = yield* Stream.runCollect(stream)
  return yield* Effect.fromOption(A.head(results))
})

const decodeOutput = <Sch extends S.Top & S.ConstraintDecoder<unknown>>(input: {
  readonly encoded: unknown
  readonly schema: Sch
}): Effect.Effect<Sch["Type"], S.SchemaError> => S.decodeUnknownEffect(input.schema)(input.encoded)

const encodeValue = <Sch extends S.Top & S.ConstraintEncoder<unknown>>(input: {
  readonly schema: Sch
  readonly value: unknown
}): Effect.Effect<unknown, S.SchemaError> => S.encodeUnknownEffect(input.schema)(input.value)

const successOf = Effect.fnUntraced(function* <
  Name extends keyof StreamingTools,
  Sch extends S.Top & S.ConstraintDecoder<unknown>
>(call: {
  readonly name: Name
  readonly output: Sch
  readonly params: S.Json
}): Effect.fn.Return<Sch["Type"], CallFailure, Tool.HandlersFor<StreamingTools>> {
  const first = yield* firstResultOf({ name: call.name, params: call.params })
  assertFalse(first.isFailure)
  return yield* decodeOutput({ encoded: first.encodedResult, schema: call.output })
})

const withTempFixture = Effect.fnUntraced(function* <Value, Failure, Services>(fixture: {
  readonly content: string
  readonly name: string
  readonly use: (file: string) => Effect.Effect<Value, Failure, Services>
}): Effect.fn.Return<Value, Failure | PlatformError.PlatformError, Services | FixtureServices> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const scratch = yield* fs.makeTempDirectoryScoped()
  const dir = yield* fs.realPath(scratch)
  const file = path.join(dir, fixture.name)
  yield* fs.writeFileString(file, fixture.content)
  return yield* fixture.use(file).pipe(Effect.provideService(StreamingAllowedRoots, [dir]))
})

type CaseServices = Tool.HandlersFor<StreamingTools> | FixtureServices

describe("StreamingToolkit integration", () => {
  it.layer(TestLayer)("file-backed streaming handlers", (it) => {
    it.effect(
      "stream_read_lines returns lines from a temp file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "alpha\nbeta\ngamma\n",
          name: "read.txt",
          use: (file) => successOf({ name: "stream_read_lines", output: LinesOutput, params: { path: file } })
        })
        strictEqual(output.count, 3)
        deepStrictEqual(output.lines, ["alpha", "beta", "gamma"])
      })
    )

    it.effect(
      "stream_count_lines counts lines in a temp file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "one\ntwo\nthree\nfour\n",
          name: "count.txt",
          use: (file) => successOf({ name: "stream_count_lines", output: CountOutput, params: { path: file } })
        })
        strictEqual(output.count, 4)
      })
    )

    it.effect(
      "stream_text_stats reports aggregate statistics",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "é\n😀ab\n\n",
          name: "stats.txt",
          use: (file) => successOf({ name: "stream_text_stats", output: TextStatsOutput, params: { path: file } })
        })
        strictEqual(output.totalLines, 3)
        strictEqual(output.nonEmptyLines, 2)
        strictEqual(output.maxLineLength, 4)
        strictEqual(output.totalBytes, 11)
      })
    )

    it.effect(
      "stream_read_jsonl skips an invalid line when skipInvalid is set",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"id":1}\nnot json\n{"id":2}\n',
          name: "data.jsonl",
          use: (file) =>
            successOf({
              name: "stream_read_jsonl",
              output: JsonlOutput,
              params: { options: { skipInvalid: true }, path: file }
            })
        })
        strictEqual(output.count, 2)
        deepStrictEqual(output.records, [{ id: 1 }, { id: 2 }])
      })
    )

    it.effect(
      "stream_jsonl_stats counts success and error lines",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"id":1}\nbroken\n{"id":2}\n',
          name: "stats.jsonl",
          use: (file) => successOf({ name: "stream_jsonl_stats", output: JsonlStatsOutput, params: { path: file } })
        })
        strictEqual(output.totalLines, 3)
        strictEqual(output.successCount, 2)
        strictEqual(output.errorCount, 1)
      })
    )

    it.effect(
      "stream_process_file lowercases each line",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "Hello\nWORLD\n",
          name: "process.txt",
          use: (file) =>
            successOf({
              name: "stream_process_file",
              output: PipelineOutput,
              params: { path: file, stages: ["lowercase"] }
            })
        })
        strictEqual(output.processed, 2)
        deepStrictEqual(output.results, ["hello", "world"])
      })
    )

    it.effect(
      "stream_filter_lines keeps only matching lines",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "apple\nbanana\napricot\n",
          name: "filter.txt",
          use: (file) =>
            successOf({ name: "stream_filter_lines", output: LinesOutput, params: { path: file, pattern: "^ap" } })
        })
        strictEqual(output.count, 2)
        deepStrictEqual(output.lines, ["apple", "apricot"])
      })
    )

    it.effect(
      "stream_load_text loads a local file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "café 😀",
          name: "load.txt",
          use: (file) => successOf({ name: "stream_load_text", output: DataOutput, params: { location: file } })
        })
        strictEqual(output.data, "café 😀")
        assertSome(output.meta.sizeBytes, 10)
        strictEqual(output.meta.sourceType, "file")
      })
    )

    it.effect(
      "stream_file_info reports existence and line count",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "a\nbb\nccc\n",
          name: "info.txt",
          use: (file) => successOf({ name: "stream_file_info", output: FileInfoOutput, params: { path: file } })
        })
        assertTrue(output.exists)
        strictEqual(output.lineCount, 3)
      })
    )

    it.effect(
      "stream_sample_lines samples up to the requested size, in file order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "l1\nl2\nl3\nl4\nl5\n",
          name: "sample.txt",
          use: (file) =>
            successOf({ name: "stream_sample_lines", output: LinesOutput, params: { path: file, sampleSize: 3 } })
        })
        const sourceLines = ["l1", "l2", "l3", "l4", "l5"]
        strictEqual(output.count, 3)
        strictEqual(A.length(output.lines), 3)
        assertTrue(A.every(output.lines, (line) => A.contains(sourceLines, line)))
        strictEqual(A.length(A.dedupe(output.lines)), 3)
        deepStrictEqual(
          output.lines,
          A.filter(sourceLines, (line) => A.contains(output.lines, line))
        )
      })
    )

    it.effect(
      "stream_validate_jsonl returns records and collected errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"id":1}\nbroken\n{"id":2}\n',
          name: "validate.jsonl",
          use: (file) => successOf({ name: "stream_validate_jsonl", output: JsonlOutput, params: { path: file } })
        })
        strictEqual(output.count, 2)
        const errors = output.errors
        assertDefined(errors)
        strictEqual(A.length(errors), 1)
        assertFalse(output.truncated)
      })
    )

    it.effect(
      "stream_validate_jsonl caps returned records and errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"id":1}\nbroken\n{"id":2}\nstill broken\n{"id":3}\n',
          name: "validate-capped.jsonl",
          use: (file) =>
            successOf({
              name: "stream_validate_jsonl",
              output: JsonlOutput,
              params: { options: { maxErrors: 1, maxRecords: 2 }, path: file }
            })
        })
        strictEqual(output.count, 2)
        deepStrictEqual(output.records, [{ id: 1 }, { id: 2 }])
        const errors = output.errors
        assertDefined(errors)
        strictEqual(A.length(errors), 1)
        assertTrue(output.truncated)
      })
    )

    it.effect(
      "stream_sample_jsonl samples up to the requested size",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"n":1}\n{"n":2}\n{"n":3}\n{"n":4}\n',
          name: "sample.jsonl",
          use: (file) =>
            successOf({
              name: "stream_sample_jsonl",
              output: JsonlOutput,
              params: { options: { skipInvalid: true }, path: file, sampleSize: 2 }
            })
        })
        strictEqual(output.count, 2)
        strictEqual(A.length(output.records), 2)
      })
    )

    it.effect(
      "stream_load_lines loads lines from a local file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "x\ny\nz\n",
          name: "load-lines.txt",
          use: (file) =>
            successOf({
              name: "stream_load_lines",
              output: DataOutput,
              params: { location: file, options: { skipEmpty: true } }
            })
        })
        deepStrictEqual(output.data, ["x", "y", "z"])
        strictEqual(output.meta.sourceType, "file")
      })
    )

    it.effect(
      "stream_load_jsonl loads JSONL records from a local file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"a":1}\n{"a":2}\n',
          name: "load.jsonl",
          use: (file) => successOf({ name: "stream_load_jsonl", output: DataOutput, params: { location: file } })
        })
        deepStrictEqual(output.data, [{ a: 1 }, { a: 2 }])
        strictEqual(output.meta.format, "jsonl")
      })
    )

    it.effect(
      "stream_load_json loads and parses a local JSON document",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"hello":"world"}',
          name: "load.json",
          use: (file) => successOf({ name: "stream_load_json", output: DataOutput, params: { location: file } })
        })
        deepStrictEqual(output.data, { hello: "world" })
        strictEqual(output.meta.format, "json")
      })
    )

    it.effect(
      "stream_extract_matches extracts regex matches",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: "cat\ndog\ncar\n",
          name: "matches.txt",
          use: (file) =>
            successOf({ name: "stream_extract_matches", output: LinesOutput, params: { path: file, pattern: "ca" } })
        })
        strictEqual(output.count, 2)
        deepStrictEqual(output.lines, ["ca", "ca"])
      })
    )

    it.effect(
      "stream_count_jsonl counts valid records and reports errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const output = yield* withTempFixture({
          content: '{"a":1}\nbad\n{"a":2}\n',
          name: "count-records.jsonl",
          use: (file) =>
            successOf({
              name: "stream_count_jsonl",
              output: CountWithErrorsOutput,
              params: { options: { skipInvalid: true }, path: file }
            })
        })
        strictEqual(output.count, 2)
        strictEqual(output.errors, 1)
      })
    )

    it.effect(
      "stream_filter_lines returns a structured failure for an invalid pattern",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, CaseServices> {
        const first = yield* withTempFixture({
          content: "x\ny\n",
          name: "invalid.txt",
          use: (file) => firstResultOf({ name: "stream_filter_lines", params: { path: file, pattern: "[" } })
        })
        assertTrue(first.isFailure)
      })
    )
  })
})

const blockedMessage = (hostname: string): string =>
  `Refusing to load from a loopback, link-local, or private host: ${hostname}`

it.layer(RecordingTestLayer)("SSRF refusal before HTTP execution", (it) => {
  it.effect(
    "stream_load_text rejects IPv4-mapped and trailing-dot internal URLs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CallFailure,
      Tool.HandlersFor<StreamingTools> | HttpRequestCount | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path
    > {
      const { requests } = yield* HttpRequestCount
      const probe = yield* firstResultOf({
        name: "stream_load_text",
        params: { location: "https://example.test/recording-probe" }
      })
      assertTrue(probe.isFailure)
      const probeRequests = yield* Ref.get(requests)
      strictEqual(probeRequests, 1, "the probe goes through the injected client in the captured handler context")
      yield* Ref.set(requests, 0)

      const assertBlocked = Effect.fnUntraced(function* (target: {
        readonly hostname: string
        readonly location: string
      }): Effect.fn.Return<
        void,
        CallFailure,
        Tool.HandlersFor<StreamingTools> | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path
      > {
        const message = blockedMessage(target.hostname)
        const first = yield* firstResultOf({ name: "stream_load_text", params: { location: target.location } })
        assertTrue(first.isFailure)
        const toolError = yield* decodeOutput({ encoded: first.encodedResult, schema: AiToolError })
        strictEqual(toolError.message, message)
        strictEqual(toolError.operation, "load_text")
        strictEqual(toolError.reason, "DatasetLoadError")
        assertFalse(toolError.retryable)
        strictEqual(toolError.toolName, "stream_load_text")

        const failure = yield* Effect.flip(DatasetLoader.loadText(target.location, {}))
        const encodedFailure = yield* encodeValue({ schema: DatasetLoader.DatasetLoadError, value: failure })
        const failureJson = yield* UnknownValue.FromJson.encodeEffect(encodedFailure)
        const locationJson = yield* UnknownValue.FromJson.encodeEffect(target.location)
        const messageJson = yield* UnknownValue.FromJson.encodeEffect(message)
        strictEqual(failureJson, `{"_tag":"DatasetLoadError","location":${locationJson},"message":${messageJson}}`)
        const blockedRequests = yield* Ref.get(requests)
        strictEqual(blockedRequests, 0)
      })

      yield* assertBlocked({ hostname: "[::ffff:7f00:1]", location: "http://[::ffff:127.0.0.1]/data.txt" })
      yield* assertBlocked({
        hostname: "[::ffff:a9fe:a9fe]",
        location: "http://[::ffff:169.254.169.254]/latest/meta-data"
      })
      yield* assertBlocked({ hostname: "localhost.", location: "http://localhost./x" })
    })
  )
})
