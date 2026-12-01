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
  Patch,
  Sort,
  ViewFilter,
  ViewState,
  applyAll,
  overtaken,
  revert,
  revertAll,
  describe as say,
  takeBack
} from "@inventory/catalog-web/TableViewState"

const columnStart = { sortable: true, hideable: true, operators: [], values: [] }
const column = (input: (typeof CatalogColumn)["~type.make.in"]): CatalogColumn => CatalogColumn.make(input)

/** The Records table's columns, as the page hands them over. */
const records: ColumnCatalog = [
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "name",
      label: "Name",
      type: "text",
      hideable: false,
      operators: ["iLike", "notILike"]
    })
  ),
  column(CatalogColumn.make({ ...columnStart, id: "code", label: "Code", type: "text", operators: ["iLike"] })),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "unit",
      label: "Unit",
      type: "select",
      operators: ["inArray", "notInArray"],
      values: ["Each", "Box"]
    })
  ),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "price",
      label: "Price",
      type: "number",
      operators: ["lt", "gt", "isEmpty"]
    })
  ),
  column(
    CatalogColumn.make({
      ...columnStart,
      id: "note",
      label: "Note",
      type: "text",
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
  SortChange.make({ kind: "sort", column: "name", direction: "desc" }),
  FilterChange.make({ kind: "filter", column: "unit", operator: "inArray", values: ["Box"] }),
  ShowChange.make({ kind: "show", column: "note" })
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
      changes: [ClearChange.make({ kind: "clear", what: "everything" })],
      columns: records,
      opened
    })
    expect(after.state).toEqual(opened)
    expect(revertAll(after.state, after.patches)).toEqual(before)
  })
})

describe("a search the assistant puts in the box", () => {
  it("is listed, and removing it gives the box back what it held before", () => {
    const searching = ViewState.make({ ...before, search: "bracket" })
    const search: ViewChange = SearchChange.make({ kind: "search", text: "steel brackets" })
    const after = applyAll({ state: searching, changes: [search], columns: records, opened })
    expect(after.state.search).toBe("steel brackets")
    expect(say(records, search)).toBe("Searched for “steel brackets”")
    const searchPatch = after.patches[0]
    assertDefined(searchPatch)
    expect(revert(after.state, searchPatch)).toEqual(searching)
    const cleared = applyAll({
      state: after.state,
      changes: [ClearChange.make({ kind: "clear", what: "everything" })],
      columns: records,
      opened
    })
    expect(cleared.state.search).toBe("")
    expect(overtaken(search, [ClearChange.make({ kind: "clear", what: "search" })])).toBe(true)
  })
})

describe("a change a later one overtook", () => {
  it("is overtaken by a later change to the same part of the view, and only by that", () => {
    const sortByName: ViewChange = SortChange.make({ kind: "sort", column: "name", direction: "asc" })
    expect(overtaken(sortByName, [SortChange.make({ kind: "sort", column: "code", direction: "desc" })])).toBe(true)
    expect(overtaken(sortByName, [HideChange.make({ kind: "hide", column: "code" })])).toBe(false)
    const unit: ViewChange = FilterChange.make({ kind: "filter", column: "unit", operator: "inArray", values: ["Box"] })
    expect(
      overtaken(unit, [FilterChange.make({ kind: "filter", column: "price", operator: "lt", values: ["10"] })])
    ).toBe(false)
    expect(overtaken(unit, [ClearChange.make({ kind: "clear", what: "filters" })])).toBe(true)
    expect(
      overtaken(ClearChange.make({ kind: "clear", what: "everything" }), [
        ShowChange.make({ kind: "show", column: "code" })
      ])
    ).toBe(true)
  })
})

describe("taking a change back", () => {
  it("never brings back a change the person removed since", () => {
    const byName: ViewChange = SortChange.make({ kind: "sort", column: "name", direction: "asc" })
    const byCode: ViewChange = SortChange.make({ kind: "sort", column: "code", direction: "desc" })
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
  expect(document.schema).toMatchObject({
    properties: {
      sorting: { allOf: [{ description: "The previous order of the table" }] },
      columnFilters: { allOf: [{ description: "The previous filters on the column named by this patch" }] },
      filters: {
        allOf: [{ description: "The previous filters on all columns, which take precedence over one column" }]
      }
    }
  })
})
