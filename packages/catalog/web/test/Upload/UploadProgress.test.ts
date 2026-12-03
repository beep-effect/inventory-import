import * as O from "effect/Option"

import { expect, it } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { wholeNumber } from "@inventory/catalog-web/Import/ImportWords.rules"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { count, line } from "@inventory/catalog-web/Upload/UploadProgress.rules"

it("groups whole numbers and uses the singular for one row", () => {
  expect(count(1, "row")).toBe(`${wholeNumber.format(1)} row`)
  expect(count("row")(12400)).toBe(`${wholeNumber.format(12400)} rows`)
})

it("names each upload stage and distinguishes estimates from counted rows", () => {
  const fileName = "items.csv"
  const uploadId = ImportId.make("00000000-0000-4000-8000-000000000001")
  const reading = (rows: UploadState.RowEstimate) =>
    line(UploadState.UploadState.cases.Reading.make({ fileName, rowsRead: 1250, rows }))
  expect(reading(UploadState.RowEstimate.cases.unknown.make({}))).toBe("Reading")
  expect(reading(UploadState.RowEstimate.cases.about.make({ n: 2000 }))).toBe(
    `Reading ${wholeNumber.format(1250)} of about ${wholeNumber.format(2000)} rows`
  )
  expect(reading(UploadState.RowEstimate.cases.counted.make({ n: 2000 }))).toBe(
    `Reading ${wholeNumber.format(1250)} of ${wholeNumber.format(2000)} rows`
  )
  expect(line(UploadState.UploadState.cases.Saving.make({ fileName, uploadId, rowsSaved: 10, rows: 2000 }))).toBe(
    `Saving ${wholeNumber.format(10)} of ${wholeNumber.format(2000)} rows`
  )
  expect(line(UploadState.UploadState.cases.Preparing.make({ fileName, uploadId, rows: 2000 }))).toBe(
    "Preparing the review"
  )
  expect(line(UploadState.UploadState.cases.Cancelling.make({ fileName, uploadId: O.none() }))).toBe("Cancelling")
  expect(line(UploadState.UploadState.cases.Idle.make({}))).toBe("")
})
