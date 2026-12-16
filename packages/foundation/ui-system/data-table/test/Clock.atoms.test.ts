import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { readerTags } from "@beep/locale/LocaleTag"
import { TimestampType } from "@beep/table-schema/DataType"
import { PropertyDefinition } from "@beep/table-schema/Property"
import { DatetimeFormat } from "@beep/table-schema/ValueFormat"

import { clock } from "@inventory/data-table/Clock.atoms"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import { inReadersZone } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { resolveReader } from "@inventory/data-table/Resolve.rules"

// The faked moment, and a row two hours after it.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const row = { arrives: O.some(DateTime.makeUnsafe("2024-01-04T12:00:00.000Z")) }

const relative = inReadersZone(DatetimeFormat.cases.LocalizedFormat.make({ preset: "DateFormatRelativeToNow" }))
const column = resolveReader(
  floorKit,
  {
    name: "arrives",
    definition: PropertyDefinition.make({ dataType: TimestampType.make({}) }),
    get: (found: typeof row) => found.arrives,
    value: (found: typeof row) => found.arrives,
    reads: false
  },
  { format: relative }
)

describe("the table's clock", () => {
  it("is faked by a registry's initial value, and a relative time is read from that moment", () => {
    const registry = AtomRegistry.make({ initialValues: [[clock, AsyncResult.success(now)]] })
    const faked = AsyncResult.value(registry.get(clock))
    expect(O.map(faked, DateTime.toEpochMillis)).toEqual(O.some(1704362400000))
    expect(
      O.flatMap(faked, (moment) => column.previewAs(row, relative, readerSettings(moment, readerTags.english)))
    ).toEqual(O.some("in 2 hours"))
    expect(
      O.map(faked, (moment) => Drawn.$is("Shown")(column.draw(row, readerSettings(moment, readerTags.english))))
    ).toEqual(O.some(true))
    registry.dispose()
  })
})
