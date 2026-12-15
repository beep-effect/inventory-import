/**
 * SUGGEST WHAT THE RULES CANNOT. For an open import, a model (or the fixed rules when there is no model, or the day's
 * model calls are used) suggests a name for a row with none, a category for a row whose category is not listed, and
 * a file column for a field no heading matched. The one thing not to break: a model proposes and never writes. Every
 * answer passes the guard in `Suggest.rules.ts`, which sets the confidence and the evidence itself, and is only
 * stored as a suggestion: no item and no decision is touched, and the review shows each one as a proposal the
 * person accepts or rejects. One call is taken from the organization's allowance before the model is asked.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByModel, suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor } from "@inventory/kernel/Actor"
import { asAgent } from "@inventory/kernel/Agent"
/** The agent that suggests. It only proposes, and the most it may do is what an editor may do. */
import { AgentRun } from "@inventory/kernel/AgentRun"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ActivityId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import type { DisplayName } from "@inventory/kernel/Text"

import { Actor } from "../Actor/Actor.context.ts"
import type { ModelAnswered } from "../Answer/Answerer.port.ts"
import { Answerer } from "../Answer/Answerer.port.ts"
import { AllowanceAnswer } from "../Answer/values/AllowanceAnswer.value.ts"
import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import type { SuggestDigest, SuggestSource } from "./Suggest.rules.ts"
import { ProposedSuggestion, answerByRules, digest, guard, questions, suggestLines } from "./Suggest.rules.ts"
import { suggestQuestion } from "./SuggestQuestion.rules.ts"
import { StoreSuggestions } from "./values/StoreSuggestions.value.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"
/**
 * The suggestion agent's run, with access capped at editor.
 *
 * @category constructors
 */
export const suggester = AgentRun.make({ agent: "Suggestions", maxRole: "editor" })

/**
 * Who `RecordSuggestion` is sent as: the person, with `suggester` acting for them, as the model's `CurrentActor`. The
 * code that sends the command provides it where today's code runs the model call inside `asAgent(suggester)`, so the
 * import's `decide` holds the agent to its cap and its event names it.
 *
 * @category combinators
 */
export const asSuggester = (actor: Actor): Actor => Actor.make(Struct.assign(actor, { agent: O.some(suggester) }))

/**
 * Suggestions worked out before storage.
 *
 * **Details**
 *
 * What was worked out for one request, before anything is stored.
 *
 * @category models
 */
export class Proposed extends S.Opaque<Proposed, { readonly brand: unique symbol }>()(
  S.Struct({
    suggestions: S.Array(ProposedSuggestion),
    answeredBy: SuggestionAnswer,
    lines: S.NonEmptyArray(SuggestionLine)
  }).pipe($I.annotate("Proposed", { description: "Suggestions worked out before storage." }))
) {}
export declare namespace Proposed {
  /**
   * The `Proposed` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly suggestions: ReadonlyArray<ProposedSuggestion.Encoded>
    readonly answeredBy: SuggestionAnswer.Encoded
    readonly lines: readonly [SuggestionLine.Encoded, ...ReadonlyArray<SuggestionLine.Encoded>]
  }
}

/**
 * Works out the suggestions for an import and stores nothing, with the model and the allowance given as effects.
 *
 * **Details**
 *
 * The model's answer when one can be asked, the rules' otherwise, each through the guard. `take` takes one call from
 * the day's allowance and is run only when `status` says a model is about to be asked; with no model nothing is
 * taken. `ask` is the one call to the model. Whoever answered is in `answeredBy`, with the reason when it was the
 * rules.
 *
 * @category programs
 */
export const proposeWith = Effect.fn("Suggestions.proposeWith")(function* <R, R2>(input: {
  readonly source: SuggestSource
  readonly status: ModelAvailability
  readonly take: Effect.Effect<AllowanceAnswer, never, R>
  readonly ask: (asked: SuggestDigest) => Effect.Effect<ModelAnswered<SuggestAnswer>, AiUnavailable, R2>
}): Effect.fn.Return<Proposed, never, R | R2> {
  const asked = digest(input.source)
  const fallback = SuggestionFallback.cases
  if (questions(asked) === 0) {
    return Proposed.make({
      suggestions: [],
      answeredBy: SuggestionAnswer.cases.Rules.make({ cause: fallback.NoQuestions.make({}) }),
      lines: [SuggestionLine.cases.NoQuestions.make({})]
    })
  }
  // One call from the day's allowance, taken before the call is made, and only when there is a model to ask.
  const call = ModelAvailability.is.On(input.status) ? yield* input.take : AllowanceAnswer.cases.Taken.make({})
  const byRules = (cause: SuggestionFallback): Proposed => {
    const checked = guard({ source: input.source, answer: answerByRules(asked), by: suggestedByRule })
    return Proposed.make({
      suggestions: checked.suggestions,
      answeredBy: SuggestionAnswer.cases.Rules.make({ cause }),
      lines: suggestLines({ made: checked.suggestions, refused: checked.refused.length, asked, by: "Rule" })
    })
  }
  if (AllowanceAnswer.guards.UsedUp(call)) {
    return call.dailyCalls.pipe(
      O.match({
        onNone: () => fallback.AllowanceUsed.make({}),
        onSome: (count) => fallback.CountedAllowanceUsed.make({ count })
      }),
      byRules
    )
  }
  if (AllowanceAnswer.guards.Uncounted(call)) return byRules(fallback.AllowanceUnavailable.make({}))
  const answer = yield* Effect.result(input.ask(asked))
  if (Result.isFailure(answer)) return byRules(fallback.ModelFailed.make({ kind: answer.failure.kind }))
  const { value, answeredBy } = answer.success
  const checked = guard({ source: input.source, answer: value, by: suggestedByModel(answeredBy.model) })
  return Proposed.make({
    suggestions: checked.suggestions,
    answeredBy,
    lines: suggestLines({ made: checked.suggestions, refused: checked.refused.length, asked, by: "Model" })
  })
})

/**
 * Works out the suggestions for an import through the `Answerer` port and stores nothing.
 *
 * **Details**
 *
 * `proposeWith`, asking the port's model as the suggestion agent. `take` takes one call from the day's allowance and
 * is run only when a model is about to be asked.
 *
 * @category programs
 */
export const propose = Effect.fn("Suggestions.propose")(function* <R>(input: {
  readonly source: SuggestSource
  readonly fileName: string
  readonly take: Effect.Effect<AllowanceAnswer, never, R>
}): Effect.fn.Return<Proposed, never, R | Answerer> {
  const answerer = yield* Answerer
  return yield* proposeWith({
    source: input.source,
    status: answerer.status,
    take: input.take,
    ask: (asked) =>
      suggestQuestion({ fileName: input.fileName, asked }).pipe(
        ownValue("Suggestions.propose: the question to the model did not encode"),
        Effect.flatMap((question) => answerer.ask(question, SuggestAnswer)),
        asAgent(suggester)
      )
  })
})

/**
 * The one write of a request's suggestions: the suggestions with their ids, the fact, and the "AskedForSuggestions"
 * line that names who asked, how many were made and who answered.
 *
 * **Details**
 *
 * The line names the suggestion agent, and says that nothing was changed: a suggestion is a proposal the person
 * accepts or rejects.
 *
 * @category constructors
 */
export const suggestionsWrite = (input: {
  readonly importId: ImportId
  readonly fileName: string
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly answeredBy: SuggestionAnswer
  readonly auditId: ActivityId
  readonly by: { readonly organizationId: OrganizationId; readonly id: MemberId; readonly name: DisplayName }
  readonly createdAt: DateTime.Utc
}): StoreSuggestions => {
  const n = input.suggestions.length
  const who = SuggestionAnswer.match(input.answeredBy, {
    Model: (by) => by.model,
    Rules: () => "the rules, with no model"
  })
  return StoreSuggestions.make({
    draft: input.importId,
    suggestions: input.suggestions,
    fact: O.some(
      SuggestionAnswer.match(input.answeredBy, {
        Model: ({ model }) => ActivityFact.cases.SuggestionsByModel.make({ fileName: input.fileName, count: n, model }),
        Rules: () => ActivityFact.cases.SuggestionsByRules.make({ fileName: input.fileName, count: n })
      })
    ),
    audit: Activity.make({
      id: input.auditId,
      organizationId: input.by.organizationId,
      actorId: input.by.id,
      actorName: input.by.name,
      action: "AskedForSuggestions",
      detail: `${input.fileName}: ${n} ${n === 1 ? "suggestion" : "suggestions"} for the review, answered by ${who}; nothing was changed`,
      agent: O.some(suggester.agent),
      createdAt: input.createdAt
    })
  })
}
