/**
 * The Result step says that a long wait is a problem on our side once the model says, an hour or more after the
 * confirm, that the items are still being written; an answer of before the hour never says it, nor does a confirm whose
 * moment is not known.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as React from "react"
import { vi } from "vitest"

import { writing } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { ResultAnswer, resultAnswerOf, writingLongOf } from "@inventory/catalog-web/Result/ResultRead.atoms"
import { ResultWriting } from "@inventory/catalog-web/Result/ResultWriting.component"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"
import type { ResultModel } from "../support/resultModel.ts"
import { resultModelWith } from "../support/resultModel.ts"

// The page's header reads the sidebar's cookie and how much room the page has.
vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})

const said =
  "This is taking longer than it should because of a problem on our side. It goes on by itself and none of your items are lost."

type Counts = ReturnType<ResultModel["client"]["ImportResultCounts"]>

const timedOut: Counts = Effect.fail(
  Domain.ConsistencyTimeout.make({ stream: `Import/${importId}`, version: 4, view: "DraftRows", key: importId })
)

/** A page whose model answers `answers` now, the Result step as it is drawn, and a way to open and leave the step. */
const stepWith = Effect.fnUntraced(function* (first: Counts): Effect.fn.Return<
  {
    readonly answers: MutableRef.MutableRef<Counts>
    readonly open: () => () => void
    readonly drawn: Effect.Effect<string, RenderFailed | RenderBodyFailed>
    readonly registry: AtomRegistry.AtomRegistry
  },
  never,
  Scope.Scope
> {
  const answers = MutableRef.make(first)
  const model = yield* resultModelWith({ counts: Effect.suspend(() => MutableRef.get(answers)), pages: [] })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    model: O.some(model.client),
    endpoints: { imports: { get: () => Effect.succeed(viewAt({ revision: 4, status: "Imported" })) } }
  })
  const drawn = Effect.suspend(() => {
    const confirmed = registry.get(resultAnswerOf(importId)).pipe(
      AsyncResult.value,
      O.filter(ResultAnswer.$is("Writing")),
      O.flatMap((answer) => answer.confirmed)
    )
    return rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(ResultWriting, { importId, fileName: "items.csv", confirmed })
      )
    )
  })
  return { answers, open: () => registry.mount(resultAnswerOf(importId)), drawn, registry }
})

/** The model's answer that the items of a confirm made now are being written. */
const writingNow = DateTime.now.pipe(
  Effect.map((importedAt): Counts => Effect.succeed(writing({ importedBy: "Dana Whitfield", importedAt })))
)

it.effect(
  "an open step turns to whose problem the wait is once the model says so an hour after the confirm, and stays there",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const answer = yield* writingNow
    const { drawn, open, registry } = yield* stepWith(answer)
    open()
    yield* settle
    const seen = MutableRef.make<ReadonlyArray<boolean>>([])
    registry.subscribe(writingLongOf(importId), (long) => MutableRef.update(seen, (before) => [...before, long]), {
      immediate: true
    })
    yield* TestClock.adjust("59 minutes")
    yield* settle
    const withinTheHour = yield* drawn
    expect(withinTheHour).toContain("The items from items.csv are being written.")
    expect(withinTheHour).not.toContain(said)
    yield* TestClock.adjust("2 minutes")
    yield* settle
    const afterAnHour = yield* drawn
    expect(afterAnHour).toContain("The items from items.csv are being written.")
    expect(afterAnHour).toContain(said)
    // Asked again and again meanwhile, it is said once and never taken back.
    for (const _ of A.range(1, 5)) {
      yield* TestClock.adjust("2 seconds")
      yield* settle
    }
    expect(MutableRef.get(seen)).toEqual([false, true])
  })
)

it.effect(
  "a step opened again after the hour says nothing from an answer of before it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const answer = yield* writingNow
    const { answers, drawn, open } = yield* stepWith(answer)
    const leave = open()
    yield* settle
    leave()
    MutableRef.set(answers, Effect.never)
    yield* TestClock.adjust("90 minutes")
    yield* settle
    open()
    yield* settle
    const opened = yield* drawn
    expect(opened).toContain("Dana Whitfield")
    expect(opened).not.toContain(said)
    // The model is asked, and has not answered.
    yield* TestClock.adjust("10 seconds")
    yield* settle
    const asked = yield* drawn
    expect(asked).not.toContain(said)
  })
)

it.effect(
  "a wait of the model that runs out after the hour says it too, of the confirm the model named before",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const answer = yield* writingNow
    const { answers, drawn, open } = yield* stepWith(answer)
    open()
    yield* settle
    MutableRef.set(answers, timedOut)
    yield* TestClock.adjust("59 minutes")
    yield* settle
    const withinTheHour = yield* drawn
    expect(withinTheHour).not.toContain(said)
    yield* TestClock.adjust("2 minutes")
    yield* settle
    const afterAnHour = yield* drawn
    expect(afterAnHour).toContain("Dana Whitfield")
    expect(afterAnHour).toContain(said)
  })
)

it.effect(
  "items confirmed at a moment the page does not know never say it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const { drawn, open } = yield* stepWith(timedOut)
    open()
    yield* settle
    yield* TestClock.adjust("3 hours")
    yield* settle
    const page = yield* drawn
    expect(page).toContain("The items from items.csv are being written.")
    expect(page).not.toContain(said)
  })
)
