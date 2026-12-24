/**
 * The streaming file tools' contract for an AI caller: seventeen read-only tools over text, JSON Lines and loaded
 * datasets, each with its parameters, its success shape and the shared `AiToolError` failure.
 *
 * **Details**
 *
 * Every option a caller may leave out is settled here, on the schema: a flag is `false`, a cap is its documented
 * number, and a window the caller did not ask for is `Option.none()`. A handler reads decoded options and never
 * chooses a fallback itself. The wire stays as before: each option is an optional key.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { annotateFourHints, readOnlyToolHints } from "@beep/mcp-kit/ToolAnnotations"
import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"

import type { DatasetFormat, DatasetSourceType } from "./Streaming/DatasetLoader.rules.ts"
import {
  DatasetLoadJsonOptions,
  DatasetLoadJsonlOptions,
  DatasetLoadLinesOptions,
  DatasetLoadTextOptions,
  DatasetMeta
} from "./Streaming/DatasetLoader.rules.ts"
import { JsonlLineError, JsonlStats as JsonlStatsModel } from "./Streaming/Jsonl.rules.ts"
import { PipelineError, PipelineProcessOptions, PipelineResult, PipelineStage } from "./Streaming/Pipeline.rules.ts"
import { TextEncoding, TextStreamStats } from "./Streaming/TextStream.service.ts"
import { $I } from "./internal/identity.ts"

const NonNegativeInteger = S.Int.check(S.isGreaterThanOrEqualTo(0))
const PositiveInteger = S.Int.check(S.isGreaterThan(0))
const SampleSize = PositiveInteger.check(S.isLessThanOrEqualTo(10_000))
const FilePath = S.String.check(S.isMinLength(1))
const Pattern = S.String.check(S.isMinLength(1))

const capWithDefault = (input: { readonly cap: number; readonly description: string }) =>
  PositiveInteger.pipe(
    S.annotateKey({ description: input.description }),
    S.withConstructorDefault(Effect.succeed(input.cap)),
    S.withDecodingDefaultTypeKey(Effect.succeed(input.cap))
  )

const optionalCap = (description: string) =>
  S.OptionFromOptionalKey(PositiveInteger).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
    description
  })

const utf8: TextEncoding = "utf-8"

/**
 * Lines returned from a streaming file operation with a truncation flag.
 *
 * @see {@link LinesOutput.Encoded} for fields such as `count` and `lines`
 * @category models
 */
export class LinesOutput extends S.Opaque<LinesOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    count: NonNegativeInteger.annotateKey({
      description: "Number of lines returned."
    }),
    lines: S.Array(S.String).annotateKey({
      description: "Returned text lines in document order."
    }),
    truncated: S.Boolean.annotateKey({
      description: "Whether the result was capped by the requested or default limit."
    })
  }).pipe(
    $I.annotate("LinesOutput", {
      description: "Lines returned from a streaming file operation with a truncation flag."
    })
  )
) {}

export declare namespace LinesOutput {
  /**
   * Encoded representation of {@link LinesOutput}.
   *
   * @see {@link LinesOutput} for the schema that checks fields such as `count` and `lines`
   * @category models
   */
  export interface Encoded {
    readonly count: number
    readonly lines: ReadonlyArray<string>
    readonly truncated: boolean
  }
}

/**
 * File existence with optional line count and byte size.
 *
 * @see {@link FileInfoOutput.Encoded} for fields such as `exists` and `lineCount`
 * @category models
 */
export class FileInfoOutput extends S.Opaque<FileInfoOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    exists: S.Boolean.annotateKey({
      description: "Whether the target file exists."
    }),
    lineCount: S.optionalKey(NonNegativeInteger).annotateKey({
      description: "Total line count when the file exists."
    }),
    sizeBytes: S.optionalKey(NonNegativeInteger).annotateKey({
      description: "File size in bytes when the file exists."
    })
  }).pipe(
    $I.annotate("FileInfoOutput", {
      description: "File existence with optional line count and byte size."
    })
  )
) {}

export declare namespace FileInfoOutput {
  /**
   * Encoded representation of {@link FileInfoOutput}.
   *
   * @see {@link FileInfoOutput} for the schema that checks fields such as `exists` and `lineCount`
   * @category models
   */
  export interface Encoded {
    readonly exists: boolean
    readonly lineCount?: number
    readonly sizeBytes?: number
  }
}

/**
 * Aggregate line-length and byte statistics for a text file.
 *
 * @see {@link TextStatsOutput.Encoded} for fields such as `avgLineLength` and `maxLineLength`
 * @see {@link TextStreamStats} for the definitions of the statistics in this result
 * @category models
 */
export class TextStatsOutput extends S.Opaque<TextStatsOutput, { readonly brand: unique symbol }>()(
  S.Struct(TextStreamStats.fields).pipe(
    $I.annotate("TextStatsOutput", {
      description: "Aggregate line-length and byte statistics for a text file."
    })
  )
) {}

export declare namespace TextStatsOutput {
  /**
   * Encoded representation of {@link TextStatsOutput}.
   *
   * @see {@link TextStatsOutput} for the schema that checks fields such as `avgLineLength` and `maxLineLength`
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

/**
 * JSONL records returned from a streaming operation with optional parse errors.
 *
 * @see {@link JsonlOutput.Encoded} for fields such as `count` and `errors`
 * @category models
 */
export class JsonlOutput extends S.Opaque<JsonlOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    count: NonNegativeInteger.annotateKey({
      description: "Number of parsed records returned."
    }),
    errors: JsonlLineError.pipe(S.Array, S.optionalKey).annotateKey({
      description: "Collected JSONL parse errors when requested by the caller."
    }),
    records: S.Array(S.Unknown).annotateKey({
      description: "Parsed JSONL records in file order."
    }),
    truncated: S.Boolean.annotateKey({
      description: "Whether records or errors were capped by the requested or default limit."
    })
  }).pipe(
    $I.annotate("JsonlOutput", {
      description: "JSONL records returned from a streaming operation with optional parse errors."
    })
  )
) {}

export declare namespace JsonlOutput {
  /**
   * Encoded representation of {@link JsonlOutput}.
   *
   * @see {@link JsonlOutput} for the schema that checks fields such as `count` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly count: number
    readonly errors?: ReadonlyArray<JsonlLineError.Encoded>
    readonly records: ReadonlyArray<unknown>
    readonly truncated: boolean
  }
}

/**
 * Aggregate parse statistics reported for a JSONL file.
 *
 * @see {@link JsonlStatsOutput.Encoded} for fields such as `errorCount` and `skippedCount`
 * @category models
 */
export class JsonlStatsOutput extends S.Opaque<JsonlStatsOutput, { readonly brand: unique symbol }>()(
  S.Struct(JsonlStatsModel.fields).pipe(
    $I.annotate("JsonlStatsOutput", {
      description: "Aggregate parse statistics reported for a JSONL file."
    })
  )
) {}

export declare namespace JsonlStatsOutput {
  /**
   * Encoded representation of {@link JsonlStatsOutput}.
   *
   * @see {@link JsonlStatsOutput} for the schema that checks fields such as `errorCount` and `skippedCount`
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
 * Provenance metadata describing a loaded dataset.
 *
 * @see {@link DatasetMetaOutput.Encoded} for fields such as `format` and `loadedAt`
 * @category models
 */
export class DatasetMetaOutput extends S.Opaque<DatasetMetaOutput, { readonly brand: unique symbol }>()(
  S.Struct(DatasetMeta.fields).pipe(
    $I.annotate("DatasetMetaOutput", {
      description: "Provenance metadata describing a loaded dataset."
    })
  )
) {}

export declare namespace DatasetMetaOutput {
  /**
   * Encoded representation of {@link DatasetMetaOutput}.
   *
   * @see {@link DatasetMetaOutput} for the schema that checks fields such as `format` and `loadedAt`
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
 * A loaded dataset payload returned with its provenance metadata.
 *
 * @see {@link DataOutput.Encoded} for the `data` and `meta` fields
 * @see {@link DatasetMetaOutput} for the provenance metadata returned with the dataset
 * @category models
 */
export class DataOutput extends S.Opaque<DataOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Unknown.annotateKey({
      description: "Loaded dataset payload."
    }),
    meta: DatasetMetaOutput.annotateKey({
      description: "Provenance metadata for the loaded payload."
    })
  }).pipe(
    $I.annotate("DataOutput", {
      description: "A loaded dataset payload returned with its provenance metadata."
    })
  )
) {}

export declare namespace DataOutput {
  /**
   * Encoded representation of {@link DataOutput}.
   *
   * @see {@link DataOutput} for the schema that checks the `data` and `meta` fields
   * @category models
   */
  export interface Encoded {
    readonly data: unknown
    readonly meta: DatasetMetaOutput.Encoded
  }
}

/**
 * Result of running a line-transform pipeline over a file.
 *
 * @see {@link PipelineOutput.Encoded} for fields such as `durationMs` and `errors`
 * @category models
 */
export class PipelineOutput extends S.Opaque<PipelineOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...PipelineResult.fields,
    errors: S.Array(PipelineError).annotateKey({
      description: "Collected per-item failures."
    })
  }).pipe(
    $I.annotate("PipelineOutput", {
      description: "Result of running a line-transform pipeline over a file."
    })
  )
) {}

export declare namespace PipelineOutput {
  /**
   * Encoded representation of {@link PipelineOutput}.
   *
   * @see {@link PipelineOutput} for the schema that checks fields such as `durationMs` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly durationMs: number
    readonly errors: ReadonlyArray<PipelineError.Encoded>
    readonly failed: number
    readonly processed: number
    readonly results: ReadonlyArray<unknown>
    readonly skipped: number
  }
}

/**
 * A single non-negative count.
 *
 * @see {@link CountOutput.Encoded} for the `count` field
 * @category models
 */
export class CountOutput extends S.Opaque<CountOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    count: NonNegativeInteger.annotateKey({
      description: "Computed count."
    })
  }).pipe(
    $I.annotate("CountOutput", {
      description: "A single non-negative count."
    })
  )
) {}

export declare namespace CountOutput {
  /**
   * Encoded representation of {@link CountOutput}.
   *
   * @see {@link CountOutput} for the schema that checks the `count` field
   * @category models
   */
  export interface Encoded {
    readonly count: number
  }
}

/**
 * A count with an optional companion error count.
 *
 * @see {@link CountWithErrorsOutput.Encoded} for the `count` and `errors` fields
 * @category models
 */
export class CountWithErrorsOutput extends S.Opaque<CountWithErrorsOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    count: NonNegativeInteger.annotateKey({
      description: "Computed count."
    }),
    errors: S.optionalKey(NonNegativeInteger).annotateKey({
      description: "Optional companion error count."
    })
  }).pipe(
    $I.annotate("CountWithErrorsOutput", {
      description: "A count with an optional companion error count."
    })
  )
) {}

export declare namespace CountWithErrorsOutput {
  /**
   * Encoded representation of {@link CountWithErrorsOutput}.
   *
   * @see {@link CountWithErrorsOutput} for the schema that checks the `count` and `errors` fields
   * @category models
   */
  export interface Encoded {
    readonly count: number
    readonly errors?: number
  }
}

/**
 * Optional windowing, encoding, and trimming controls for reading lines.
 *
 * @see {@link ReadLinesOptions.Encoded} for fields such as `encoding` and `maxLines`
 * @category models
 */
export class ReadLinesOptions extends S.Opaque<ReadLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    encoding: TextEncoding.pipe(
      S.annotateKey({ description: 'Text decoding label applied to file bytes (default: "utf-8").' }),
      S.withConstructorDefault(Effect.succeed(utf8)),
      S.withDecodingDefaultTypeKey(Effect.succeed(utf8))
    ),
    maxLines: capWithDefault({ cap: 1_000, description: "Maximum number of lines to return (default: 1000)." }),
    skip: NonNegativeInteger.pipe(
      S.annotateKey({ description: "Number of leading lines to skip (default: 0)." }),
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    ),
    skipEmpty: BoolKeyDefaultFalse.annotateKey({ description: "Drop empty lines (default: false)." }),
    tail: optionalCap("Return only this many last lines instead of a window from the start."),
    trim: BoolKeyDefaultFalse.annotateKey({ description: "Trim surrounding whitespace (default: false)." })
  }).pipe(
    $I.annotate("ReadLinesOptions", {
      description: "Optional windowing, encoding, and trimming controls for reading lines."
    })
  )
) {}

export declare namespace ReadLinesOptions {
  /**
   * Encoded representation of {@link ReadLinesOptions}.
   *
   * @see {@link ReadLinesOptions} for the schema that checks fields such as `encoding` and `maxLines`
   * @category models
   */
  export interface Encoded {
    readonly encoding?: TextEncoding.Encoded
    readonly maxLines?: number
    readonly skip?: number
    readonly skipEmpty?: boolean
    readonly tail?: number
    readonly trim?: boolean
  }
}

/**
 * Optional line-normalization controls for computing text statistics.
 *
 * @see {@link TextStatsOptions.Encoded} for the `skipEmpty` and `trim` fields
 * @category models
 */
export class TextStatsOptions extends S.Opaque<TextStatsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipEmpty: BoolKeyDefaultFalse.annotateKey({ description: "Drop empty lines (default: false)." }),
    trim: BoolKeyDefaultFalse.annotateKey({ description: "Trim surrounding whitespace (default: false)." })
  }).pipe(
    $I.annotate("TextStatsOptions", {
      description: "Optional line-normalization controls for computing text statistics."
    })
  )
) {}

export declare namespace TextStatsOptions {
  /**
   * Encoded representation of {@link TextStatsOptions}.
   *
   * @see {@link TextStatsOptions} for the schema that checks the `skipEmpty` and `trim` fields
   * @category models
   */
  export interface Encoded {
    readonly skipEmpty?: boolean
    readonly trim?: boolean
  }
}

/**
 * Optional line-normalization controls for sampling text lines.
 *
 * @see {@link SampleLinesOptions.Encoded} for the `skipEmpty` and `trim` fields
 * @category models
 */
export class SampleLinesOptions extends S.Opaque<SampleLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipEmpty: BoolKeyDefaultFalse.annotateKey({ description: "Drop empty lines (default: false)." }),
    trim: BoolKeyDefaultFalse.annotateKey({ description: "Trim surrounding whitespace (default: false)." })
  }).pipe(
    $I.annotate("SampleLinesOptions", {
      description: "Optional line-normalization controls for sampling text lines."
    })
  )
) {}

export declare namespace SampleLinesOptions {
  /**
   * Encoded representation of {@link SampleLinesOptions}.
   *
   * @see {@link SampleLinesOptions} for the schema that checks the `skipEmpty` and `trim` fields
   * @category models
   */
  export interface Encoded {
    readonly skipEmpty?: boolean
    readonly trim?: boolean
  }
}

/**
 * Optional controls for reading JSONL records.
 *
 * @see {@link ReadJsonlOptions.Encoded} for fields such as `collectErrors` and `maxRecords`
 * @category models
 */
export class ReadJsonlOptions extends S.Opaque<ReadJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    collectErrors: BoolKeyDefaultFalse.annotateKey({
      description: "Return each malformed line's error beside the records (default: false)."
    }),
    maxRecords: capWithDefault({ cap: 1_000, description: "Maximum number of records to return (default: 1000)." }),
    skipInvalid: BoolKeyDefaultFalse.annotateKey({
      description: "Drop malformed records instead of failing (default: false)."
    })
  }).pipe(
    $I.annotate("ReadJsonlOptions", {
      description: "Optional controls for reading JSONL records."
    })
  )
) {}

export declare namespace ReadJsonlOptions {
  /**
   * Encoded representation of {@link ReadJsonlOptions}.
   *
   * @see {@link ReadJsonlOptions} for the schema that checks fields such as `collectErrors` and `maxRecords`
   * @category models
   */
  export interface Encoded {
    readonly collectErrors?: boolean
    readonly maxRecords?: number
    readonly skipInvalid?: boolean
  }
}

/**
 * Optional caps for validating a JSONL file.
 *
 * @see {@link ValidateJsonlOptions.Encoded} for the `maxErrors` and `maxRecords` fields
 * @category models
 */
export class ValidateJsonlOptions extends S.Opaque<ValidateJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    maxErrors: capWithDefault({ cap: 100, description: "Maximum number of parse errors to return (default: 100)." }),
    maxRecords: capWithDefault({ cap: 1_000, description: "Maximum number of records to return (default: 1000)." })
  }).pipe(
    $I.annotate("ValidateJsonlOptions", {
      description: "Optional caps for validating a JSONL file."
    })
  )
) {}

export declare namespace ValidateJsonlOptions {
  /**
   * Encoded representation of {@link ValidateJsonlOptions}.
   *
   * @see {@link ValidateJsonlOptions} for the schema that checks the `maxErrors` and `maxRecords` fields
   * @category models
   */
  export interface Encoded {
    readonly maxErrors?: number
    readonly maxRecords?: number
  }
}

/**
 * Optional controls for sampling JSONL records.
 *
 * @see {@link SampleJsonlOptions.Encoded} for the `skipInvalid` field
 * @category models
 */
export class SampleJsonlOptions extends S.Opaque<SampleJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipInvalid: BoolKeyDefaultFalse.annotateKey({
      description: "Drop malformed records instead of failing (default: false)."
    })
  }).pipe(
    $I.annotate("SampleJsonlOptions", {
      description: "Optional controls for sampling JSONL records."
    })
  )
) {}

export declare namespace SampleJsonlOptions {
  /**
   * Encoded representation of {@link SampleJsonlOptions}.
   *
   * @see {@link SampleJsonlOptions} for the schema that checks the `skipInvalid` field
   * @category models
   */
  export interface Encoded {
    readonly skipInvalid?: boolean
  }
}

/**
 * Optional controls for loading text from a file or URL.
 *
 * @see {@link LoadTextOptions.Encoded} for the `encoding` and `timeout` fields
 * @category models
 */
export class LoadTextOptions extends S.Opaque<LoadTextOptions, { readonly brand: unique symbol }>()(
  S.Struct(DatasetLoadTextOptions.fields).pipe(
    $I.annotate("LoadTextOptions", {
      description: "Optional controls for loading text from a file or URL."
    })
  )
) {}

export declare namespace LoadTextOptions {
  /**
   * Encoded representation of {@link LoadTextOptions}.
   *
   * @see {@link LoadTextOptions} for the schema that checks the `encoding` and `timeout` fields
   * @category models
   */
  export interface Encoded {
    readonly encoding?: TextEncoding.Encoded
    readonly timeout?: number
  }
}

/**
 * Optional controls for loading lines from a file or URL.
 *
 * @see {@link LoadLinesOptions.Encoded} for fields such as `maxLines` and `skipEmpty`
 * @category models
 */
export class LoadLinesOptions extends S.Opaque<LoadLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DatasetLoadLinesOptions.fields,
    maxLines: optionalCap("Return at most this many lines.")
  }).pipe(
    $I.annotate("LoadLinesOptions", {
      description: "Optional controls for loading lines from a file or URL."
    })
  )
) {}

export declare namespace LoadLinesOptions {
  /**
   * Encoded representation of {@link LoadLinesOptions}.
   *
   * @see {@link LoadLinesOptions} for the schema that checks fields such as `maxLines` and `skipEmpty`
   * @category models
   */
  export interface Encoded {
    readonly maxLines?: number
    readonly skipEmpty?: boolean
    readonly timeout?: number
    readonly trim?: boolean
  }
}

/**
 * Optional controls for loading JSONL from a file or URL.
 *
 * @see {@link LoadJsonlOptions.Encoded} for fields such as `maxRecords` and `skipInvalid`
 * @category models
 */
export class LoadJsonlOptions extends S.Opaque<LoadJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DatasetLoadJsonlOptions.fields,
    maxRecords: optionalCap("Return at most this many records.")
  }).pipe(
    $I.annotate("LoadJsonlOptions", {
      description: "Optional controls for loading JSONL from a file or URL."
    })
  )
) {}

export declare namespace LoadJsonlOptions {
  /**
   * Encoded representation of {@link LoadJsonlOptions}.
   *
   * @see {@link LoadJsonlOptions} for the schema that checks fields such as `maxRecords` and `skipInvalid`
   * @category models
   */
  export interface Encoded {
    readonly maxRecords?: number
    readonly skipInvalid?: boolean
    readonly timeout?: number
  }
}

/**
 * Optional controls for loading JSON from a file or URL.
 *
 * @see {@link LoadJsonOptions.Encoded} for the `timeout` field
 * @category models
 */
export class LoadJsonOptions extends S.Opaque<LoadJsonOptions, { readonly brand: unique symbol }>()(
  S.Struct(DatasetLoadJsonOptions.fields).pipe(
    $I.annotate("LoadJsonOptions", {
      description: "Optional controls for loading JSON from a file or URL."
    })
  )
) {}

export declare namespace LoadJsonOptions {
  /**
   * Encoded representation of {@link LoadJsonOptions}.
   *
   * @see {@link LoadJsonOptions} for the schema that checks the `timeout` field
   * @category models
   */
  export interface Encoded {
    readonly timeout?: number
  }
}

/**
 * Optional controls for running a line-transform pipeline.
 *
 * @see {@link ProcessFileOptions.Encoded} for fields such as `maxLines` and `skipEmpty`
 * @category models
 */
export class ProcessFileOptions extends S.Opaque<ProcessFileOptions, { readonly brand: unique symbol }>()(
  S.Struct(PipelineProcessOptions.fields).pipe(
    $I.annotate("ProcessFileOptions", {
      description: "Optional controls for running a line-transform pipeline."
    })
  )
) {}

export declare namespace ProcessFileOptions {
  /**
   * Encoded representation of {@link ProcessFileOptions}.
   *
   * @see {@link ProcessFileOptions} for the schema that checks fields such as `maxLines` and `skipEmpty`
   * @category models
   */
  export interface Encoded {
    readonly maxLines?: number
    readonly skipEmpty?: boolean
    readonly stopOnError?: boolean
  }
}

/**
 * Optional controls for filtering lines by a regex pattern.
 *
 * @see {@link FilterLinesOptions.Encoded} for fields such as `caseInsensitive` and `invert`
 * @category models
 */
export class FilterLinesOptions extends S.Opaque<FilterLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    caseInsensitive: BoolKeyDefaultFalse.annotateKey({
      description: "Match the pattern without regard to case (default: false)."
    }),
    invert: BoolKeyDefaultFalse.annotateKey({
      description: "Keep the lines that do not match instead (default: false)."
    }),
    maxLines: capWithDefault({ cap: 1_000, description: "Maximum number of lines to return (default: 1000)." })
  }).pipe(
    $I.annotate("FilterLinesOptions", {
      description: "Optional controls for filtering lines by a regex pattern."
    })
  )
) {}

export declare namespace FilterLinesOptions {
  /**
   * Encoded representation of {@link FilterLinesOptions}.
   *
   * @see {@link FilterLinesOptions} for the schema that checks fields such as `caseInsensitive` and `invert`
   * @category models
   */
  export interface Encoded {
    readonly caseInsensitive?: boolean
    readonly invert?: boolean
    readonly maxLines?: number
  }
}

/**
 * Optional controls for extracting regex matches from a file.
 *
 * @see {@link ExtractMatchesOptions.Encoded} for fields such as `caseInsensitive` and `fullLines`
 * @category models
 */
export class ExtractMatchesOptions extends S.Opaque<ExtractMatchesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    caseInsensitive: BoolKeyDefaultFalse.annotateKey({
      description: "Match the pattern without regard to case (default: false)."
    }),
    fullLines: BoolKeyDefaultFalse.annotateKey({
      description: "Return each whole matching line instead of the matched text (default: false)."
    }),
    maxMatches: capWithDefault({ cap: 1_000, description: "Maximum number of matches to return (default: 1000)." })
  }).pipe(
    $I.annotate("ExtractMatchesOptions", {
      description: "Optional controls for extracting regex matches from a file."
    })
  )
) {}

export declare namespace ExtractMatchesOptions {
  /**
   * Encoded representation of {@link ExtractMatchesOptions}.
   *
   * @see {@link ExtractMatchesOptions} for the schema that checks fields such as `caseInsensitive` and `fullLines`
   * @category models
   */
  export interface Encoded {
    readonly caseInsensitive?: boolean
    readonly fullLines?: boolean
    readonly maxMatches?: number
  }
}

/**
 * Optional controls for counting lines in a file.
 *
 * @see {@link CountLinesOptions.Encoded} for the `skipEmpty` field
 * @category models
 */
export class CountLinesOptions extends S.Opaque<CountLinesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipEmpty: BoolKeyDefaultFalse.annotateKey({ description: "Leave empty lines out of the count (default: false)." })
  }).pipe(
    $I.annotate("CountLinesOptions", {
      description: "Optional controls for counting lines in a file."
    })
  )
) {}

export declare namespace CountLinesOptions {
  /**
   * Encoded representation of {@link CountLinesOptions}.
   *
   * @see {@link CountLinesOptions} for the schema that checks the `skipEmpty` field
   * @category models
   */
  export interface Encoded {
    readonly skipEmpty?: boolean
  }
}

/**
 * Optional controls for counting JSONL records in a file.
 *
 * @see {@link CountJsonlOptions.Encoded} for the `skipInvalid` field
 * @category models
 */
export class CountJsonlOptions extends S.Opaque<CountJsonlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    skipInvalid: BoolKeyDefaultFalse.annotateKey({
      description: "Count only the lines that parse (default: false)."
    })
  }).pipe(
    $I.annotate("CountJsonlOptions", {
      description: "Optional controls for counting JSONL records in a file."
    })
  )
) {}

export declare namespace CountJsonlOptions {
  /**
   * Encoded representation of {@link CountJsonlOptions}.
   *
   * @see {@link CountJsonlOptions} for the schema that checks the `skipInvalid` field
   * @category models
   */
  export interface Encoded {
    readonly skipInvalid?: boolean
  }
}

class ReadLinesParameters extends S.Opaque<ReadLinesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: ReadLinesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("ReadLinesParameters", { description: "Inputs for reading lines from a text file." }))
) {}

class FileInfoParameters extends S.Opaque<FileInfoParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    path: FilePath
  }).pipe($I.annotate("FileInfoParameters", { description: "Inputs for inspecting a text file." }))
) {}

class TextStatsParameters extends S.Opaque<TextStatsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: TextStatsOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("TextStatsParameters", { description: "Inputs for computing text statistics." }))
) {}

class SampleLinesParameters extends S.Opaque<SampleLinesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: SampleLinesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath,
    sampleSize: SampleSize
  }).pipe($I.annotate("SampleLinesParameters", { description: "Inputs for randomly sampling text lines." }))
) {}

class ReadJsonlParameters extends S.Opaque<ReadJsonlParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: ReadJsonlOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("ReadJsonlParameters", { description: "Inputs for reading JSONL records." }))
) {}

class JsonlStatsParameters extends S.Opaque<JsonlStatsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    path: FilePath
  }).pipe($I.annotate("JsonlStatsParameters", { description: "Inputs for computing JSONL statistics." }))
) {}

class ValidateJsonlParameters extends S.Opaque<ValidateJsonlParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: ValidateJsonlOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("ValidateJsonlParameters", { description: "Inputs for validating a JSONL file." }))
) {}

class SampleJsonlParameters extends S.Opaque<SampleJsonlParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: SampleJsonlOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath,
    sampleSize: SampleSize
  }).pipe($I.annotate("SampleJsonlParameters", { description: "Inputs for randomly sampling JSONL records." }))
) {}

class LoadTextParameters extends S.Opaque<LoadTextParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    location: FilePath,
    options: LoadTextOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({})))
  }).pipe($I.annotate("LoadTextParameters", { description: "Inputs for loading text from a file or URL." }))
) {}

class LoadLinesParameters extends S.Opaque<LoadLinesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    location: FilePath,
    options: LoadLinesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({})))
  }).pipe($I.annotate("LoadLinesParameters", { description: "Inputs for loading lines from a file or URL." }))
) {}

class LoadJsonlParameters extends S.Opaque<LoadJsonlParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    location: FilePath,
    options: LoadJsonlOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({})))
  }).pipe($I.annotate("LoadJsonlParameters", { description: "Inputs for loading JSONL from a file or URL." }))
) {}

class LoadJsonParameters extends S.Opaque<LoadJsonParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    location: FilePath,
    options: LoadJsonOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({})))
  }).pipe($I.annotate("LoadJsonParameters", { description: "Inputs for loading JSON from a file or URL." }))
) {}

class ProcessFileParameters extends S.Opaque<ProcessFileParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: ProcessFileOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath,
    stages: S.NonEmptyArray(PipelineStage)
  }).pipe($I.annotate("ProcessFileParameters", { description: "Inputs for running a line-transform pipeline." }))
) {}

class FilterLinesParameters extends S.Opaque<FilterLinesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: FilterLinesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath,
    pattern: Pattern
  }).pipe($I.annotate("FilterLinesParameters", { description: "Inputs for filtering lines by a regex pattern." }))
) {}

class ExtractMatchesParameters extends S.Opaque<ExtractMatchesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: ExtractMatchesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath,
    pattern: Pattern
  }).pipe($I.annotate("ExtractMatchesParameters", { description: "Inputs for extracting regex matches from a file." }))
) {}

class CountLinesParameters extends S.Opaque<CountLinesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: CountLinesOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("CountLinesParameters", { description: "Inputs for counting lines in a file." }))
) {}

class CountJsonlParameters extends S.Opaque<CountJsonlParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    options: CountJsonlOptions.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    path: FilePath
  }).pipe($I.annotate("CountJsonlParameters", { description: "Inputs for counting JSONL records in a file." }))
) {}

/**
 * The tool that reads lines from a text file, from the start or the end, without holding the whole file.
 *
 * @category constants
 */
export const ReadLines = annotateFourHints(
  Tool.make("stream_read_lines", {
    description:
      "Read lines from a text file. Memory efficient for large files. Supports head/tail windowing, skipping, and trimming.",
    failure: AiToolError,
    failureMode: "return",
    parameters: ReadLinesParameters,
    success: LinesOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that says whether a file exists, and its size and line count when it does.
 *
 * @category constants
 */
export const FileInfo = annotateFourHints(
  Tool.make("stream_file_info", {
    description: "Get information about a text file: existence, byte size, and line count.",
    failure: AiToolError,
    failureMode: "return",
    parameters: FileInfoParameters,
    success: FileInfoOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that computes a text file's line counts, size and line-length spread.
 *
 * @category constants
 */
export const TextStats = annotateFourHints(
  Tool.make("stream_text_stats", {
    description: "Compute detailed statistics about a text file: line counts, byte size, and line-length distribution.",
    failure: AiToolError,
    failureMode: "return",
    parameters: TextStatsParameters,
    success: TextStatsOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that samples random lines of a text file, kept in file order.
 *
 * @category constants
 */
export const SampleLines = annotateFourHints(
  Tool.make("stream_sample_lines", {
    description: "Sample random lines from a text file. Useful for building test or validation subsets.",
    failure: AiToolError,
    failureMode: "return",
    parameters: SampleLinesParameters,
    success: LinesOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that reads JSON Lines records, optionally with each malformed line's error.
 *
 * @category constants
 */
export const ReadJsonl = annotateFourHints(
  Tool.make("stream_read_jsonl", {
    description: "Read JSON Lines (JSONL/NDJSON) records from a file. Memory efficient and supports error collection.",
    failure: AiToolError,
    failureMode: "return",
    parameters: ReadJsonlParameters,
    success: JsonlOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that counts a JSONL file's lines that parse and that fail.
 *
 * @category constants
 */
export const JsonlStats = annotateFourHints(
  Tool.make("stream_jsonl_stats", {
    description: "Compute statistics about a JSONL file: total, success, error, and skipped line counts.",
    failure: AiToolError,
    failureMode: "return",
    parameters: JsonlStatsParameters,
    success: JsonlStatsOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that validates a JSONL file, returning capped records and parse errors.
 *
 * @category constants
 */
export const ValidateJsonl = annotateFourHints(
  Tool.make("stream_validate_jsonl", {
    description: "Validate a JSONL file, returning parsed records and collected parse errors.",
    failure: AiToolError,
    failureMode: "return",
    parameters: ValidateJsonlParameters,
    success: JsonlOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that samples random records of a JSONL file, kept in file order.
 *
 * @category constants
 */
export const SampleJsonl = annotateFourHints(
  Tool.make("stream_sample_jsonl", {
    description: "Sample random records from a JSONL file.",
    failure: AiToolError,
    failureMode: "return",
    parameters: SampleJsonlParameters,
    success: JsonlOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that loads a local file or a URL as text, with its provenance.
 *
 * @category constants
 */
export const LoadText = annotateFourHints(
  Tool.make("stream_load_text", {
    description: "Load text content from a local file or remote URL. Auto-detects the source type.",
    failure: AiToolError,
    failureMode: "return",
    parameters: LoadTextParameters,
    success: DataOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that loads a local file or a URL as lines, with its provenance.
 *
 * @category constants
 */
export const LoadLines = annotateFourHints(
  Tool.make("stream_load_lines", {
    description: "Load text as an array of lines from a local file or remote URL.",
    failure: AiToolError,
    failureMode: "return",
    parameters: LoadLinesParameters,
    success: DataOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that loads a local file or a URL as JSON Lines records, with its provenance.
 *
 * @category constants
 */
export const LoadJsonl = annotateFourHints(
  Tool.make("stream_load_jsonl", {
    description: "Load JSONL/NDJSON records from a local file or remote URL. Auto-detects the source type.",
    failure: AiToolError,
    failureMode: "return",
    parameters: LoadJsonlParameters,
    success: DataOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that loads and parses one JSON document from a local file or a URL, with its provenance.
 *
 * @category constants
 */
export const LoadJson = annotateFourHints(
  Tool.make("stream_load_json", {
    description: "Load and parse a JSON document from a local file or remote URL.",
    failure: AiToolError,
    failureMode: "return",
    parameters: LoadJsonParameters,
    success: DataOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that runs a file's lines through ordered transform stages.
 *
 * @category constants
 */
export const ProcessFile = annotateFourHints(
  Tool.make("stream_process_file", {
    description: "Run a line-transform pipeline over a file, applying ordered stages to each line.",
    failure: AiToolError,
    failureMode: "return",
    parameters: ProcessFileParameters,
    success: PipelineOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that keeps the lines of a file a regex matches, or those it does not.
 *
 * @category constants
 */
export const FilterLines = annotateFourHints(
  Tool.make("stream_filter_lines", {
    description: "Filter lines from a file that match a regex pattern, with optional inversion.",
    failure: AiToolError,
    failureMode: "return",
    parameters: FilterLinesParameters,
    success: LinesOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that extracts a regex's matches from a file, as matched text or whole lines.
 *
 * @category constants
 */
export const ExtractMatches = annotateFourHints(
  Tool.make("stream_extract_matches", {
    description: "Extract regex matches from a file, returning matched substrings or full matching lines.",
    failure: AiToolError,
    failureMode: "return",
    parameters: ExtractMatchesParameters,
    success: LinesOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that counts a file's lines without holding them.
 *
 * @category constants
 */
export const CountLines = annotateFourHints(
  Tool.make("stream_count_lines", {
    description: "Count the total lines in a file. Memory efficient for large files.",
    failure: AiToolError,
    failureMode: "return",
    parameters: CountLinesParameters,
    success: CountOutput
  }),
  readOnlyToolHints
)

/**
 * The tool that counts a JSONL file's records, all or only those that parse.
 *
 * @category constants
 */
export const CountJsonl = annotateFourHints(
  Tool.make("stream_count_jsonl", {
    description: "Count JSONL records in a file, optionally counting only valid records.",
    failure: AiToolError,
    failureMode: "return",
    parameters: CountJsonlParameters,
    success: CountWithErrorsOutput
  }),
  readOnlyToolHints
)

/**
 * The Effect AI toolkit of the seventeen streaming file tools.
 *
 * **Details**
 *
 * `StreamingToolkitHandlersLive` provides its handlers; the server mounts it beside the NLP toolkit.
 *
 * **Example** (Find a tool by name)
 *
 * ```ts
 * import { StreamingToolkit } from "@beep/nlp-mcp/StreamingTools"
 *
 * StreamingToolkit.tools.stream_read_lines.name
 * // => "stream_read_lines"
 * ```
 *
 * @category constants
 */
export const StreamingToolkit = Toolkit.make(
  ReadLines,
  FileInfo,
  TextStats,
  SampleLines,
  ReadJsonl,
  JsonlStats,
  ValidateJsonl,
  SampleJsonl,
  LoadText,
  LoadLines,
  LoadJsonl,
  LoadJson,
  ProcessFile,
  FilterLines,
  ExtractMatches,
  CountLines,
  CountJsonl
)

export type StreamingToolkit = typeof StreamingToolkit
