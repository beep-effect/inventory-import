/**
 * Exercises how `journey take-back` judges what it read after the sample was imported and taken back: a take-back that
 * left nothing behind passes, one that left items listed or recorded nothing fails with the page and both numbers
 * named. A take-back cut off mid-walk is judged the same, and one finished late passes only when Activity says late
 * too. Then the command line refuses to run without a browser before it writes anything.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import * as Csv from "@beep/csv/Csv"
import { CsvReadOptions } from "@beep/csv/CsvOptions"

import { CommandFailed } from "../src/Cli.errors.ts"
import { countsOf } from "../src/commands/Journey/ImportSample.rules.ts"
import { journeyCommand } from "../src/commands/Journey/Journey.command.ts"
import { JourneyFailed } from "../src/commands/Journey/Journey.errors.ts"
import { Journey } from "../src/commands/Journey/Journey.service.ts"
import { isolatedSample } from "../src/commands/Journey/Sample.task.ts"
import type { TookBackSeen } from "../src/commands/Journey/TakeBack.rules.ts"
import {
  itemsListed,
  lateNotice,
  removedIn,
  safeToRecover,
  takeBackDifferences
} from "../src/commands/Journey/TakeBack.rules.ts"
import { built, cliOf, noTools, ranIn } from "./support/folder.ts"

/** What the journey reads on the messy sample against a fresh Dev stack, imported and taken back. */
const seen: TookBackSeen = {
  imported: {
    readLine: "200 rows read · 20 values fixed automatically",
    rowsRead: O.some(200),
    review: countsOf(["Needs a decision 24", "Cannot import 21", "Ready 155", "All 200"]),
    confirmWords: "Import 155 items",
    confirmed: O.some(155),
    resultLine: "Imported items_messy.csv Dana Whitfield · Dec 10, 2026, 1:02 AM",
    result: countsOf(["Not imported 45", "Imported 155", "Already there 0", "All 200"]),
    problems: []
  },
  fileName: "items_messy.csv",
  baseline: 0,
  cutOff: false,
  cuts: [],
  itemsBefore: "155 items",
  confirmWords: "Take back 155 items",
  heading: "Took back items_messy.csv",
  headerLine: "Dana Whitfield · Dec 10, 2026, 1:03 AM · removed 155 items",
  notice: O.none(),
  itemsAfter: "No items yet. Import a file to create them.",
  activity: O.some("Took back an import items_messy.csv: removed 155 Dana Whitfield"),
  problems: []
}

describe("what take-back reads", () => {
  it.effect(
    "isolates valid SKUs and preserves duplicate keys, blanks and quoted cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed> {
      const text = 'Item,Qty,SKU\n"Crate, large",2,ABC-0100\nBox,2, abc-0100 \nTape,1,invalid\nGloves,3,'
      const sample = yield* isolatedSample({ text, run: "00000001-0000-4000-8000-000000000001" })
      const read = yield* Csv.parse(sample, CsvReadOptions.default).pipe(JourneyFailed.mapError())
      expect(read.table.records).toEqual([
        ["Item", "Qty", "SKU"],
        ["Crate, large", "2", "AAA-0002"],
        ["Box", "2", " aaa-0002 "],
        ["Tape", "1", "invalid"],
        ["Gloves", "3", ""]
      ])
    })
  )

  it("reads the Items page's line, no items as 0, and the number a line says was removed", () => {
    expect(itemsListed("1,155 items · newest first")).toEqual(O.some(1155))
    expect(itemsListed("No items yet. Import a file to create them.")).toEqual(O.some(0))
    expect(removedIn("items_messy.csv: removed 155")).toEqual(O.some(155))
    expect(removedIn("Dana Whitfield · Dec 10")).toEqual(O.none())
  })
})

describe("recovering a pending import", () => {
  const original = { created: 155, updated: 0, restorable: 0, changedCount: 0, removable: 155, confirmations: 1 }

  it("allows a single creation-only confirmation with every item removable", () => {
    expect(safeToRecover(original)).toBe(true)
  })

  it.each([
    { confirmations: 0 },
    { confirmations: 2 },
    { updated: 1 },
    { restorable: 1 },
    { changedCount: 1 },
    { removable: 154 },
    { created: 0, removable: 0 }
  ])("refuses automatic recovery with %j", (change) => {
    expect(safeToRecover({ ...original, ...change })).toBe(false)
  })
})

describe("how take-back judges what is stored", () => {
  it("rejects a previous import's Activity row even when its action and count match", () => {
    const earlier = O.some("Took back an import earlier.csv: removed 155 items")
    expect(takeBackDifferences({ ...seen, activity: earlier })).toEqual([
      "Activity: the take-back does not name items_messy.csv"
    ])
  })

  it("requires the original inventory to survive and counts only the new items", () => {
    const reused = { ...seen, baseline: 155, itemsBefore: "310 items", itemsAfter: "155 items" }
    expect(takeBackDifferences(reused)).toEqual([])
    expect(takeBackDifferences({ ...reused, itemsAfter: "154 items" })).toHaveLength(1)
  })

  it("finds nothing wrong when every item the import created is gone and the take-back is recorded", () => {
    expect(takeBackDifferences(seen)).toEqual([])
  })

  it("names the pages when the take-back failed and left every item listed", () => {
    expect(
      takeBackDifferences({
        ...seen,
        heading: "Imported items_messy.csv",
        headerLine: "Dana Whitfield · Dec 10, 2026, 1:02 AM",
        itemsAfter: "155 items",
        activity: O.none()
      })
    ).toEqual([
      'Result: its heading reads "Imported items_messy.csv" after the take-back, not "Took back items_messy.csv"',
      'Result: its line "Dana Whitfield · Dec 10, 2026, 1:02 AM" says nothing removed',
      "Items: it still lists 155 after the take-back; every item the import created should be gone",
      'Activity: it shows no "Took back an import" line'
    ])
  })

  it("names both numbers when the take-back is recorded but left items behind", () => {
    expect(
      takeBackDifferences({
        ...seen,
        headerLine: "Dana Whitfield · Dec 10, 2026, 1:03 AM · removed 91 items",
        itemsAfter: "64 items",
        activity: O.some("Took back an import items_messy.csv: removed 91 Dana Whitfield")
      })
    ).toEqual([
      "Result: it says removed 91, but the import created 155",
      "Items: it still lists 64 after the take-back; every item the import created should be gone",
      "Activity: it says removed 91, but the import created 155"
    ])
  })
})

/** The same import with its take-back cut off mid-walk, and the Result step opened again once the walk has ended. */
const cutOff: TookBackSeen = {
  ...seen,
  cutOff: true,
  cuts: ['3000 ms: cut off, then reload 2 read "Took back items_messy.csv"']
}

describe("how take-back judges a take-back cut off mid-walk", () => {
  it("finds nothing wrong when the take-back was finished without its request", () => {
    expect(takeBackDifferences(cutOff)).toEqual([])
  })

  it("names every page when the take-back stopped half way", () => {
    expect(
      takeBackDifferences({
        ...cutOff,
        heading: "Taking back items_messy.csv",
        headerLine: "items_messy.csv is being taken back. The numbers show here when that is done.",
        itemsAfter: "64 items",
        activity: O.none()
      })
    ).toEqual([
      'Result: its heading reads "Taking back items_messy.csv" after the take-back, not "Took back items_messy.csv"',
      'Result: its line "items_messy.csv is being taken back. The numbers show here when that is done." says nothing removed',
      "Items: it still lists 64 after the take-back; every item the import created should be gone",
      'Activity: it shows no "Took back an import" line'
    ])
  })
})

describe("how take-back judges a take-back finished late", () => {
  const late: TookBackSeen = {
    ...seen,
    notice: O.some(`${lateNotice("items_messy.csv")}: removed 155 items.`),
    activity: O.some("Finished a take-back late Dana Whitfield items_messy.csv: removed 155 items")
  }

  it("finds nothing wrong when the Result step and Activity both say it was late, with the number", () => {
    expect(takeBackDifferences(late)).toEqual([])
  })

  it("names the notice's number and the missing late line when they disagree with the import", () => {
    expect(
      takeBackDifferences({
        ...late,
        notice: O.some(`${lateNotice("items_messy.csv")}: removed 91 items.`),
        activity: O.none()
      })
    ).toEqual([
      "Result: its notice says removed 91, but the import created 155",
      'Activity: it shows no "Finished a take-back late" line'
    ])
  })
})

const journey = cliOf(journeyCommand)

describe("take-back, run through its command line", () => {
  it.effect(
    "with CHROME_PATH naming no file says where it looked and that nothing was run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* ranIn({
        tree: {},
        run: journey(["journey", "take-back", "--origin", "http://localhost:1337"]).pipe(built(Journey.layer)),
        tools: noTools,
        env: R.singleton("CHROME_PATH", "/nope")
      })
      expect(ran.result).toEqual(
        Result.fail(
          CommandFailed.make({
            message: `take-back FAIL  no browser at ${diagnosticPath({ text: "/nope", file: "/nope" })}: set CHROME_PATH. Nothing was run.`
          })
        )
      )
      expect([ran.out, ran.err]).toEqual([[], []])
    })
  )
})
