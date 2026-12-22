/**
 * The scripted model replies used by the catalog's in-memory readers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import type { ModelAnswered } from "./ModelAnswer.rules.ts"
import { ScriptedAnswer } from "./values/ScriptedAnswer.value.ts"

/**
 * Give one operation its own queue. Every question consumes one reply, including a refusal or a malformed answer.
 *
 * @category constructors
 */
export const scriptedAsk = Effect.fnUntraced(function* <Sc extends S.Decoder<unknown>>(input: {
  readonly model: string
  readonly answers: ReadonlyArray<ScriptedAnswer>
  readonly schema: Sc
}): Effect.fn.Return<() => Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>> {
  const left = yield* Ref.make(input.answers)
  const decode = S.decodeUnknownEffect(input.schema)
  return Effect.fnUntraced(function* (): Effect.fn.Return<ModelAnswered<Sc["Type"]>, AiUnavailable> {
    const script = yield* Ref.getAndUpdate(left, (answers) => A.drop(answers, 1))
    const next = yield* Effect.fromOption(A.head(script)).pipe(
      Effect.mapError(() => aiUnavailable({ kind: "Down", retryable: true }))
    )
    if (ScriptedAnswer.guards.Trouble(next)) {
      return yield* aiUnavailable({ kind: next.trouble, retryable: next.retryable })
    }
    const value = yield* decode(next.value).pipe(
      Effect.mapError(() => aiUnavailable({ kind: "BadAnswer", retryable: true }))
    )
    return {
      value,
      answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: input.model, fallback: false })
    }
  })
})
