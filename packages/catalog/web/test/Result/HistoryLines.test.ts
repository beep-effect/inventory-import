/**
 * The import's history on the Result step: the words of a confirm's and a take-back's line, their order, the presses
 * that give none, no list for a single line, and the drawn list following the model's history stream.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ResultNotices } from "@inventory/catalog-web/Result/ResultNotices.component"
import type { HistoryEntry } from "@inventory/catalog-web/Result/ResultStep.rules"
import { historyLines, historyShown } from "@inventory/catalog-web/Result/ResultStep.rules"
import { settle } from "@inventory/client/TestWorld"
import { whenShort } from "@inventory/ui/Dates.rules"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { ResultModel } from "../support/resultModel.ts"
import { noModelRecord } from "../support/resultModel.ts"

vi.hoisted(() => {
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
})
afterAll(() => vi.unstubAllGlobals())

const confirmedAt = DateTime.makeUnsafe("2026-11-19T09:15:00.000Z")
const takenBackAt = DateTime.makeUnsafe("2026-11-20T16:40:00.000Z")
const now = DateTime.makeUnsafe("2026-11-20T18:00:00.000Z")

const who = { organizationId: "org_prairie", by: "mem_dana", byName: "Dana Whitfield" }
const counts = { created: 155, updated: 0, already: 0, notImported: 45 }

const Entry = Data.taggedEnum<HistoryEntry>()
const confirmPressed = Entry.ImportHistoryConfirmPressed({ ...who, plan: "confirm-1", ...counts })
const confirmed = Entry.ImportHistoryConfirmed({ ...who, plan: "confirm-1", at: confirmedAt, ...counts })
const takeBackPressed = Entry.ImportHistoryTakeBackPressed({ ...who, byName: "Marcus Bell", change: 5 })
const takenBack = Entry.ImportHistoryTakenBack({
  ...who,
  byName: "Marcus Bell",
  change: 5,
  at: takenBackAt,
  removed: 155,
  restored: 0,
  kept: 0
})

const confirmedWords = `Imported 155 items, Dana Whitfield, ${whenShort(confirmedAt, now)}`
const takenBackWords = `Took back 155 items, Marcus Bell, ${whenShort(takenBackAt, now)}`

const textsOf = (entries: ReadonlyArray<HistoryEntry>) => A.map(historyLines({ entries, now }), (line) => line.text)

describe("historyLines", () => {
  it("gives a line for the confirm and one for the take-back, oldest first, and none for the two presses", () => {
    expect(historyLines({ entries: [confirmPressed, confirmed, takeBackPressed, takenBack], now })).toEqual([
      { key: "confirm:confirm-1", text: confirmedWords },
      { key: "take-back:5", text: takenBackWords }
    ])
  })

  it("says how many items a confirm updated and a take-back restored and kept, only where there are some", () => {
    expect(
      textsOf([
        Struct.assign(confirmed, { created: 1, updated: 3 }),
        Struct.assign(takenBack, { removed: 1, restored: 2, kept: 4 })
      ])
    ).toEqual([
      `Imported 1 item, updated 3, Dana Whitfield, ${whenShort(confirmedAt, now)}`,
      `Took back 1 item, restored 2, kept 4, Marcus Bell, ${whenShort(takenBackAt, now)}`
    ])
  })
})

describe("historyShown", () => {
  it("draws no list for an import confirmed once, and one from the second line on", () => {
    const shown = (entries: ReadonlyArray<HistoryEntry>) => historyShown(historyLines({ entries, now }))
    expect(shown([])).toBe(false)
    expect(shown([confirmPressed, confirmed, takeBackPressed])).toBe(false)
    expect(shown([confirmed, takenBack])).toBe(true)
  })
})

/** The entry an event is once stored: its envelope says it is the `index + 1`th of the import. */
const entriesOf = A.map((event: HistoryEntry, index) => ({
  event,
  envelope: {
    id: importId,
    stream: `ImportHistory/${importId}`,
    seq: index + 1,
    at: confirmedAt,
    commandId: `press-${index}`,
    correlationId: `press-${index}`
  }
}))

type HistoryStream = {
  readonly model: ResultModel["client"]
  readonly append: (entries: ReadonlyArray<HistoryEntry>) => Effect.Effect<void>
}

/** A history stream that a test appends to: each append is stored first, then pushed to whoever watches. */
const historyStream = Effect.fnUntraced(function* (
  first: ReadonlyArray<HistoryEntry>
): Effect.fn.Return<HistoryStream, never, Scope.Scope> {
  const { client } = yield* noModelRecord
  const stored = MutableRef.make(first)
  const pushes = yield* Queue.unbounded<void>()
  const entries = Effect.sync(() => stored.pipe(MutableRef.get, entriesOf))
  // The step lists the entries again at each push and reads nothing from the pushed frame, so this one names none.
  const frame = { state: null, cursor: 0, position: null }
  const pushed = Stream.fromQueue(pushes).pipe(Stream.map(() => frame))
  return {
    model: {
      ...client,
      ImportHistory: {
        ...client.ImportHistory,
        watch: () => Stream.succeed(frame).pipe(Stream.concat(pushed)),
        list: () => Effect.map(entries, (held) => ({ entries: held, cursor: null }))
      }
    },
    append: Effect.fnUntraced(function* (more: ReadonlyArray<HistoryEntry>): Effect.fn.Return<void> {
      MutableRef.update(stored, A.appendAll(more))
      yield* Queue.offer(pushes, undefined)
    })
  }
})

const result = ImportResult.make({
  importedBy: "Dana Whitfield",
  importedAt: confirmedAt,
  created: 0,
  updated: 0,
  already: 0,
  notImported: 0,
  takenBack: 0,
  fixed: { rows: 0, cells: 0 },
  rows: []
})

it.effect(
  "an open Result step draws the history once a take-back's line is appended to the stream, each line once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const history = yield* historyStream([confirmPressed, confirmed])
    const registry = yield* registryOnTestClock({
      ...registryStart,
      model: O.some(history.model),
      watchedOn: O.some(history.model),
      endpoints: {}
    })
    const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        ReactDOM.flushSync(() => root.unmount())
        document.body.replaceChildren()
      })
    )
    const view = viewAt({ change: 4, status: "Imported" })
    const notices = React.createElement(ResultNotices, { view, result, offered: false, availability: "Ready" })
    ReactDOM.flushSync(() => root.render(React.createElement(RegistryContext.Provider, { value: registry }, notices)))
    const drawn = Effect.gen(function* () {
      yield* settle
      ReactDOM.flushSync(() => {})
      const lines = document.querySelectorAll("ol[aria-label='History of this import'] > li")
      return A.map(A.fromIterable(lines), (line) => line.textContent)
    })
    const confirmedOnly = yield* drawn
    expect(confirmedOnly).toEqual([])
    yield* history.append([takeBackPressed, takenBack])
    const withTakeBack = yield* drawn
    expect(withTakeBack).toEqual([
      expect.stringMatching(/^Imported 155 items, Dana Whitfield, /),
      expect.stringMatching(/^Then: Took back 155 items, Marcus Bell, /)
    ])
  })
)
