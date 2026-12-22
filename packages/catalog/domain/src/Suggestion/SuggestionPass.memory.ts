/**
 * What a suggestion pass calls, in memory: a model with no key, a scripted model, an allowance that always has a
 * call, and a suggestion store that keeps its rows where the draft's twin reads them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestionPlace } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { CallAllowance } from "../Answer/CallAllowance.external.ts"
import type { ModelAnswered } from "../Answer/ModelAnswer.rules.ts"
import { AllowanceAnswer } from "../Answer/values/AllowanceAnswer.value.ts"
import { ScriptedAnswer } from "../Answer/values/ScriptedAnswer.value.ts"
import type { DraftRowsState } from "../Draft/DraftStore.memory.ts"
import { DraftRowsMemory } from "../Draft/DraftStore.memory.ts"
import type { TeamChannel } from "../Import/TeamChannel.external.ts"
import { TeamChannelUnset } from "../Import/TeamChannel.memory.ts"
import type { TeamChannelSetting } from "../Import/TeamChannelSetting.port.ts"
import { Decider } from "./Decider.external.ts"
import { DeciderStatus } from "./DeciderStatus.external.ts"
import { Suggester } from "./Suggester.external.ts"
import { SuggesterStatus } from "./SuggesterStatus.external.ts"
import type { SuggestionStoreShape } from "./SuggestionStore.port.ts"
import { SuggestionStore } from "./SuggestionStore.port.ts"
import type { StoreSuggestions } from "./values/StoreSuggestions.value.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"

/**
 * `Decider` and `DeciderStatus` with no key set: the scorer cannot be asked, so a pass takes no scoring call.
 *
 * @see {@link Decider} for the scoring contract
 * @category layers
 */
export const DeciderOff: Layer.Layer<
  Context.Service.Identifier<typeof Decider> | Context.Service.Identifier<typeof DeciderStatus>
> = Layer.merge(
  Decider.toLayer(Effect.succeed({ score: () => Effect.fail(aiUnavailable({ kind: "NoKey", retryable: false })) })),
  DeciderStatus.toLayer(Effect.succeed({ status: () => Effect.succeed({ availability: "NoKey" as const }) }))
)

/**
 * `Suggester` and `SuggesterStatus` with no key set: no model can be asked, so the rules answer and no call is taken.
 *
 * @category layers
 */
export const SuggesterOff: Layer.Layer<
  Context.Service.Identifier<typeof Suggester> | Context.Service.Identifier<typeof SuggesterStatus>
> = Layer.merge(
  Suggester.toLayer(Effect.succeed({ suggest: () => Effect.fail(aiUnavailable({ kind: "NoKey", retryable: false })) })),
  SuggesterStatus.toLayer(Effect.succeed({ status: () => Effect.succeed({ availability: "NoKey" as const }) }))
)

/**
 * `Suggester` answering from a script, one entry a call, in order; a call past the script's end finds the model down.
 * `SuggesterStatus` says a model can be asked.
 *
 * **Details**
 *
 * An entry is an answer as the model would send it, held to `SuggestAnswer` as an adapter holds a real one (a value
 * that does not fit is a `BadAnswer`), or a trouble to fail with.
 *
 * @category layers
 */
export const suggesterScripted = (input: {
  readonly model: string
  readonly answers: ReadonlyArray<ScriptedAnswer>
}): Layer.Layer<Context.Service.Identifier<typeof Suggester> | Context.Service.Identifier<typeof SuggesterStatus>> =>
  Layer.merge(
    SuggesterStatus.toLayer(Effect.succeed({ status: () => Effect.succeed({ availability: "On" as const }) })),
    Suggester.toLayer(
      Effect.gen(function* () {
        const left = yield* Ref.make(input.answers)
        const suggest = Effect.fnUntraced(function* (): Effect.fn.Return<ModelAnswered<SuggestAnswer>, AiUnavailable> {
          const script = yield* Ref.getAndUpdate(left, (answers) => A.drop(answers, 1))
          const next = yield* Effect.fromOption(A.head(script)).pipe(
            Effect.mapError(() => aiUnavailable({ kind: "Down", retryable: true }))
          )
          if (ScriptedAnswer.guards.Trouble(next)) {
            return yield* aiUnavailable({ kind: next.trouble, retryable: next.retryable })
          }
          const value = yield* S.decodeUnknownEffect(SuggestAnswer)(next.value).pipe(
            Effect.mapError(() => aiUnavailable({ kind: "BadAnswer", retryable: true }))
          )
          return {
            value,
            answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: input.model, fallback: false })
          }
        })
        return { suggest }
      })
    )
  )

/**
 * `CallAllowance` with a call always left: every take is taken.
 *
 * @category layers
 */
export const CallAllowanceTaken = CallAllowance.toLayer(
  Effect.succeed({ take: () => Effect.succeed(AllowanceAnswer.cases.Taken.make({})) })
)

/**
 * `SuggestionStore` in memory, keeping its rows where the draft's twin reads what a review is compared against.
 *
 * **Details**
 *
 * A suggestion is kept only for an import the test gave a file for, and only where its place has none yet, as the
 * table keeps one a place. It reads no organization: a test of tenancy runs on the database.
 *
 * @category layers
 */
export const SuggestionStoreOnDrafts: Layer.Layer<SuggestionStore, never, DraftRowsMemory> = Layer.effect(
  SuggestionStore,
  Effect.gen(function* () {
    const { ref } = yield* DraftRowsMemory
    const list: SuggestionStoreShape["list"] = dual(
      2,
      Effect.fnUntraced(function* (
        self: ImportId,
        _organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
        const state = yield* Ref.get(ref)
        return state.compared.pipe(
          HashMap.get(self),
          O.match({ onNone: A.empty<Suggestion>, onSome: (held) => held.suggestions })
        )
      })
    )
    const store: SuggestionStoreShape["store"] = Effect.fnUntraced(function* (
      write: StoreSuggestions
    ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
      return yield* Ref.modify(ref, (state): readonly [ReadonlyArray<Suggestion>, DraftRowsState] => {
        const held = HashMap.get(state.compared, write.draft)
        if (O.isNone(held)) return [[], state]
        const kept = held.value.suggestions
        const made = A.dedupeWith(
          A.filter(
            write.suggestions,
            (suggestion) => !A.some(kept, (old) => suggestionPlace(old) === suggestionPlace(suggestion))
          ),
          (first: Suggestion, next: Suggestion) => suggestionPlace(first) === suggestionPlace(next)
        )
        const next = Struct.assign(held.value, { suggestions: A.appendAll(kept, made) })
        return [made, Struct.assign(state, { compared: HashMap.set(state.compared, write.draft, next) })]
      })
    })
    return SuggestionStore.of({ list, store })
  })
)

/**
 * The catalog's external systems and suggestion store for a model run in memory.
 *
 * **Details**
 *
 * The suggester and scorer have no key, a call is always available, suggestions are kept with the draft, and team notices are off.
 *
 * @category layers
 */
export const suggestionPassMemory: Layer.Layer<
  | SuggestionStore
  | Context.Service.Identifier<typeof Suggester>
  | Context.Service.Identifier<typeof SuggesterStatus>
  | Context.Service.Identifier<typeof Decider>
  | Context.Service.Identifier<typeof DeciderStatus>
  | Context.Service.Identifier<typeof CallAllowance>
  | Context.Service.Identifier<typeof TeamChannel>
  | TeamChannelSetting,
  never,
  DraftRowsMemory
> = Layer.mergeAll(SuggesterOff, DeciderOff, CallAllowanceTaken, SuggestionStoreOnDrafts, TeamChannelUnset)

/**
 * A suggestion pass over its own draft state in memory.
 *
 * @see {@link suggestionPassMemory} for the suggestion and scoring dependencies
 *
 * @category layers
 */
export const suggestionPassTwins: Layer.Layer<
  | SuggestionStore
  | Context.Service.Identifier<typeof Suggester>
  | Context.Service.Identifier<typeof SuggesterStatus>
  | Context.Service.Identifier<typeof Decider>
  | Context.Service.Identifier<typeof DeciderStatus>
  | Context.Service.Identifier<typeof CallAllowance>
  | Context.Service.Identifier<typeof TeamChannel>
  | TeamChannelSetting
> = suggestionPassMemory.pipe(Layer.provide(DraftRowsMemory.layer))
