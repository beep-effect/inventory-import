/**
 * A repair call to Claude: one forced tool call on a small model, its streamed parameters collected into the JSON
 * text they spell, with the provider's token usage, and every failure turned into one `RepairError`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Response from "effect/ai/Response"
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AnthropicLanguageModelOptions } from "./Anthropic.config.ts"
import { RepairError } from "./Anthropic.errors.ts"
import { makeAnthropicLanguageModelLayer } from "./Anthropic.service.ts"
import { PosInt } from "./PosInt.schema.ts"
import { $I } from "./internal/identity.ts"
import { retryablePlan } from "./internal/plan.ts"

/**
 * The small Claude model a repair call asks.
 *
 * **Example** (Reading the repair model)
 *
 * ```ts
 * import { ANTHROPIC_REPAIR_MODEL } from "@beep/anthropic/AnthropicRepair"
 *
 * ANTHROPIC_REPAIR_MODEL
 * // => "claude-haiku-4-5"
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_REPAIR_MODEL = "claude-haiku-4-5" as const

/**
 * The output-token budget of a repair call.
 *
 * **Example** (Reading the repair budget)
 *
 * ```ts
 * import { ANTHROPIC_REPAIR_MAX_TOKENS } from "@beep/anthropic/AnthropicRepair"
 *
 * ANTHROPIC_REPAIR_MAX_TOKENS
 * // => 4096
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_REPAIR_MAX_TOKENS = 4096 as const

/**
 * How many times a repair call acquires the model before it gives up.
 *
 * **Example** (Reading the repair attempt count)
 *
 * ```ts
 * import { ANTHROPIC_REPAIR_ATTEMPTS } from "@beep/anthropic/AnthropicRepair"
 *
 * ANTHROPIC_REPAIR_ATTEMPTS
 * // => 2
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_REPAIR_ATTEMPTS = 2 as const

/**
 * The first wait, in milliseconds, before a repair call is tried again; each later wait doubles it.
 *
 * **Example** (Reading the first repair wait)
 *
 * ```ts
 * import { ANTHROPIC_REPAIR_RETRY_BASE_DELAY_MILLIS } from "@beep/anthropic/AnthropicRepair"
 *
 * ANTHROPIC_REPAIR_RETRY_BASE_DELAY_MILLIS
 * // => 250
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_REPAIR_RETRY_BASE_DELAY_MILLIS = 250 as const

/** The options of the repair model: the small model and its budget. */
const repairModelOptions = AnthropicLanguageModelOptions.make({
  maxTokens: PosInt.make(ANTHROPIC_REPAIR_MAX_TOKENS),
  model: ANTHROPIC_REPAIR_MODEL
})

/**
 * A plan that acquires the language model the options name and retries only failures marked retryable.
 *
 * **Details**
 *
 * The plan makes {@link ANTHROPIC_REPAIR_ATTEMPTS} attempts, waiting {@link ANTHROPIC_REPAIR_RETRY_BASE_DELAY_MILLIS}
 * ms and then twice as long each time. A refused key, a bad request and a missing configuration fail at once.
 *
 * **Example** (A repair plan on the default model)
 *
 * ```ts
 * import * as ExecutionPlan from "effect/ExecutionPlan"
 * import { AnthropicLanguageModelOptions } from "@beep/anthropic/AnthropicConfig"
 * import { makeAnthropicRepairPlan } from "@beep/anthropic/AnthropicRepair"
 *
 * const plan = makeAnthropicRepairPlan(AnthropicLanguageModelOptions.make({}))
 * ExecutionPlan.isExecutionPlan(plan) // => true
 * ```
 *
 * @category constructors
 */
export const makeAnthropicRepairPlan = (options: AnthropicLanguageModelOptions) =>
  retryablePlan({
    attempts: ANTHROPIC_REPAIR_ATTEMPTS,
    baseDelayMillis: ANTHROPIC_REPAIR_RETRY_BASE_DELAY_MILLIS,
    layer: makeAnthropicLanguageModelLayer(options)
  })

/**
 * The JSON text a stream of tool-parameter parts spells, up to the first part that ends them.
 *
 * **Details**
 *
 * Only `tool-params-delta` parts add text; a part after `tool-params-end` is not read.
 *
 * **Example** (Collecting two pieces of JSON)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 * import * as Response from "effect/ai/Response"
 * import { collectToolParamsJson } from "@beep/anthropic/AnthropicRepair"
 *
 * const json = collectToolParamsJson(
 *   Stream.make(
 *     Response.makePart("tool-params-delta", { delta: '{"repairs":', id: "repair" }),
 *     Response.makePart("tool-params-delta", { delta: "[]}", id: "repair" }),
 *     Response.makePart("tool-params-end", { id: "repair" })
 *   )
 * )
 * Effect.runSync(json)
 * // => '{"repairs":[]}'
 * ```
 *
 * @category combinators
 */
export const collectToolParamsJson = <Tools extends Record<string, Tool.Any>, E, R>(
  parts: Stream.Stream<Response.StreamPart<Tools>, E, R>
): Effect.Effect<string, E, R> =>
  parts.pipe(
    Stream.takeUntil((part) => part.type === "tool-params-end"),
    Stream.flatMap((part) => (part.type === "tool-params-delta" ? Stream.succeed(part.delta) : Stream.empty)),
    Stream.runFold(() => "", Str.concat)
  )

/**
 * Collected forced-tool parameter JSON and provider usage for one Anthropic repair call.
 *
 * **Example** (Reading the JSON of a response)
 *
 * ```ts
 * import { AnthropicToolJsonResponse } from "@beep/anthropic/AnthropicRepair"
 *
 * const response = AnthropicToolJsonResponse.make({
 *   paramsJson: '{"repairs":[]}',
 *   usage: { inputTokens: { total: 7 }, outputTokens: { total: 3 } }
 * })
 * response.paramsJson
 * // => '{"repairs":[]}'
 * ```
 *
 * @see {@link AnthropicToolJsonResponse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AnthropicToolJsonResponse extends S.Opaque<AnthropicToolJsonResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    paramsJson: S.String.pipe(S.annotateKey({ description: "The JSON text the forced tool call's parameters spell" })),
    // The provider's own Usage allows a key set to undefined, which JSON cannot carry; here a count is present or absent.
    usage: S.Struct({
      inputTokens: S.Struct({
        uncached: S.Int.pipe(S.optionalKey),
        total: S.Int.pipe(S.optionalKey),
        cacheRead: S.Int.pipe(S.optionalKey),
        cacheWrite: S.Int.pipe(S.optionalKey)
      }),
      outputTokens: S.Struct({
        total: S.Int.pipe(S.optionalKey),
        text: S.Int.pipe(S.optionalKey),
        reasoning: S.Int.pipe(S.optionalKey)
      })
    }).pipe(S.annotateKey({ description: "The token usage the provider reported for the call" }))
  }).pipe(
    $I.annotate("AnthropicToolJsonResponse", {
      description: "Collected forced-tool parameter JSON and provider usage for one Anthropic repair call."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeOption: S.decodeOption(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeOption: S.encodeOption(schema)
    }))
  )
}

export declare namespace AnthropicToolJsonResponse {
  /**
   * Encoded representation of {@link AnthropicToolJsonResponse}.
   *
   * @see {@link AnthropicToolJsonResponse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly paramsJson: string
    readonly usage: {
      readonly inputTokens: {
        readonly uncached?: number
        readonly total?: number
        readonly cacheRead?: number
        readonly cacheWrite?: number
      }
      readonly outputTokens: {
        readonly total?: number
        readonly text?: number
        readonly reasoning?: number
      }
    }
  }
}

/** The counts a provider reported, without the keys it set to undefined. */
const reportedCounts = (counts: R.ReadonlyRecord<string, number | undefined>): R.ReadonlyRecord<string, number> =>
  R.getSomes(R.map(counts, O.fromUndefinedOr))

const isFinishPart = <Tools extends Record<string, Tool.Any>, ParametersMode extends Response.ToolParametersMode>(
  part: Response.StreamPart<Tools, ParametersMode>
): part is Response.FinishPart => part.type === "finish"

const isToolParamsDeltaPart = <
  Tools extends Record<string, Tool.Any>,
  ParametersMode extends Response.ToolParametersMode
>(
  part: Response.StreamPart<Tools, ParametersMode>
): part is Response.ToolParamsDeltaPart => part.type === "tool-params-delta"

/**
 * The JSON text a forced tool call's parameters spell, with the token usage the provider reported at the finish.
 *
 * **Details**
 *
 * The whole stream is read: the parameters up to `tool-params-end`, and the usage of the last `finish` part.
 *
 * **Gotchas**
 *
 * A stream with no `finish` part fails with a `RepairError`, since a repair call without usage cannot be counted.
 *
 * @category combinators
 */
export const collectToolParamsJsonWithUsage = Effect.fn("AnthropicRepair.collectToolParamsJsonWithUsage")(function* <
  Tools extends Record<string, Tool.Any>,
  ParametersMode extends Response.ToolParametersMode,
  E,
  R
>(
  parts: Stream.Stream<Response.StreamPart<Tools, ParametersMode>, E, R>
): Effect.fn.Return<AnthropicToolJsonResponse, E | RepairError, R> {
  const collected = yield* Stream.runCollect(parts)
  const streamParts = A.fromIterable(collected)
  const paramsJson = pipe(
    streamParts,
    A.takeWhile((part) => part.type !== "tool-params-end"),
    A.filter(isToolParamsDeltaPart),
    A.map((part) => part.delta),
    A.join("")
  )
  const finish = A.findLast(streamParts, isFinishPart)
  if (O.isNone(finish)) {
    return yield* RepairError.make({
      message: "Anthropic repair call completed without provider usage metadata",
      operation: "generate_tool_json"
    })
  }
  const usage = finish.value.usage
  return yield* AnthropicToolJsonResponse.decodeUnknownEffect({
    paramsJson,
    usage: { inputTokens: reportedCounts(usage.inputTokens), outputTokens: reportedCounts(usage.outputTokens) }
  }).pipe(
    Effect.mapError(() =>
      RepairError.make({
        message: "Anthropic repair call reported token usage that is not whole counts",
        operation: "generate_tool_json"
      })
    )
  )
})

/**
 * One repair call: a forced tool call on {@link ANTHROPIC_REPAIR_MODEL}, its parameters collected as JSON text with
 * the provider's usage.
 *
 * **Details**
 *
 * Tool calls are not resolved; the parameters come back as the provider streamed them. The model is acquired through
 * the repair plan, and a stream that already gave parts is never handed to a second attempt. Every provider, plan or
 * configuration failure becomes a `RepairError` naming `generate_tool_json`.
 *
 * @category programs
 */
export const generateAnthropicToolJson = <Tools extends Record<string, Tool.Any>>(
  options: Omit<LanguageModel.GenerateTextOptions<Tools>, "toolkit"> & { readonly toolkit: Toolkit.Toolkit<Tools> }
): Effect.Effect<AnthropicToolJsonResponse, RepairError, Tool.ParametersEncodingServices<Tools[keyof Tools]>> =>
  LanguageModel.streamText({
    ...options,
    disableToolCallResolution: true
  }).pipe(
    Stream.withExecutionPlan(makeAnthropicRepairPlan(repairModelOptions), { preventFallbackOnPartialStream: true }),
    Stream.mapError((error) => RepairError.make({ message: error.message, operation: "generate_tool_json" })),
    collectToolParamsJsonWithUsage
  )
