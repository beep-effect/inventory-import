/**
 * One table question per view request. The scripted reader checks the same answer as the provider.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { Invariant } from "@inventory/kernel/Invariant"

import type { ModelAnswered } from "../Answer/ModelAnswer.rules.ts"
import { scriptedAsk } from "../Answer/ScriptedAnswer.memory.ts"
import type { ModelQuestion } from "../Answer/values/ModelQuestion.value.ts"
import type { ScriptedAnswer } from "../Answer/values/ScriptedAnswer.value.ts"
import { viewQuestion } from "./ViewQuestion.rules.ts"
import type { ViewReaderShape } from "./ViewReader.port.ts"
import { ViewReader } from "./ViewReader.port.ts"
import { ViewReading } from "./values/ViewReading.value.ts"

/**
 * Ask only for changes to a table view. The handler rules out oversized requests before taking a call.
 *
 * @category layers
 */
export const readerFor = <R>(
  source: Effect.Effect<
    {
      readonly status: ViewReaderShape["status"]
      readonly ask: (question: ModelQuestion) => Effect.Effect<ModelAnswered<ViewCommand>, AiUnavailable>
    },
    never,
    R
  >
): Layer.Layer<ViewReader, never, R> =>
  Layer.effect(
    ViewReader,
    Effect.gen(function* () {
      const input = yield* source
      const status: ViewReaderShape["status"] = input.status
      const read: ViewReaderShape["read"] = (request) =>
        viewQuestion(request).pipe(
          Effect.flatMap(
            O.match({
              onNone: () =>
                Effect.die(Invariant.make({ message: "ViewReader.read: the request is too long for the model" })),
              onSome: input.ask
            })
          ),
          Effect.map(({ value, answeredBy }) => ViewReading.make({ command: value, answeredBy }))
        )
      return ViewReader.of({ status, read })
    })
  )

/**
 * A reader with no provider key. A direct call still explains why the model is unavailable.
 *
 * @category layers
 */
export const ViewReaderOff = readerFor(
  Effect.succeed({
    status: "NoKey" as const,
    ask: () => Effect.fail(aiUnavailable({ kind: "NoKey", retryable: false }))
  })
)

/**
 * Read one scripted reply per question. A malformed command fails in the same way as a malformed provider reply.
 *
 * @category layers
 */
export const viewReaderScripted = (input: {
  readonly model: string
  readonly answers: ReadonlyArray<ScriptedAnswer>
}): Layer.Layer<ViewReader> =>
  readerFor(
    Effect.gen(function* () {
      const ask = yield* scriptedAsk({ model: input.model, answers: input.answers, schema: ViewCommand })
      return { status: "On" as const, ask }
    })
  )
