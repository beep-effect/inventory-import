/**
 * The handlers of the streaming file tools: each reads through the streaming modules, caps what it returns, notes
 * sizes and counts on its span, and turns any failure into the tool's `AiToolError`.
 *
 * **Details**
 *
 * The layer captures the file system, path and HTTP services it is built with, so a tool call needs none of them
 * from its caller. A span carries the length of the path, never the path, and counts, never content.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Inspectable from "effect/Inspectable"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Tool from "effect/ai/Tool"
import type * as HttpClient from "effect/http/HttpClient"

import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import * as Span from "@beep/observability/Span"
import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect"

import * as DatasetLoader from "./Streaming/DatasetLoader.rules.ts"
import * as Jsonl from "./Streaming/Jsonl.rules.ts"
import * as Pipeline from "./Streaming/Pipeline.rules.ts"
import * as TextStream from "./Streaming/TextStream.service.ts"
import type {
  CountJsonl,
  CountLines,
  ExtractMatches,
  FileInfo,
  FilterLines,
  JsonlStats,
  LoadJson,
  LoadJsonl,
  LoadLines,
  LoadText,
  ProcessFile,
  ReadJsonl,
  ReadLines,
  SampleJsonl,
  SampleLines,
  TextStats,
  ValidateJsonl
} from "./StreamingTools.schema.ts"
import {
  CountOutput,
  CountWithErrorsOutput,
  DataOutput,
  DatasetMetaOutput,
  FileInfoOutput,
  JsonlOutput,
  JsonlStatsOutput,
  LinesOutput,
  PipelineOutput,
  StreamingToolkit,
  TextStatsOutput
} from "./StreamingTools.schema.ts"
import { $I } from "./internal/identity.ts"

type HandlerServices = FileSystem.FileSystem | HttpClient.HttpClient | Path.Path

class InvalidPatternError extends S.TaggedError<InvalidPatternError, { readonly brand: unique symbol }>(
  $I.id("InvalidPatternError")
)(
  "InvalidPatternError",
  {
    cause: optionalDefect("Why the pattern did not compile, when it was tried."),
    message: S.String.annotateKey({ description: "What is wrong with the pattern." })
  },
  { description: "Tool-supplied regex pattern that is too long or fails to compile." }
) {
  /** Whether a value is a refused pattern. */
  static readonly is = S.is(this)
}

type StreamFailure =
  | PlatformError.PlatformError
  | DatasetLoader.DatasetLoadError
  | InvalidPatternError
  | Jsonl.JsonlLineError

/** The name of the failure's kind, or `StreamingError` for a failure of no named kind (a bad JSONL line). */
const reasonOf = (error: StreamFailure): string =>
  PlatformError.isPlatformError(error)
    ? "PlatformError"
    : DatasetLoader.DatasetLoadError.is(error)
      ? "DatasetLoadError"
      : InvalidPatternError.is(error)
        ? "InvalidPatternError"
        : "StreamingError"

/** The failure's own message; a bad JSONL line, which has none, rendered whole. */
const messageOf = (error: StreamFailure): string =>
  "message" in error ? error.message : Inspectable.toStringUnknown(error)

const toStreamToolError =
  (input: { readonly operation: string; readonly toolName: string }) =>
  (error: StreamFailure): AiToolError =>
    AiToolError.make({
      message: messageOf(error),
      operation: input.operation,
      reason: reasonOf(error),
      retryable: false,
      toolName: input.toolName
    })

const maxPatternLength = 1_000

const compileRegex = (input: {
  readonly flags: string
  readonly pattern: string
}): Effect.Effect<RegExp, InvalidPatternError> =>
  Str.length(input.pattern) > maxPatternLength
    ? Effect.fail(
        InvalidPatternError.make({
          message: `Pattern exceeds the maximum supported length of ${maxPatternLength} characters`
        })
      )
    : Effect.try({
        catch: (cause) =>
          InvalidPatternError.make({
            cause: O.some(cause),
            message: P.isError(cause) ? cause.message : Inspectable.toStringUnknown(cause)
          }),
        try: () => new RegExp(input.pattern, input.flags)
      })

const notePath = (path: string): Effect.Effect<void> => Span.note({ "app.stream.path_length": Str.length(path) })

const noteCount = (count: number): Effect.Effect<void> => Span.note({ "app.stream.count": count })

const linesOutputOf = (input: { readonly cap: number; readonly collected: ReadonlyArray<string> }): LinesOutput => {
  const truncated = A.length(input.collected) > input.cap
  const lines = truncated ? A.take(input.collected, input.cap) : input.collected
  return LinesOutput.make({ count: A.length(lines), lines, truncated })
}

const metaOutputOf = (meta: DatasetLoader.DatasetMeta): DatasetMetaOutput =>
  DatasetMetaOutput.make({
    format: meta.format,
    loadedAt: meta.loadedAt,
    location: meta.location,
    sizeBytes: meta.sizeBytes,
    sourceType: meta.sourceType
  })

const jsonlOutputOf = (input: {
  readonly errors: ReadonlyArray<Jsonl.JsonlLineError>
  readonly records: ReadonlyArray<unknown>
  readonly truncated: boolean
}): JsonlOutput =>
  A.isReadonlyArrayNonEmpty(input.errors)
    ? JsonlOutput.make({
        count: A.length(input.records),
        errors: input.errors,
        records: input.records,
        truncated: input.truncated
      })
    : JsonlOutput.make({ count: A.length(input.records), records: input.records, truncated: input.truncated })

interface ValidationTally {
  readonly errors: ReadonlyArray<Jsonl.JsonlLineError>
  readonly records: ReadonlyArray<unknown>
  readonly truncated: boolean
}

const noValidationTally: ValidationTally = { errors: [], records: [], truncated: false }

/**
 * The handlers of every tool in `StreamingToolkit`, holding the file system, path and HTTP client they were built
 * with.
 *
 * **Details**
 *
 * Each handler fails only with the tool's `AiToolError`, which names the tool, the operation and the failure's tag
 * as its reason. A read caps what it returns (1000 lines or records unless the caller asks otherwise) and says
 * whether it did.
 *
 * @category layers
 */
export const StreamingToolkitHandlersLive: Layer.Layer<
  Tool.HandlersFor<typeof StreamingToolkit.tools>,
  never,
  HandlerServices
> = StreamingToolkit.toLayer(
  Effect.gen(function* () {
    const context = yield* Effect.context<HandlerServices>()
    const finalize =
      (input: { readonly operation: string; readonly toolName: string }) =>
      <Success, Failure extends StreamFailure, Services>(
        effect: Effect.Effect<Success, Failure, Services>
      ): Effect.Effect<Success, AiToolError, Exclude<Services, HandlerServices>> =>
        effect.pipe(Effect.mapError(toStreamToolError(input)), Effect.provideContext(context))

    const stream_count_jsonl = Effect.fn("StreamingToolkit.stream_count_jsonl")(
      function* (
        params: Tool.Parameters<typeof CountJsonl>
      ): Effect.fn.Return<CountWithErrorsOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const stats = yield* Jsonl.computeJsonlStats(params.path)
        const count = params.options.skipInvalid ? stats.successCount : stats.totalLines
        yield* noteCount(count)
        return stats.errorCount > 0
          ? CountWithErrorsOutput.make({ count, errors: stats.errorCount })
          : CountWithErrorsOutput.make({ count })
      },
      finalize({ operation: "count_jsonl", toolName: "stream_count_jsonl" })
    )

    const stream_count_lines = Effect.fn("StreamingToolkit.stream_count_lines")(
      function* (
        params: Tool.Parameters<typeof CountLines>
      ): Effect.fn.Return<CountOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const count = yield* TextStream.countLines(params.path, { skipEmpty: params.options.skipEmpty })
        yield* noteCount(count)
        return CountOutput.make({ count })
      },
      finalize({ operation: "count_lines", toolName: "stream_count_lines" })
    )

    const stream_extract_matches = Effect.fn("StreamingToolkit.stream_extract_matches")(
      function* (
        params: Tool.Parameters<typeof ExtractMatches>
      ): Effect.fn.Return<LinesOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { caseInsensitive, fullLines, maxMatches } = params.options
        if (fullLines) {
          const lineRegex = yield* compileRegex({ flags: caseInsensitive ? "i" : "", pattern: params.pattern })
          const collected = yield* TextStream.streamLines(params.path, { skipEmpty: true, trim: true }).pipe(
            Stream.filter((line) => lineRegex.test(line)),
            Stream.take(maxMatches + 1),
            Stream.runCollect
          )
          const output = linesOutputOf({ cap: maxMatches, collected })
          yield* noteCount(output.count)
          return output
        }
        const regex = yield* compileRegex({ flags: caseInsensitive ? "gi" : "g", pattern: params.pattern })
        const content = yield* TextStream.readTextFile(params.path, "utf-8")
        const found = A.fromIterable(Str.matchAll(regex)(content))
        const allMatches = A.map(found, (match) => match[0])
        const matches = A.take(allMatches, maxMatches)
        yield* noteCount(A.length(matches))
        return LinesOutput.make({
          count: A.length(matches),
          lines: matches,
          truncated: A.length(allMatches) > maxMatches
        })
      },
      finalize({ operation: "extract_matches", toolName: "stream_extract_matches" })
    )

    const stream_file_info = Effect.fn("StreamingToolkit.stream_file_info")(
      function* (
        params: Tool.Parameters<typeof FileInfo>
      ): Effect.fn.Return<FileInfoOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const exists = yield* TextStream.fileExists(params.path)
        if (!exists) {
          return FileInfoOutput.make({ exists: false })
        }
        const sizeBytes = yield* TextStream.getFileSize(params.path)
        const lineCount = yield* TextStream.countLines(params.path, {})
        yield* Span.note({ "app.stream.count": lineCount, "app.stream.size_bytes": sizeBytes })
        return FileInfoOutput.make({ exists: true, lineCount, sizeBytes })
      },
      finalize({ operation: "file_info", toolName: "stream_file_info" })
    )

    const stream_filter_lines = Effect.fn("StreamingToolkit.stream_filter_lines")(
      function* (
        params: Tool.Parameters<typeof FilterLines>
      ): Effect.fn.Return<LinesOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { caseInsensitive, invert, maxLines } = params.options
        const regex = yield* compileRegex({ flags: caseInsensitive ? "i" : "", pattern: params.pattern })
        const collected = yield* TextStream.streamLines(params.path, { skipEmpty: true, trim: true }).pipe(
          Stream.filter((line) => {
            const matches = regex.test(line)
            return invert ? !matches : matches
          }),
          Stream.take(maxLines + 1),
          Stream.runCollect
        )
        const output = linesOutputOf({ cap: maxLines, collected })
        yield* noteCount(output.count)
        return output
      },
      finalize({ operation: "filter_lines", toolName: "stream_filter_lines" })
    )

    const stream_jsonl_stats = Effect.fn("StreamingToolkit.stream_jsonl_stats")(
      function* (
        params: Tool.Parameters<typeof JsonlStats>
      ): Effect.fn.Return<JsonlStatsOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const stats = yield* Jsonl.computeJsonlStats(params.path)
        yield* noteCount(stats.totalLines)
        return JsonlStatsOutput.make({
          errorCount: stats.errorCount,
          skippedCount: stats.skippedCount,
          successCount: stats.successCount,
          totalLines: stats.totalLines
        })
      },
      finalize({ operation: "jsonl_stats", toolName: "stream_jsonl_stats" })
    )

    const stream_load_json = Effect.fn("StreamingToolkit.stream_load_json")(
      function* (
        params: Tool.Parameters<typeof LoadJson>
      ): Effect.fn.Return<DataOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.location)
        const result = yield* DatasetLoader.loadJson(params.location, { timeout: params.options.timeout })
        return DataOutput.make({ data: result.data, meta: metaOutputOf(result.meta) })
      },
      finalize({ operation: "load_json", toolName: "stream_load_json" })
    )

    const stream_load_jsonl = Effect.fn("StreamingToolkit.stream_load_jsonl")(
      function* (
        params: Tool.Parameters<typeof LoadJsonl>
      ): Effect.fn.Return<DataOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.location)
        const { maxRecords, skipInvalid, timeout } = params.options
        const result = yield* DatasetLoader.loadJsonl(params.location, { skipInvalid, timeout })
        const records = O.match(maxRecords, {
          onNone: () => result.data,
          onSome: (cap) => A.take(result.data, cap)
        })
        yield* noteCount(A.length(records))
        return DataOutput.make({ data: records, meta: metaOutputOf(result.meta) })
      },
      finalize({ operation: "load_jsonl", toolName: "stream_load_jsonl" })
    )

    const stream_load_lines = Effect.fn("StreamingToolkit.stream_load_lines")(
      function* (
        params: Tool.Parameters<typeof LoadLines>
      ): Effect.fn.Return<DataOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.location)
        const { maxLines, skipEmpty, timeout, trim } = params.options
        const result = yield* DatasetLoader.loadLines(params.location, { skipEmpty, timeout, trim })
        const lines = O.match(maxLines, {
          onNone: () => result.data,
          onSome: (cap) => A.take(result.data, cap)
        })
        yield* noteCount(A.length(lines))
        return DataOutput.make({ data: lines, meta: metaOutputOf(result.meta) })
      },
      finalize({ operation: "load_lines", toolName: "stream_load_lines" })
    )

    const stream_load_text = Effect.fn("StreamingToolkit.stream_load_text")(
      function* (
        params: Tool.Parameters<typeof LoadText>
      ): Effect.fn.Return<DataOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.location)
        const { encoding, timeout } = params.options
        const result = yield* DatasetLoader.loadText(params.location, { encoding, timeout })
        yield* O.match(result.meta.sizeBytes, {
          onNone: () => Effect.void,
          onSome: (sizeBytes) => Span.note({ "app.stream.size_bytes": sizeBytes })
        })
        return DataOutput.make({ data: result.data, meta: metaOutputOf(result.meta) })
      },
      finalize({ operation: "load_text", toolName: "stream_load_text" })
    )

    const stream_process_file = Effect.fn("StreamingToolkit.stream_process_file")(
      function* (
        params: Tool.Parameters<typeof ProcessFile>
      ): Effect.fn.Return<PipelineOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { maxLines, skipEmpty, stopOnError } = params.options
        const result = yield* Pipeline.processFile(params.path, params.stages, { maxLines, skipEmpty, stopOnError })
        yield* noteCount(result.processed)
        return PipelineOutput.make({
          durationMs: result.durationMs,
          errors: result.errors,
          failed: result.failed,
          processed: result.processed,
          results: result.results,
          skipped: result.skipped
        })
      },
      finalize({ operation: "process_file", toolName: "stream_process_file" })
    )

    const stream_read_jsonl = Effect.fn("StreamingToolkit.stream_read_jsonl")(
      function* (
        params: Tool.Parameters<typeof ReadJsonl>
      ): Effect.fn.Return<JsonlOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { collectErrors, maxRecords, skipInvalid } = params.options
        if (collectErrors) {
          const collected = yield* Jsonl.streamJsonlResults(params.path).pipe(
            Stream.take(maxRecords + 1),
            Stream.runCollect
          )
          const truncated = A.length(collected) > maxRecords
          const results = A.take(collected, maxRecords)
          const records = A.getSuccesses(results)
          yield* noteCount(A.length(records))
          return jsonlOutputOf({ errors: A.getFailures(results), records, truncated })
        }
        const collected = yield* Jsonl.streamJsonl(params.path, { skipInvalid }).pipe(
          Stream.take(maxRecords + 1),
          Stream.runCollect
        )
        const truncated = A.length(collected) > maxRecords
        const records = A.take(collected, maxRecords)
        yield* noteCount(A.length(records))
        return JsonlOutput.make({ count: A.length(records), records, truncated })
      },
      finalize({ operation: "read_jsonl", toolName: "stream_read_jsonl" })
    )

    const stream_read_lines = Effect.fn("StreamingToolkit.stream_read_lines")(
      function* (
        params: Tool.Parameters<typeof ReadLines>
      ): Effect.fn.Return<LinesOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { encoding, maxLines, skip, skipEmpty, tail, trim } = params.options
        const output = yield* O.match(tail, {
          onNone: () =>
            TextStream.readLines(params.path, { encoding, maxLines: maxLines + 1, skip, skipEmpty, trim }).pipe(
              Effect.map((collected) => linesOutputOf({ cap: maxLines, collected }))
            ),
          onSome: (n) =>
            TextStream.tail(params.path, { encoding, n, skipEmpty, trim }).pipe(
              Effect.map((lines) => LinesOutput.make({ count: A.length(lines), lines, truncated: false }))
            )
        })
        yield* noteCount(output.count)
        return output
      },
      finalize({ operation: "read_lines", toolName: "stream_read_lines" })
    )

    const stream_sample_jsonl = Effect.fn("StreamingToolkit.stream_sample_jsonl")(
      function* (
        params: Tool.Parameters<typeof SampleJsonl>
      ): Effect.fn.Return<JsonlOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const records = yield* Jsonl.sampleJsonl(params.path, params.sampleSize, {
          skipInvalid: params.options.skipInvalid
        })
        yield* noteCount(A.length(records))
        return JsonlOutput.make({ count: A.length(records), records, truncated: false })
      },
      finalize({ operation: "sample_jsonl", toolName: "stream_sample_jsonl" })
    )

    const stream_sample_lines = Effect.fn("StreamingToolkit.stream_sample_lines")(
      function* (
        params: Tool.Parameters<typeof SampleLines>
      ): Effect.fn.Return<LinesOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { skipEmpty, trim } = params.options
        const lines = yield* TextStream.sampleLines(params.path, params.sampleSize, { skipEmpty, trim })
        yield* noteCount(A.length(lines))
        return LinesOutput.make({ count: A.length(lines), lines, truncated: false })
      },
      finalize({ operation: "sample_lines", toolName: "stream_sample_lines" })
    )

    const stream_text_stats = Effect.fn("StreamingToolkit.stream_text_stats")(
      function* (
        params: Tool.Parameters<typeof TextStats>
      ): Effect.fn.Return<TextStatsOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { skipEmpty, trim } = params.options
        const stats = yield* TextStream.computeStats(params.path, { skipEmpty, trim })
        yield* noteCount(stats.totalLines)
        return TextStatsOutput.make({
          avgLineLength: stats.avgLineLength,
          maxLineLength: stats.maxLineLength,
          minLineLength: stats.minLineLength,
          nonEmptyLines: stats.nonEmptyLines,
          totalBytes: stats.totalBytes,
          totalLines: stats.totalLines
        })
      },
      finalize({ operation: "text_stats", toolName: "stream_text_stats" })
    )

    const stream_validate_jsonl = Effect.fn("StreamingToolkit.stream_validate_jsonl")(
      function* (
        params: Tool.Parameters<typeof ValidateJsonl>
      ): Effect.fn.Return<JsonlOutput, StreamFailure, HandlerServices> {
        yield* notePath(params.path)
        const { maxErrors, maxRecords } = params.options
        const collected = yield* Jsonl.streamJsonlResults(params.path).pipe(
          Stream.take(maxErrors + maxRecords + 1),
          Stream.runCollect
        )
        const tally = A.reduce(collected, noValidationTally, (current, result): ValidationTally =>
          Result.match(result, {
            onFailure: (error) =>
              A.length(current.errors) >= maxErrors
                ? { errors: current.errors, records: current.records, truncated: true }
                : { errors: A.append(current.errors, error), records: current.records, truncated: current.truncated },
            onSuccess: (record) =>
              A.length(current.records) >= maxRecords
                ? { errors: current.errors, records: current.records, truncated: true }
                : { errors: current.errors, records: A.append(current.records, record), truncated: current.truncated }
          })
        )
        yield* noteCount(A.length(tally.records))
        return jsonlOutputOf(tally)
      },
      finalize({ operation: "validate_jsonl", toolName: "stream_validate_jsonl" })
    )

    return {
      stream_count_jsonl,
      stream_count_lines,
      stream_extract_matches,
      stream_file_info,
      stream_filter_lines,
      stream_jsonl_stats,
      stream_load_json,
      stream_load_jsonl,
      stream_load_lines,
      stream_load_text,
      stream_process_file,
      stream_read_jsonl,
      stream_read_lines,
      stream_sample_jsonl,
      stream_sample_lines,
      stream_text_stats,
      stream_validate_jsonl
    }
  })
)
