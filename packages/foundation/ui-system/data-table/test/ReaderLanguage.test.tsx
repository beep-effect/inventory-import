import { describe, expect, it } from "@effect/vitest"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { DecimalType, IntegerType, TimestampType } from "@beep/table-schema/DataType"
import { PropertyDefinition } from "@beep/table-schema/Property"
import { PropertyOrConstant } from "@beep/table-schema/ValueFormat"

import { floorKit } from "@inventory/data-table/FloorKit.data"
import { asMoney } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { resolveReader } from "@inventory/data-table/Resolve.rules"

// A drawn cell as the text it shows.
const shown = (drawn: Drawn): string =>
  Drawn.$match(drawn, {
    Blank: () => "Blank",
    Missing: () => "Missing",
    Mismatch: ({ expected }) => `Mismatch ${expected}`,
    Refused: ({ reason }) => `Refused ${reason}`,
    Shown: ({ element }: { readonly element: React.ReactElement }) =>
      Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))
  })

const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const spanish = readerSettings(now, readerTags.spanish)
const english = readerSettings(now, readerTags.english)

interface Line {
  readonly quantity: O.Option<number>
  readonly cost: O.Option<BigDecimal.BigDecimal>
  readonly received: O.Option<DateTime.Utc>
}

const line: Line = {
  quantity: O.some(12_500),
  cost: O.some(BigDecimal.fromStringUnsafe("12500.5")),
  received: O.some(now)
}

const quantity = resolveReader(
  floorKit,
  {
    name: "quantity",
    definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
    get: (row: Line) => row.quantity,
    value: (row: Line) => row.quantity,
    reads: false
  },
  {}
)
const cost = resolveReader(
  floorKit,
  {
    name: "cost",
    definition: PropertyDefinition.make({ dataType: DecimalType.make({}) }),
    get: (row: Line) => row.cost,
    value: (row: Line) => row.cost,
    reads: false
  },
  { format: asMoney(PropertyOrConstant.cases.Constant.make({ value: "USD" })) }
)
const received = resolveReader(
  floorKit,
  {
    name: "received",
    definition: PropertyDefinition.make({ dataType: TimestampType.make({}) }),
    get: (row: Line) => row.received,
    value: (row: Line) => row.received,
    reads: false
  },
  {}
)

describe("the cells in the reader's language", () => {
  it("writes a number as the reader writes it, and as before in English", () => {
    expect(shown(quantity.draw(line, spanish))).toBe("12.500")
    expect(shown(quantity.draw(line, english))).toBe("12,500")
  })

  it("writes money as the reader writes it", () => {
    const text = shown(cost.draw(line, spanish))
    expect(text).toContain("12.500,50")
    expect(text).toContain("US$")
    expect(shown(cost.draw(line, english))).toBe("$12,500.50")
  })

  it("writes a moment in the reader's words", () => {
    expect(shown(received.draw(line, spanish))).toContain("ene 2024")
    expect(shown(received.draw(line, english))).toContain("Jan")
  })

  it("writes a total as the reader writes it", () => {
    expect(shown(quantity.drawTotal(25_000, "Integer", O.none(), O.none(), spanish))).toBe("25.000")
    expect(shown(quantity.drawTotal(25_000, "Integer", O.none(), O.none(), english))).toBe("25,000")
  })
})
