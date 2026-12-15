/**
 * Runs one tool of the NLP toolkit and keeps its first result.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"

import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"

type NlpTools = typeof NlpToolkit.tools

/**
 * One call of a toolkit tool: its name and its JSON parameters.
 *
 * @category models
 */
export interface ToolCall<Name extends keyof NlpTools> {
  readonly name: Name
  readonly params: S.Json
}

/**
 * What running one tool can fail with: the toolkit's own failure, or a stream that ended before its first result.
 *
 * @category models
 */
export type RunToolError = AiError.AiError | Cause.NoSuchElementError

/**
 * Runs the named tool with its parameters and returns the first result it streams.
 *
 * @category programs
 */
export const runTool = Effect.fnUntraced(function* <Name extends keyof NlpTools>(
  call: ToolCall<Name>
): Effect.fn.Return<
  Tool.HandlerResult<NlpTools[Name]>,
  RunToolError | Tool.HandlerError<NlpTools[Name]>,
  Tool.HandlersFor<NlpTools> | Tool.HandlerServices<NlpTools[Name]>
> {
  const toolkit = yield* NlpToolkit
  const stream = yield* toolkit.handle(call.name, call.params)
  const results = yield* Stream.runCollect(stream)
  const first = A.head(results)
  return yield* Effect.fromOption(first)
})
