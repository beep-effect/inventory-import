/**
 * JSON Lines reading for the streaming file tools: one JSON value a line, parsed as the file streams, with each
 * malformed line reported by its number and never by its text.
 *
 * **Details**
 *
 * Lines are trimmed and blank lines dropped before parsing, so a line number counts every line of the file. A parse
 * failure carries the parser's message only, so a record's content never reaches an error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { sampleInOrder, trimEnds } from "../internal/lines.ts"
import { streamLines } from "./TextStream.service.ts"

const NonNegativeInteger = S.Int.check(S.isGreaterThanOrEqualTo(0))

type FileServices = FileSystem.FileSystem | Path.Path

/**
 * Structured parse failure for a single JSONL line.
 *
 * @see {@link JsonlLineError.Encoded} for the `error` and `lineNumber` fields
 * @category models
 */
export class JsonlLineError extends S.Opaque<JsonlLineError, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.annotateKey({
      description: "Parser error message (the original line text is never included)."
    }),
    lineNumber: NonNegativeInteger.annotateKey({
      description: "Zero-based index of the offending line within the file."
    })
  }).pipe(
    $I.annotate("JsonlLineError", {
      description: "Structured parse failure for a single JSONL line."
    })
  )
) {}

export declare namespace JsonlLineError {
  /**
   * Encoded representation of {@link JsonlLineError}.
   *
   * @see {@link JsonlLineError} for the schema that checks the `error` and `lineNumber` fields
   * @category models
   */
  export interface Encoded {
    readonly error: string
    readonly lineNumber: number
  }
}

/**
 * Aggregate parse statistics for a JSONL file.
 *
 * @see {@link JsonlStats.Encoded} for fields such as `errorCount` and `skippedCount`
 * @category models
 */
export class JsonlStats extends S.Opaque<JsonlStats, { readonly brand: unique symbol }>()(
  S.Struct({
    errorCount: NonNegativeInteger.annotateKey({ description: "Number of lines that failed to parse." }),
    skippedCount: NonNegativeInteger.annotateKey({
      description: "Reserved skipped-line count, always `0` because blanks are pre-filtered."
    }),
    successCount: NonNegativeInteger.annotateKey({ description: "Number of lines that parsed successfully." }),
    totalLines: NonNegativeInteger.annotateKey({ description: "Total number of non-empty lines examined." })
  }).pipe(
    $I.annotate("JsonlStats", {
      description: "Aggregate parse statistics for a JSONL file."
    })
  )
) {}

export declare namespace JsonlStats {
  /**
   * Encoded representation of {@link JsonlStats}.
   *
   * @see {@link JsonlStats} for the schema that checks fields such as `errorCount` and `skippedCount`
   * @category models
   */
  export interface Encoded {
    readonly errorCount: number
    readonly skippedCount: number
    readonly successCount: number
    readonly totalLines: number
  }
}

/**
 * Options shared by JSONL read and sample helpers.
 *
 * @see {@link JsonlReadOptions.Encoded} for the `skipInvalid` field
 * @category models
 */
export class JsonlReadOptions extends S.Opaque<JsonlReadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipInvalid: BoolKeyDefaultFalse.annotateKey({
      description: "Drop malformed JSONL records instead of failing the stream."
    })
  }).pipe(
    $I.annotate("JsonlReadOptions", {
      description: "Options shared by JSONL read and sample helpers."
    })
  )
) {}

export declare namespace JsonlReadOptions {
  /**
   * Encoded representation of {@link JsonlReadOptions}.
   *
   * @see {@link JsonlReadOptions} for the schema that checks the `skipInvalid` field
   * @category models
   */
  export interface Encoded {
    readonly skipInvalid?: boolean
  }
}

/**
 * Validation result containing parsed records and collected line errors.
 *
 * @see {@link JsonlValidationResult.Encoded} for the `errors` and `records` fields
 * @category models
 */
export class JsonlValidationResult extends S.Opaque<JsonlValidationResult, { readonly brand: unique symbol }>()(
  S.Struct({
    errors: S.Array(JsonlLineError).annotateKey({
      description: "Collected JSONL parse errors."
    }),
    records: S.Array(S.Unknown).annotateKey({
      description: "Parsed JSONL records."
    })
  }).pipe(
    $I.annotate("JsonlValidationResult", {
      description: "Validation result containing parsed records and collected line errors."
    })
  )
) {}

export declare namespace JsonlValidationResult {
  /**
   * Encoded representation of {@link JsonlValidationResult}.
   *
   * @see {@link JsonlValidationResult} for the schema that checks the `errors` and `records` fields
   * @category models
   */
  export interface Encoded {
    readonly errors: ReadonlyArray<JsonlLineError.Encoded>
    readonly records: ReadonlyArray<unknown>
  }
}

type JsonlReadInput = (typeof JsonlReadOptions)["~type.make.in"]

const parseLine = (input: {
  readonly line: string
  readonly lineNumber: number
}): Result.Result<unknown, JsonlLineError> =>
  UnknownValue.FromJson.decodeUnknownResult(input.line).pipe(
    Result.mapError((error): JsonlLineError =>
      JsonlLineError.make({
        error: error.message,
        lineNumber: input.lineNumber
      })
    )
  )

const streamIndexedLines = (
  filePath: string
): Stream.Stream<{ readonly line: string; readonly lineNumber: number }, PlatformError.PlatformError, FileServices> =>
  streamLines(filePath, {}).pipe(
    Stream.zipWithIndex,
    Stream.map(([line, lineNumber]) => ({ line: trimEnds(line), lineNumber })),
    Stream.filter((indexed) => Str.isNonEmpty(indexed.line))
  )

/**
 * Stream the records of a JSONL file, failing on the first malformed line unless `skipInvalid` drops it.
 *
 * @category programs
 */
export const streamJsonl: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Streaming records past malformed lines in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Stream from "effect/Stream"
   *
   * import { streamJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Stream.isStream(pipe("records.jsonl", streamJsonl({ skipInvalid: true })))
   * // => true
   * ```
   */
  (
    options: JsonlReadInput
  ): (self: string) => Stream.Stream<unknown, JsonlLineError | PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Streaming every record)
   *
   * ```ts
   * import * as Stream from "effect/Stream"
   *
   * import { streamJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Stream.isStream(streamJsonl("records.jsonl", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: JsonlReadInput
  ): Stream.Stream<unknown, JsonlLineError | PlatformError.PlatformError, FileServices>
} = dual(
  2,
  (
    self: string,
    options: JsonlReadInput
  ): Stream.Stream<unknown, JsonlLineError | PlatformError.PlatformError, FileServices> => {
    const readOptions = JsonlReadOptions.make(options)
    return streamIndexedLines(self).pipe(
      readOptions.skipInvalid
        ? Stream.filterMap(parseLine)
        : Stream.mapEffect((indexed) => Effect.fromResult(parseLine(indexed)))
    )
  }
)

/**
 * Stream each non-empty line of a JSONL file as its parse result, a record or the line's error.
 *
 * @category programs
 */
export const streamJsonlResults = (
  filePath: string
): Stream.Stream<Result.Result<unknown, JsonlLineError>, PlatformError.PlatformError, FileServices> =>
  streamIndexedLines(filePath).pipe(Stream.map(parseLine))

/**
 * Collect the records of a JSONL file.
 *
 * @category programs
 */
export const readJsonl: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Reading valid records in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { readJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Effect.isEffect(pipe("records.jsonl", readJsonl({ skipInvalid: true })))
   * // => true
   * ```
   */
  (
    options: JsonlReadInput
  ): (self: string) => Effect.Effect<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Reading every record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { readJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Effect.isEffect(readJsonl("records.jsonl", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: JsonlReadInput
  ): Effect.Effect<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices>
} = dual(
  2,
  (
    self: string,
    options: JsonlReadInput
  ): Effect.Effect<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices> =>
    streamJsonl(self, options).pipe(Stream.runCollect)
)

const noJsonlStats = (): JsonlStats =>
  JsonlStats.make({
    errorCount: 0,
    skippedCount: 0,
    successCount: 0,
    totalLines: 0
  })

/**
 * Count the lines of a JSONL file that parse and that fail, in one streaming pass.
 *
 * @category programs
 */
export const computeJsonlStats = (
  filePath: string
): Effect.Effect<JsonlStats, PlatformError.PlatformError, FileServices> =>
  streamJsonlResults(filePath).pipe(
    Stream.runFold(noJsonlStats, (stats, result): JsonlStats =>
      JsonlStats.make({
        errorCount: Result.isFailure(result) ? stats.errorCount + 1 : stats.errorCount,
        skippedCount: stats.skippedCount,
        successCount: Result.isSuccess(result) ? stats.successCount + 1 : stats.successCount,
        totalLines: stats.totalLines + 1
      })
    )
  )

const noValidation = (): JsonlValidationResult => JsonlValidationResult.make({ errors: [], records: [] })

/**
 * Parse every line of a JSONL file, keeping the records and the line errors side by side.
 *
 * @category programs
 */
export const validateJsonl = (
  filePath: string
): Effect.Effect<JsonlValidationResult, PlatformError.PlatformError, FileServices> =>
  streamJsonlResults(filePath).pipe(
    Stream.runFold(noValidation, (validation, result): JsonlValidationResult =>
      Result.match(result, {
        onFailure: (error) =>
          JsonlValidationResult.make({
            errors: A.append(validation.errors, error),
            records: validation.records
          }),
        onSuccess: (record) =>
          JsonlValidationResult.make({
            errors: validation.errors,
            records: A.append(validation.records, record)
          })
      })
    )
  )

/**
 * Up to `sampleSize` records of a JSONL file chosen at random, in the order the file has them.
 *
 * @category programs
 */
export const sampleJsonl: {
  /**
   * Data-last: the sample size and the options first, for a pipe.
   *
   * **Example** (Sampling three valid records in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { sampleJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Effect.isEffect(pipe("records.jsonl", sampleJsonl(3, { skipInvalid: true })))
   * // => true
   * ```
   */
  (
    sampleSize: number,
    options: JsonlReadInput
  ): (self: string) => Effect.Effect<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file, the sample size and the options.
   *
   * **Example** (Sampling three records)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { sampleJsonl } from "@beep/nlp-mcp/Streaming/Jsonl"
   *
   * Effect.isEffect(sampleJsonl("records.jsonl", 3, {}))
   * // => true
   * ```
   */
  (
    self: string,
    sampleSize: number,
    options: JsonlReadInput
  ): Effect.Effect<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices>
} = dual(
  3,
  Effect.fn("Jsonl.sampleJsonl")(function* (
    self: string,
    sampleSize: number,
    options: JsonlReadInput
  ): Effect.fn.Return<ReadonlyArray<unknown>, JsonlLineError | PlatformError.PlatformError, FileServices> {
    const records = yield* readJsonl(self, options)
    return yield* sampleInOrder({ items: records, size: sampleSize })
  })
)
