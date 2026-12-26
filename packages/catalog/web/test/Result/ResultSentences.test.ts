/**
 * What the Result step says and offers, read from the stored import: whether Take back is offered, what a take-back
 * does, the views and their counts, the muted lines and the toast after a take-back.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import {
  beingTakenBack,
  filterAfterTakeBack,
  filterOf,
  finishedLateSentence,
  headerLineSentence,
  importFinishedLateSentence,
  noLongerTakenBack,
  omittedSentence,
  resultTitle,
  resultViews,
  takeBackOffered,
  tookBackSentence,
  undoesSentence,
  unfinishedSentence
} from "@inventory/catalog-web/Result/ResultStep.rules"

import { viewAt } from "../support/catalog.ts"

const confirm = ConfirmId.make("00000000-0000-4000-8000-000000000010")
const at = DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
const takeBack = TakeBackState.make({
  confirms: [confirm],
  removable: 3,
  restorable: 1,
  changed: [],
  changedCount: 0,
  kept: [],
  keptCount: 0
})
// A result whose counts are its rows, one row of each outcome named.
const resultOf = (outcomes: ReadonlyArray<OutcomeKind>) => {
  const rows = A.map(outcomes, (outcome, index) =>
    outcomeOf({
      rowNumber: index + 2,
      part: O.none(),
      sku: `SKU-${index}`,
      name: "Hex bolt",
      outcome,
      reason: "Cost is missing.",
      decidedBy: DecidedBy.cases.Nobody.make({})
    })
  )
  const count = (kind: OutcomeKind) => A.filter(outcomes, (outcome) => outcome === kind).length
  return ImportResult.make({
    importedBy: "Dana Whitfield",
    importedAt: at,
    created: count("Created"),
    updated: count("Updated"),
    already: count("Already"),
    notImported: count("NotImported"),
    takenBack: count("TakenBack"),
    fixed: { rows: 0, cells: 0 },
    rows
  })
}
const result = resultOf(["Created", "Created", "Created", "Updated", "Updated", "NotImported"])

describe("the Result step's sentences", () => {
  it("offers Take back only to a reader who may import, while the import still affects items", () => {
    const view = viewAt({ revision: 1, status: "Imported", takeBack })
    expect(takeBackOffered({ view, canImport: true })).toBe(true)
    expect(takeBackOffered({ view, canImport: false })).toBe(false)
    expect(takeBackOffered({ view: viewAt({ revision: 1, status: "TakenBack", takeBack }), canImport: true })).toBe(
      false
    )
    const changedAll = viewAt({
      revision: 1,
      status: "Imported",
      takeBack: TakeBackState.make(Struct.assign(takeBack, { removable: 0, restorable: 0, changedCount: 4 }))
    })
    expect(takeBackOffered({ view: changedAll, canImport: true })).toBe(false)
    expect(noLongerTakenBack(changedAll)).toBe(true)
    expect(noLongerTakenBack(view)).toBe(false)
  })

  it("says what a take-back removes and puts back", () => {
    expect(undoesSentence(viewAt({ revision: 1, takeBack }))).toBe(
      "removes the 3 items that items.csv created and puts back the 1 item it replaced as it was before"
    )
    expect(
      undoesSentence(viewAt({ revision: 1, takeBack: TakeBackState.make(Struct.assign(takeBack, { restorable: 0 })) }))
    ).toBe("removes the 3 items that items.csv created")
  })

  it("shows Taken back and Updated only when they hold rows or are shown", () => {
    const ids = (input: {
      readonly filter: Parameters<typeof resultViews>[0]["filter"]
      readonly outcomes: ReadonlyArray<OutcomeKind>
    }) => A.map(resultViews({ result: resultOf(input.outcomes), filter: input.filter }), ([id]) => id)
    expect(ids({ filter: "All", outcomes: ["Created"] })).toEqual(["NotImported", "Created", "Already", "All"])
    expect(ids({ filter: "All", outcomes: ["Created", "Updated"] })).toEqual([
      "NotImported",
      "Created",
      "Updated",
      "Already",
      "All"
    ])
    expect(ids({ filter: "TakenBack", outcomes: ["Created"] })).toEqual([
      "TakenBack",
      "NotImported",
      "Created",
      "Already",
      "All"
    ])
  })

  it("names what a take-back would put back and each column no field read", () => {
    const view = viewAt({
      revision: 1,
      status: "Imported",
      unusedColumns: [UnusedColumn.make({ index: 3, letter: "D", label: "Notes", filled: 1 })]
    })
    expect(omittedSentence({ view, result })).toBe(
      "A take-back puts back the 2 items this import replaced as they were before, unless changed since. · “Notes” is not imported (1 row has a value)"
    )
    expect(omittedSentence({ view: viewAt({ revision: 1, status: "TakenBack" }), result })).toBe("")
  })

  it("says why an import whose own write is missing cannot be taken back, once an hour has passed", () => {
    const said = (input: { readonly status: ImportStatus; readonly stored: boolean; readonly minutes: number }) =>
      unfinishedSentence({
        view: viewAt({ revision: 1, status: input.status, result: input.stored ? O.some(result) : O.none() }),
        result,
        now: DateTime.add(at, { minutes: input.minutes })
      })
    expect(said({ status: "Imported", stored: false, minutes: 61 })).toEqual(
      O.some(
        "The items from items.csv are in. Taking this import back is not possible yet because of a problem on our side that we are working on."
      )
    )
    expect(said({ status: "Imported", stored: false, minutes: 59 })).toEqual(O.none())
    expect(said({ status: "Imported", stored: true, minutes: 61 })).toEqual(O.none())
    expect(said({ status: "TakenBack", stored: false, minutes: 61 })).toEqual(O.none())
  })

  it("says what the take-back did over every confirm it undid", () => {
    const event = ImportEvent.cases.TakenBack.make({
      batchId: confirm,
      by: "Dana",
      at,
      removed: 3,
      restored: 0,
      kept: 1
    })
    expect(tookBackSentence(viewAt({ revision: 1, history: [event] }))).toEqual(
      O.some("Took back 3 items from items.csv, kept 1")
    )
    expect(tookBackSentence(viewAt({ revision: 1 }))).toEqual(O.some("items.csv has nothing left to take back"))
    // Pressed on an import that somebody else had already taken back: their work is never claimed.
    const theirs = Struct.assign(viewAt({ revision: 1, history: [event] }), { alreadyTakenBack: true })
    expect(tookBackSentence(theirs)).toEqual(O.none())
  })

  it("says a second take-back is being taken back until its own numbers are there, never the first one's", () => {
    const confirmed = ImportEvent.cases.Confirmed.make({
      batchId: confirm,
      by: "Dana",
      at,
      created: 3,
      updated: 0,
      already: 0,
      notImported: 0
    })
    const tookBack = (removed: number) =>
      ImportEvent.cases.TakenBack.make({
        batchId: confirm,
        by: "Dana",
        at,
        removed,
        restored: 0,
        kept: 0,
        finishedLate: true
      })
    const said = (history: ReadonlyArray<ImportEvent>) => {
      const view = viewAt({ revision: 4, status: "TakenBack", history })
      return {
        running: beingTakenBack(view),
        title: resultTitle(view),
        line: headerLineSentence({ view, result }),
        late: finishedLateSentence(view),
        toast: tookBackSentence(view),
        after: filterAfterTakeBack(view),
        opens: filterOf({ view, result: resultOf(["Created"]), chosen: O.none() })
      }
    }
    const running = "items.csv is being taken back. The numbers show here when that is done."
    expect(said([confirmed, tookBack(3), confirmed])).toEqual({
      running: true,
      title: "Taking back items.csv",
      line: running,
      late: O.none(),
      toast: O.some(running),
      after: O.none(),
      opens: "All"
    })
    const done = said([confirmed, tookBack(3), confirmed, tookBack(2)])
    expect(done).toEqual({
      running: false,
      title: "Took back items.csv",
      line: expect.stringContaining("removed 2 items"),
      late: O.some("The take-back of items.csv took longer than usual and has now finished: removed 2 items."),
      toast: O.some("Took back 2 items from items.csv"),
      after: O.some("TakenBack"),
      opens: "TakenBack"
    })
  })

  it("says an import took longer than usual only when it was finished late and is still in force", () => {
    const confirmed = (input: { readonly finishedLate: boolean; readonly updated: number }) =>
      ImportEvent.cases.Confirmed.make({
        batchId: confirm,
        by: "Dana",
        at,
        created: 155,
        updated: input.updated,
        already: 0,
        notImported: 45,
        finishedLate: input.finishedLate
      })
    const said = (input: { readonly status: ImportStatus; readonly event: ImportEvent }) =>
      importFinishedLateSentence(viewAt({ revision: 1, status: input.status, history: [input.event] }))
    const late = confirmed({ finishedLate: true, updated: 0 })
    expect(said({ status: "Imported", event: late })).toEqual(
      O.some("The import of items.csv took longer than usual and has now finished: created 155 items.")
    )
    expect(said({ status: "Imported", event: confirmed({ finishedLate: true, updated: 2 }) })).toEqual(
      O.some("The import of items.csv took longer than usual and has now finished: created 155 items, replaced 2.")
    )
    expect(said({ status: "Imported", event: confirmed({ finishedLate: false, updated: 0 }) })).toEqual(O.none())
    expect(said({ status: "TakenBack", event: late })).toEqual(O.none())
  })
})
