import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { isTitleColumn, titleAt, titleColumnIn } from "@inventory/data-table/TitleColumn.rules"
import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"

const passed = <A, E>(result: Arbitrary.CheckResult<A, E>) => {
  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
}

const drawn = (names: ReadonlyArray<string | undefined>) => A.map(names, O.fromUndefinedOr)

// The place among the drawn columns that is the title column.
const titleIndex: {
  (title: string): (names: ReadonlyArray<string | undefined>) => O.Option<number>
  (names: ReadonlyArray<string | undefined>, title: string): O.Option<number>
} = dual(2, (names: ReadonlyArray<string | undefined>, title: string): O.Option<number> => {
  const place = titleAt(drawn(names), title)
  return A.findFirstIndex(names, (_name, index) => isTitleColumn(place, index))
})

describe("the title column's place", () => {
  it("is where the title is drawn, moved or pinned", () => {
    expect(titleIndex(["name", "sku", "category"], "name")).toEqual(O.some(0))
    expect(titleIndex(["isActive", "sku", "name", "category"], "name")).toEqual(O.some(2))
    expect(titleIndex(["unitCost", "uom", "name"], "name")).toEqual(O.some(2))
    expect(TitlePlace.guards.Drawn(titleAt(drawn(["unitCost", "uom", "name"]), "name"))).toBe(true)
  })

  it("is the first column when the title is not drawn, a column the screen draws included", () => {
    expect(titleIndex(["sku", "category"], "name")).toEqual(O.some(0))
    expect(TitlePlace.guards.Undrawn(titleAt(drawn(["sku", "category"]), "name"))).toBe(true)
    expect(titleIndex([undefined, "sku"], "name")).toEqual(O.some(0))
    expect(titleIndex([undefined, "name"], "name")).toEqual(O.some(1))
    expect(titleColumnIn(["sku", "category"], titleAt(drawn(["sku", "category"]), "name"))).toEqual(O.some("sku"))
    expect(titleColumnIn([], titleAt([], "name"))).toEqual(O.none())
  })

  it.effect(
    "names the title's column when it is drawn and the first otherwise, over any drawn columns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const columns = Arbitrary.schema(S.Literals(["Name", "Sku", "Uom", "Tags"]).pipe(S.UndefinedOr, S.Array))
      const result = yield* Arbitrary.checkEffect(
        columns,
        (names) => {
          const at = titleIndex(names, "Name")
          const first = A.findFirstIndex(names, (name) => name === "Name")
          return O.match(first, {
            onNone: () => (A.isReadonlyArrayNonEmpty(names) ? O.contains(at, 0) : O.isNone(at)),
            onSome: (index) => O.contains(at, index) && names[index] === "Name"
          })
        },
        { runs: 200 }
      )
      passed(result)
    })
  )
})
