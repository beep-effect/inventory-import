/**
 * The rule that tells an import's history from the model's rows of its confirms (`storedHistoryOf`), and what of it
 * a screen is told (`toldHistoryOf`), with whether a take-back is still running (`takeBackUnderWay`) and whether what is
 * in force imported nothing (`importedNothing`). The one thing not to break: a take-back of several confirms is told once with its walk's own numbers, never their sum.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { ConfirmRead } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import {
  importedNothing,
  storedHistoryOf,
  takeBackUnderWay,
  toldHistoryOf
} from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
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

describe("what a screen is told of an import's history", () => {
  const confirm = "1f0c2f52-9c51-4c0e-8f0e-6f6f1a5f7a10"
  const counts = BatchCounts.make({ created: 4, updated: 1, already: 2, notImported: 3 })
  const pressed = { confirm, by: "Ana", at: minute(1) }
  const second = (seconds: number) => minute(1).pipe(DateTime.add({ seconds }), O.some)

  it("leaves out a confirm and a take-back whose numbers are not stored yet", () => {
    const told = toldHistoryOf([
      StoredEvent.cases.Confirmed.make({ ...pressed, counts: O.none(), writtenAt: O.none() }),
      StoredEvent.cases.TakenBack.make({ ...pressed, takeBack: "back", counts: O.none(), finishedAt: O.none() })
    ])
    expect(told).toEqual([])
  })

  it("tells each event's own numbers, and that it finished late only past a minute after its press", () => {
    const confirmed = (writtenAt: O.Option<DateTime.Utc>) =>
      StoredEvent.cases.Confirmed.make({ ...pressed, counts: O.some(counts), writtenAt })
    const takenBack = (finishedAt: O.Option<DateTime.Utc>) =>
      StoredEvent.cases.TakenBack.make({ ...pressed, takeBack: "back", counts: O.some(totals), finishedAt })
    const told = toldHistoryOf([
      confirmed(second(60)),
      confirmed(second(61)),
      confirmed(O.none()),
      takenBack(second(60)),
      takenBack(second(61)),
      takenBack(O.none())
    ])
    expect(A.map(told, (event) => event.finishedLate)).toEqual([false, true, false, false, true, false])
    expect(A.map(told, (event) => [event._tag, event.batchId, event.by, event.at])).toEqual([
      ...A.replicate(["Confirmed", confirm, "Ana", minute(1)], 3),
      ...A.replicate(["TakenBack", confirm, "Ana", minute(1)], 3)
    ])
    expect(A.head(told)).toMatchObject(O.some({ created: 4, updated: 1, already: 2, notImported: 3 }))
    expect(A.last(told)).toMatchObject(O.some({ removed: 5, restored: 2, kept: 1 }))
  })
})

describe("a take-back that is still running", () => {
  const confirm = "a"
  const confirmed = StoredEvent.cases.Confirmed.make({
    confirm,
    by: "Ana",
    at: minute(1),
    counts: O.none(),
    writtenAt: O.none()
  })
  const takenBack = (counts: O.Option<TakeBackCounts>) =>
    StoredEvent.cases.TakenBack.make({
      confirm,
      takeBack: "back",
      by: "Ana",
      at: minute(2),
      counts,
      finishedAt: O.none()
    })

  it("is the last event with no numbers yet, never an earlier one or a confirm being written", () => {
    const running = A.map(
      [
        [],
        [confirmed],
        [confirmed, takenBack(O.none())],
        [confirmed, takenBack(O.some(totals))],
        [confirmed, takenBack(O.none()), confirmed]
      ],
      takeBackUnderWay
    )
    expect(running).toEqual([false, false, true, false, false])
  })
})

describe("an import whose confirm imported nothing", () => {
  const confirmed = (counts: O.Option<{ readonly created: number; readonly updated: number }>) =>
    StoredEvent.cases.Confirmed.make({
      confirm: "a",
      by: "Ana",
      at: minute(1),
      counts: O.map(counts, (wrote) => BatchCounts.make({ ...wrote, already: 0, notImported: 3 })),
      writtenAt: O.none()
    })
  const nothing = confirmed(O.some({ created: 0, updated: 0 }))
  const created = confirmed(O.some({ created: 1, updated: 0 }))
  const updated = confirmed(O.some({ created: 0, updated: 1 }))
  const writing = confirmed(O.none())
  const takenBack = StoredEvent.cases.TakenBack.make({
    confirm: "a",
    takeBack: "back",
    by: "Ana",
    at: minute(2),
    counts: O.some(totals),
    finishedAt: O.none()
  })

  it("is one with a confirm in force where every one in force is written and wrote no item", () => {
    const said = A.map([[nothing], [nothing, nothing], [created, takenBack, nothing]], importedNothing)
    expect(said).toEqual([true, true, true])
  })

  it("is never one still being written, one with items, or one with no confirm in force", () => {
    const said = A.map(
      [[], [writing], [nothing, writing], [created, nothing], [updated], [nothing, takenBack]],
      importedNothing
    )
    expect(said).toEqual([false, false, false, false, false, false])
  })
})
