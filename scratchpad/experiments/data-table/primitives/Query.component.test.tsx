import { RegistryProvider } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { Popover } from "@inventory/ui/components/popover"

import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { NotOrderable } from "../core/Ordering/Ordering.policy.ts"
import { PropertyByName } from "../core/Property/Property.model.ts"
import { itemsTable } from "../DataTable.data.ts"
import { Condition } from "../table/Condition.ts"
import type { ConditionOperator, OneValueOperator, SeveralValueOperator, TwoValueOperator } from "../table/Condition.ts"
import { conditionOfDraft } from "../table/QueryEdit.rules.ts"
import { OperandUnreadable } from "../table/QueryRefused.ts"
import { TableQuery } from "../table/TableQuery.ts"
import type { ScalarValue } from "../core/Value/Value.model.ts"
import { FilterBar } from "./FilterBar.component.tsx"
import { chipsOf } from "./FilterBar.rules.ts"
import { FilterForm } from "./FilterPopup.component.tsx"
import { FilterPopupScope } from "./FilterPopup.atoms.ts"
import { SortIndicator } from "./HeaderMenu.component.tsx"
import { chipOfColumn, headingItems } from "./HeaderMenu.rules.ts"
import { NoMatch } from "./NoMatch.component.tsx"
import { conditionSentence, problemSentence, refusalSentence, selectorLabel } from "./QueryWords.rules.ts"
import { CountLine } from "./Toolbar.component.tsx"

const table = Result.getOrThrow(itemsTable)
const name = (text: string) => PropertyApiName.make(text)
const column = (property: string) =>
  O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === property))
const one = (property: string, operator: OneValueOperator, value: ScalarValue) =>
  Condition.cases.One.make({ property: name(property), operator, value })
const two = (property: string, operator: TwoValueOperator, from: ScalarValue, to: ScalarValue) =>
  Condition.cases.Two.make({ property: name(property), operator, from, to })
const several = (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<ScalarValue>) =>
  Condition.cases.Several.make({ property: name(property), operator, values })

// Drawn as the browser first receives it, under a registry of its own.
const render = (node: React.ReactNode): string =>
  ReactDOMServer.renderToStaticMarkup(<RegistryProvider>{node}</RegistryProvider>)

const queryOf = (query: TableQuery) => Atom.make(query)

// The text of each option of the first <select>, in order.
const optionsOf = (html: string): ReadonlyArray<string> =>
  pipe(
    Str.split(html, "<option"),
    A.drop(1),
    A.map((option) => pipe(Str.split(option, ">"), A.get(1), O.getOrElse(() => ""), Str.split("<"), A.headNonEmpty))
  )

const supplies = Filter.oneOf(name("category"), ["Supplies"])
const underFiveHundred = Filter.lte(name("quantityOnHand"), 499)

describe("the toolbar's sentences", () => {
  it("say a chip in the column's words, a code in its owner's", () => {
    expect([
      conditionSentence(column("category"), several("category", "IsAnyOf", ["Supplies", "RawMaterials"])),
      conditionSentence(column("quantityOnHand"), two("quantityOnHand", "Between", 10, 1500)),
      conditionSentence(column("name"), one("name", "Contains", "steel")),
      conditionSentence(column("unitCost"), one("unitCost", "AtLeast", "4.50")),
      conditionSentence(column("lotTracked"), one("lotTracked", "Is", true)),
      conditionSentence(
        column("firstReceivedOn"),
        Condition.cases.None.make({ property: name("firstReceivedOn"), operator: "IsNotSet" })
      )
    ]).toEqual([
      "Category is any of supplies, raw-materials",
      "Quantity on hand is between 10 and 1,500",
      "Name contains “steel”",
      "Unit cost is at least 4.50",
      "Lot tracked is Yes",
      "First received on is not set"
    ])
  })

  // A condition set elsewhere (a link, slice 5) may hold a text that is not one of a coded column's codes: the chip
  // says it as written, never "undefined".
  it("say a value with no owner's words as it was written", () => {
    expect([
      conditionSentence(column("category"), one("category", "Contains", "raw-materials")),
      conditionSentence(column("category"), one("category", "Is", "Foo")),
      conditionSentence(column("category"), one("category", "Is", "RawMaterials"))
    ]).toEqual(["Category contains “raw-materials”", "Category is Foo", "Category is raw-materials"])
  })

  it("say why a query was refused, naming the column and the value", () => {
    const labelOf = selectorLabel(table)
    expect([
      refusalSentence(
        OperandUnreadable.make({
          type: "OperandUnreadable",
          property: PropertyByName.make({ apiName: name("quantityOnHand") }),
          operator: "Lte",
          operand: 21.5,
          message: "not an integer"
        }),
        labelOf
      ),
      refusalSentence(
        NotOrderable.make({ type: "NotOrderable", property: name("tags"), propertyType: "Array" }),
        labelOf
      )
    ]).toEqual([
      "21.5 is not a whole number, so Quantity on hand cannot use it.",
      "Tags cannot be sorted."
    ])
  })

  it("say what the popup's draft lacks", () => {
    const said = (operator: ConditionOperator, property: string, values: ReadonlyArray<string>) =>
      Result.match(conditionOfDraft(column(property), operator, values), {
        onFailure: problemSentence,
        onSuccess: () => "written"
      })
    expect([
      said("AtMost", "quantityOnHand", ["21.5"]),
      said("AtMost", "quantityOnHand", ["499"]),
      said("Between", "unitCost", ["4.5x", "9"]),
      said("Between", "unitCost", ["4.50", ""]),
      said("IsAnyOf", "category", []),
      said("OnOrAfter", "firstReceivedOn", ["2024-02-30"]),
      said("IsSet", "firstReceivedOn", []),
      said("Between", "quantityOnHand", ["500", "10"])
    ]).toEqual([
      "Type a whole number.",
      "written",
      "Type a decimal number.",
      "Type both ends of the range.",
      "Choose at least one value.",
      "Type a day.",
      "written",
      "From must not be after To."
    ])
  })
})

describe("the toolbar's primitives, as the browser receives them", () => {
  it("draw a chip's sentence and a remove button named for it", () => {
    const html = render(
      <FilterBar table={table} query={queryOf(TableQuery.make({ where: O.some(Filter.every([supplies])) }))} />
    )
    expect(html).toContain("Category is any of supplies")
    expect(html).toContain('aria-label="Remove filter Category is any of supplies"')
    expect(html).toContain("Clear filters")
  })

  it("draw the join switch with two chips and not with one", () => {
    const one = render(
      <FilterBar table={table} query={queryOf(TableQuery.make({ where: O.some(Filter.every([supplies])) }))} />
    )
    const two = render(
      <FilterBar
        table={table}
        query={queryOf(TableQuery.make({ where: O.some(Filter.every([supplies, underFiveHundred])) }))}
      />
    )
    expect(one).not.toContain("Show rows that match")
    expect(two).toContain("Show rows that match")
    expect(two).toContain("Quantity on hand is at most 499")
    expect(A.map(chipsOf(table, TableQuery.make({ where: O.some(Filter.some([supplies])) })), (chip) => chip.sentence))
      .toEqual(["Category is any of supplies"])
  })

  it("number a sorted heading only when two or more columns sort", () => {
    const second = render(<SortIndicator sorted={O.some({ index: 1, direction: "Desc" })} keys={2} />)
    const only = render(<SortIndicator sorted={O.some({ index: 0, direction: "Asc" })} keys={1} />)
    expect(second).toMatch(/>2<\/span>/)
    expect(second).toContain("(sorted descending, 2 of 2)")
    expect(only).not.toMatch(/>1<\/span>/)
    expect(only).toContain("(sorted ascending)")
  })

  it("offer no sort on Tags, and Remove sort only on a sorted column", () => {
    expect([
      headingItems(column("tags"), O.none()),
      headingItems(column("name"), O.none()),
      headingItems(column("name"), O.some({ index: 0, direction: "Asc" }))
    ]).toEqual([
      ["Filter"],
      ["SortAscending", "SortDescending", "Filter"],
      ["SortAscending", "SortDescending", "RemoveSort", "Filter"]
    ])
  })

  it("open a filtered column's own chip from its heading, not a second condition", () => {
    const query = TableQuery.make({
      where: O.some(Filter.every([supplies, Filter.lt(name("quantityOnHand"), 500), underFiveHundred]))
    })
    expect([
      chipOfColumn(query, column("quantityOnHand")),
      chipOfColumn(query, column("category")),
      chipOfColumn(query, column("unitCost"))
    ]).toEqual([
      O.some({ index: 2, condition: one("quantityOnHand", "AtMost", 499) }),
      O.some({ index: 0, condition: several("category", "IsAnyOf", ["Supplies"]) }),
      O.none()
    ])
  })

  it("list exactly the range conditions in the popup for Quantity on hand", () => {
    const quantity = column("quantityOnHand")
    const html = render(
      <Popover>
        <FilterPopupScope.Provider value={{ column: quantity, editing: O.none() }}>
          <FilterForm column={quantity} editing={O.none()} query={queryOf(TableQuery.empty)} />
        </FilterPopupScope.Provider>
      </Popover>
    )
    expect(optionsOf(html)).toEqual(["is between", "is at least", "is at most"])
    expect(html).toContain("Apply filter")
  })

  it("list the categories in the owner's words, the chip's own ticked", () => {
    const category = column("category")
    const editing = O.some({ index: 0, condition: several("category", "IsAnyOf", ["Supplies"]) })
    const html = render(
      <Popover>
        <FilterPopupScope.Provider value={{ column: category, editing }}>
          <FilterForm column={category} editing={editing} query={queryOf(TableQuery.empty)} />
        </FilterPopupScope.Provider>
      </Popover>
    )
    const labels = pipe(
      Str.split(html, "<label"),
      A.drop(1),
      A.map((label) => pipe(Str.split(label, ">"), A.get(1), O.getOrElse(() => ""), Str.split("<"), A.headNonEmpty))
    )
    expect(labels).toEqual(["Condition", "raw-materials", "components", "finished-goods", "packaging", "supplies"])
    expect(optionsOf(html)).toEqual(["is any of", "is none of"])
    expect(Str.split(html, 'aria-checked="true"').length - 1).toBe(1)
  })

  it("keep the table's header and say there is no match, with the way back", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <RegistryProvider>
        <table>
          <tbody>
            <NoMatch colSpan={9} search="" filtered query={queryOf(TableQuery.empty)} />
          </tbody>
        </table>
      </RegistryProvider>
    )
    expect(html).toMatch(/colspan="9"/i)
    expect(html).toContain("No rows match these filters.")
    expect(html).toContain("Clear filters and search")
    expect(render(<NoMatch colSpan={9} search="zzz" filtered={false} query={queryOf(TableQuery.empty)} />)).toContain(
      "No rows match “zzz”."
    )
  })

  it("count the rows the query leaves of the rows held", () => {
    expect([
      render(<CountLine matching={12} held={155} filtered />),
      render(<CountLine matching={155} held={155} filtered={false} />)
    ]).toEqual([expect.stringContaining("12 of 155 rows"), expect.stringContaining(">155 rows<")])
  })
})
