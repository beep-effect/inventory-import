/**
 * Which entries a file cell keeps, where they enter: an entry with the four fields of a file, each of its kind, is
 * kept, and anything else is dropped. The rule that would hurt if wrong: a pasted entry with a numeric name or a size
 * in words is drawn as a file and later breaks the cell.
 *
 * @packageDocumentation
 */

import { expect, it } from "vitest"

import { getFilesCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"

const sheet = { id: "f-1", name: "price-list.pdf", size: 2048, type: "application/pdf" }

it("keeps each well-formed file entry, with or without its address", () => {
  const linked = { ...sheet, id: "f-2", url: "https://files.test/price-list.pdf" }
  expect(getFilesCellValue([sheet, linked])).toStrictEqual([sheet, linked])
})

it("drops an entry whose fields are of the wrong kind, and keeps the good ones beside it", () => {
  expect(
    getFilesCellValue([
      { ...sheet, name: 42 },
      { ...sheet, size: "2 KB" },
      { ...sheet, size: -1 },
      { ...sheet, size: Number.NaN },
      { ...sheet, url: 7 },
      { id: "f-3", name: "notes.txt", type: "text/plain" },
      sheet
    ])
  ).toStrictEqual([sheet])
})

it("reads a cell that holds no list as holding no files", () => {
  expect(getFilesCellValue("price-list.pdf")).toStrictEqual([])
})
