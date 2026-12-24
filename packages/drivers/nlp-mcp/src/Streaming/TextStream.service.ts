/**
 * Line-by-line access to text files for the streaming file tools: bytes read through the platform `FileSystem`,
 * decoded and split into lines, windowed, trimmed and counted.
 *
 * **Details**
 *
 * Every read first resolves the caller's path inside the allowed roots ({@link StreamingAllowedRoots}), so a path
 * that escapes them is refused before a byte is read. The module stays platform-agnostic: a Node `FileSystem` and
 * `Path` are provided where the server starts, never here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import type * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { resolvePathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "../internal/identity.ts"
import { sampleInOrder, trimEnds } from "../internal/lines.ts"

const NonNegativeFinite = S.Finite.check(S.isGreaterThanOrEqualTo(0))
const NonNegativeInteger = S.Int.check(S.isGreaterThanOrEqualTo(0))
const PositiveInteger = S.Int.check(S.isGreaterThan(0))

type FileServices = FileSystem.FileSystem | Path.Path

/**
 * The directories the streaming file tools may read, the process's working directory unless a layer widens it.
 *
 * **Details**
 *
 * A caller's path is read only when it resolves inside one of these roots ({@link resolveLocalPath}). As a
 * `Context.Reference` it needs no layer: the default keeps reads inside the working directory, and
 * {@link layerAllowedRoots} names other roots, such as a dataset directory.
 *
 * @category services
 */
export const StreamingAllowedRoots: Context.Reference<ReadonlyArray<string>> = Context.Reference<ReadonlyArray<string>>(
  $I.id("StreamingAllowedRoots"),
  {
    defaultValue: (): ReadonlyArray<string> => [process.cwd()]
  }
)

/**
 * A layer that sets the directories the streaming file tools may read.
 *
 * **Details**
 *
 * A path is refused before any byte is read when it escapes every root: an absolute path outside them, a `..` that
 * climbs out, or a symbolic link that points out.
 *
 * @category layers
 */
export const layerAllowedRoots = (roots: ReadonlyArray<string>): Layer.Layer<never> =>
  Layer.succeed(StreamingAllowedRoots)(roots)

/**
 * A caller's path resolved inside the first allowed root that holds it, refused before any read when none does.
 *
 * **Details**
 *
 * The tools take paths a caller writes, so each is resolved against every root of {@link StreamingAllowedRoots}
 * through `resolvePathWithinRoot`. A refusal fails as the platform's `BadArgument`, so every read keeps
 * `PlatformError` as its one failure.
 *
 * @category programs
 */
export const resolveLocalPath: (filePath: string) => Effect.Effect<string, PlatformError.PlatformError, FileServices> =
  Effect.fn("TextStream.resolveLocalPath")(function* (
    filePath: string
  ): Effect.fn.Return<string, PlatformError.PlatformError, FileServices> {
    const roots = yield* StreamingAllowedRoots
    const attempts = A.map(roots, (root) => resolvePathWithinRoot({ candidate: filePath, root }))
    return yield* Effect.firstSuccessOf(attempts).pipe(
      Effect.mapError((cause) =>
        PlatformError.badArgument({
          cause,
          description: cause.message,
          method: "resolveLocalPath",
          module: "Streaming/TextStream"
        })
      )
    )
  })

/**
 * Text decoding labels accepted by the streaming text helpers.
 *
 * @see {@link TextEncoding.Encoded} for the input alternatives including `"ascii"` and `"latin1"`
 * @category models
 */
// literal-case: the WHATWG encoding labels a text decoder reads, as an AI tool caller sends them
export const TextEncoding = LiteralKit(["ascii", "latin1", "utf-8"]).pipe(
  $I.annotate("TextEncoding", {
    description: "Text decoding labels accepted by the streaming text helpers."
  })
)

export type TextEncoding = typeof TextEncoding.Type

export declare namespace TextEncoding {
  /**
   * Encoded representation of {@link TextEncoding}.
   *
   * @see {@link TextEncoding} for the schema that distinguishes the cases including `"ascii"` and `"latin1"`
   * @category models
   */
  export type Encoded = "ascii" | "latin1" | "utf-8"
}

const utf8: TextEncoding = "utf-8"

/**
 * Per-line processing options shared by the read-oriented helpers.
 *
 * @see {@link TextReadOptions.Encoded} for fields such as `encoding` and `skipEmpty`
 * @category models
 */
export class TextReadOptions extends S.Opaque<TextReadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    encoding: TextEncoding.pipe(
      S.annotateKey({
        description: 'Text decoding label applied to file bytes (default: "utf-8").'
      }),
      S.withConstructorDefault(Effect.succeed(utf8)),
      S.withDecodingDefaultTypeKey(Effect.succeed(utf8))
    ),
    skipEmpty: BoolKeyDefaultFalse.annotateKey({
      description: "Drop lines that are empty after optional trimming (default: false)."
    }),
    trim: BoolKeyDefaultFalse.annotateKey({
      description: "Trim surrounding whitespace from each line (default: false)."
    })
  }).pipe(
    $I.annotate("TextReadOptions", {
      description: "Per-line processing options shared by the read-oriented helpers."
    })
  )
) {}

export declare namespace TextReadOptions {
  /**
   * Encoded representation of {@link TextReadOptions}.
   *
   * @see {@link TextReadOptions} for the schema that checks fields such as `encoding` and `skipEmpty`
   * @category models
   */
  export interface Encoded {
    readonly encoding?: TextEncoding.Encoded
    readonly skipEmpty?: boolean
    readonly trim?: boolean
  }
}

/**
 * Streaming options that extend TextReadOptions with windowing controls.
 *
 * @see {@link TextStreamOptions.Encoded} for fields such as `encoding` and `maxLines`
 * @see {@link TextReadOptions} for the inherited options for reading lines and decoding text
 * @category models
 */
export class TextStreamOptions extends S.Opaque<TextStreamOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...TextReadOptions.fields,
    maxLines: PositiveInteger.pipe(
      S.annotateKey({
        description: "Maximum number of lines to emit after skipping (default: unbounded)."
      }),
      S.withConstructorDefault(Effect.succeed(Number.MAX_SAFE_INTEGER)),
      S.withDecodingDefaultTypeKey(Effect.succeed(Number.MAX_SAFE_INTEGER))
    ),
    skip: NonNegativeInteger.pipe(
      S.annotateKey({
        description: "Number of leading lines to skip before emitting (default: 0)."
      }),
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    )
  }).pipe(
    $I.annotate("TextStreamOptions", {
      description: "Streaming options that extend TextReadOptions with windowing controls."
    })
  )
) {}

export declare namespace TextStreamOptions {
  /**
   * Encoded representation of {@link TextStreamOptions}.
   *
   * @see {@link TextStreamOptions} for the schema that checks fields such as `encoding` and `maxLines`
   * @category models
   */
  export interface Encoded {
    readonly encoding?: TextEncoding.Encoded
    readonly maxLines?: number
    readonly skip?: number
    readonly skipEmpty?: boolean
    readonly trim?: boolean
  }
}

/**
 * Aggregate line-length and byte statistics computed for a text file.
 *
 * @see {@link TextStreamStats.Encoded} for fields such as `avgLineLength` and `maxLineLength`
 * @category models
 */
export class TextStreamStats extends S.Opaque<TextStreamStats, { readonly brand: unique symbol }>()(
  S.Struct({
    avgLineLength: NonNegativeFinite.annotateKey({
      description: "Mean processed line length across all counted lines."
    }),
    maxLineLength: NonNegativeInteger.annotateKey({
      description: "Longest processed line length seen."
    }),
    minLineLength: NonNegativeInteger.annotateKey({
      description: "Shortest processed line length seen, or 0 for an empty file."
    }),
    nonEmptyLines: NonNegativeInteger.annotateKey({
      description: "Number of lines that were non-empty after processing."
    }),
    totalBytes: NonNegativeInteger.annotateKey({
      description: "Total bytes attributed to processed lines, including newline separators."
    }),
    totalLines: NonNegativeInteger.annotateKey({
      description: "Total number of processed lines."
    })
  }).pipe(
    $I.annotate("TextStreamStats", {
      description: "Aggregate line-length and byte statistics computed for a text file."
    })
  )
) {}

export declare namespace TextStreamStats {
  /**
   * Encoded representation of {@link TextStreamStats}.
   *
   * @see {@link TextStreamStats} for the schema that checks fields such as `avgLineLength` and `maxLineLength`
   * @category models
   */
  export interface Encoded {
    readonly avgLineLength: number
    readonly maxLineLength: number
    readonly minLineLength: number
    readonly nonEmptyLines: number
    readonly totalBytes: number
    readonly totalLines: number
  }
}

type TextReadInput = (typeof TextReadOptions)["~type.make.in"]
type TextStreamInput = (typeof TextStreamOptions)["~type.make.in"]
type TextWindowInput = TextReadInput & { readonly n: number }

const openLines = Effect.fnUntraced(function* (input: {
  readonly filePath: string
  readonly options: TextStreamOptions
}): Effect.fn.Return<Stream.Stream<string, PlatformError.PlatformError>, PlatformError.PlatformError, FileServices> {
  const fs = yield* FileSystem.FileSystem
  const resolved = yield* resolveLocalPath(input.filePath)
  const { encoding, maxLines, skip, skipEmpty, trim } = input.options
  return fs.stream(resolved).pipe(
    Stream.decodeText({ encoding }),
    Stream.splitLines,
    Stream.drop(skip),
    Stream.map((line) => (trim ? trimEnds(line) : line)),
    Stream.filter((line) => !skipEmpty || Str.isNonEmpty(line)),
    Stream.take(maxLines)
  )
})

/**
 * Stream a text file as a sequence of processed lines.
 *
 * **Details**
 *
 * Bytes are decoded with the requested encoding, then split on line breaks; `skip` and `maxLines` window the lines
 * while `trim` and `skipEmpty` shape each one. Pass `{}` for the defaults.
 *
 * @category programs
 */
export const streamLines: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Streaming trimmed lines in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Stream from "effect/Stream"
   *
   * import { streamLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Stream.isStream(pipe("notes.txt", streamLines({ trim: true })))
   * // => true
   * ```
   */
  (options: TextStreamInput): (self: string) => Stream.Stream<string, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Streaming the first ten lines)
   *
   * ```ts
   * import * as Stream from "effect/Stream"
   *
   * import { streamLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Stream.isStream(streamLines("notes.txt", { maxLines: 10 }))
   * // => true
   * ```
   */
  (self: string, options: TextStreamInput): Stream.Stream<string, PlatformError.PlatformError, FileServices>
} = dual(
  2,
  (self: string, options: TextStreamInput): Stream.Stream<string, PlatformError.PlatformError, FileServices> =>
    Stream.unwrap(openLines({ filePath: self, options: TextStreamOptions.make(options) }))
)

/**
 * Collect a text file into an array of processed lines.
 *
 * **Details**
 *
 * Every emitted line is held in memory; {@link streamLines} reads a large file line by line instead.
 *
 * @category programs
 */
export const readLines: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Reading non-empty lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { readLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", readLines({ skipEmpty: true })))
   * // => true
   * ```
   */
  (
    options: TextStreamInput
  ): (self: string) => Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Reading every line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { readLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(readLines("notes.txt", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: TextStreamInput
  ): Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices>
} = dual(
  2,
  (
    self: string,
    options: TextStreamInput
  ): Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices> =>
    streamLines(self, options).pipe(Stream.runCollect)
)

/**
 * Read a whole text file into one decoded string.
 *
 * @category programs
 */
export const readTextFile: {
  /**
   * Data-last: the encoding first, for a pipe.
   *
   * **Example** (Reading a Latin-1 file in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { readTextFile } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", readTextFile("latin1")))
   * // => true
   * ```
   */
  (encoding: TextEncoding): (self: string) => Effect.Effect<string, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and its encoding.
   *
   * **Example** (Reading a UTF-8 file)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { readTextFile } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(readTextFile("notes.txt", "utf-8"))
   * // => true
   * ```
   */
  (self: string, encoding: TextEncoding): Effect.Effect<string, PlatformError.PlatformError, FileServices>
} = dual(
  2,
  Effect.fn("TextStream.readTextFile")(function* (
    self: string,
    encoding: TextEncoding
  ): Effect.fn.Return<string, PlatformError.PlatformError, FileServices> {
    const fs = yield* FileSystem.FileSystem
    const resolved = yield* resolveLocalPath(self)
    return yield* fs.readFileString(resolved, encoding)
  })
)

/** The processed lines of a text file, read with the file services. */
type LinesRead = Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices>

/** A dual read of a window of lines: `read` gets the file, the window's size and the other read options apart. */
const windowReader = (
  read: (window: { readonly self: string; readonly n: number; readonly rest: TextReadInput }) => LinesRead
) =>
  dual(2, (self: string, options: TextWindowInput): LinesRead => {
    const { n, ...rest } = options
    return read({ self, n, rest })
  })

/**
 * Read the first `n` processed lines of a text file.
 *
 * @category programs
 */
export const head: {
  /**
   * Data-last: the window first, for a pipe.
   *
   * **Example** (Reading the first five lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { head } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", head({ n: 5 })))
   * // => true
   * ```
   */
  (options: TextWindowInput): (self: string) => LinesRead
  /**
   * Data-first: the file and the window.
   *
   * **Example** (Reading the first five lines)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { head } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(head("notes.txt", { n: 5 }))
   * // => true
   * ```
   */
  (self: string, options: TextWindowInput): LinesRead
} = windowReader((window) => readLines(window.self, { ...window.rest, maxLines: window.n }))

/**
 * Read the last `n` processed lines of a text file.
 *
 * @category programs
 */
export const tail: {
  /**
   * Data-last: the window first, for a pipe.
   *
   * **Example** (Reading the last five lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { tail } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", tail({ n: 5 })))
   * // => true
   * ```
   */
  (options: TextWindowInput): (self: string) => LinesRead
  /**
   * Data-first: the file and the window.
   *
   * **Example** (Reading the last five lines)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { tail } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(tail("notes.txt", { n: 5 }))
   * // => true
   * ```
   */
  (self: string, options: TextWindowInput): LinesRead
} = windowReader((window) => readLines(window.self, window.rest).pipe(Effect.map(A.takeRight(window.n))))

/**
 * Up to `sampleSize` processed lines chosen at random, in the order the file has them.
 *
 * **Details**
 *
 * A file of no more than `sampleSize` lines gives all of them. Otherwise the Effect `Random` service shuffles the
 * line numbers, the first `sampleSize` are kept, and the lines are put back in document order.
 *
 * @category programs
 */
export const sampleLines: {
  /**
   * Data-last: the sample size and the options first, for a pipe.
   *
   * **Example** (Sampling three lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { sampleLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", sampleLines(3, { skipEmpty: true })))
   * // => true
   * ```
   */
  (
    sampleSize: number,
    options: TextReadInput
  ): (self: string) => Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file, the sample size and the options.
   *
   * **Example** (Sampling three lines)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { sampleLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(sampleLines("notes.txt", 3, {}))
   * // => true
   * ```
   */
  (
    self: string,
    sampleSize: number,
    options: TextReadInput
  ): Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileServices>
} = dual(
  3,
  Effect.fn("TextStream.sampleLines")(function* (
    self: string,
    sampleSize: number,
    options: TextReadInput
  ): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileServices> {
    const lines = yield* readLines(self, options)
    return yield* sampleInOrder({ items: lines, size: sampleSize })
  })
)

/**
 * Count the processed lines of a text file without holding them.
 *
 * @category programs
 */
export const countLines: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Counting non-empty lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { countLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", countLines({ skipEmpty: true })))
   * // => true
   * ```
   */
  (options: TextReadInput): (self: string) => Effect.Effect<number, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Counting every line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { countLines } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(countLines("notes.txt", {}))
   * // => true
   * ```
   */
  (self: string, options: TextReadInput): Effect.Effect<number, PlatformError.PlatformError, FileServices>
} = dual(2, (self: string, options: TextReadInput): Effect.Effect<number, PlatformError.PlatformError, FileServices> =>
  streamLines(self, options).pipe(Stream.runCount)
)

/**
 * Whether a path exists inside the allowed roots.
 *
 * @category programs
 */
export const fileExists: (filePath: string) => Effect.Effect<boolean, PlatformError.PlatformError, FileServices> =
  Effect.fn("TextStream.fileExists")(function* (
    filePath: string
  ): Effect.fn.Return<boolean, PlatformError.PlatformError, FileServices> {
    const fs = yield* FileSystem.FileSystem
    const resolved = yield* resolveLocalPath(filePath)
    return yield* fs.exists(resolved)
  })

/**
 * The size of a file in bytes.
 *
 * @category programs
 */
export const getFileSize: (filePath: string) => Effect.Effect<number, PlatformError.PlatformError, FileServices> =
  Effect.fn("TextStream.getFileSize")(function* (
    filePath: string
  ): Effect.fn.Return<number, PlatformError.PlatformError, FileServices> {
    const fs = yield* FileSystem.FileSystem
    const resolved = yield* resolveLocalPath(filePath)
    const info = yield* fs.stat(resolved)
    return Num.Number(info.size)
  })

interface StatsTally {
  readonly maxLineLength: number
  readonly minLineLength: number
  readonly nonEmptyLines: number
  readonly totalBytes: number
  readonly totalLength: number
  readonly totalLines: number
}

const noTally = (): StatsTally => ({
  maxLineLength: 0,
  minLineLength: Number.MAX_SAFE_INTEGER,
  nonEmptyLines: 0,
  totalBytes: 0,
  totalLength: 0,
  totalLines: 0
})

const statsOf = (tally: StatsTally): TextStreamStats =>
  TextStreamStats.make({
    avgLineLength: tally.totalLines > 0 ? tally.totalLength / tally.totalLines : 0,
    maxLineLength: tally.maxLineLength,
    minLineLength: tally.totalLines > 0 ? tally.minLineLength : 0,
    nonEmptyLines: tally.nonEmptyLines,
    totalBytes: tally.totalBytes,
    totalLines: tally.totalLines
  })

/**
 * Line-length and byte statistics of a text file, read in one streaming pass.
 *
 * **Details**
 *
 * `totalBytes` counts each processed line's UTF-8 bytes and one newline after it. An empty file gives zeros.
 *
 * @category programs
 */
export const computeStats: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Statistics of trimmed lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { computeStats } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(pipe("notes.txt", computeStats({ trim: true })))
   * // => true
   * ```
   */
  (options: TextReadInput): (self: string) => Effect.Effect<TextStreamStats, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file and the options.
   *
   * **Example** (Statistics of every line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { computeStats } from "@beep/nlp-mcp/Streaming/TextStream"
   *
   * Effect.isEffect(computeStats("notes.txt", {}))
   * // => true
   * ```
   */
  (self: string, options: TextReadInput): Effect.Effect<TextStreamStats, PlatformError.PlatformError, FileServices>
} = dual(
  2,
  (self: string, options: TextReadInput): Effect.Effect<TextStreamStats, PlatformError.PlatformError, FileServices> =>
    streamLines(self, options).pipe(
      Stream.runFold(noTally, (tally, line): StatsTally => {
        const length = Str.length(line)
        return {
          maxLineLength: Num.max(tally.maxLineLength, length),
          minLineLength: Num.min(tally.minLineLength, length),
          nonEmptyLines: Str.isNonEmpty(line) ? tally.nonEmptyLines + 1 : tally.nonEmptyLines,
          totalBytes: tally.totalBytes + Utf8.byteLength(line) + 1,
          totalLength: tally.totalLength + length,
          totalLines: tally.totalLines + 1
        }
      }),
      Effect.map(statsOf)
    )
)
