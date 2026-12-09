/**
 * A spelling or a column named like a property every object has (`__proto__`, `constructor`) counts like any other
 * (answer 14): the facet's label is the spelling most rows have, and a value typed in such a column is written and
 * marked.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { act } from "@inventory/review/Draft/Act.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { mostSpelled, tallySpelling } from "@inventory/review/Region/ReviewRegion.rules"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { columns } from "@inventory/review/fixtures/fabrication"

const rowOf = (input: { readonly n: number; readonly unit: string }): ReviewRow =>
  ReviewRow.make({
    id: `r${input.n}`,
    line: input.n + 1,
    cells: { name: "Washer", unit: input.unit },
    standing: ReviewRow.standingOf(O.none())
  })

/** The label a facet choice of rows with these spellings is given. */
const labelOf = (spellings: ReadonlyArray<string>): string =>
  mostSpelled(A.reduce(spellings, HashMap.empty(), tallySpelling))("fallback")

describe("a reserved name counts like any other (answer 14)", () => {
  it("a facet choice is named by the spelling most rows have, `__proto__` and `constructor` included", () => {
    expect(labelOf(["__proto__", "__PROTO__", "__proto__", "__proto__"])).toBe("__proto__")
    expect(labelOf(["constructor", "CONSTRUCTOR", "CONSTRUCTOR"])).toBe("CONSTRUCTOR")
  })

  it("a tie goes to the spelling met first, and a choice with none counted takes the fallback", () => {
    expect(labelOf(["Packaging", "packaging"])).toBe("Packaging")
    expect(labelOf(["packaging", "Packaging"])).toBe("packaging")
    expect(labelOf(["__proto__", "constructor", "constructor", "__proto__"])).toBe("__proto__")
    expect(labelOf([])).toBe("fallback")
  })

  it("a value typed in a column named `__proto__` is written and marked", () => {
    const proto = ReviewColumn.make({ display: identity, id: "__proto__", label: "Proto" })
    const all = [...columns, proto]
    const rows = [rowOf({ n: 1, unit: "pcs" })]
    const input = { columns: all, fixable: fixableBy([]), rejects: false, rows, recheck: O.none() }
    const { state } = act({
      ...input,
      state: ReviewState.empty,
      action: Action.cases.Edit.make({ rowId: "r1", column: "__proto__", value: "typed" })
    })
    const [view] = viewRows({ ...input, state })
    assertDefined(view)
    assertSome(R.get(view.written, "__proto__"), "typed")
    assertTrue(R.has(view.marks, "__proto__"))
    expect(Object.getPrototypeOf(view.marks)).toBe(Object.prototype)
  })
})
