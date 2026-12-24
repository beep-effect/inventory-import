/**
 * Whole-dataset loaders for the streaming tools: a local file or an `http(s)` URL read as text, lines, JSON Lines
 * or one JSON document, each returned with where it came from, when and how large it was.
 *
 * **Details**
 *
 * A local path is read inside the allowed roots, as every streaming read is. A URL whose host is loopback,
 * link-local or private is refused before any request is made, and a remote load stops after its timeout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { Line } from "@beep/jsonl/Line"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { isBlockedRemoteHost } from "@beep/schema/SafeRemoteHost"
import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect"
import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"
import { UnknownValue } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "../internal/identity.ts"
import { trimEnds } from "../internal/lines.ts"
import { TextEncoding, readLines, readTextFile } from "./TextStream.service.ts"

const defaultTimeoutMs = 30_000
const NonNegativeInteger = S.Int.check(S.isGreaterThanOrEqualTo(0))
const PositiveInteger = S.Int.check(S.isGreaterThan(0))

type FileServices = FileSystem.FileSystem | Path.Path
type LoadServices = FileServices | HttpClient.HttpClient

/**
 * Dataset formats supported by the file and URL loaders.
 *
 * @see {@link DatasetFormat.Encoded} for the input alternatives including `"json"` and `"jsonl"`
 * @category models
 */
// literal-case: the format names an AI tool caller reads in a load's `meta.format`
export const DatasetFormat = LiteralKit(["json", "jsonl", "lines", "text"]).pipe(
  $I.annotate("DatasetFormat", {
    description: "Dataset formats supported by the file and URL loaders."
  })
)

export type DatasetFormat = typeof DatasetFormat.Type

export declare namespace DatasetFormat {
  /**
   * Encoded representation of {@link DatasetFormat}.
   *
   * @see {@link DatasetFormat} for the schema that distinguishes the cases including `"json"` and `"jsonl"`
   * @category models
   */
  export type Encoded = "json" | "jsonl" | "lines" | "text"
}

/**
 * Provenance source channels supported by dataset loaders.
 *
 * @see {@link DatasetSourceType.Encoded} for the input alternatives `"file"` and `"url"`
 * @category models
 */
// literal-case: the source names an AI tool caller reads in a load's `meta.sourceType`
export const DatasetSourceType = LiteralKit(["file", "url"]).pipe(
  $I.annotate("DatasetSourceType", {
    description: "Provenance source channels supported by dataset loaders."
  })
)

export type DatasetSourceType = typeof DatasetSourceType.Type

export declare namespace DatasetSourceType {
  /**
   * Encoded representation of {@link DatasetSourceType}.
   *
   * @see {@link DatasetSourceType} for the schema that distinguishes the cases `"file"` and `"url"`
   * @category models
   */
  export type Encoded = "file" | "url"
}

/**
 * Provenance metadata returned alongside every loaded dataset.
 *
 * @see {@link DatasetMeta.Encoded} for fields such as `format` and `loadedAt`
 * @category models
 */
export class DatasetMeta extends S.Opaque<DatasetMeta, { readonly brand: unique symbol }>()(
  S.Struct({
    format: DatasetFormat.annotateKey({
      description: 'Detected dataset format (`"text"`, `"lines"`, `"jsonl"`, or `"json"`).'
    }),
    loadedAt: NonNegativeInteger.annotateKey({
      description: "Unix epoch milliseconds when the dataset was loaded."
    }),
    location: S.String.annotateKey({
      description: "Resolved location (file path or URL) the dataset was loaded from."
    }),
    sizeBytes: S.OptionFromOptionalKey(NonNegativeInteger)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({
        description: "Content size in bytes when known."
      }),
    sourceType: DatasetSourceType.annotateKey({
      description: 'Source channel: `"file"` or `"url"`.'
    })
  }).pipe(
    $I.annotate("DatasetMeta", {
      description: "Provenance metadata returned alongside every loaded dataset."
    })
  )
) {}

export declare namespace DatasetMeta {
  /**
   * Encoded representation of {@link DatasetMeta}.
   *
   * @see {@link DatasetMeta} for the schema that checks fields such as `format` and `loadedAt`
   * @category models
   */
  export interface Encoded {
    readonly format: DatasetFormat.Encoded
    readonly loadedAt: number
    readonly location: string
    readonly sizeBytes?: number
    readonly sourceType: DatasetSourceType.Encoded
  }
}

/**
 * A loaded dataset payload paired with its provenance metadata.
 *
 * **Details**
 *
 * A schema factory: give it the schema of the payload and it returns the schema of the payload with its
 * {@link DatasetMeta}.
 *
 * **Example** (The schema of a text dataset)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DatasetResult } from "@beep/nlp-mcp/Streaming/DatasetLoader"
 *
 * const TextResult = S.String.pipe(DatasetResult)
 * S.isSchema(TextResult) // => true
 * ```
 *
 * @category constructors
 */
export const DatasetResult = <Data extends S.Top>(data: Data) =>
  S.Struct({
    data: data.annotateKey({
      description: "The loaded dataset value."
    }),
    meta: DatasetMeta
  })

export type DatasetResult<A> = ReturnType<typeof DatasetResult<S.Schema<A>>>["Type"]

const remoteLoadTimeoutFields = {
  timeout: PositiveInteger.pipe(
    S.annotateKey({
      description: "Remote URL load timeout in milliseconds."
    }),
    S.withConstructorDefault(Effect.succeed(defaultTimeoutMs)),
    S.withDecodingDefaultTypeKey(Effect.succeed(defaultTimeoutMs))
  )
}

/**
 * Options for loading a dataset as raw text.
 *
 * @see {@link DatasetLoadTextOptions.Encoded} for the `encoding` and `timeout` fields
 * @category models
 */
export class DatasetLoadTextOptions extends S.Opaque<DatasetLoadTextOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    encoding: TextEncoding.pipe(
      S.annotateKey({
        description: 'Text decoding label applied to local file bytes (default: "utf-8").'
      }),
      S.withConstructorDefault(Effect.succeed("utf-8" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("utf-8" as const))
    ),
    ...remoteLoadTimeoutFields
  }).pipe(
    $I.annotate("DatasetLoadTextOptions", {
      description: "Options for loading a dataset as raw text."
    })
  )
) {}

export declare namespace DatasetLoadTextOptions {
  /**
   * Encoded representation of {@link DatasetLoadTextOptions}.
   *
   * @see {@link DatasetLoadTextOptions} for the schema that checks the `encoding` and `timeout` fields
   * @category models
   */
  export interface Encoded {
    readonly encoding?: TextEncoding.Encoded
    readonly timeout?: number
  }
}

/**
 * Options for loading a dataset as text lines.
 *
 * @see {@link DatasetLoadLinesOptions.Encoded} for fields such as `skipEmpty` and `timeout`
 * @category models
 */
export class DatasetLoadLinesOptions extends S.Opaque<DatasetLoadLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipEmpty: BoolKeyDefaultFalse.annotateKey({
      description: "Drop empty lines after optional trimming."
    }),
    ...remoteLoadTimeoutFields,
    trim: BoolKeyDefaultFalse.annotateKey({
      description: "Trim surrounding whitespace from loaded lines."
    })
  }).pipe(
    $I.annotate("DatasetLoadLinesOptions", {
      description: "Options for loading a dataset as text lines."
    })
  )
) {}

export declare namespace DatasetLoadLinesOptions {
  /**
   * Encoded representation of {@link DatasetLoadLinesOptions}.
   *
   * @see {@link DatasetLoadLinesOptions} for the schema that checks fields such as `skipEmpty` and `timeout`
   * @category models
   */
  export interface Encoded {
    readonly skipEmpty?: boolean
    readonly timeout?: number
    readonly trim?: boolean
  }
}

/**
 * Options for loading a dataset as JSONL records.
 *
 * @see {@link DatasetLoadJsonlOptions.Encoded} for the `skipInvalid` and `timeout` fields
 * @category models
 */
export class DatasetLoadJsonlOptions extends S.Opaque<DatasetLoadJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipInvalid: BoolKeyDefaultFalse.annotateKey({
      description: "Drop malformed JSONL records instead of failing the load."
    }),
    ...remoteLoadTimeoutFields
  }).pipe(
    $I.annotate("DatasetLoadJsonlOptions", {
      description: "Options for loading a dataset as JSONL records."
    })
  )
) {}

export declare namespace DatasetLoadJsonlOptions {
  /**
   * Encoded representation of {@link DatasetLoadJsonlOptions}.
   *
   * @see {@link DatasetLoadJsonlOptions} for the schema that checks the `skipInvalid` and `timeout` fields
   * @category models
   */
  export interface Encoded {
    readonly skipInvalid?: boolean
    readonly timeout?: number
  }
}

/**
 * Options for loading a dataset as a single JSON document.
 *
 * @see {@link DatasetLoadJsonOptions.Encoded} for the `timeout` field
 * @category models
 */
export class DatasetLoadJsonOptions extends S.Opaque<DatasetLoadJsonOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...remoteLoadTimeoutFields
  }).pipe(
    $I.annotate("DatasetLoadJsonOptions", {
      description: "Options for loading a dataset as a single JSON document."
    })
  )
) {}

export declare namespace DatasetLoadJsonOptions {
  /**
   * Encoded representation of {@link DatasetLoadJsonOptions}.
   *
   * @see {@link DatasetLoadJsonOptions} for the schema that checks the `timeout` field
   * @category models
   */
  export interface Encoded {
    readonly timeout?: number
  }
}

/**
 * Structured failure raised when a remote fetch or JSON decode fails.
 *
 * @see {@link DatasetLoadError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class DatasetLoadError extends S.TaggedError<DatasetLoadError, { readonly brand: unique symbol }>(
  $I.id("DatasetLoadError")
)(
  "DatasetLoadError",
  {
    cause: optionalDefect("Underlying platform, HTTP, timeout, or schema failure when available."),
    location: S.String.annotateKey({
      description: "File path or URL that failed to load or decode."
    }),
    message: S.String.annotateKey({
      description: "Safe diagnostic message for the dataset load failure."
    })
  },
  { description: "Structured failure raised when a remote fetch or JSON decode fails." }
) {
  static readonly equivalence = S.toEquivalence(this)
  /** Whether a value is a dataset load failure. */
  static readonly is = S.is(this)
}

export declare namespace DatasetLoadError {
  /**
   * Encoded representation of {@link DatasetLoadError}.
   *
   * @see {@link DatasetLoadError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DatasetLoadError"
    readonly cause?: S.Json
    readonly location: string
    readonly message: string
  }
}

const TextDatasetResult = DatasetResult(S.String).pipe(
  $I.annotate("TextDatasetResult", { description: "A loaded text dataset paired with its provenance metadata." })
)
const LinesDatasetResult = S.String.pipe(
  S.Array,
  DatasetResult,
  $I.annotate("LinesDatasetResult", { description: "A loaded dataset of lines paired with its provenance metadata." })
)
const JsonDatasetResult = DatasetResult(S.Unknown).pipe(
  $I.annotate("JsonDatasetResult", { description: "A loaded JSON dataset paired with its provenance metadata." })
)
const JsonlDatasetResult = S.Unknown.pipe(
  S.Array,
  DatasetResult,
  $I.annotate("JsonlDatasetResult", {
    description: "A loaded dataset of JSON Lines records paired with its provenance metadata."
  })
)

const remotePrefixes: ReadonlyArray<string> = ["http://", "https://"]

/**
 * Whether a location is an `http` or `https` URL, which the loaders fetch, rather than a local path.
 *
 * @category predicates
 */
export const isUrl = (location: string): boolean => A.some(remotePrefixes, (prefix) => Str.startsWith(prefix)(location))

const lineBreakPattern = /\r?\n/

const refuseInternalRemoteHost = (location: string): Effect.Effect<void, DatasetLoadError> =>
  Effect.try({
    catch: () => DatasetLoadError.make({ location, message: `Invalid URL: ${location}` }),
    try: () => new URL(location).hostname
  }).pipe(
    Effect.flatMap((hostname) =>
      isBlockedRemoteHost(hostname, {})
        ? Effect.fail(
            DatasetLoadError.make({
              location,
              message: `Refusing to load from a loopback, link-local, or private host: ${hostname}`
            })
          )
        : Effect.void
    )
  )

const fetchText = (input: {
  readonly location: string
  readonly timeoutMs: number
}): Effect.Effect<string, DatasetLoadError, HttpClient.HttpClient> =>
  refuseInternalRemoteHost(input.location).pipe(
    Effect.andThen(
      HttpClient.get(input.location).pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((response) => response.text),
        Effect.timeout(Duration.millis(input.timeoutMs)),
        Effect.mapError((cause) =>
          DatasetLoadError.make({
            cause: O.some(cause),
            location: input.location,
            message: cause.message
          })
        )
      )
    )
  )

const parseJson = (input: {
  readonly location: string
  readonly text: string
}): Effect.Effect<unknown, DatasetLoadError> =>
  UnknownValue.FromJson.decodeUnknownEffect(input.text).pipe(
    Effect.mapError((cause) =>
      DatasetLoadError.make({
        cause: O.some(cause),
        location: input.location,
        message: cause.message
      })
    )
  )

type LoadTextInput = (typeof DatasetLoadTextOptions)["~type.make.in"]
type LoadLinesInput = (typeof DatasetLoadLinesOptions)["~type.make.in"]
type LoadJsonlInput = (typeof DatasetLoadJsonlOptions)["~type.make.in"]
type LoadJsonInput = (typeof DatasetLoadJsonOptions)["~type.make.in"]

/**
 * Load a local file or a URL as one string, with its provenance.
 *
 * **Details**
 *
 * `encoding` applies to a local file; `timeout` to a URL. Pass `{}` for the defaults.
 *
 * @category programs
 */
export const loadText: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Loading a Latin-1 file in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { loadText } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(pipe("corpus.txt", loadText({ encoding: "latin1" })))
   * // => true
   * ```
   */
  (
    options: LoadTextInput
  ): (
    self: string
  ) => Effect.Effect<DatasetResult<string>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
  /**
   * Data-first: the location and the options.
   *
   * **Example** (Loading a file as text)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { loadText } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(loadText("corpus.txt", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: LoadTextInput
  ): Effect.Effect<DatasetResult<string>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
} = dual(
  2,
  Effect.fn("DatasetLoader.loadText")(function* (
    self: string,
    options: LoadTextInput
  ): Effect.fn.Return<DatasetResult<string>, DatasetLoadError | PlatformError.PlatformError, LoadServices> {
    const loadOptions = DatasetLoadTextOptions.make(options)
    const loadedAt = yield* Clock.currentTimeMillis
    const remote = isUrl(self)
    const data = remote
      ? yield* fetchText({ location: self, timeoutMs: loadOptions.timeout })
      : yield* readTextFile(self, loadOptions.encoding)
    return TextDatasetResult.make({
      data,
      meta: DatasetMeta.make({
        format: "text",
        loadedAt,
        location: self,
        sizeBytes: O.some(Utf8.byteLength(data)),
        sourceType: remote ? "url" : "file"
      })
    })
  })
)

/**
 * Load a local file or a URL as its lines, with its provenance.
 *
 * **Details**
 *
 * `trim` and `skipEmpty` shape the lines; `sizeBytes` is the size of the whole text, before either. Pass `{}` for
 * the defaults.
 *
 * @category programs
 */
export const loadLines: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Loading trimmed, non-empty lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { loadLines } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(pipe("corpus.txt", loadLines({ skipEmpty: true, trim: true })))
   * // => true
   * ```
   */
  (
    options: LoadLinesInput
  ): (
    self: string
  ) => Effect.Effect<DatasetResult<ReadonlyArray<string>>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
  /**
   * Data-first: the location and the options.
   *
   * **Example** (Loading every line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { loadLines } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(loadLines("corpus.txt", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: LoadLinesInput
  ): Effect.Effect<DatasetResult<ReadonlyArray<string>>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
} = dual(
  2,
  Effect.fn("DatasetLoader.loadLines")(function* (
    self: string,
    options: LoadLinesInput
  ): Effect.fn.Return<
    DatasetResult<ReadonlyArray<string>>,
    DatasetLoadError | PlatformError.PlatformError,
    LoadServices
  > {
    const { skipEmpty, timeout, trim } = DatasetLoadLinesOptions.make(options)
    const loadedAt = yield* Clock.currentTimeMillis
    if (isUrl(self)) {
      const text = yield* fetchText({ location: self, timeoutMs: timeout })
      const split = Str.split(lineBreakPattern)(text)
      const shaped = A.map(split, (line) => (trim ? trimEnds(line) : line))
      const data = A.filter(shaped, (line) => !skipEmpty || Str.isNonEmpty(line))
      return LinesDatasetResult.make({
        data,
        meta: DatasetMeta.make({
          format: "lines",
          loadedAt,
          location: self,
          sizeBytes: O.some(Utf8.byteLength(text)),
          sourceType: "url"
        })
      })
    }
    const data = yield* readLines(self, { skipEmpty, trim })
    const wholeText = yield* readTextFile(self, "utf-8")
    return LinesDatasetResult.make({
      data,
      meta: DatasetMeta.make({
        format: "lines",
        loadedAt,
        location: self,
        sizeBytes: O.some(Utf8.byteLength(wholeText)),
        sourceType: "file"
      })
    })
  })
)

/**
 * Load a local file or a URL as JSON Lines records, with its provenance.
 *
 * **Details**
 *
 * Blank lines are dropped. A malformed line fails the load unless `skipInvalid` drops it. Pass `{}` for the
 * defaults.
 *
 * @category programs
 */
export const loadJsonl: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Loading valid records in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { loadJsonl } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(pipe("records.jsonl", loadJsonl({ skipInvalid: true })))
   * // => true
   * ```
   */
  (
    options: LoadJsonlInput
  ): (
    self: string
  ) => Effect.Effect<
    DatasetResult<ReadonlyArray<unknown>>,
    DatasetLoadError | PlatformError.PlatformError,
    LoadServices
  >
  /**
   * Data-first: the location and the options.
   *
   * **Example** (Loading every record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { loadJsonl } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(loadJsonl("records.jsonl", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: LoadJsonlInput
  ): Effect.Effect<DatasetResult<ReadonlyArray<unknown>>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
} = dual(
  2,
  Effect.fn("DatasetLoader.loadJsonl")(function* (
    self: string,
    options: LoadJsonlInput
  ): Effect.fn.Return<
    DatasetResult<ReadonlyArray<unknown>>,
    DatasetLoadError | PlatformError.PlatformError,
    LoadServices
  > {
    const loadOptions = DatasetLoadJsonlOptions.make(options)
    const loadedAt = yield* Clock.currentTimeMillis
    const remote = isUrl(self)
    const text = remote
      ? yield* fetchText({ location: self, timeoutMs: loadOptions.timeout })
      : yield* readTextFile(self, "utf-8")

    const trimmed = A.map(Line.records(text), trimEnds)
    const lines = A.filter(trimmed, Str.isNonEmpty)
    const parsed = yield* Effect.forEach(
      lines,
      (line) => {
        const record = parseJson({ location: self, text: line })
        return loadOptions.skipInvalid ? Effect.option(record) : Effect.asSome(record)
      },
      { concurrency: 1 }
    )

    return JsonlDatasetResult.make({
      data: A.getSomes(parsed),
      meta: DatasetMeta.make({
        format: "jsonl",
        loadedAt,
        location: self,
        sizeBytes: O.some(Utf8.byteLength(text)),
        sourceType: remote ? "url" : "file"
      })
    })
  })
)

/**
 * Load a local file or a URL as one JSON document, with its provenance.
 *
 * **Details**
 *
 * The text is loaded as {@link loadText} loads it, then parsed; a parse failure fails the load. Pass `{}` for the
 * defaults.
 *
 * @category programs
 */
export const loadJson: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Loading a document with a short timeout in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { loadJson } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(pipe("settings.json", loadJson({ timeout: 5_000 })))
   * // => true
   * ```
   */
  (
    options: LoadJsonInput
  ): (
    self: string
  ) => Effect.Effect<DatasetResult<unknown>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
  /**
   * Data-first: the location and the options.
   *
   * **Example** (Loading a document)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { loadJson } from "@beep/nlp-mcp/Streaming/DatasetLoader"
   *
   * Effect.isEffect(loadJson("settings.json", {}))
   * // => true
   * ```
   */
  (
    self: string,
    options: LoadJsonInput
  ): Effect.Effect<DatasetResult<unknown>, DatasetLoadError | PlatformError.PlatformError, LoadServices>
} = dual(
  2,
  Effect.fn("DatasetLoader.loadJson")(function* (
    self: string,
    options: LoadJsonInput
  ): Effect.fn.Return<DatasetResult<unknown>, DatasetLoadError | PlatformError.PlatformError, LoadServices> {
    const result = yield* loadText(self, options)
    const data = yield* parseJson({ location: self, text: result.data })
    return JsonDatasetResult.make({
      data,
      meta: DatasetMeta.make({
        format: "json",
        loadedAt: result.meta.loadedAt,
        location: result.meta.location,
        sizeBytes: result.meta.sizeBytes,
        sourceType: result.meta.sourceType
      })
    })
  })
)
