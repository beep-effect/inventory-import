/**
 * The rule that tells an import's history from the model's rows of its confirms (`storedHistoryOf`). The one thing not
 * to break: a take-back of several confirms is told once with its walk's own numbers, never their sum.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { ConfirmRead } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { storedHistoryOf } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"

const minute = (minutes: number) => DateTime.makeUnsafe(minutes * 60_000)

/** What the walk of a take-back writes on every confirm it reversed: its whole totals. */
const totals = TakeBackCounts.make({ removed: 5, restored: 2, kept: 1 })

/** A confirm recorded at `at`, with the take-back `back` that reversed it, if one did. */
const read = (of: {
  readonly confirm: string
  readonly at: number
  readonly back: O.Option<{ readonly id: string; readonly at: number }>
}): ConfirmRead => ({
  confirmed: StoredEvent.cases.Confirmed.make({
    confirm: of.confirm,
    by: "Ana",
    at: minute(of.at),
    counts: O.none(),
    writtenAt: O.none()
  }),
  takenBack: O.map(of.back, ({ id, at }) =>
    StoredEvent.cases.TakenBack.make({
      takeBack: id,
      confirm: of.confirm,
      by: "Ana",
      at: minute(at),
      counts: O.some(totals),
      finishedAt: O.none()
    })
  )
})

/** What each event is, and the confirm it names. */
const said = A.map((event: StoredEvent) => [event._tag, event.confirm] as const)

describe("an import's history from its confirms' rows", () => {
  it("tells one take-back of two confirms once, with the walk's own numbers", () => {
    const back = O.some({ id: "back", at: 3 })
    const events = storedHistoryOf([read({ confirm: "b", at: 2, back }), read({ confirm: "a", at: 1, back })])
    expect(said(events)).toEqual([
      ["Confirmed", "a"],
      ["Confirmed", "b"],
      ["TakenBack", "a"]
    ])
    expect(A.map(A.filter(events, StoredEvent.guards.TakenBack), ({ counts }) => counts)).toEqual([O.some(totals)])
  })

  it("keeps two take-backs apart, each where it happened between the confirms", () => {
    const events = storedHistoryOf([
      read({ confirm: "b", at: 3, back: O.some({ id: "second", at: 4 }) }),
      read({ confirm: "a", at: 1, back: O.some({ id: "first", at: 2 }) })
    ])
    expect(said(events)).toEqual([
      ["Confirmed", "a"],
      ["TakenBack", "a"],
      ["Confirmed", "b"],
      ["TakenBack", "b"]
    ])
  })

  it("keeps two confirms of one moment in the order they were recorded, whatever their ids", () => {
    const events = storedHistoryOf([
      read({ confirm: "b", at: 1, back: O.none() }),
      read({ confirm: "a", at: 1, back: O.none() })
    ])
    expect(said(events)).toEqual([
      ["Confirmed", "b"],
      ["Confirmed", "a"]
    ])
  })
})
