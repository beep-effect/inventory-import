/**
 * What the catalog model's `Suggester` and `SuggesterStatus` promise a suggestion pass, held by every adapter of them
 * (tests-31): the twin with no key and the scripted twin, the adapter over the `Answerer` port on each of the port's
 * twins, and the OpenRouter adapter on the driver's scripted model, or on the driver's real client over a provider
 * that returns a completion or HTTP 500.
 * Whether a model can be asked is said before a call is taken; an answer is a `SuggestAnswer`
 * with the model that gave it; and a model that cannot answer (busy, or down with a server error), or whose answer does
 * not fit, is the declared `AiUnavailable`, never a defect, so the pass answers by the rules. A bad answer may be tried
 * again, on every adapter alike. What it does not hold:
 * how many times a real provider is tried (the driver's own tests) and what a pass does with an answer (the pass's
 * tests).
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"

import { RuntimeContext } from "alchemy/RuntimeContext"

import { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { Answerer, ScriptedAnswer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { SuggestDigest } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { SuggesterOff, suggesterScripted } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { CatalogTest } from "@inventory/catalog-host/CatalogTest"
import { SuggesterViaAnswerer } from "@inventory/catalog-host/Suggester"

/** One adapter of `Suggester` and `SuggesterStatus`, by the name a failing test prints. */
interface Adapter {
  readonly name: string
  readonly layer: Layer.Layer<
    Context.Service.Identifier<typeof Suggester> | Context.Service.Identifier<typeof SuggesterStatus>
  >
}

/** What is open in a file: one row with a description and no name. */
const asked = SuggestDigest.make({
  rowsWithoutName: [{ rowNumber: 2, sku: "HBM-0008", description: "Hex bolt M8, zinc plated", category: "" }],
  rowsWithoutCategory: [],
  categories: [],
  fieldsWithoutColumn: [],
  unusedHeadings: []
})

/** An answer that fits `SuggestAnswer`, as a model sends it. */
const fits = { names: [{ rowNumber: 2, name: "Hex Bolt M8" }], categories: [], columns: [] }
/** An answer that does not fit: the names are a sentence, not a list. */
const unfit = { names: "Hex Bolt M8", categories: [], columns: [] }
/** The same two answers as the text a provider sends. */
const fitsText = '{"names":[{"rowNumber":2,"name":"Hex Bolt M8"}],"categories":[],"columns":[]}'
const unfitText = '{"names":"Hex Bolt M8","categories":[],"columns":[]}'

const status = SuggesterStatus.pipe(Effect.flatMap((model) => model.status()))
const ask = Suggester.pipe(Effect.flatMap((model) => model.suggest({ fileName: "items.csv", asked })))
/** How the model failed to answer: a defect fails the test, since only the declared error is flipped. */
const trouble = Effect.flip(ask)

const scriptedWith = (answer: ScriptedAnswer) => ({ model: "scripted/twin", answers: [answer] })
const answer = (value: unknown): ScriptedAnswer => ScriptedAnswer.cases.Answer.make({ value })
const busy = ScriptedAnswer.cases.Trouble.make({ trouble: "Busy", retryable: true })
const down = ScriptedAnswer.cases.Trouble.make({ trouble: "Down", retryable: true })

const withNoModel: ReadonlyArray<Adapter> = [
  { name: "the twin with no key", layer: SuggesterOff },
  { name: "the Answerer port's twin with no model", layer: SuggesterViaAnswerer.pipe(Layer.provide(Answerer.off)) },
  { name: "OpenRouter with no key", layer: CatalogTest.suggesterNoKey }
]

/** The two scripted twins, the catalog's own and the `Answerer` port's, each giving `scripted` to the question. */
const twinsGiving = (scripted: ScriptedAnswer): ReadonlyArray<Adapter> => [
  { name: "the scripted twin", layer: suggesterScripted(scriptedWith(scripted)) },
  {
    name: "the Answerer port's scripted twin",
    layer: SuggesterViaAnswerer.pipe(Layer.provide(Answerer.scripted(scriptedWith(scripted))))
  }
]

const answering: ReadonlyArray<Adapter> = [
  ...twinsGiving(answer(fits)),
  { name: "OpenRouter", layer: CatalogTest.suggesterAnswering(fitsText) },
  { name: "OpenRouter over HTTP", layer: CatalogTest.suggesterHttpAnswering(fitsText) }
]

// A twin scripted to fail as a bad answer that may not be tried again is still told it may: the rule is the contract's.
const badAnswerNotRetryable = ScriptedAnswer.cases.Trouble.make({ trouble: "BadAnswer", retryable: false })

const answeringUnfit: ReadonlyArray<Adapter> = [
  ...twinsGiving(answer(unfit)),
  ...A.map(twinsGiving(badAnswerNotRetryable), (twin) => ({
    name: `${twin.name} scripted with a bad answer not to be tried again`,
    layer: twin.layer
  })),
  { name: "OpenRouter", layer: CatalogTest.suggesterAnswering(unfitText) },
  { name: "OpenRouter over HTTP", layer: CatalogTest.suggesterHttpAnswering(unfitText) }
]

/** The adapter with what a declared system's operation requires of a plain test. */
const running = (adapter: Adapter) => Layer.merge(adapter.layer, RuntimeContext.phantom)

const busyModel: ReadonlyArray<Adapter> = [
  ...twinsGiving(busy),
  { name: "OpenRouter", layer: CatalogTest.suggesterBusy }
]

// A server error is the one trouble a provider over HTTP is given here: the twins say it as they are scripted to.
const downModel: ReadonlyArray<Adapter> = [
  ...twinsGiving(down),
  { name: "OpenRouter over HTTP answering 500", layer: CatalogTest.suggesterServerError }
]

for (const adapter of withNoModel) {
  layer(running(adapter))(`with no model to ask: ${adapter.name}`, (it) => {
    it.effect("says no key before a call is taken, and asked anyway fails as no key", () =>
      Effect.all({ status, trouble }, { concurrency: 1 }).pipe(
        Effect.map((seen) =>
          expect([
            seen.status.availability,
            AiUnavailable.is(seen.trouble),
            seen.trouble.kind,
            seen.trouble.retryable
          ]).toEqual(["NoKey", true, "NoKey", false])
        )
      )
    )
  })
}

for (const adapter of answering) {
  layer(running(adapter))(`with a model that answers: ${adapter.name}`, (it) => {
    it.effect("says a model can be asked, and answers a SuggestAnswer with the model named", () =>
      Effect.all({ status, answered: ask }, { concurrency: 1 }).pipe(
        Effect.map((seen) =>
          expect([
            seen.status.availability,
            seen.answered.value,
            seen.answered.answeredBy.provider,
            Str.isNonEmpty(seen.answered.answeredBy.model),
            seen.answered.answeredBy.fallback
          ]).toEqual(["On", SuggestAnswer.make(fits), "OpenRouter", true, false])
        )
      )
    )
  })
}

for (const adapter of answeringUnfit) {
  layer(running(adapter))(`with a model whose answer does not fit: ${adapter.name}`, (it) => {
    it.effect("fails as a bad answer, to be tried again, with nothing of the answer passed on", () =>
      trouble.pipe(
        Effect.map((error) =>
          expect([AiUnavailable.is(error), error.kind, error.retryable]).toEqual([true, "BadAnswer", true])
        )
      )
    )
  })
}

for (const [what, kind, adapters] of [
  ["busy", "Busy", busyModel],
  ["down", "Down", downModel]
] as const) {
  for (const adapter of adapters) {
    layer(running(adapter))(`with a model that is ${what}: ${adapter.name}`, (it) => {
      it.effect(`fails as ${what}, to be tried again`, () =>
        trouble.pipe(
          Effect.map((error) =>
            expect([AiUnavailable.is(error), error.kind, error.retryable]).toEqual([true, kind, true])
          )
        )
      )
    })
  }
}
