/**
 * One table question per view request. The scripted reader checks the same answer as the provider.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Invariant } from "@inventory/kernel/Invariant"

import type { ModelAnswered } from "../Answer/ModelAnswer.rules.ts"
import type { ModelQuestion } from "../Answer/values/ModelQuestion.value.ts"
import { ScriptedAnswer } from "../Answer/values/ScriptedAnswer.value.ts"
import { viewQuestion } from "./ViewQuestion.rules.ts"
import type { ViewReaderShape } from "./ViewReader.port.ts"
import { ViewReader } from "./ViewReader.port.ts"
import { ViewReading } from "./values/ViewReading.value.ts"

/**
 * Ask only for changes to a table view. The handler rules out oversized requests before taking a call.
 *
 * @category constructors
 */
export const readerFor = (input: {
  readonly status: ViewReaderShape["status"]
  readonly ask: (question: ModelQuestion) => Effect.Effect<ModelAnswered<ViewCommand>, AiUnavailable>
}): ViewReaderShape => {
  const status = input.status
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
  return { status, read }
}

/**
 * A reader with no provider key. A direct call still explains why the model is unavailable.
 *
 * @category layers
 */
export const ViewReaderOff = Layer.succeed(
  ViewReader,
  readerFor({
    status: "NoKey",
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
  Layer.effect(
    ViewReader,
    Effect.gen(function* () {
      const left = yield* Ref.make(input.answers)
      const ask = Effect.fnUntraced(function* (): Effect.fn.Return<ModelAnswered<ViewCommand>, AiUnavailable> {
        const script = yield* Ref.getAndUpdate(left, (answers) => A.drop(answers, 1))
        const next = A.head(script)
        if (O.isNone(next)) return yield* aiUnavailable({ kind: "Down", retryable: true })
        if (ScriptedAnswer.guards.Trouble(next.value)) {
          return yield* aiUnavailable({ kind: next.value.trouble, retryable: next.value.retryable })
        }
        const value = yield* S.decodeUnknownEffect(ViewCommand)(next.value.value).pipe(
          Effect.mapError(() => aiUnavailable({ kind: "BadAnswer", retryable: true }))
        )
        return {
          value,
          answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: input.model, fallback: false })
        }
      })
      return readerFor({ status: "On", ask })
    })
  )
