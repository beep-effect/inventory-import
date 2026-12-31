/**
 * What the first screen says and offers: Continue for a stopped upload, the words for a refused file and the line for
 * older files the list leaves out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import {
  continueOffered,
  olderSentence,
  rejectedSentence,
  removalNote,
  removeOffered
} from "@inventory/catalog-web/Upload/UploadStep.rules"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

import { removalNotes } from "../../src/Upload/RemovalNote.catalog.ts"

const removalSentence = (history: Parameters<typeof removalNote>[0]) =>
  englishWords.say(removalNotes)(removalNote(history))

const savedAt = DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
const stopped = O.map(
  StoredFile.decodeOption({ name: "items.csv", size: 10, lastModified: 0, sheet: null }),
  (file) => ({ file, savedAt })
)

const by = "Dana Whitfield"
const batchId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
const confirmed = ({ created, updated }: { readonly created: number; readonly updated: number }) =>
  ImportEvent.cases.Confirmed.make({
    batchId,
    by,
    at: savedAt,
    created,
    updated,
    already: 0,
    notImported: 0,
    finishedLate: false
  })
const takenBack = (kept: number) =>
  ImportEvent.cases.TakenBack.make({
    batchId,
    by,
    at: savedAt,
    removed: 2,
    restored: 0,
    kept,
    finishedLate: false
  })

describe("the first screen's offers", () => {
  it("offers Continue for a stopped file until an import of it exists", () => {
    const offer = { stopped, busy: false, canImport: true }
    expect(continueOffered({ ...offer, lines: [] })).toBe(true)
    expect(continueOffered({ ...offer, lines: [{ fileName: "items.csv", createdAt: savedAt }] })).toBe(false)
    expect(continueOffered({ ...offer, lines: [], busy: true })).toBe(false)
    expect(continueOffered({ ...offer, lines: [], canImport: false })).toBe(false)
    expect(continueOffered({ ...offer, stopped: O.none(), lines: [] })).toBe(false)
  })

  it("says what a refused file is not, in the person's words", () => {
    expect(rejectedSentence({ fileName: "notes.pdf", reasons: ["file-type"] })).toBe(
      '"notes.pdf" is not a spreadsheet. Choose a .csv or .xlsx file.'
    )
    expect(rejectedSentence({ fileName: "a.csv", reasons: ["too-many-files"] })).toBe(
      'Choose one file at a time: "a.csv" was not taken.'
    )
  })

  it("says how many older files are not shown and what makes them show", () => {
    expect(olderSentence({ count: 1, canImport: true })).toBe(
      "1 older file is not shown. Remove or import one above to see it."
    )
    expect(olderSentence({ count: 3, canImport: false })).toBe(
      "3 older files are not shown. They appear once an editor removes or imports one above."
    )
  })

  it("says of a file being removed what became of what it imported", () => {
    const nothing = "Nothing from it was imported, and the file itself is untouched."
    expect(removalSentence([])).toBe(nothing)
    expect(removalSentence([confirmed({ created: 0, updated: 0 })])).toBe(nothing)
    expect(removalSentence([confirmed({ created: 2, updated: 0 }), takenBack(0)])).toBe(
      "What it imported was taken back, and the file itself is untouched."
    )
    expect(removalSentence([confirmed({ created: 0, updated: 2 }), takenBack(1)])).toBe(
      "What it imported was taken back, except what had changed since: removing the file leaves that as it is. The file itself is untouched."
    )
    // A confirm that wrote nothing changes nothing of what became of the rest.
    expect(
      removalSentence([confirmed({ created: 2, updated: 0 }), takenBack(0), confirmed({ created: 0, updated: 0 })])
    ).toBe("What it imported was taken back, and the file itself is untouched.")
    // Confirmed again after the take-back: nothing is claimed that the server would contradict.
    expect(
      removalSentence([confirmed({ created: 2, updated: 0 }), takenBack(0), confirmed({ created: 0, updated: 1 })])
    ).toBe("The file itself is untouched.")
  })

  it("offers Remove only while no confirm that wrote stands", () => {
    const offered = (history: Parameters<typeof removalNote>[0]) => removeOffered({ itemsStored: false, history })
    const updatedOnly = confirmed({ created: 0, updated: 2 })
    const wroteNothing = confirmed({ created: 0, updated: 0 })
    expect(offered([])).toBe(true)
    expect(offered([wroteNothing])).toBe(true)
    expect(offered([updatedOnly])).toBe(false)
    expect(offered([updatedOnly, takenBack(0)])).toBe(true)
    expect(offered([updatedOnly, takenBack(0), wroteNothing])).toBe(true)
    expect(offered([updatedOnly, takenBack(0), updatedOnly])).toBe(false)
  })

  it("does not offer Remove while an item the import created is stored, whatever its history says", () => {
    expect(removeOffered({ itemsStored: true, history: [] })).toBe(false)
    expect(removeOffered({ itemsStored: true, history: [confirmed({ created: 2, updated: 0 }), takenBack(1)] })).toBe(
      false
    )
  })
})
