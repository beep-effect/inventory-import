/**
 * The exact subjects and texts of the three automatic notices, with their singular, plural and zero cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { DisplayName } from "@inventory/kernel/Text"

import { importWords, membershipWords } from "../src/NoticeWords.rules.ts"

const organizationName = DisplayName.make("Example Works (test)")
const complete = (notImported: number) =>
  importWords({
    organizationName,
    notice: ImportNotice.cases.ImportIn.make({ created: 155, updated: 0, already: 0, notImported })
  })
const takenBack = (counts: { readonly kept: number; readonly keptReplaced: number }) =>
  importWords({
    organizationName,
    notice: ImportNotice.cases.ImportTakenBack.make({
      confirmedAt: DateTime.makeUnsafe("2026-12-24T14:05:00.000Z"),
      removed: 154,
      restored: 0,
      ...counts
    })
  })

it("tells the confirmer the four final counts and their sum", () => {
  expect(complete(45)).toEqual({
    subject: "Your import is complete",
    text: `Your import in Example Works (test) is complete.

Imported 155
Updated 0
Already there 0
Not imported 45
All 200

Open the Result step in Inventory to see why 45 rows were not imported.

This is an automatic message. Replies are not read.`
  })
})

it("adds every count to All", () => {
  const { text } = importWords({
    organizationName,
    notice: ImportNotice.cases.ImportIn.make({ created: 1, updated: 20, already: 300, notImported: 4000 })
  })
  expect(text).toContain("Imported 1\nUpdated 20\nAlready there 300\nNot imported 4000\nAll 4321\n")
})

it("speaks of one row that was not imported", () => {
  expect(complete(1).text).toContain("to see why 1 row was not imported.")
})

it("leaves out the Result step when every row was imported", () => {
  expect(complete(0).text).toBe(`Your import in Example Works (test) is complete.

Imported 155
Updated 0
Already there 0
Not imported 0
All 155

This is an automatic message. Replies are not read.`)
})

it("corrects the result with the time of the confirmation in UTC", () => {
  expect(takenBack({ kept: 1, keptReplaced: 0 })).toEqual({
    subject: "Correction to your import result",
    text: `The import you confirmed in Example Works (test) on December 24 at 14:05 UTC was taken back.

Removed 154
Restored 0
Kept 1

Inventory kept 1 item because it changed after the import.

This is an automatic message. Replies are not read.`
  })
})

it("counts created and replaced items it kept together", () => {
  const { text } = takenBack({ kept: 1, keptReplaced: 1 })
  expect(text).toContain("\nKept 2\n\nInventory kept 2 items because they changed after the import.\n")
})

it("leaves out why items were kept when none was", () => {
  expect(takenBack({ kept: 0, keptReplaced: 0 }).text)
    .toBe(`The import you confirmed in Example Works (test) on December 24 at 14:05 UTC was taken back.

Removed 154
Restored 0
Kept 0

This is an automatic message. Replies are not read.`)
})

it("writes midnight as 00", () => {
  const { text } = importWords({
    organizationName,
    notice: ImportNotice.cases.ImportTakenBack.make({
      confirmedAt: DateTime.makeUnsafe("2026-01-02T00:07:00.000Z"),
      removed: 1,
      restored: 0,
      kept: 0,
      keptReplaced: 0
    })
  })
  expect(text).toContain("on January 2 at 00:07 UTC was taken back.")
})

it.each([
  ["admin", "an Admin"],
  ["editor", "an Editor"],
  ["viewer", "a Viewer"]
] as const)("tells a new %s where to sign in", (role, as) => {
  expect(membershipWords({ organizationName, role })).toEqual({
    subject: "You’ve been added to an organization in Inventory",
    text: `You’ve been added to Example Works (test) as ${as}.

Sign in to Inventory with this email address. If another organization opens, choose Example Works (test) in the sidebar.

This is an automatic message. Replies are not read.`
  })
})
