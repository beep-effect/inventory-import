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

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { Suggestion, storedSuggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByModel, suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor } from "@inventory/kernel/Actor"
import { asAgent } from "@inventory/kernel/Agent"
/** The agent that suggests. It only proposes, and the most it may do is what an editor may do. */
import { AgentRun } from "@inventory/kernel/AgentRun"
import { ActivityId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor } from "../Actor/Actor.context.ts"
import { Answerer } from "../Answer/Answerer.port.ts"
import { ModelAllowance } from "../Answer/ModelAllowance.port.ts"
import { AllowanceAnswer } from "../Answer/values/AllowanceAnswer.value.ts"
import { ModelQuestion } from "../Answer/values/ModelQuestion.value.ts"
import { $I } from "../internal/identity.ts"
import { ownValue } from "../internal/ownValue.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import type { SuggestSource } from "./Suggest.rules.ts"
import {
  ProposedSuggestion,
  SuggestDigest,
  answerByRules,
  digest,
  guard,
  questions,
  suggestLines
} from "./Suggest.rules.ts"
import { SuggestionStore } from "./SuggestionStore.port.ts"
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

const toJson = S.encodeEffect(S.fromJsonString(SuggestDigest))

// What the model is told. It picks and names; it is never asked to count or to rate itself.
const system = A.join(
  [
    "You help a person review a spreadsheet of inventory items. You only suggest: a person accepts or rejects every suggestion, and nothing you say is stored as an item.",
    "names: for each row in rowsWithoutName, a short name for the item taken from its description: the thing itself, in title case, without phrases like 'for general use'. Use only words the description has. Leave a row out when the description does not say what the item is.",
    "categories: for each row in rowsWithoutCategory, the one value from the categories list that fits the item's name and description. Copy it exactly as written. Leave a row out when none clearly fits.",
    "columns: for each field in fieldsWithoutColumn, the heading from unusedHeadings whose name and examples clearly hold that field. Copy the heading exactly. Leave a field out when no heading clearly fits: notes and comments are not a field.",
    "Answer only for the row numbers, fields and headings you are given."
  ],
  "\n"
)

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
 * Works out the suggestions for an import and stores nothing: the model's answer when one can be asked, the rules'
 * otherwise, each through the guard. `take` takes one call from the day's allowance and is run only when a model is
 * about to be asked; with no model nothing is taken. Whoever answered is in `answeredBy`, with the reason when it was
 * the rules.
 *
 * @category programs
 */
export const propose = Effect.fn("Suggestions.propose")(function* <R>(input: {
  readonly source: SuggestSource
  readonly fileName: string
  readonly take: Effect.Effect<AllowanceAnswer, never, R>
}): Effect.fn.Return<Proposed, never, R | Answerer> {
  const answerer = yield* Answerer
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
  const call = ModelAvailability.is.On(answerer.status) ? yield* input.take : AllowanceAnswer.cases.Taken.make({})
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
  const sent = yield* toJson(asked).pipe(ownValue("Suggestions.propose: the question to the model did not encode"))
  const answer = yield* answerer
    .ask(
      ModelQuestion.make({
        name: "suggest",
        prompt: `What is open in the file "${input.fileName}":\n${sent}`,
        system: O.some(system),
        maxOutputTokens: O.some(2000)
      }),
      SuggestAnswer
    )
    .pipe(asAgent(suggester), Effect.result)
  if (Result.isFailure(answer)) return byRules(fallback.ModelFailed.make({ kind: answer.failure.kind }))
  const { value, answeredBy } = answer.success
  const checked = guard({ source: input.source, answer: value, by: suggestedByModel(answeredBy.model) })
  return Proposed.make({
    suggestions: checked.suggestions,
    answeredBy,
    lines: suggestLines({ made: checked.suggestions, refused: checked.refused.length, asked, by: "Model" })
  })
})

/** What a request for suggestions stored, who answered, what happened in lines, and the audit line it wrote. */
class Suggested extends S.Opaque<Suggested, { readonly brand: unique symbol }>()(
  S.Struct({
    made: S.Array(Suggestion),
    answeredBy: SuggestionAnswer,
    lines: S.NonEmptyArray(SuggestionLine),
    audited: S.Option(ActivityId).pipe(
      S.annotateKey({
        description:
          'The id of the "AskedForSuggestions" line written with the suggestions; none when nothing was proposed'
      })
    )
  }).pipe($I.annotate("Suggested", { description: "Suggestions stored after answering a request." }))
) {}
declare namespace Suggested {
  export interface Encoded {
    readonly made: ReadonlyArray<Suggestion.Encoded>
    readonly answeredBy: SuggestionAnswer.Encoded
    readonly lines: readonly [SuggestionLine.Encoded, ...ReadonlyArray<SuggestionLine.Encoded>]
    readonly audited: O.Option<string>
  }
}

/**
 * Asks for suggestions for what is still open in an import and stores the ones that pass the guard, with one audit
 * line, in one batch. A row that has a suggestion keeps it, so a second request stores nothing twice. Answers what
 * this request stored, who answered, what happened in lines, and the id of the audit line when one was written (the
 * id `RecordSuggestion` is sent under, so the model records the request once).
 *
 * @category programs
 */
export const suggest = Effect.fn("Suggestions.suggest")(function* (input: {
  readonly importId: ImportId
  readonly fileName: string
  readonly source: SuggestSource
}): Effect.fn.Return<
  Suggested,
  StorageUnavailable,
  Answerer | CurrentActor | ModelAllowance | SecureRandom.SecureRandom | SuggestionStore
> {
  const actor = yield* CurrentActor
  const store = yield* SuggestionStore
  const allowance = yield* ModelAllowance
  const random = yield* SecureRandom.SecureRandom
  const proposed = yield* propose({ source: input.source, fileName: input.fileName, take: allowance.take("Suggest") })
  if (A.isReadonlyArrayEmpty(proposed.suggestions)) {
    const none: ReadonlyArray<Suggestion> = []
    return Suggested.make({ made: none, answeredBy: proposed.answeredBy, lines: proposed.lines, audited: O.none() })
  }
  const suggestions = yield* Effect.forEach(
    proposed.suggestions,
    (made) => Effect.map(random.uuidV4(), (id) => storedSuggestion({ id: SuggestionId.make(id), made })),
    { concurrency: 1 }
  )
  const id = yield* random.uuidV4()
  const createdAt = yield* DateTime.now
  const n = suggestions.length
  const who = SuggestionAnswer.match(proposed.answeredBy, {
    Model: (by) => by.model,
    Rules: () => "the rules, with no model"
  })
  const made = yield* store.store(
    StoreSuggestions.make({
      draft: input.importId,
      suggestions,
      fact: O.some(
        SuggestionAnswer.match(proposed.answeredBy, {
          Model: ({ model }) =>
            ActivityFact.cases.SuggestionsByModel.make({ fileName: input.fileName, count: n, model }),
          Rules: () => ActivityFact.cases.SuggestionsByRules.make({ fileName: input.fileName, count: n })
        })
      ),
      audit: Activity.make({
        id: ActivityId.make(id),
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorName: actor.name,
        action: "AskedForSuggestions",
        detail: `${input.fileName}: ${n} ${n === 1 ? "suggestion" : "suggestions"} for the review, answered by ${who}; nothing was changed`,
        agent: O.some(suggester.agent),
        createdAt
      })
    })
  )
  return Suggested.make({
    made,
    answeredBy: proposed.answeredBy,
    lines: proposed.lines,
    audited: O.some(ActivityId.make(id))
  })
})
