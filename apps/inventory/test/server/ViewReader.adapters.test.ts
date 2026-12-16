/**
 * What the table assistant's `ViewReader` promises `answerView`, held by every adapter of it: the adapter over the
 * `Answerer` port on each of the port's twins, and the OpenRouter adapter on the driver's scripted model. Whether a
 * model can be asked is said before a call is taken; a request is read as a `ViewCommand` with the model that gave
 * it; and a model that cannot answer, or whose answer does not fit, is the declared `AiUnavailable`, never a defect,
 * so the assistant answers by the rules. What it does not hold: how many times a real provider is tried (the driver's own
 * tests) and what the assistant does with an answer (`Endpoints.test.ts` in the catalog's domain).
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { AiUnavailable, modelSentences } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { Answerer, ScriptedAnswer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { ViewReaderViaAnswerer } from "@inventory/catalog-domain/Assistant/ViewReader.memory"
import { ViewReader } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { CatalogTest } from "@inventory/catalog-host/CatalogTest"
import { ViewReaderOpenRouter } from "@inventory/catalog-host/ViewReader"

/** One adapter of `ViewReader`, by the name a failing test prints. */
interface Adapter {
  readonly name: string
  readonly layer: Layer.Layer<ViewReader>
}

/** An answer that fits `ViewCommand`, as a model sends it. */
const fits = { changes: [{ kind: "Sort", column: "name", direction: "Desc" }], cannot: "" }
/** An answer that does not fit: the changes are a sentence, not a list. */
const unfit = { changes: "sort by name, newest first", cannot: "" }
/** The same two answers as the text a provider sends. */
const fitsText = '{"changes":[{"kind":"Sort","column":"name","direction":"Desc"}],"cannot":""}'
const unfitText = '{"changes":"sort by name, newest first","cannot":""}'

/** One request for a view, of a table with one column. */
const request = ViewRequest.make({
  prompt: "sort by name descending",
  table: "Items",
  columns: [
    CatalogColumn.make({
      id: "name",
      label: "Name",
      type: "Text",
      sortable: true,
      hideable: false,
      operators: ["iLike"],
      values: []
    })
  ],
  searchable: false
})

/** `ViewReader` over the `Answerer` port's twin answering one question with `scripted`. */
const overScripted = (scripted: ScriptedAnswer) =>
  ViewReaderViaAnswerer.pipe(Layer.provide(Answerer.scripted({ model: "scripted/twin", answers: A.of(scripted) })))

/** `ViewReaderOpenRouter` over the driver's scripted model sending `text` to every try, with no wait between tries. */
const overOpenRouter = (text: string) =>
  ViewReaderOpenRouter.pipe(
    Layer.provide(
      OpenRouterTest.scripted([{ text, modelId: O.none() }], {
        model: CatalogTest.suggesterModel,
        fallbackModels: [],
        policy: ModelPolicy.make({ backoff: Duration.zero })
      }).layer
    )
  )

const withNoModel: ReadonlyArray<Adapter> = [
  { name: "the Answerer port's twin with no model", layer: ViewReaderViaAnswerer.pipe(Layer.provide(Answerer.off)) },
  {
    name: "OpenRouter with no key",
    layer: ViewReaderOpenRouter.pipe(Layer.provide(OpenRouterTest.off("NoKey", CatalogTest.suggesterModel)))
  }
]

const answering: ReadonlyArray<Adapter> = [
  { name: "the Answerer port's scripted twin", layer: overScripted(ScriptedAnswer.cases.Answer.make({ value: fits })) },
  { name: "OpenRouter", layer: overOpenRouter(fitsText) }
]

const answeringUnfit: ReadonlyArray<Adapter> = [
  {
    name: "the Answerer port's scripted twin",
    layer: overScripted(ScriptedAnswer.cases.Answer.make({ value: unfit }))
  },
  {
    name: "the Answerer port's scripted twin scripted with a bad answer not to be tried again",
    layer: overScripted(ScriptedAnswer.cases.Trouble.make({ trouble: "BadAnswer", retryable: false }))
  },
  { name: "OpenRouter", layer: overOpenRouter(unfitText) }
]

/**
 * How the model failed to answer: a defect fails the test, since only the declared error is flipped. A read that
 * answered fails the test with its answer.
 */
const trouble = ViewReader.pipe(Effect.flatMap((reader) => Effect.flip(reader.read(request))))

for (const adapter of withNoModel) {
  layer(adapter.layer)(`ViewReader with no model to ask: ${adapter.name}`, (it) => {
    it.effect(
      "says no key before a call is taken, and a read anyway fails, typed, as no key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<typeof trouble>, ViewReader> {
        const reader = yield* ViewReader
        const failure = yield* trouble
        expect({ availability: reader.status, kind: failure.kind, retryable: failure.retryable }).toEqual({
          availability: "NoKey",
          kind: "NoKey",
          retryable: false
        })
      })
    )
  })
}

for (const adapter of answering) {
  layer(adapter.layer)(`ViewReader with a model that answers: ${adapter.name}`, (it) => {
    it.effect(
      "says a model can be asked, and reads the words as a ViewCommand with the model named",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable, ViewReader> {
        const reader = yield* ViewReader
        const { command, answeredBy } = yield* reader.read(request)
        assertSuccess(ViewCommand.decodeUnknownResult(fits), command)
        expect({
          availability: reader.status,
          provider: answeredBy.provider,
          named: Str.isNonEmpty(answeredBy.model),
          fallback: answeredBy.fallback
        }).toEqual({ availability: "On", provider: "OpenRouter", named: true, fallback: false })
      })
    )
  })
}

for (const adapter of answeringUnfit) {
  layer(adapter.layer)(`ViewReader with a model whose answer does not fit: ${adapter.name}`, (it) => {
    it.effect(
      "fails, typed, as AiUnavailable with a bad answer to be tried again, never a defect, and passes nothing of the answer on",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<typeof trouble>, ViewReader> {
        const failure = yield* trouble
        expect({
          declared: AiUnavailable.is(failure),
          kind: failure.kind,
          retryable: failure.retryable,
          reason: failure.reason
        }).toEqual({ declared: true, kind: "BadAnswer", retryable: true, reason: modelSentences.BadAnswer })
      })
    )
  })
}

layer(overScripted(ScriptedAnswer.cases.Trouble.make({ trouble: "Busy", retryable: true })))(
  "ViewReader with a model that is busy: the Answerer port's scripted twin",
  (it) => {
    it.effect(
      "fails, typed, as busy, to be tried again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<typeof trouble>, ViewReader> {
        const failure = yield* trouble
        expect({ kind: failure.kind, retryable: failure.retryable }).toEqual({ kind: "Busy", retryable: true })
      })
    )
  }
)
