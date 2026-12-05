import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { Braces, Calendar, CalendarClock, CaseSensitive, Hash, List, ToggleLeft } from "lucide-react"

import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"

import { typeIcon } from "@inventory/data-table/TypeIcon.rules"

describe("a heading's type icon", () => {
  it("gives each of the thirteen data types an icon, one for each family", () => {
    expect(A.map(PropertyTypeKind.literals, (type) => [type, typeIcon(type)])).toEqual([
      ["Boolean", ToggleLeft],
      ["Byte", Hash],
      ["Short", Hash],
      ["Integer", Hash],
      ["Long", Hash],
      ["Float", Hash],
      ["Double", Hash],
      ["Decimal", Hash],
      ["String", CaseSensitive],
      ["Date", Calendar],
      ["Timestamp", CalendarClock],
      ["Array", List],
      ["Struct", Braces]
    ])
  })
})
