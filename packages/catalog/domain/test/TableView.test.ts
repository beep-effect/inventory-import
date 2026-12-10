/**
 * The table assistant's command: what decodes, what the catalog refuses, and what the fixed rules read. The claim
 * that would hurt most if wrong is that an answer naming anything the table does not have is refused whole.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import {
  FilterChange,
  HideChange,
  SearchChange,
  SortChange,
  ViewChange
} from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { answerByRules } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { checkCommand, readByRules } from "@inventory/catalog-domain/Assistant/TableView.rules"
const column = (input: Partial<CatalogColumn> & Pick<CatalogColumn, "id" | "label" | "type">): CatalogColumn =>
  CatalogColumn.make({
    sortable: true,
    hideable: true,
    operators: [],
    values: [],
    ...input
  })

/** The Items table's columns, as the page hands them over. */
const items: ColumnCatalog = [
  column({ id: "name", label: "Name", type: "Text", hideable: false, operators: ["iLike", "notILike"] }),
  column({ id: "code", label: "Code", type: "Text", operators: ["iLike"] }),
  column({
    id: "unit",
    label: "Unit",
    type: "Select",
    operators: ["inArray", "notInArray"],
    values: ["Each", "Box", "kg"]
  }),
  column({ id: "counted", label: "Count", type: "Boolean", operators: ["eq"] }),
  column({ id: "price", label: "Price", type: "Number", operators: ["lt", "gt", "isEmpty"] }),
  column({ id: "note", label: "Note", type: "Text", sortable: false, operators: ["iLike"] })
]

const check = (changes: ReadonlyArray<ViewChange>) => checkCommand({ changes, columns: items, searchable: false })

describe("the command a model may answer", () => {
  it("decodes the shape the model is asked for, and refuses a kind of change it is not", () => {
    expect(
      Result.isSuccess(
        ViewCommand.decodeUnknownResult({ changes: [{ kind: "Sort", column: "name", direction: "Desc" }], cannot: "" })
      )
    ).toBe(true)
    expect(
      Result.isFailure(ViewCommand.decodeUnknownResult({ changes: [{ kind: "group", column: "unit" }], cannot: "" }))
    ).toBe(true)
    expect(
      Result.isFailure(
        ViewCommand.decodeUnknownResult({ changes: [{ kind: "Sort", column: "name", direction: "up" }], cannot: "" })
      )
    ).toBe(true)
    expect(Result.isFailure(ViewCommand.decodeUnknownResult({ changes: [], cannot: Str.repeat(301)("x") }))).toBe(true)
  })

  it("refuses a column the table does not have, with a sentence, and changes nothing", () => {
    const outcome = check([
      FilterChange.make({ kind: "Filter", column: "counted", operator: "eq", values: ["true"] }),
      FilterChange.make({ kind: "Filter", column: "vendor", operator: "isEmpty", values: [] })
    ])
    expect(outcome).toEqual(
      Result.fail("The answer named a column this table does not have (“vendor”), so nothing was changed.")
    )
  })

  it("refuses an operator the column does not allow, a value not in its list and a yes-or-no that is neither", () => {
    expect(
      Result.isFailure(check([FilterChange.make({ kind: "Filter", column: "unit", operator: "lt", values: ["Each"] })]))
    ).toBe(true)
    expect(
      check([FilterChange.make({ kind: "Filter", column: "unit", operator: "inArray", values: ["Pallet"] })])
    ).toEqual(Result.fail("“Pallet” is not one of the values of Unit, so nothing was changed."))
    expect(
      Result.isFailure(
        check([FilterChange.make({ kind: "Filter", column: "counted", operator: "eq", values: ["maybe"] })])
      )
    ).toBe(true)
    expect(
      Result.isFailure(check([FilterChange.make({ kind: "Filter", column: "price", operator: "gt", values: ["ten"] })]))
    ).toBe(true)
    expect(Result.isFailure(check([HideChange.make({ kind: "Hide", column: "name" })]))).toBe(true)
    expect(Result.isFailure(check([SortChange.make({ kind: "Sort", column: "note", direction: "Asc" })]))).toBe(true)
    expect(Result.isFailure(check([SearchChange.make({ kind: "Search", text: "bolt" })]))).toBe(true)
  })

  it("discards an operand supplied to an emptiness filter on Price", () => {
    const filter = FilterChange.make({ column: "price", operator: "isEmpty", values: ["10"] })
    expect(check([filter])).toEqual(Result.succeed([Struct.assign(filter, { values: [] })]))
  })

  it("refuses a Price comparison with no operand, even after a valid sort", () => {
    const filter = FilterChange.make({ column: "price", operator: "gt", values: [] })
    const sort = SortChange.make({ column: "price", direction: "Asc" })
    const refusal = Result.fail("The filter on Price had nothing to compare with, so nothing was changed.")
    expect(check([filter])).toEqual(refusal)
    expect(check([sort, filter])).toEqual(refusal)
  })

  it("spells a list value as the table does", () => {
    expect(
      check([FilterChange.make({ kind: "Filter", column: "unit", operator: "inArray", values: ["box", "BOX"] })])
    ).toEqual(Result.succeed([{ kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] }]))
  })

  /** A change that passed names a column of the catalog and, for a filter, an operator and values it allows. */
  const expectAllowed = (passed: ViewChange): void => {
    if (ViewChange.isAnyOf(["Clear", "Search"])(passed)) return
    const found = A.findFirst(items, (c) => c.id === passed.column)
    assertTrue(O.isSome(found), "expected the tested value to be present")
    if (!ViewChange.guards.Filter(passed)) return
    expect(found.value.operators).toContain(passed.operator)
    if (found.value.type !== "Select") return
    for (const value of passed.values) expect(found.value.values).toContain(value)
  }

  // Whatever a model answers, a change that passes names a column of the catalog, with an operator that column
  // allows: nothing outside the catalog ever reaches the table.
  it.prop(
    "every change that passes names a column and an operator the catalog allows",
    { change: ViewChange },
    ({ change }) => {
      const outcome = check([change])
      Result.match(outcome, {
        onFailure: (sentence) => expect(sentence.length).toBeGreaterThan(0),
        onSuccess: (changes) => {
          for (const passed of changes) expectAllowed(passed)
        }
      })
    }
  )
})

describe("the fixed rules", () => {
  const read = (prompt: string) => readByRules({ prompt, columns: items, searchable: true })

  it("read sort, hide, show, only and clear, joined by and", () => {
    expect(read("Sort by name descending and hide the note")).toEqual(
      Result.succeed([
        { kind: "Sort", column: "name", direction: "Desc" },
        { kind: "Hide", column: "note" }
      ])
    )
    expect(read("sort by price")).toEqual(Result.succeed([{ kind: "Sort", column: "price", direction: "Asc" }]))
    expect(read("only box")).toEqual(
      Result.succeed([{ kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] }])
    )
    expect(read("show items we count")).toEqual(
      Result.succeed([{ kind: "Filter", column: "counted", operator: "eq", values: ["true"] }])
    )
    expect(read("Show code.")).toEqual(Result.succeed([{ kind: "Show", column: "code" }]))
    expect(read("clear")).toEqual(Result.succeed([{ kind: "Clear", what: "Everything" }]))
    expect(read("clear filters")).toEqual(Result.succeed([{ kind: "Clear", what: "Filters" }]))
  })

  it("tries showing a column before reading the same request as a filter", () => {
    expect(read("show only box")).toEqual(
      Result.succeed([{ kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] }])
    )
    const onlyBox = column({ id: "only-box", label: "Only Box", type: "Text" })
    expect(readByRules({ prompt: "show only box", columns: [...items, onlyBox], searchable: true })).toEqual(
      Result.succeed([{ kind: "Show", column: "only-box" }])
    )
  })

  it("read find, search for and look for as words for the search box, which only a searchable table takes", () => {
    expect(read("Find the M8 washers")).toEqual(Result.succeed([{ kind: "Search", text: "m8 washers" }]))
    expect(read("search for AL-FB then sort by name")).toEqual(
      Result.succeed([
        { kind: "Search", text: "al-fb" },
        { kind: "Sort", column: "name", direction: "Asc" }
      ])
    )
    expect(read("look for all the gaskets")).toEqual(Result.succeed([{ kind: "Search", text: "gaskets" }]))
    expect(read("clear the search")).toEqual(Result.succeed([{ kind: "Clear", what: "Search" }]))
    const searched = [SearchChange.make({ text: "m8 washers" })]
    expect(checkCommand({ changes: searched, columns: items, searchable: true })).toEqual(Result.succeed(searched))
    expect(Result.isFailure(checkCommand({ changes: searched, columns: items, searchable: false }))).toBe(true)
    // Past the bound on purpose: `checkCommand` is what refuses it.
    const tooLong = [SearchChange.make({ text: Str.repeat(201)("x") }, { disableChecks: true })]
    expect(checkCommand({ changes: tooLong, columns: items, searchable: true })).toEqual(
      Result.fail("A search can be at most 200 characters, so nothing was changed.")
    )
    expect(checkCommand({ changes: tooLong, columns: items, searchable: false })).toEqual(
      Result.fail("This table has no search box; ask for a filter on a column instead, so nothing was changed.")
    )
    const limit = Str.repeat(200)("x")
    const maximum = [SearchChange.make({ text: limit })]
    expect(checkCommand({ changes: maximum, columns: items, searchable: true })).toEqual(Result.succeed(maximum))
    expect(checkCommand({ changes: maximum, columns: items, searchable: false })).toEqual(
      Result.fail("This table has no search box; ask for a filter on a column instead, so nothing was changed.")
    )
    expect(read("nonsense xyz then nonsense abc")).toEqual(Result.fail("The rules could not read “nonsense xyz”."))
  })

  it("refuse a search of 201 characters asked of the rules with the length sentence, and take one of 200", () => {
    const ask = (words: string) =>
      answerByRules({
        request: ViewRequest.make({ prompt: `find ${words}`, table: "Items", columns: items, searchable: true }),
        why: "The model is turned off."
      })
    assertFailure(
      Result.mapError(ask(Str.repeat(201)("x")), (refusal) => refusal.reason),
      "A search can be at most 200 characters, so nothing was changed."
    )
    assertSuccess(
      Result.map(ask(Str.repeat(200)("x")), (answer) => answer.changes),
      [SearchChange.make({ text: Str.repeat(200)("x") })]
    )
  })

  it("refuse a search of 201 characters asked of the rules as checkCommand would, in its place", () => {
    const long = `find ${Str.repeat(201)("x")}`
    expect(readByRules({ prompt: long, columns: items, searchable: false })).toEqual(
      Result.fail("This table has no search box; ask for a filter on a column instead, so nothing was changed.")
    )
    expect(readByRules({ prompt: `${long} then nonsense xyz`, columns: items, searchable: true })).toEqual(
      Result.fail("The rules could not read “nonsense xyz”.")
    )
    expect(readByRules({ prompt: `sort by price then ${long}`, columns: items, searchable: true })).toEqual(
      Result.fail("A search can be at most 200 characters, so nothing was changed.")
    )
  })

  it("read 'only' and a yes-or-no column by its heading, its first words, or after 'not'", () => {
    const flagged: ColumnCatalog = [
      ...items,
      column({ id: "preferred", label: "Preferred vendor", type: "Boolean", operators: ["eq"] }),
      column({ id: "active", label: "Active?", type: "Select", operators: ["inArray"], values: ["Yes", "No"] })
    ]
    const readFlag = (prompt: string) => readByRules({ prompt, columns: flagged, searchable: true })
    const yes = [{ kind: "Filter", column: "preferred", operator: "eq", values: ["true"] }]
    for (const prompt of [
      "only preferred",
      "Only the preferred ones",
      "just preferred vendors",
      "only preferred vendor"
    ])
      expect(readFlag(prompt)).toEqual(Result.succeed(yes))
    expect(readFlag("only not preferred")).toEqual(
      Result.succeed([{ kind: "Filter", column: "preferred", operator: "eq", values: ["false"] }])
    )
    expect(readFlag("only preferred, sort by price descending")).toEqual(
      Result.succeed([...yes, { kind: "Sort", column: "price", direction: "Desc" }])
    )
    expect(readFlag("only active")).toEqual(
      Result.succeed([{ kind: "Filter", column: "active", operator: "inArray", values: ["Yes"] }])
    )
    // Every answer the rules give passes the same check a model's does.
    const answer = readFlag("only preferred")
    assertTrue(Result.isSuccess(answer), "expected the tested value to be present")
    expect(Result.isSuccess(checkCommand({ changes: answer.success, columns: flagged, searchable: false }))).toBe(true)
  })

  it("keeps the earliest matching heading and prefers a boolean for the same heading", () => {
    const select = column({
      id: "select",
      label: "Active links",
      type: "Select",
      operators: ["inArray"],
      values: ["Yes", "No"]
    })
    const flag = column({ id: "flag", label: "Active", type: "Boolean", operators: ["eq"] })
    const exactFlag = column({ id: "exact", label: "Active links", type: "Boolean", operators: ["eq"] })
    const prompt = "only active links"
    expect(readByRules({ prompt, columns: [flag, select], searchable: true })).toEqual(
      Result.succeed([{ kind: "Filter", column: "select", operator: "inArray", values: ["Yes"] }])
    )
    expect(readByRules({ prompt, columns: [select, exactFlag], searchable: true })).toEqual(
      Result.succeed([{ kind: "Filter", column: "exact", operator: "eq", values: ["true"] }])
    )
  })

  it("read every request the README, the box's hint and its suggestions offer on the Items table", () => {
    const withKilogram: ColumnCatalog = A.map(items, (entry) =>
      entry.id === "unit" ? Struct.assign(entry, { values: [...entry.values, "Kilogram"] }) : entry
    )
    const offered = [
      // README, "What to try first"
      "sort by quantity descending and only Kilogram",
      // The box's hint, with and without a search box
      "Find brackets, sort by name, only Box",
      "Sort by name, only Box, hide Note",
      // The suggestions under the box: a sortable text column, a list value, a hideable text column, Clear
      "Sort by Name",
      "Only Each",
      "Hide Code",
      "Clear"
    ]
    const withQuantity: ColumnCatalog = [
      ...withKilogram,
      column({ id: "quantity", label: "Quantity", type: "Number", operators: ["lt", "gt"] })
    ]
    for (const prompt of offered) {
      const answer = readByRules({ prompt, columns: withQuantity, searchable: true })
      expect(Result.isSuccess(answer), prompt).toBe(true)
      assertTrue(Result.isSuccess(answer), "expected the tested value to be present")
      expect(
        Result.isSuccess(checkCommand({ changes: answer.success, columns: withQuantity, searchable: true })),
        prompt
      ).toBe(true)
    }
  })

  it("refuse the whole request when one part is not theirs, naming that part", () => {
    const outcome = read("sort by name and show items with no vendor")
    expect(Result.isFailure(outcome)).toBe(true)
    assertTrue(Result.isFailure(outcome), "expected the tested value to be present")
    expect(outcome.failure).toContain("“show items with no vendor”")
    expect(Result.isFailure(read("sort by colour"))).toBe(true)
    expect(Result.isFailure(read("   "))).toBe(true)
  })
})
