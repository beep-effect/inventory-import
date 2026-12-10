/**
 * What the first screen says and offers: Continue for a stopped upload, the words for a refused file and the line for
 * older files the list leaves out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { continueOffered, olderSentence, rejectedSentence } from "@inventory/catalog-web/Upload/UploadStep.rules"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

const savedAt = DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
const stopped = O.map(
  StoredFile.decodeOption({ name: "items.csv", size: 10, lastModified: 0, sheet: null }),
  (file) => ({ file, savedAt })
)

describe("the first screen's offers", () => {
  it("offers Continue for a stopped file until an import of it exists", () => {
    const offer = { stopped, busy: false, canImport: true }
    expect(continueOffered({ ...offer, views: [] })).toBe(true)
    expect(continueOffered({ ...offer, views: [{ fileName: "items.csv", createdAt: savedAt }] })).toBe(false)
    expect(continueOffered({ ...offer, views: [], busy: true })).toBe(false)
    expect(continueOffered({ ...offer, views: [], canImport: false })).toBe(false)
    expect(continueOffered({ ...offer, stopped: O.none(), views: [] })).toBe(false)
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
})
