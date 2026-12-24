/**
 * A line-transform pipeline over a text file: each line passed through named stages (case, whitespace,
 * punctuation) in the order given, with counts of what was processed and skipped.
 *
 * **Details**
 *
 * Every built-in stage is total, so a run never fails a line; `errors` and `failed` stay empty and zero, kept in the
 * result's shape for stages that can fail.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual, flow, identity } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"
import { collapseWhitespace, trimEnds } from "../internal/lines.ts"
import { readLines } from "./TextStream.service.ts"

const NonNegativeInteger = S.Int.check(S.isGreaterThanOrEqualTo(0))
const PositiveInteger = S.Int.check(S.isGreaterThan(0))

type FileServices = FileSystem.FileSystem | Path.Path

/**
 * Identifier of a supported, pure line transform stage.
 *
 * @see {@link PipelineStage.Encoded} for the input alternatives including `"lowercase"` and `"normalizeWhitespace"`
 * @category models
 */
// literal-case: the stage names an AI tool caller sends in `stream_pipeline`'s parameters
export const PipelineStage = LiteralKit([
  "lowercase",
  "normalizeWhitespace",
  "removePunctuation",
  "trim",
  "uppercase"
]).pipe(
  $I.annotate("PipelineStage", {
    description: "Identifier of a supported, pure line transform stage."
  })
)

export type PipelineStage = typeof PipelineStage.Type

export declare namespace PipelineStage {
  /**
   * Encoded representation of {@link PipelineStage}.
   *
   * @see {@link PipelineStage} for the schema that distinguishes the cases including `"lowercase"` and `"normalizeWhitespace"`
   * @category models
   */
  export type Encoded = "lowercase" | "normalizeWhitespace" | "removePunctuation" | "trim" | "uppercase"
}

/**
 * A single pipeline failure entry describing the item, message, and stage.
 *
 * @see {@link PipelineError.Encoded} for fields such as `error` and `item`
 * @category models
 */
export class PipelineError extends S.Opaque<PipelineError, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.annotateKey({
      description: "Message describing why the item failed."
    }),
    item: S.Unknown.annotateKey({
      description: "The input item that failed (line text or upstream value)."
    }),
    stage: S.String.annotateKey({
      description: "Name of the stage that produced the failure."
    })
  }).pipe(
    $I.annotate("PipelineError", {
      description: "A single pipeline failure entry describing the item, message, and stage."
    })
  )
) {}

export declare namespace PipelineError {
  /**
   * Encoded representation of {@link PipelineError}.
   *
   * @see {@link PipelineError} for the schema that checks fields such as `error` and `item`
   * @category models
   */
  export interface Encoded {
    readonly error: string
    readonly item: unknown
    readonly stage: string
  }
}

/**
 * Outcome of running a line-transform pipeline over a file.
 *
 * @see {@link PipelineResult.Encoded} for fields such as `durationMs` and `errors`
 * @category models
 */
export class PipelineResult extends S.Opaque<PipelineResult, { readonly brand: unique symbol }>()(
  S.Struct({
    durationMs: NonNegativeInteger.annotateKey({
      description: "Wall-clock duration of the run in milliseconds."
    }),
    errors: S.Array(PipelineError).annotateKey({
      description: "Collected per-item failures."
    }),
    failed: NonNegativeInteger.annotateKey({
      description: "Number of items that failed a stage."
    }),
    processed: NonNegativeInteger.annotateKey({
      description: "Number of items processed to completion."
    }),
    results: S.Array(S.Unknown).annotateKey({
      description: "Transformed output values in input order."
    }),
    skipped: NonNegativeInteger.annotateKey({
      description: "Number of items skipped before processing."
    })
  }).pipe(
    $I.annotate("PipelineResult", {
      description: "Outcome of running a line-transform pipeline over a file."
    })
  )
) {}

export declare namespace PipelineResult {
  /**
   * Encoded representation of {@link PipelineResult}.
   *
   * @see {@link PipelineResult} for the schema that checks fields such as `durationMs` and `errors`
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
 * Options for running a line-transform pipeline.
 *
 * @see {@link PipelineProcessOptions.Encoded} for fields such as `maxLines` and `skipEmpty`
 * @category models
 */
export class PipelineProcessOptions extends S.Opaque<PipelineProcessOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    maxLines: PositiveInteger.pipe(
      S.annotateKey({
        description: "Maximum number of raw lines to read before processing."
      }),
      S.withConstructorDefault(Effect.succeed(Number.MAX_SAFE_INTEGER)),
      S.withDecodingDefaultTypeKey(Effect.succeed(Number.MAX_SAFE_INTEGER))
    ),
    skipEmpty: BoolKeyDefaultFalse.annotateKey({
      description: "Drop lines that are empty after trimming before applying stages."
    }),
    stopOnError: BoolKeyDefaultFalse.annotateKey({
      description:
        "Reserved for future custom stages. The built-in transform stages are total and never fail, so this option currently has no effect."
    })
  }).pipe(
    $I.annotate("PipelineProcessOptions", {
      description: "Options for running a line-transform pipeline."
    })
  )
) {}

export declare namespace PipelineProcessOptions {
  /**
   * Encoded representation of {@link PipelineProcessOptions}.
   *
   * @see {@link PipelineProcessOptions} for the schema that checks fields such as `maxLines` and `skipEmpty`
   * @category models
   */
  export interface Encoded {
    readonly maxLines?: number
    readonly skipEmpty?: boolean
    readonly stopOnError?: boolean
  }
}

const LowerLine = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerLine", { description: "A line in lower case." }),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

const UpperLine = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("UpperLine", { description: "A line in upper case." }),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

const toLowerLine = (line: string): string =>
  Result.match(LowerLine.decodeResult(line), { onFailure: () => line, onSuccess: identity })

const toUpperLine = (line: string): string =>
  Result.match(UpperLine.decodeResult(line), { onFailure: () => line, onSuccess: identity })

const stageTransform: (stage: PipelineStage) => (line: string) => string = PipelineStage.match({
  lowercase: () => toLowerLine,
  normalizeWhitespace: () => flow(collapseWhitespace, trimEnds),
  removePunctuation: () => Str.replace(/[^\w\s]/g, ""),
  trim: () => trimEnds,
  uppercase: () => toUpperLine
})

type PipelineProcessInput = (typeof PipelineProcessOptions)["~type.make.in"]

/**
 * Run a text file's lines through the given stages, in order, and count what was processed and skipped.
 *
 * **Details**
 *
 * At most `maxLines` raw lines are read. With `skipEmpty`, lines that are blank after trimming are dropped before
 * any stage and counted as skipped. Pass `{}` for the defaults.
 *
 * @category programs
 */
export const processFile: {
  /**
   * Data-last: the stages and the options first, for a pipe.
   *
   * **Example** (Lower-casing trimmed lines in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { processFile } from "@beep/nlp-mcp/Streaming/Pipeline"
   *
   * Effect.isEffect(pipe("notes.txt", processFile(["trim", "lowercase"], { skipEmpty: true })))
   * // => true
   * ```
   */
  (
    stages: ReadonlyArray<PipelineStage>,
    options: PipelineProcessInput
  ): (self: string) => Effect.Effect<PipelineResult, PlatformError.PlatformError, FileServices>
  /**
   * Data-first: the file, the stages and the options.
   *
   * **Example** (Collapsing whitespace)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { processFile } from "@beep/nlp-mcp/Streaming/Pipeline"
   *
   * Effect.isEffect(processFile("notes.txt", ["normalizeWhitespace"], {}))
   * // => true
   * ```
   */
  (
    self: string,
    stages: ReadonlyArray<PipelineStage>,
    options: PipelineProcessInput
  ): Effect.Effect<PipelineResult, PlatformError.PlatformError, FileServices>
} = dual(
  3,
  Effect.fn("Pipeline.processFile")(function* (
    self: string,
    stages: ReadonlyArray<PipelineStage>,
    options: PipelineProcessInput
  ): Effect.fn.Return<PipelineResult, PlatformError.PlatformError, FileServices> {
    const processOptions = PipelineProcessOptions.make(options)
    const startedAt = yield* Clock.currentTimeMillis

    const rawLines = yield* readLines(self, { maxLines: processOptions.maxLines })
    const lines = processOptions.skipEmpty ? A.filter(rawLines, (line) => Str.isNonEmpty(trimEnds(line))) : rawLines
    const skipped = A.length(rawLines) - A.length(lines)

    const results = A.map(lines, (line) => A.reduce(stages, line, (current, stage) => stageTransform(stage)(current)))
    const finishedAt = yield* Clock.currentTimeMillis

    return PipelineResult.make({
      durationMs: finishedAt - startedAt,
      errors: A.empty<PipelineError>(),
      failed: 0,
      processed: A.length(results),
      results,
      skipped
    })
  })
)
