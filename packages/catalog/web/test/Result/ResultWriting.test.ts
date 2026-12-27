/**
 * The Result step says that a long wait is a problem on our side once the items are being written for an hour, by the
 * clock alone, and says nothing of it where the moment of the confirm is not known.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import * as React from "react"
import { vi } from "vitest"

import { writingLongOf } from "@inventory/catalog-web/Result/ResultRead.atoms"
import type { ResultWritingProps } from "@inventory/catalog-web/Result/ResultWriting.component"
import { ResultWriting } from "@inventory/catalog-web/Result/ResultWriting.component"
import { settle } from "@inventory/client/TestWorld"

import { registryOnTestClock, registryStart } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

// The page's header reads the sidebar's cookie and how much room the page has.
vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})

const said =
  "This is taking longer than it should because of a problem on our side. It goes on by itself and none of your items are lost."

/** The step as it is drawn now, for items confirmed at a known moment or at none. */
const drawnPage = Effect.gen(function* () {
  const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
  yield* settle
  const drawn = (confirmed: ResultWritingProps["confirmed"]) =>
    rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(ResultWriting, { fileName: "items.csv", confirmed })
      )
    )
  return { registry, drawn }
})

it.effect(
  "items being written say whose problem the wait is 61 minutes after the confirm, and not at 59",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const importedAt = yield* DateTime.now
    const confirmed = O.some({ importedBy: "Dana Whitfield", importedAt })
    const { drawn } = yield* drawnPage
    yield* TestClock.adjust("59 minutes")
    const withinTheHour = yield* drawn(confirmed)
    expect(withinTheHour).toContain("The items from items.csv are being written.")
    expect(withinTheHour).not.toContain(said)
    yield* TestClock.adjust("2 minutes")
    const afterAnHour = yield* drawn(confirmed)
    expect(afterAnHour).toContain("The items from items.csv are being written.")
    expect(afterAnHour).toContain(said)
  })
)

it.effect(
  "items confirmed at a moment the page does not know never say it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const { drawn } = yield* drawnPage
    yield* TestClock.adjust("3 hours")
    const page = yield* drawn(O.none())
    expect(page).toContain("The items from items.csv are being written.")
    expect(page).not.toContain(said)
  })
)

it.effect(
  "an open page turns to it by the clock, once, with no answer of the server",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const confirmedAt = yield* DateTime.now.pipe(Effect.map(DateTime.toEpochMillis))
    const { registry } = yield* drawnPage
    const seen = MutableRef.make<ReadonlyArray<boolean>>([])
    registry.subscribe(writingLongOf(confirmedAt), (long) => MutableRef.update(seen, (before) => [...before, long]), {
      immediate: true
    })
    yield* TestClock.adjust("59 minutes")
    yield* settle
    expect(MutableRef.get(seen)).toEqual([false])
    yield* TestClock.adjust("2 minutes")
    yield* settle
    expect(MutableRef.get(seen)).toEqual([false, true])
    yield* TestClock.adjust("1 hour")
    yield* settle
    expect(MutableRef.get(seen)).toEqual([false, true])
  })
)
