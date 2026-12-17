import { expect, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import type * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as AiError from "effect/ai/AiError"
import * as DecisionModel from "effect/ai/DecisionModel"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { RuntimeContext } from "alchemy/RuntimeContext"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import { DeciderFromSettings, DeciderViaDecisionModel } from "@inventory/catalog-host/Decider"

const fix: Parameters<Decider["Service"]["score"]>[0] = {
  field: "name",
  from: "",
  to: "Hex bolt",
  heading: O.none(),
  basis: ProposalEvidence.cases.NameFromDescription.make({ row: 2, description: "Hex bolt, 8 mm" })
}

const scripted = (response: Effect.Effect<DecisionModel.ProviderResponse, AiError.AiError>) =>
  DeciderViaDecisionModel.pipe(
    Layer.provide(Layer.effect(DecisionModel.DecisionModel, DecisionModel.make({ decide: () => response }))),
    Layer.provideMerge(RuntimeContext.phantom)
  )

/** A provider's probability answer, as the scripted model gives it. */
class ProbabilityAnswer extends Data.TaggedClass("Probability")<{ readonly probability: number }> {}

const answer: DecisionModel.ProviderProbabilityAnswer = new ProbabilityAnswer({ probability: 0.83 })
const success = scripted(Effect.succeed({ answers: { correct: answer }, usage: { inputTokens: 12, outputTokens: 1 } }))

layer(success)("a configured scorer", (it) => {
  it.effect(
    "returns the model's probability as the score",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable, Layer.Success<typeof success>> {
      const decider = yield* Decider
      const availability = yield* DeciderStatus
      const status = yield* availability.status()
      const scored = yield* decider.score(fix)
      expect(status).toEqual({ availability: "On" })
      expect(scored).toEqual({ probability: 0.83 })
    })
  )
})

const rateLimited = scripted(
  AiError.make({ module: "ScriptedDecider", method: "decide", reason: AiError.RateLimitError.make({}) }).pipe(
    Effect.fail
  )
)

layer(rateLimited)("a rate-limited scorer", (it) => {
  it.effect(
    "reports a retryable AiUnavailable",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      { readonly probability: number },
      Layer.Success<typeof rateLimited>
    > {
      const decider = yield* Decider
      const error = yield* Effect.flip(decider.score(fix))
      expect([error.kind, error.retryable]).toEqual(["Busy", true])
    })
  )
})

const expectNoKey = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  never,
  Context.Service.Identifier<typeof Decider> | Context.Service.Identifier<typeof DeciderStatus> | RuntimeContext
> {
  const decider = yield* Decider
  const availability = yield* DeciderStatus
  const status = yield* availability.status()
  expect(status).toEqual({ availability: "NoKey" })
  const error = yield* decider.score(fix).pipe(Effect.flip, Effect.orDie)
  expect([error.kind, error.retryable]).toEqual(["NoKey", false])
})

const fromSettings = (settings: { readonly TYPESAFE_AI_API_KEY?: string }) =>
  DeciderFromSettings.pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings, { preserveEmptyStrings: true }))),
    Layer.provideMerge(RuntimeContext.phantom)
  )

layer(fromSettings({}))("a Worker with no TypeSafe key", (it) => {
  it.effect("reports NoKey when the TypeSafe key is absent", expectNoKey)
})

layer(fromSettings({ TYPESAFE_AI_API_KEY: "  " }))("a Worker with a blank TypeSafe key", (it) => {
  it.effect("treats a whitespace-only TypeSafe key as missing", expectNoKey)
})
