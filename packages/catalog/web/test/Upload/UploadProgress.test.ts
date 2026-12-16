import { assertDefined } from "@effect/vitest/utils"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { wholeNumber } from "@inventory/catalog-web/Import/ImportWords.rules"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { UploadProgress } from "@inventory/catalog-web/Upload/UploadProgress.component"
import { count, line } from "@inventory/catalog-web/Upload/UploadProgress.rules"
import { RowEstimate } from "@inventory/catalog-web/Upload/values/RowEstimate.value"

it("groups whole numbers and uses the singular for one row", () => {
  expect(count(1, "row")).toBe(`${wholeNumber.format(1)} row`)
  expect(count("row")(12400)).toBe(`${wholeNumber.format(12400)} rows`)
})

it("names each upload stage and distinguishes estimates from counted rows", () => {
  const fileName = "items.csv"
  const uploadId = ImportId.make("00000000-0000-4000-8000-000000000001")
  const reading = (rows: RowEstimate) => line(UploadState.State.cases.Reading.make({ fileName, rowsRead: 1250, rows }))
  expect(reading(RowEstimate.cases.Unknown.make({}))).toBe("Reading")
  expect(reading(RowEstimate.cases.About.make({ n: 2000 }))).toBe(
    `Reading ${wholeNumber.format(1250)} of about ${wholeNumber.format(2000)} rows`
  )
  expect(reading(RowEstimate.cases.Counted.make({ n: 2000 }))).toBe(
    `Reading ${wholeNumber.format(1250)} of ${wholeNumber.format(2000)} rows`
  )
  expect(line(UploadState.State.cases.Saving.make({ fileName, uploadId, rowsSaved: 10, rows: 2000 }))).toBe(
    `Saving ${wholeNumber.format(10)} of ${wholeNumber.format(2000)} rows`
  )
  expect(line(UploadState.State.cases.Preparing.make({ fileName, uploadId, rows: 2000 }))).toBe("Preparing the review")
  expect(line(UploadState.State.cases.Cancelling.make({ fileName, uploadId: O.none() }))).toBe("Cancelling")
  expect(line(UploadState.State.cases.Idle.make({}))).toBe("")
})

it("gives a screen reader the share of the rows read and saved, and no value while the total is unknown", () => {
  const fileName = "items.csv"
  const uploadId = ImportId.make("00000000-0000-4000-8000-000000000001")
  const valuesOf = (state: UploadState.State) => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(UploadProgress, { state, onCancel: () => {}, notKept: false })
    )
    const bar = /<[^>]*role="progressbar"[^>]*>/.exec(markup)?.[0]
    assertDefined(bar)
    const read = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(bar)?.[1]
    return { min: read("aria-valuemin"), now: read("aria-valuenow"), max: read("aria-valuemax") }
  }
  const reading = (given: { readonly rowsRead: number; readonly rows: RowEstimate }) =>
    valuesOf(UploadState.State.cases.Reading.make({ fileName, ...given }))
  const saving = (rowsSaved: number) =>
    valuesOf(UploadState.State.cases.Saving.make({ fileName, uploadId, rowsSaved, rows: 200 }))
  const at = (now: string | undefined) => ({ min: "0", now, max: "100" })
  expect(reading({ rowsRead: 0, rows: RowEstimate.cases.Unknown.make({}) })).toEqual(at(undefined))
  expect(reading({ rowsRead: 101, rows: RowEstimate.cases.Counted.make({ n: 202 }) })).toEqual(at("50"))
  expect(reading({ rowsRead: 202, rows: RowEstimate.cases.Counted.make({ n: 202 }) })).toEqual(at("100"))
  expect(saving(0)).toEqual(at("0"))
  expect(saving(50)).toEqual(at("25"))
  expect(valuesOf(UploadState.State.cases.Cancelling.make({ fileName, uploadId: O.none() }))).toEqual(at(undefined))
})
