/**
 * The pure part of applying an assistant's answer: a request's changes land in the table's own state, removing one
 * change takes back only that change, and undoing the request puts the view back as it was before it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import type { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import {
  ClearChange,
  FilterChange,
  HideChange,
  SearchChange,
  ShowChange,
  SortChange
} from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import {
  applyAll,
  overtaken,
  revert,
  revertAll,
  describe as say,
  takeBack
} from "@inventory/catalog-web/Assistant/ViewPatch.rules"
import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
import { Sort } from "@inventory/catalog-web/Assistant/values/Sort.value"
import { ViewFilter } from "@inventory/catalog-web/Assistant/values/ViewFilter.value"
import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"

const columnStart = { sortable: true, hideable: true, operators: [], values: [] }
const column = (input: (typeof CatalogColumn)["~type.make.in"]): CatalogColumn => CatalogColumn.make(input)

/** The Records table's columns, as the page hands them over. */
const records: ColumnCatalog = [
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "name",
      label: "Name",
      type: "Text",
      hideable: false,
      operators: ["iLike", "notILike"]
    })
  ),
  column(CatalogColumn.make({ ...columnStart, id: "code", label: "Code", type: "Text", operators: ["iLike"] })),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "unit",
      label: "Unit",
      type: "Select",
      operators: ["inArray", "notInArray"],
      values: ["Each", "Box"]
    })
  ),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "price",
      label: "Price",
      type: "Number",
      operators: ["lt", "gt", "isEmpty"]
    })
  ),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "note",
      label: "Note",
      type: "Text",
      sortable: false,
      operators: ["iLike"]
    })
  )
]

const opened = ViewState.make({ sorting: [], filters: [], visibility: { note: false }, search: "" })
const before = ViewState.make({
  sorting: [Sort.make({ id: "code", desc: false })],
  filters: [ViewFilter.make({ id: "code", value: "BRK-", variant: "text", operator: "iLike", filterId: "code-0" })],
  visibility: { note: false },
  search: ""
})
const changes: ReadonlyArray<ViewChange> = [
  SortChange.make({ kind: "Sort", column: "name", direction: "Desc" }),
  FilterChange.make({ kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] }),
  ShowChange.make({ kind: "Show", column: "note" })
]

describe("applying an answer to a table's view", () => {
  it("sets the sort, the filter and the column in the table's own shapes", () => {
    const after = applyAll({ state: before, changes, columns: records, opened })
    expect(after.state).toEqual({
      sorting: [{ id: "name", desc: true }],
      filters: [
        { id: "code", value: "BRK-", variant: "text", operator: "iLike", filterId: "code-0" },
        { id: "unit", value: ["Box"], variant: "select", operator: "inArray", filterId: "unit-0" }
      ],
      visibility: { note: true },
      search: ""
    })
    expect(A.map(changes, (change) => say(records, change))).toEqual([
      "Sorted by Name, Z to A",
      "Filtered: Unit is Box",
      "Showed Note"
    ])
  })

  it("removing one change takes back only that one; undoing the request ends where it started", () => {
    const after = applyAll({ state: before, changes, columns: records, opened })
    const filterPatch = after.patches[1]
    assertDefined(filterPatch)
    const withoutFilter = revert(after.state, filterPatch)
    expect(withoutFilter.filters).toEqual(before.filters)
    expect(withoutFilter.sorting).toEqual([{ id: "name", desc: true }])
    expect(withoutFilter.visibility).toEqual({ note: true })
    expect(revertAll(after.state, after.patches)).toEqual(before)
  })

  it("clear returns to the view the table opens with, and its undo brings back what was cleared", () => {
    const after = applyAll({
      state: before,
      changes: [ClearChange.make({ kind: "Clear", what: "Everything" })],
      columns: records,
      opened
    })
    expect(after.state).toEqual(opened)
    expect(revertAll(after.state, after.patches)).toEqual(before)
  })
})

describe("each change in the past tense", () => {
  const filter = (change: Omit<(typeof FilterChange)["~type.make.in"], "kind">): string =>
    say(records, FilterChange.make({ kind: "Filter", ...change }))

  it("says every operator in its own words, and the values after it", () => {
    expect([
      filter({ column: "name", operator: "iLike", values: ["bolt"] }),
      filter({ column: "name", operator: "notILike", values: ["bolt"] }),
      filter({ column: "code", operator: "eq", values: ["BRK-1"] }),
      filter({ column: "code", operator: "ne", values: ["BRK-1"] }),
      filter({ column: "unit", operator: "inArray", values: ["Each", "Box", "Pallet"] }),
      filter({ column: "unit", operator: "notInArray", values: ["Each", "Box"] }),
      filter({ column: "price", operator: "lt", values: ["10"] }),
      filter({ column: "price", operator: "lte", values: ["10"] }),
      filter({ column: "price", operator: "gt", values: ["10"] }),
      filter({ column: "price", operator: "gte", values: ["10"] }),
      filter({ column: "price", operator: "isEmpty", values: ["10"] }),
      filter({ column: "price", operator: "isNotEmpty", values: [] })
    ]).toEqual([
      "Filtered: Name contains bolt",
      "Filtered: Name does not contain bolt",
      "Filtered: Code is BRK-1",
      "Filtered: Code is not BRK-1",
      "Filtered: Unit is Each, Box or Pallet",
      "Filtered: Unit is not Each or Box",
      "Filtered: Price is below 10",
      "Filtered: Price is at most 10",
      "Filtered: Price is above 10",
      "Filtered: Price is at least 10",
      "Filtered: Price is not set",
      "Filtered: Price is set"
    ])
  })

  it("says a yes-or-no column's value as Yes or No, a column it does not know by its id, and no value as nothing", () => {
    const active = [
      ...records,
      column(CatalogColumn.make({ ...columnStart, id: "active", label: "Active", type: "Boolean", operators: ["eq"] }))
    ]
    expect(say(active, FilterChange.make({ kind: "Filter", column: "active", operator: "eq", values: ["true"] }))).toBe(
      "Filtered: Active is Yes"
    )
    expect(
      say(active, FilterChange.make({ kind: "Filter", column: "active", operator: "eq", values: ["false"] }))
    ).toBe("Filtered: Active is No")
    expect(filter({ column: "colour", operator: "eq", values: ["red"] })).toBe("Filtered: colour is red")
    expect(filter({ column: "name", operator: "iLike", values: [] })).toBe("Filtered: Name contains ")
  })

  it("says each order, search, column and clear", () => {
    expect([
      say(records, SortChange.make({ kind: "Sort", column: "name", direction: "Asc" })),
      say(records, SortChange.make({ kind: "Sort", column: "price", direction: "Desc" })),
      say(records, SortChange.make({ kind: "Sort", column: "price", direction: "Asc" })),
      say(records, SearchChange.make({ kind: "Search", text: "" })),
      say(records, HideChange.make({ kind: "Hide", column: "code" })),
      say(records, ClearChange.make({ kind: "Clear", what: "Everything" })),
      say(records, ClearChange.make({ kind: "Clear", what: "Sorting" })),
      say(records, ClearChange.make({ kind: "Clear", what: "Filters" })),
      say(records, ClearChange.make({ kind: "Clear", what: "Search" })),
      say(records, ClearChange.make({ kind: "Clear", what: "Columns" }))
    ]).toEqual([
      "Sorted by Name, A to Z",
      "Sorted by Price, high to low",
      "Sorted by Price, low to high",
      "Stopped searching",
      "Hid Code",
      "Cleared the search, the filters, the order and the hidden columns",
      "Cleared the order",
      "Cleared the filters",
      "Cleared the search",
      "Cleared the columns"
    ])
  })
})

describe("a filter on a column the table does not describe", () => {
  it("is a text filter of the first value, and of no value when none is given", () => {
    const after = applyAll({
      state: opened,
      changes: [
        FilterChange.make({ kind: "Filter", column: "colour", operator: "eq", values: ["red", "blue"] }),
        FilterChange.make({ kind: "Filter", column: "shade", operator: "isEmpty", values: [] })
      ],
      columns: records,
      opened
    })
    expect(after.state.filters).toEqual([
      { id: "colour", value: "red", variant: "text", operator: "eq", filterId: "colour-0" },
      { id: "shade", value: "", variant: "text", operator: "isEmpty", filterId: "shade-0" }
    ])
  })
})

describe("a search the assistant puts in the box", () => {
  it("is listed, and removing it gives the box back what it held before", () => {
    const searching = ViewState.make(Struct.assign(before, { search: "bracket" }))
    const search: ViewChange = SearchChange.make({ kind: "Search", text: "steel brackets" })
    const after = applyAll({ state: searching, changes: [search], columns: records, opened })
    expect(after.state.search).toBe("steel brackets")
    expect(say(records, search)).toBe("Searched for “steel brackets”")
    const searchPatch = after.patches[0]
    assertDefined(searchPatch)
    expect(revert(after.state, searchPatch)).toEqual(searching)
    const cleared = applyAll({
      state: after.state,
      changes: [ClearChange.make({ kind: "Clear", what: "Everything" })],
      columns: records,
      opened
    })
    expect(cleared.state.search).toBe("")
    expect(overtaken(search, [ClearChange.make({ kind: "Clear", what: "Search" })])).toBe(true)
  })
})

describe("a change a later one overtook", () => {
  it("is overtaken by a later change to the same part of the view, and only by that", () => {
    const sortByName: ViewChange = SortChange.make({ kind: "Sort", column: "name", direction: "Asc" })
    expect(overtaken(sortByName, [SortChange.make({ kind: "Sort", column: "code", direction: "Desc" })])).toBe(true)
    expect(overtaken(sortByName, [HideChange.make({ kind: "Hide", column: "code" })])).toBe(false)
    const unit: ViewChange = FilterChange.make({ kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] })
    expect(
      overtaken(unit, [FilterChange.make({ kind: "Filter", column: "price", operator: "lt", values: ["10"] })])
    ).toBe(false)
    expect(overtaken(unit, [ClearChange.make({ kind: "Clear", what: "Filters" })])).toBe(true)
    expect(
      overtaken(ClearChange.make({ kind: "Clear", what: "Everything" }), [
        ShowChange.make({ kind: "Show", column: "code" })
      ])
    ).toBe(true)
  })
})

describe("taking a change back", () => {
  it("never brings back a change the person removed since", () => {
    const byName: ViewChange = SortChange.make({ kind: "Sort", column: "name", direction: "Asc" })
    const byCode: ViewChange = SortChange.make({ kind: "Sort", column: "code", direction: "Desc" })
    const first = applyAll({ state: opened, changes: [byName], columns: records, opened })
    const second = applyAll({ state: first.state, changes: [byCode], columns: records, opened })
    const firstPatch = first.patches[0]
    const secondPatch = second.patches[0]
    assertDefined(firstPatch)
    assertDefined(secondPatch)
    const removedFirst = { change: byName, patch: firstPatch, removed: true }
    const back = takeBack(second.state, { change: byCode, patch: secondPatch, removed: false }, [removedFirst])
    expect(back.sorting).toEqual([])
    const kept = takeBack(second.state, { change: byCode, patch: secondPatch, removed: false }, [
      { ...removedFirst, removed: false }
    ])
    expect(kept.sorting).toEqual([{ id: "name", desc: false }])
  })
})

it.effect(
  "restores old filter patches with the same precedence and keeps an isBetween filter on the wire",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const range = {
      id: "code",
      value: ["1", "3"],
      variant: "number",
      operator: "isBetween",
      filterId: "code-0"
    } as const
    const column = { column: "code", columnFilters: [range] }
    const asserts = new TestSchema.Asserts(Patch)
    const decode = asserts.decoding()
    const restore = Patch.to.schema.fields.filterRestore.schema
    const decoded = Patch.make({
      filterRestore: restore.cases.Column.make({ column: "code", filters: [ViewFilter.make(range)] })
    })
    const all = Patch.make({ filterRestore: restore.cases.All.make({ filters: [] }) })
    const partial = Patch.make({
      filterRestore: restore.cases.Column.make({ column: "code", filters: [] })
    })
    yield* decode.succeedEffect(column, decoded)
    yield* asserts.encoding().succeedEffect(decoded, column)
    yield* decode.succeedEffect({ ...column, filters: [] }, all)
    yield* asserts.encoding().succeedEffect(all, { filters: [] })
    yield* decode.succeedEffect({ column: "code" }, partial)
    yield* decode.succeedEffect({ columnFilters: [range] }, Patch.make({}))
    expect(revert(before, decoded).filters).toEqual([ViewFilter.make(range)])
    expect(revert(before, all).filters).toEqual([])
    expect(revert(before, partial).filters).toEqual([])
    expect(revert(before, Patch.make({})).filters).toEqual(before.filters)
  })
)

it("describes the three optional arrays in the encoded patch schema", () => {
  const document = S.toJsonSchemaDocument(Patch)
  expect(document.schema).toEqual({ $ref: "#/$defs/@inventory~1catalog-web~1StoredPatch" })
  expect(document.definitions["@inventory/catalog-web/StoredPatch"]).toMatchObject({
    properties: {
      sorting: { allOf: [{ description: "The previous order of the table" }] },
      columnFilters: { allOf: [{ description: "The previous filters on the column named by this patch" }] },
      filters: {
        allOf: [{ description: "The previous filters on all columns, which take precedence over one column" }]
      }
    }
  })
})
