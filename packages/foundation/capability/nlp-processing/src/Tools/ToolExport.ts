/**
 * Exports every NLP tool as a positional function contract: ordered argument names, JSON schemas, usage snippets, a
 * timeout and one Effectful handler per tool, for an integration that cannot call the toolkit's handlers directly.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"

import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect"

import { $I } from "../internal/identity.ts"
import * as Obs from "../internal/observability.ts"
import { NlpToolkit, NlpTools } from "./NlpToolkit.data.ts"

const toolParameterNames: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  ChunkBySentences: ["text", "maxChunkChars"],
  CorpusStats: ["corpusId", "includeIdf", "includeMatrix", "topIdfTerms"],
  CreateCorpus: ["corpusId", "bm25Config"],
  LearnCorpus: ["corpusId", "documents", "dedupeById"],
  LearnCustomEntities: ["groupName", "mode", "entities"],
  NGrams: ["text", "size", "mode", "topN"],
  PhoneticMatch: ["text1", "text2", "algorithm", "minTokenLength"],
  QueryCorpus: ["corpusId", "query", "topN", "includeText"],
  RankByRelevance: ["texts", "query", "topN"],
  TransformText: ["text", "operations"],
  TverskySimilarity: ["text1", "text2", "alpha", "beta"]
}

const usageExamples: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  ChunkBySentences: ['const { chunks } = await ChunkBySentences("One. Two. Three.", 1200)'],
  CorpusStats: ["const stats = await CorpusStats(corpusId, true, false, 20)"],
  CreateCorpus: ['const { corpusId } = await CreateCorpus("product-docs")'],
  LearnCorpus: ["await LearnCorpus(corpusId, [{ id: 'doc-1', text: 'Refund policy details' }], true)"],
  LearnCustomEntities: [
    "await LearnCustomEntities('custom-entities', 'append', [{ name: 'PERSON_NAME', patterns: ['[PROPN]', '[PROPN]'] }])"
  ],
  NGrams: ['const result = await NGrams("internationalization", 3, "bag", 10)'],
  PhoneticMatch: ['const result = await PhoneticMatch("Stephen Hawking", "Steven Hocking", "soundex", 2)'],
  QueryCorpus: ['const result = await QueryCorpus(corpusId, "refund policy", 5, true)'],
  RankByRelevance: ['const result = await RankByRelevance(["Cats are playful"], "cats", 1)']
}

const defaultTimeoutMs = 30_000

type NlpTool = (typeof NlpTools)[number]

type NlpToolkitWithHandler = Toolkit.WithHandler<typeof NlpToolkit.tools>

const renderError = (error: unknown): string => (P.isString(error) ? error : Formatter.format(error))

const hasStructFields = (
  schema: unknown
): schema is {
  readonly fields: R.ReadonlyRecord<string, unknown>
} => P.hasProperty(schema, "fields") && P.isObject(schema.fields)

const parameterNamesForTool = (tool: NlpTool): ReadonlyArray<string> =>
  pipe(
    O.firstSomeOf([
      R.get(toolParameterNames, tool.name),
      pipe(
        tool.parametersSchema,
        O.liftPredicate(hasStructFields),
        O.map((schema): ReadonlyArray<string> => R.keys(schema.fields))
      )
    ]),
    O.toArray,
    A.flatten
  )

/**
 * Failure raised while exporting or executing a positional NLP tool.
 *
 * **Details**
 *
 * The error keeps the tool name, a caller-facing message and the original cause when parameter decoding, toolkit
 * startup, stream execution or result extraction fails.
 *
 * @see {@link ExportedToolError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class ExportedToolError extends S.TaggedError<ExportedToolError, { readonly brand: unique symbol }>(
  $I.id("ExportedToolError")
)(
  "ExportedToolError",
  {
    cause: optionalDefect("The failure or defect the tool call ended with."),
    message: S.String.pipe(S.annotateKey({ description: "What failed, in words for the caller." })),
    toolName: S.String.pipe(S.annotateKey({ description: "The tool the failure belongs to." }))
  },
  { description: "Failure raised while exporting or executing a positional NLP tool." }
) {
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Turns an unknown cause into an export-adapter error for the named tool.
   *
   * **Details**
   *
   * Data-first `(cause, toolName, options)`, or data-last `(toolName, options)` for a `mapError`.
   */
  static readonly fromCause: {
    /**
     * Data-last: the tool name and message first, for a `mapError`.
     *
     * **Example** (Name the tool of a failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { ExportedToolError } from "@beep/nlp-processing/Tools/ToolExport"
     *
     * pipe("timed out", ExportedToolError.fromCause("Tokenize", { message: "Tokenize timed out" })).toolName
     * // => "Tokenize"
     * ```
     */
    (toolName: string, options: { readonly message: string }): (cause: unknown) => ExportedToolError
    /**
     * Data-first: the cause, the tool name and the message.
     *
     * **Example** (Name the tool of a failure)
     *
     * ```ts
     * import { ExportedToolError } from "@beep/nlp-processing/Tools/ToolExport"
     *
     * ExportedToolError.fromCause("timed out", "Tokenize", { message: "Tokenize timed out" }).message
     * // => "Tokenize timed out"
     * ```
     */
    (cause: unknown, toolName: string, options: { readonly message: string }): ExportedToolError
  } = dual(3, (cause: unknown, toolName: string, options: { readonly message: string }): ExportedToolError =>
    ExportedToolError.make({
      cause: O.fromUndefinedOr(cause),
      message: options.message,
      toolName
    })
  )
}

export declare namespace ExportedToolError {
  /**
   * The ExportedToolError representation on the wire.
   *
   * @see {@link ExportedToolError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExportedToolError"
    readonly cause?: S.Json
    readonly message: string
    readonly toolName: string
  }
}

/**
 * A tool exported as a positional function contract.
 *
 * **Details**
 *
 * The descriptor carries the argument order, the parameter and result JSON schemas, usage snippets, a timeout and a
 * `handle` that checks the positional arguments before it runs the toolkit's handler.
 *
 * @category models
 */
export interface ExportedTool {
  readonly description: string
  readonly handle: (args: ReadonlyArray<unknown>) => Effect.Effect<unknown, ExportedToolError>
  readonly name: string
  readonly parameterNames: ReadonlyArray<string>
  readonly parametersJsonSchema: object
  readonly returnsJsonSchema: object
  readonly timeoutMs: number
  readonly usageExamples: ReadonlyArray<string>
}

const buildArgsObject: {
  /**
   * Data-last: the parameter names first.
   */
  (parameterNames: ReadonlyArray<string>): (args: ReadonlyArray<unknown>) => R.ReadonlyRecord<string, unknown>
  /**
   * Data-first: the positional arguments, then the names they take in order.
   */
  (args: ReadonlyArray<unknown>, parameterNames: ReadonlyArray<string>): R.ReadonlyRecord<string, unknown>
} = dual(2, (args: ReadonlyArray<unknown>, parameterNames: ReadonlyArray<string>): R.ReadonlyRecord<string, unknown> =>
  R.fromEntries(
    A.filterMap(parameterNames, (name, index) =>
      A.get(args, index).pipe(
        O.filter(P.isNotUndefined),
        O.match({ onNone: () => Result.failVoid, onSome: (value) => Result.succeed([name, value] as const) })
      )
    )
  )
)

interface DecodeTarget {
  readonly parameterNames: ReadonlyArray<string>
  readonly tool: NlpTool
}

const decodeToolParameters: {
  /**
   * Data-last: the tool and its parameter names first.
   */
  (target: DecodeTarget): (args: ReadonlyArray<unknown>) => Effect.Effect<S.Json, ExportedToolError>
  /**
   * Data-first: the positional arguments, then the tool and its parameter names.
   */
  (args: ReadonlyArray<unknown>, target: DecodeTarget): Effect.Effect<S.Json, ExportedToolError>
} = dual(2, (args: ReadonlyArray<unknown>, target: DecodeTarget): Effect.Effect<S.Json, ExportedToolError> => {
  const input = buildArgsObject(args, target.parameterNames)
  return S.decodeEffect(target.tool.parametersSchema)(input).pipe(
    Effect.andThen(S.decodeUnknownEffect(S.Json)(input)),
    Obs.nlpStep("decodeToolParameters"),
    Effect.withSpan("ToolExport.decodeParameters"),
    Effect.mapError((cause) =>
      ExportedToolError.fromCause(cause, target.tool.name, {
        message: `Invalid parameters for ${target.tool.name}: ${renderError(cause)}`
      })
    )
  )
})

const buildExportedTool: {
  /**
   * Data-last: the toolkit first, for an `A.map` over the tools.
   */
  (toolkit: NlpToolkitWithHandler): (tool: NlpTool) => ExportedTool
  /**
   * Data-first: the tool and the toolkit that handles it.
   */
  (tool: NlpTool, toolkit: NlpToolkitWithHandler): ExportedTool
} = dual(2, (tool: NlpTool, toolkit: NlpToolkitWithHandler): ExportedTool => {
  const parameterNames = parameterNamesForTool(tool)

  return {
    description: pipe(O.fromUndefinedOr(Tool.getDescription(tool)), O.toArray, A.join("")),
    handle: Effect.fn("ToolExport.handle")(
      function* (args: ReadonlyArray<unknown>): Effect.fn.Return<unknown, ExportedToolError> {
        yield* Obs.noteNlpStep("handle")
        const params = yield* decodeToolParameters(args, { parameterNames, tool })
        const stream = yield* toolkit.handle(tool.name, params).pipe(
          Obs.nlpStep("handle"),
          Effect.withSpan("ToolExport.start"),
          Effect.mapError((cause) =>
            ExportedToolError.fromCause(cause, tool.name, {
              message: `Failed to start ${tool.name}: ${renderError(cause)}`
            })
          )
        )
        const last = yield* Stream.runLast(stream).pipe(
          Obs.nlpStep("handle"),
          Effect.withSpan("ToolExport.stream"),
          Effect.mapError((cause) =>
            ExportedToolError.fromCause(cause, tool.name, {
              message: `Tool ${tool.name} failed: ${renderError(cause)}`
            })
          )
        )
        return yield* O.match(last, {
          onNone: () =>
            Effect.fail(
              ExportedToolError.fromCause(undefined, tool.name, {
                message: `Tool ${tool.name} returned no result`
              })
            ),
          onSome: (result) =>
            result.isFailure
              ? Effect.fail(
                  ExportedToolError.fromCause(result.result, tool.name, {
                    message: `Tool ${tool.name} failed: ${renderError(result.result)}`
                  })
                )
              : Effect.succeed(result.encodedResult)
        })
      },
      Obs.observeNlpWorkflow("ToolExport.handle"),
      Effect.catchCause((cause) =>
        Obs.recordNlpFailure(cause, { "app.nlp.operation": "handle", "gen_ai.tool.name": tool.name }).pipe(
          Effect.andThen(
            cause.pipe(
              ExportedToolError.fromCause(tool.name, { message: `Tool ${tool.name} failed: ${Cause.pretty(cause)}` }),
              Effect.fail
            )
          )
        )
      )
    ),
    name: tool.name,
    parameterNames,
    parametersJsonSchema: Tool.getJsonSchema(tool),
    returnsJsonSchema: Tool.getJsonSchemaFromSchema(tool.successSchema),
    timeoutMs: defaultTimeoutMs,
    usageExamples: pipe(R.get(usageExamples, tool.name), O.toArray, A.flatten)
  }
})

/**
 * Exports every NLP toolkit tool as a positional descriptor.
 *
 * **When to use**
 *
 * Use it when an integration cannot call the Effect AI toolkit's handlers directly and needs ordered argument names,
 * JSON schemas, timeouts, usage snippets and one Effectful handler per tool. Provide the toolkit's handlers (a
 * backend's toolkit layer) to run it.
 *
 * @category programs
 */
export const exportTools: Effect.Effect<
  ReadonlyArray<ExportedTool>,
  ExportedToolError,
  Tool.HandlersFor<typeof NlpToolkit.tools>
> = NlpToolkit.pipe(
  Effect.map((toolkit): ReadonlyArray<ExportedTool> => A.map(NlpTools, buildExportedTool(toolkit))),
  Effect.tap(Obs.noteNlpStep("exportTools")),
  Obs.observeNlpWorkflow("ToolExport.exportTools"),
  Effect.withSpan("ToolExport.exportTools"),
  Effect.mapError((cause) =>
    ExportedToolError.fromCause(cause, "__init__", {
      message: `Failed to export NLP tools: ${renderError(cause)}`
    })
  )
)
