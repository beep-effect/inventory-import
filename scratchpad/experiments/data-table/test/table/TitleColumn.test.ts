import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { titleAt } from "../../table/TitleColumn.rules.ts"

const passed = <A, E>(result: Arbitrary.CheckResult<A, E>) => {
  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
}

const drawn = (names: ReadonlyArray<string | undefined>) => A.map(names, O.fromUndefinedOr)

describe("the title column's place", () => {
  it("is where the title is drawn, moved or pinned", () => {
    expect(titleAt(drawn(["name", "sku", "category"]), "name")).toBe(0)
    expect(titleAt(drawn(["isActive", "sku", "name", "category"]), "name")).toBe(2)
    expect(titleAt(drawn(["unitCost", "uom", "name"]), "name")).toBe(2)
  })

  it("is the first column when the title is not drawn, a column the screen draws included", () => {
    expect(titleAt(drawn(["sku", "category"]), "name")).toBe(0)
    expect(titleAt(drawn([undefined, "sku"]), "name")).toBe(0)
    expect(titleAt(drawn([undefined, "name"]), "name")).toBe(1)
    expect(titleAt([], "name")).toBe(0)
  })

  it.effect(
    "names the title's column when it is drawn and the first otherwise, over any drawn columns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const columns = Arbitrary.schema(
        S.Enum({ Name: "name", Sku: "sku", Uom: "uom", Tags: "tags" }).pipe(S.UndefinedOr, S.Array)
      )
      const result = yield* Arbitrary.checkEffect(
        columns,
        (names) => {
          const at = titleAt(drawn(names), "name")
          const first = A.findFirstIndex(names, (name) => name === "name")
          return O.match(first, {
            onNone: () => at === 0,
            onSome: (index) => at === index && names[at] === "name"
          })
        },
        { runs: 200 }
      )
      passed(result)
    })
  )
})
