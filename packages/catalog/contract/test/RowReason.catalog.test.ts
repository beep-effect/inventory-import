/**
 * The English Review shows for a row, including long cells, the file's spelling of a bad cost, and exact stored money.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"

import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { CellExcerpt } from "@inventory/catalog-contract/Import/values/CellExcerpt.value"
import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"
import { OutcomeReason, sayOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { RowLocation, RowReason, recordedRowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"

const ReasonJson = S.fromJsonString(RowReason).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

describe("a row reason in English", () => {
  it.each([readerTags.english, readerTags.spanish, readerTags.mexicanSpanish, readerTags.preview])(
    "returns the exact historical reason for %s",
    (tag) => {
      const text = '{"_tag":"AlreadyStoredAtWrite","text":"Legacy wording"}'
      const words = wordsFor(Formatters.make(Reader.make(Struct.assign(English.formatters.reader, { tag }))))
      expect(sayOutcomeReason(words)(OutcomeReason.cases.AsWritten.make({ text }))).toBe(text)
    }
  )

  it("keeps vendor counts ungrouped across a thousand", () => {
    expect(englishReason(RowReason.cases.TooManyVendors.make({ count: 999 }))).toBe(
      "Vendors lists 999 vendors. An item has at most 3."
    )
    expect(englishReason(RowReason.cases.TooManyVendors.make({ count: 1000 }))).toBe(
      "Vendors lists 1000 vendors. An item has at most 3."
    )
  })

  it.effect.each([
    '{"_tag":"MissingMeasurements","missing":[]}',
    '{"_tag":"MissingMeasurements","missing":["diameter"]}',
    '{"_tag":"CopyOfRows","rivals":{"places":[],"remaining":0}}',
    '{"_tag":"StoredDiffers","sku":"AAA-0001","differences":[]}',
    '{"_tag":"VendorNameMissing","position":0}',
    '{"_tag":"PreferredVendors","names":["Acme"]}',
    '{"_tag":"KeptCopy","kept":"1200 · Feb"}'
  ])("rejects incomplete or preformatted evidence %s", (reason) =>
    ReasonJson.decodeUnknownEffect(reason).pipe(Effect.flip, Effect.asVoid)
  )

  it.effect("decodes an optional row label separately from the spreadsheet row number", () =>
    new TestSchema.Asserts(ReasonJson)
      .decoding()
      .succeedEffect(
        '{"_tag":"KeptCopy","kept":{"rowNumber":1200,"label":"Feb"}}',
        RowReason.cases.KeptCopy.make({ kept: RowLocation.make({ rowNumber: 1200, label: O.some("Feb") }) })
      )
  )

  it("counts the vendor names it actually lists", () => {
    expect(englishReason(RowReason.cases.PreferredVendors.make({ names: ["Acme", "Bolt"] }))).toBe(
      "2 vendors are marked preferred (Acme, Bolt). An item has at most one."
    )
  })
  it("names a missing field and the spelling of a rejected amount", () => {
    expect(englishReason(RowReason.cases.Missing.make({ field: "name" }))).toBe("Name is empty.")
    expect(englishReason(RowReason.cases.NegativeCost.make({ cell: "-2.44" }))).toBe(
      'Unit cost "-2.44" is below zero. A cost is 0 or more.'
    )
  })

  it("keeps name lengths and lead times ungrouped", () => {
    expect(englishReason(RowReason.cases.LongName.make({ length: 1200, maximum: 200 }))).toBe(
      "Name is 1200 characters long. A name has at most 200."
    )
    expect(
      englishReason(RowReason.cases.VendorLeadTooLong.make({ position: 1, name: "Acme", days: 1200, maximum: 1000 }))
    ).toBe("Vendors: Vendor 1 (Acme) has the lead time 1200 days. A lead time is at most 1000 days.")
  })

  it("describes the units and source of each comparison payload", () => {
    expect(S.resolveAnnotationsKey(RowReason.cases.InvalidCost.fields.cell)?.description).toBe(
      "The complete cell text as the file gives it"
    )
    expect(S.resolveAnnotationsKey(RowReason.cases.ShortYear.fields.raw)?.description).toBe(
      "The original date spelling before trying a calendar reading"
    )
    expect(S.resolveAnnotationsKey(RowReason.cases.VendorCostInvalid.fields.written)?.description).toBe(
      "The unit-cost token inside the vendor JSON, with its digits as written"
    )
    expect(S.resolveAnnotationsKey(ComparedValue.cases.Dollars.fields.amount)?.description).toBe(
      "The exact amount in US dollars"
    )
  })

  it("keeps the original length when quoting a long cell without splitting a surrogate pair", () => {
    const head = Str.repeat(79)("x")
    const text = head + "🧱" + Str.repeat(1000)("y")
    expect(englishReason(RowReason.cases.InvalidCategory.make({ cell: text, count: 5 }))).toBe(
      `Category "${head}…" (1,081 characters) is not one of the 5 categories.`
    )
  })

  it("stores only the displayed prefix and original length on both sides of a text comparison", () => {
    const text = Str.repeat(79)("界") + "🌳" + Str.repeat(32_000)("é")
    const value = ComparedValue.cases.Text.make({ text })
    const live = RowReason.cases.StoredDiffers.make({
      sku: "AAA-0001",
      differences: [{ field: "name", stored: value, file: value }]
    })
    const recorded = recordedRowReason(live)
    const expected = ComparedValue.cases.Text.make({
      text: CellExcerpt.make({ prefix: Str.repeat(79)("界"), length: text.length })
    })
    expect(recorded).toMatchObject({ differences: [{ file: expected, stored: expected }] })
    expect(englishReason(recorded)).toBe(englishReason(live))
  })

  it("formats each side of a difference, preserving all four digits of a cost", () => {
    const reason = RowReason.cases.StoredDiffers.make({
      sku: "BLT-0042",
      differences: [
        {
          field: "unitCost",
          stored: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(1234567890120125n, 4) }),
          file: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(3n, 0) })
        },
        {
          field: "quantityOnHand",
          stored: ComparedValue.cases.Quantity.make({ count: 3845, unit: "BX" }),
          file: ComparedValue.cases.Empty.make({})
        }
      ]
    })
    expect(englishReason(reason)).toBe(
      "SKU BLT-0042 is already there with other values: Unit cost is “$123,456,789,012.0125” in Items, “$3.00” in this file; Quantity on hand is “3,845 BX” in Items, empty in this file. Keep the stored item, or replace it with this row."
    )
  })

  it("names every missing measurement and the remaining count after the named rivals", () => {
    expect(englishReason(RowReason.cases.MissingMeasurements.make({ missing: ["length", "height"] }))).toBe(
      "Dimensions has no length and no height. Give all three measurements together, or none."
    )
    expect(
      englishReason(
        RowReason.cases.CopyOfRows.make({
          rivals: {
            places: [
              RowLocation.make({ rowNumber: 2, label: O.none() }),
              RowLocation.make({ rowNumber: 1200, label: O.some("Feb") })
            ],
            remaining: 1200
          }
        })
      )
    ).toBe("This row is a copy of row 2, 1200 · Feb and 1,200 more.")
  })

  it("clips a kept location as one value after writing the row number and its label", () => {
    const label = Str.repeat(100)("x")
    const kept = RowLocation.make({ rowNumber: 1200, label: O.some(label) })
    const recorded = recordedRowReason(RowReason.cases.KeptCopy.make({ kept }))
    expect(recorded).toMatchObject({ kept: { label: O.some({ prefix: Str.repeat(80)("x"), length: 100 }) } })
    expect(englishReason(recorded)).toBe(englishReason(RowReason.cases.KeptCopy.make({ kept })))
    const place = `1200 · ${Str.repeat(73)("x")}… (107 characters)`
    expect(englishReason(RowReason.cases.KeptCopy.make({ kept }))).toBe(
      `This row is a copy of row ${place}, which was kept. It is left out.`
    )
    expect(englishReason(RowReason.cases.KeptClash.make({ sku: "AAA-0001", kept }))).toBe(
      `SKU AAA-0001 is also on row ${place} with different values. Row ${place} was kept, so this row is left out.`
    )
  })
})
