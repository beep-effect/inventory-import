import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { readerTags } from "@beep/locale/LocaleTag"
import {
  Condition,
  ConditionOperator,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "@beep/table-schema/Condition"
import { FacetChoice } from "@beep/table-schema/Facet"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import { PropertyApiName, StructFieldApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { StructFieldOfProperty } from "@beep/table-schema/Property"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { ScalarValue } from "@beep/table-schema/Value"

import { queryOfRows, rowFrom } from "@inventory/data-table/FilterMenu.rules"
import { interpret } from "@inventory/data-table/Interpret.rules"
import {
  DraftProblem,
  addCondition,
  addSortKey,
  chooseOrder,
  clearAll,
  clearFilters,
  conditionOfDraft,
  conditionsOf,
  cycleSort,
  daysChosen,
  facetChosen,
  fromFilter,
  instantDaysChosen,
  joinOf,
  operandOf,
  operatorsFor,
  orderShown,
  rangeChosen,
  removeCondition,
  removeSortKey,
  removeSortOf,
  replaceCondition,
  reverseSortKey,
  setDays,
  setFacet,
  setInstantDays,
  setJoin,
  setOrderBy,
  setRange,
  setRangeOf,
  setSearch,
  setWithin,
  sortFirst,
  sortPriority,
  tickedChoice,
  toFilter,
  updateSortKey,
  withConditions,
  withOrderShown
} from "@inventory/data-table/QueryEdit.rules"

import { itemsMetadata, itemsSearch, itemsTable } from "../../DataTable.data.tsx"
import { everyTypeRows, everyTypeTable } from "../../EveryType.data.tsx"

const metadata = Result.getOrThrow(itemsMetadata)
const table = Result.getOrThrow(itemsTable)
const properties = metadata.objectType.properties
const name = (text: string) => PropertyApiName.make(text)

const column = (property: string) =>
  O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === property))

const none: {
  (operator: NoValueOperator): (property: string) => Condition.None
  (property: string, operator: NoValueOperator): Condition.None
} = dual(2, (property: string, operator: NoValueOperator) =>
  Condition.cases.None.make({ property: name(property), operator })
)
const one: {
  (operator: OneValueOperator, value: ScalarValue): (property: string) => Condition.One
  (property: string, operator: OneValueOperator, value: ScalarValue): Condition.One
} = dual(3, (property: string, operator: OneValueOperator, value: ScalarValue) =>
  Condition.cases.One.make({ property: name(property), operator, value })
)
const two: {
  (operator: TwoValueOperator, from: ScalarValue, to: ScalarValue): (property: string) => Condition.Two
  (property: string, operator: TwoValueOperator, from: ScalarValue, to: ScalarValue): Condition.Two
} = dual(4, (property: string, operator: TwoValueOperator, from: ScalarValue, to: ScalarValue) =>
  Condition.cases.Two.make({ property: name(property), operator, from, to })
)
const several: {
  (
    operator: SeveralValueOperator,
    values: A.NonEmptyReadonlyArray<ScalarValue>
  ): (property: string) => Condition.Several
  (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<ScalarValue>): Condition.Several
} = dual(3, (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<ScalarValue>) =>
  Condition.cases.Several.make({ property: name(property), operator, values })
)

// One condition of every operator, each on a column of the items table that offers it.
const everyOperator: ReadonlyArray<Condition> = [
  one("lotTracked", "Is", true),
  one("category", "IsNot", "Supplies"),
  one("name", "Contains", "tape"),
  one("name", "DoesNotContain", "tape"),
  one("name", "StartsWith", "steel"),
  one("name", "EndsWith", "größe"),
  one("quantityOnHand", "Lt", 500),
  one("quantityOnHand", "Lte", 499),
  one("firstReceivedOn", "Gt", "2024-01-01"),
  one("firstReceivedOn", "Gte", "2024-01-01"),
  two("quantityOnHand", "Between", 10, 500),
  several("category", "IsAnyOf", ["Supplies", "Packaging"]),
  several("category", "IsNoneOf", ["Supplies"]),
  several("tags", "HasAnyOf", ["hazmat", "fragile"]),
  several("tags", "HasAllOf", ["hazmat", "fragile"]),
  several("tags", "HasNoneOf", ["hazmat"]),
  none("firstReceivedOn", "IsNotSet"),
  none("firstReceivedOn", "IsSet")
]

const supplies = FilterBehavior.eq("category", "Supplies")
const underFiveHundred = FilterBehavior.lte("quantityOnHand", 499)
const lotTracked = FilterBehavior.eq("lotTracked", true)

const query = (where: FilterModel.ObjectFilter) => TableQuery.make({ where: O.some(where) })

describe("a condition and the port's tree", () => {
  it("covers every operator once, and each operator is in exactly one case", () => {
    expect(A.dedupe(A.map(everyOperator, (found) => found.operator))).toHaveLength(18)
    const cases = [NoValueOperator, OneValueOperator, TwoValueOperator, SeveralValueOperator]
    expect(
      A.map(
        ConditionOperator.literals,
        (operator) => A.filter(cases, (kit) => A.contains(kit.literals, operator)).length
      )
    ).toEqual(A.makeBy(18, () => 1))
  })

  it("reads back every condition it writes, and each one passes the port's checks", () => {
    A.forEach(everyOperator, (written) => {
      const filter = toFilter(written)
      expect(fromFilter(filter, properties)).toEqual(O.some(written))
      assertDefined(
        interpret(query(filter), [], metadata, { locale: readerTags.english, search: itemsSearch }).pipe(
          Result.getOrThrow
        )
      )
    })
  })

  it("writes the port's shapes: a leaf, a Not of one, an And of two bounds, an Or or And of Contains, an IsNull", () => {
    const typeOf = (written: Condition) => toFilter(written).type
    expect(A.map(everyOperator, typeOf)).toEqual([
      "Eq",
      "Not",
      "ContainsText",
      "Not",
      "StartsWith",
      "EndsWith",
      "Lt",
      "Lte",
      "Gt",
      "Gte",
      "And",
      "In",
      "Not",
      "Or",
      "And",
      "Not",
      "IsNull",
      "IsNull"
    ])
    expect(toFilter(several("tags", "HasAnyOf", ["hazmat"]))).toEqual(FilterBehavior.contains("tags", "hazmat"))
  })

  it("reads back 'has all of' one value, which is an And of one Contains", () => {
    const written = several("tags", "HasAllOf", ["food-safe"])
    expect(fromFilter(toFilter(written), properties)).toEqual(O.some(written))
  })

  // A condition holds exactly the values its operator takes: an empty "is any of" (which would keep every row), a range
  // with one end, two values for "contains" or a value for "is set" cannot be decoded, so none reaches `toFilter`.
  it("cannot hold values its operator does not take, an empty 'is any of' first", () => {
    const decode = S.decodeUnknownResult(Condition)
    const property = PropertyApiName.make
    const several = Condition.cases.Several.make({
      property: property("category"),
      operator: "IsAnyOf",
      values: ["Supplies"]
    })
    const { to: _to, ...rangeWithoutEnd } = Condition.cases.Two.make({
      property: property("quantityOnHand"),
      operator: "Between",
      from: 10,
      to: 20
    })
    const contains = Condition.cases.One.make({ property: property("name"), operator: "Contains", value: "a" })
    const isSet = Condition.cases.None.make({ property: property("firstReceivedOn"), operator: "IsSet" })
    const upperBound = Condition.cases.One.make({ property: property("quantityOnHand"), operator: "Lte", value: 10 })
    expect(
      A.map(
        [
          { ...several, values: [] },
          rangeWithoutEnd,
          { ...contains, value: ["a", "b"] },
          { ...isSet, value: "x" },
          { ...upperBound, operator: "Between" }
        ],
        (input) => Result.isFailure(decode(input, { onExcessProperty: "error" }))
      )
    ).toEqual([true, true, true, true, true])
  })

  // A shared address can carry a field of a group of fields beside its column: reading it as the column would drop it.
  it("reads no list condition where one of the leaves names a field of a group of fields", () => {
    const field = StructFieldOfProperty.make({
      propertyApiName: name("tags"),
      structFieldApiName: StructFieldApiName.make("unit")
    })
    const mixed = [FilterBehavior.contains("tags", "fragile"), FilterBehavior.contains(field, "cm")]
    expect([
      fromFilter(FilterBehavior.some(mixed), properties),
      fromFilter(FilterBehavior.every(mixed), properties),
      fromFilter(FilterBehavior.not(FilterBehavior.some(mixed)), properties)
    ]).toEqual([O.none(), O.none(), O.none()])
  })

  it("reads no condition from an Or of two properties, a range over two properties or a Not of a range", () => {
    expect([
      fromFilter(FilterBehavior.some([supplies, lotTracked]), properties),
      fromFilter(
        FilterBehavior.every([FilterBehavior.gte("quantityOnHand", 1), FilterBehavior.lte("unitCost", "2")]),
        properties
      ),
      fromFilter(
        FilterBehavior.not(
          FilterBehavior.every([FilterBehavior.gte("quantityOnHand", 1), FilterBehavior.lte("quantityOnHand", 2)])
        ),
        properties
      )
    ]).toEqual([O.none(), O.none(), O.none()])
  })
})

describe("the chips", () => {
  it("reads no chips from no filter, the children of the top join, or the one filter", () => {
    expect([
      conditionsOf(TableQuery.empty),
      conditionsOf(query(FilterBehavior.every([supplies, lotTracked]))),
      conditionsOf(query(supplies))
    ]).toEqual([[], [supplies, lotTracked], [supplies]])
    expect([joinOf(TableQuery.empty), joinOf(query(FilterBehavior.some([supplies, lotTracked])))]).toEqual([
      "And",
      "Or"
    ])
  })

  // The join switch is drawn from two chips on; with none there is nowhere to keep a join, so it starts as "And".
  it("stores one chip as the join of one, so the join survives the chips going and coming", () => {
    const one = pipe(
      TableQuery.empty,
      addCondition(supplies),
      addCondition(lotTracked),
      setJoin("Or"),
      removeCondition(1)
    )
    const many = pipe(TableQuery.empty, addCondition(supplies), setJoin("Or"), addCondition(lotTracked))
    expect([one.where, joinOf(many), conditionsOf(many)]).toEqual([
      O.some(FilterBehavior.some([supplies])),
      "Or",
      [supplies, lotTracked]
    ])
  })

  it("adds, replaces and removes a chip, keeping the others and the join", () => {
    const three = pipe(
      TableQuery.empty,
      addCondition(supplies),
      addCondition(underFiveHundred),
      addCondition(lotTracked),
      setJoin("Or")
    )
    const replaced = replaceCondition(three, 1, FilterBehavior.gte("quantityOnHand", 10))
    const removed = removeCondition(three, 0)
    expect([conditionsOf(replaced), joinOf(replaced)]).toEqual([
      [supplies, FilterBehavior.gte("quantityOnHand", 10), lotTracked],
      "Or"
    ])
    expect([conditionsOf(removed), joinOf(removed)]).toEqual([[underFiveHundred, lotTracked], "Or"])
    expect(replaceCondition(three, 7, supplies)).toBe(three)
  })

  it("flips the join with the same chips, and leaves no filter when the last chip or every chip goes", () => {
    const both = pipe(TableQuery.empty, addCondition(supplies), addCondition(underFiveHundred))
    expect(setJoin(both, "Or").where).toEqual(O.some(FilterBehavior.some([supplies, underFiveHundred])))
    expect(removeCondition(addCondition(TableQuery.empty, supplies), 0).where).toEqual(O.none())
    const sorted = sortFirst(both, name("name"), "Asc")
    const cleared = clearFilters(setSearch(sorted, "steel"))
    expect([cleared.where, cleared.orderBy, cleared.search]).toEqual([O.none(), sorted.orderBy, "steel"])
  })
})

describe("the sort", () => {
  const directions = (found: TableQuery) =>
    A.map(found.orderBy, (ordering) => [ordering.property, PropertyOrdering.directionOf(ordering)])

  it("sorts from a heading as today's does: the column first, the other keys kept, its own direction again clears it", () => {
    const two = pipe(TableQuery.empty, sortFirst(name("category"), "Asc"), addSortKey(name("unitCost")))
    expect(directions(two)).toEqual([
      ["category", "Asc"],
      ["unitCost", "Asc"]
    ])
    expect(directions(sortFirst(two, name("unitCost"), "Desc"))).toEqual([
      ["unitCost", "Desc"],
      ["category", "Asc"]
    ])
    expect(directions(sortFirst(two, name("name"), "Desc"))).toEqual([
      ["name", "Desc"],
      ["category", "Asc"],
      ["unitCost", "Asc"]
    ])
    expect(directions(sortFirst(two, name("category"), "Asc"))).toEqual([["unitCost", "Asc"]])
    expect(directions(sortFirst(two, name("category"), "Desc"))).toEqual([
      ["category", "Desc"],
      ["unitCost", "Asc"]
    ])
    expect(addSortKey(two, name("category"))).toBe(two)
  })

  it("reverses, removes and says the priority of a key", () => {
    const two = pipe(TableQuery.empty, addSortKey(name("category")), addSortKey(name("unitCost")))
    expect(directions(reverseSortKey(two, 0))).toEqual([
      ["category", "Desc"],
      ["unitCost", "Asc"]
    ])
    expect(directions(removeSortKey(two, 0))).toEqual([["unitCost", "Asc"]])
    expect(directions(removeSortOf(two, name("unitCost")))).toEqual([["category", "Asc"]])
    expect([sortPriority(two, name("unitCost")), sortPriority(two, name("name"))]).toEqual([
      O.some({ index: 1, direction: "Asc" }),
      O.none()
    ])
  })

  it("cycles a column: none, smallest first, largest first in its place, none", () => {
    const start = addSortKey(TableQuery.empty, name("category"))
    const steps = A.map([1, 2, 3], (times) =>
      directions(
        A.reduce(
          A.makeBy(times, () => name("unitCost")),
          start,
          (found, property) => cycleSort(found, property)
        )
      )
    )
    expect(steps).toEqual([
      [
        ["category", "Asc"],
        ["unitCost", "Asc"]
      ],
      [
        ["category", "Asc"],
        ["unitCost", "Desc"]
      ],
      [["category", "Asc"]]
    ])
  })
})

describe("the search box", () => {
  it("sets the words, cut at 200 characters", () => {
    expect([
      setSearch(TableQuery.empty, "steel tube").search,
      setSearch(TableQuery.empty, Str.padEnd(250, "y")("x")).search.length
    ]).toEqual(["steel tube", 200])
  })
})

describe("what a column offers", () => {
  it("offers each items column today's comparisons for its kind, in today's order, then the additions", () => {
    expect(
      A.map(["name", "category", "quantityOnHand", "unitCost", "lotTracked", "tags", "firstReceivedOn"], (property) => [
        property,
        operatorsFor(column(property))
      ])
    ).toEqual([
      ["name", ["Contains", "DoesNotContain", "Is", "IsNot", "IsNotSet", "IsSet", "StartsWith", "EndsWith"]],
      ["category", ["IsAnyOf", "IsNoneOf", "Is", "IsNot", "IsNotSet", "IsSet"]],
      ["quantityOnHand", ["Is", "IsNot", "Lt", "Lte", "Gt", "Gte", "Between", "IsNotSet", "IsSet"]],
      ["unitCost", ["Is", "IsNot", "Lt", "Lte", "Gt", "Gte", "Between", "IsNotSet", "IsSet"]],
      ["lotTracked", ["Is", "IsNot"]],
      ["tags", ["HasAnyOf", "HasAllOf", "HasNoneOf", "IsNotSet", "IsSet"]],
      ["firstReceivedOn", ["Is", "IsNot", "Lt", "Gt", "Lte", "Gte", "Between", "IsNotSet", "IsSet"]]
    ])
  })

  it("reads a typed operand as its column's data type, or says the type it could not be read as", () => {
    expect([
      operandOf(column("quantityOnHand"), " 42 "),
      operandOf(column("quantityOnHand"), "21.5"),
      operandOf(column("unitCost"), "4.50"),
      operandOf(column("unitCost"), "4.5x"),
      operandOf(column("firstReceivedOn"), "2024-06-19"),
      operandOf(column("firstReceivedOn"), "2024-02-30"),
      operandOf(column("tags"), "hazmat"),
      operandOf(column("lotTracked"), "true"),
      operandOf(column("name"), "   ")
    ]).toEqual([
      Result.succeed(42),
      Result.fail("Integer"),
      Result.succeed("4.50"),
      Result.fail("Decimal"),
      Result.succeed("2024-06-19"),
      Result.fail("Date"),
      Result.succeed("hazmat"),
      Result.succeed(true),
      Result.fail("String")
    ])
  })
})

describe("the filter popup's draft", () => {
  it("writes each case with exactly its values, and refuses a range whose start is after its end", () => {
    const written: {
      (
        property: string,
        typed: ReadonlyArray<string>
      ): (operator: ConditionOperator) => ReturnType<typeof conditionOfDraft>
      (operator: ConditionOperator, property: string, typed: ReadonlyArray<string>): ReturnType<typeof conditionOfDraft>
    } = dual(3, (operator: ConditionOperator, property: string, typed: ReadonlyArray<string>) =>
      conditionOfDraft(column(property), operator, typed)
    )
    expect([
      written("IsSet", "firstReceivedOn", ["stray"]),
      written("Lte", "quantityOnHand", [" 499 "]),
      written("Between", "quantityOnHand", ["10", "500"]),
      written("Between", "quantityOnHand", ["500", "10"]),
      written("Between", "quantityOnHand", ["10", "10"]),
      written("Between", "firstReceivedOn", ["2024-12-31", "2024-01-01"]),
      written("Between", "unitCost", ["10.5", "9.75"]),
      written("IsAnyOf", "category", ["Supplies", " ", "Packaging"]),
      written("IsAnyOf", "category", [" "])
    ]).toEqual([
      Result.succeed(none("firstReceivedOn", "IsSet")),
      Result.succeed(one("quantityOnHand", "Lte", 499)),
      Result.succeed(two("quantityOnHand", "Between", 10, 500)),
      Result.fail(DraftProblem.Reversed()),
      Result.succeed(two("quantityOnHand", "Between", 10, 10)),
      Result.fail(DraftProblem.Reversed()),
      Result.fail(DraftProblem.Reversed()),
      Result.succeed(several("category", "IsAnyOf", ["Supplies", "Packaging"])),
      Result.fail(DraftProblem.NoneChosen())
    ])
  })
})

describe("the quick facets", () => {
  const category = name("category")

  it("writes an In for the values ticked, an IsNull for Not set, an Or of both, and reads each back", () => {
    const values = setFacet(
      TableQuery.empty,
      category,
      FacetChoice.make({ values: ["Supplies", "Packaging"], blank: false })
    )
    const blank = setFacet(TableQuery.empty, category, FacetChoice.make({ values: [], blank: true }))
    const both = setFacet(TableQuery.empty, category, FacetChoice.make({ values: ["Supplies"], blank: true }))
    expect(A.map([values, blank, both], conditionsOf)).toEqual([
      [FilterBehavior.oneOf("category", ["Supplies", "Packaging"])],
      [FilterBehavior.isNull("category")],
      [FilterBehavior.some([FilterBehavior.oneOf("category", ["Supplies"]), FilterBehavior.isNull("category")])]
    ])
    expect(A.map([values, blank, both, TableQuery.empty], facetChosen(category))).toEqual([
      FacetChoice.make({ values: ["Supplies", "Packaging"], blank: false }),
      FacetChoice.make({ values: [], blank: true }),
      FacetChoice.make({ values: ["Supplies"], blank: true }),
      FacetChoice.make({ values: [], blank: false })
    ])
  })

  it("replaces its own condition in place, keeps the others and the join, and goes when nothing is ticked", () => {
    const start = pipe(TableQuery.empty, addCondition(underFiveHundred), setJoin("Or"))
    const ticked = setFacet(start, category, FacetChoice.make({ values: ["Supplies"], blank: false }))
    const changed = setFacet(
      addCondition(ticked, lotTracked),
      category,
      FacetChoice.make({ values: ["Packaging"], blank: false })
    )
    expect([conditionsOf(changed), joinOf(changed)]).toEqual([
      [underFiveHundred, FilterBehavior.oneOf("category", ["Packaging"]), lotTracked],
      "Or"
    ])
    expect(conditionsOf(setFacet(changed, category, FacetChoice.make({ values: [], blank: false })))).toEqual([
      underFiveHundred,
      lotTracked
    ])
  })

  // The keys the quick filter's list gives back after a tick: each value listed and ticked, "Not set" by its own key.
  it("keeps a chosen value the list does not show when another is ticked, and drops only the one unticked", () => {
    const chosen = FacetChoice.make({ values: ["Supplies", "Packaging"], blank: false })
    // Packaging is held by no row now, so the list shows only Supplies and Components; the person ticks Components.
    expect(tickedChoice(chosen, ["Supplies", "Components"], ["Supplies", "Packaging", "Components"], "\u0000")).toEqual(
      FacetChoice.make({ values: ["Supplies", "Packaging", "Components"], blank: false })
    )
    // The list not read yet: ticking "Not set" keeps both values chosen.
    expect(tickedChoice(chosen, [], ["Supplies", "Packaging", "\u0000"], "\u0000")).toEqual(
      FacetChoice.make({ values: ["Supplies", "Packaging"], blank: true })
    )
    // Unticking Supplies drops it alone.
    expect(tickedChoice(chosen, ["Supplies", "Components"], ["Packaging"], "\u0000")).toEqual(
      FacetChoice.make({ values: ["Packaging"], blank: false })
    )
  })

  it("leaves a condition on the property it did not write alone, and does not read it as ticked", () => {
    const noneOf = addCondition(TableQuery.empty, FilterBehavior.not(FilterBehavior.oneOf("category", ["Supplies"])))
    expect(facetChosen(noneOf, category)).toEqual(FacetChoice.make({ values: [], blank: false }))
    expect(conditionsOf(setFacet(noneOf, category, FacetChoice.make({ values: ["Packaging"], blank: false })))).toEqual(
      [
        FilterBehavior.not(FilterBehavior.oneOf("category", ["Supplies"])),
        FilterBehavior.oneOf("category", ["Packaging"])
      ]
    )
  })

  it("resets every filter and the search, and keeps the sort, as today's Reset does", () => {
    const busy = pipe(TableQuery.empty, addCondition(supplies), setSearch("steel"), sortFirst(name("name"), "Asc"))
    const reset = clearAll(busy)
    expect([reset.where, reset.search, reset.orderBy]).toEqual([O.none(), "", busy.orderBy])
  })
})

describe("the slider and the calendar", () => {
  const qty = name("quantityOnHand")
  const day = name("firstReceivedOn")

  it("writes the slider's range as one 'is between' in its place, reads it back, and removes it", () => {
    const start = addCondition(TableQuery.empty, toFilter(several("category", "IsAnyOf", ["Supplies"])))
    const ranged = setRange(start, qty, O.some([10, 500] as const))
    expect(conditionsOf(ranged)).toEqual([
      toFilter(several("category", "IsAnyOf", ["Supplies"])),
      toFilter(two("quantityOnHand", "Between", 10, 500))
    ])
    expect(rangeChosen(ranged, qty)).toEqual(O.some([10, 500]))
    const moved = setRange(ranged, qty, O.some([20, 30] as const))
    expect(conditionsOf(moved)[1]).toEqual(toFilter(two("quantityOnHand", "Between", 20, 30)))
    expect(conditionsOf(setRange(moved, qty, O.none()))).toEqual([
      toFilter(several("category", "IsAnyOf", ["Supplies"]))
    ])
  })

  // On a whole-number column the boxes can give 21.5: the range already set stays, and only Clear removes it.
  it("keeps the range set when an end the slider gives is not one of the column's values; Clear removes it", () => {
    const ranged = setRange(TableQuery.empty, qty, O.some([0, 1000] as const))
    const quantity = column("quantityOnHand")
    expect(setRangeOf(ranged, quantity, O.some([21.5, 1000] as const))).toEqual(Result.fail("Integer"))
    expect(setRangeOf(ranged, quantity, O.some([20, 30] as const))).toEqual(
      Result.succeed(setRange(ranged, qty, O.some([20, 30] as const)))
    )
    expect(setRangeOf(ranged, quantity, O.none())).toEqual(Result.succeed(setRange(ranged, qty, O.none())))
  })

  it("writes one day as 'is', a first and last day as 'is between', the same day twice as one day", () => {
    const oneDay = setDays(TableQuery.empty, day, O.some({ from: "2024-01-03", to: O.none() }))
    expect(conditionsOf(oneDay)).toEqual([toFilter(one("firstReceivedOn", "Is", "2024-01-03"))])
    const range = setDays(oneDay, day, O.some({ from: "2024-01-03", to: O.some("2024-02-01") }))
    expect(conditionsOf(range)).toEqual([toFilter(two("firstReceivedOn", "Between", "2024-01-03", "2024-02-01"))])
    expect(daysChosen(range, day)).toEqual(O.some({ from: "2024-01-03", to: O.some("2024-02-01") }))
    expect(conditionsOf(setDays(range, day, O.some({ from: "2024-01-03", to: O.some("2024-01-03") })))).toEqual([
      toFilter(one("firstReceivedOn", "Is", "2024-01-03"))
    ])
    assertNone(setDays(range, day, O.none()).where)
  })

  // A column of instants: the calendar's days are written as the filter menu's row writes them (`rowFrom`, then
  // `queryOfRows`), built apart here, and keep the same rows; they read back as days.
  it("writes days picked on a column of instants as the filter menu's row does, keeping the same rows, and reads them back", () => {
    const everyType = Result.getOrThrow(everyTypeTable)
    const everyRows = Result.getOrThrow(everyTypeRows)
    const instant = O.getOrThrow(A.findFirst(everyType.columns, (found) => found.property.name === "instant"))
    const at = name("instant")
    const kept = (asked: TableQuery) =>
      Result.map(
        interpret(asked, everyRows, everyType.metadata, { locale: readerTags.english, search: [] }),
        (found) => found.rows
      )
    const throughTheMenu: {
      (texts: ReadonlyArray<string>): (operator: ConditionOperator) => TableQuery
      (operator: ConditionOperator, texts: ReadonlyArray<string>): TableQuery
    } = dual(2, (operator: ConditionOperator, texts: ReadonlyArray<string>) =>
      queryOfRows(TableQuery.empty, [rowFrom(instant, "row-0", { property: at, operator, texts })], "And")
    )
    const sameAsTheMenu: {
      (operator: ConditionOperator, texts: ReadonlyArray<string>): (picked: TableQuery) => void
      (picked: TableQuery, operator: ConditionOperator, texts: ReadonlyArray<string>): void
    } = dual(3, (picked: TableQuery, operator: ConditionOperator, texts: ReadonlyArray<string>) => {
      const menu = throughTheMenu(operator, texts)
      expect(conditionsOf(picked)).toEqual(conditionsOf(menu))
      expect(A.isReadonlyArrayNonEmpty(conditionsOf(menu))).toBe(true)
      expect(kept(picked)).toEqual(kept(menu))
    })
    // Each row's instant as the reader's own day, worked out by the platform's clock apart from both paths.
    const twoDigits = (value: number) => pipe(`${value}`, Str.padStart(2, "0"))
    const localDay = (row: (typeof everyRows)[number]): O.Option<string> =>
      O.map(row.instant, (instantHeld) => {
        const local = DateTime.toDate(instantHeld)
        return `${local.getFullYear()}-${twoDigits(local.getMonth() + 1)}-${twoDigits(local.getDate())}`
      })
    const onDays = (keep: (day: string) => boolean) => A.filter(everyRows, (row) => O.exists(localDay(row), keep))
    const picked = O.getOrThrow(A.findFirst(everyRows, localDay))
    const oneDay = setInstantDays(TableQuery.empty, at, O.some({ from: picked, to: O.none() }))
    sameAsTheMenu(oneDay, "Is", [picked])
    expect(kept(oneDay)).toEqual(Result.succeed(onDays((day) => day === picked)))
    expect(instantDaysChosen(oneDay, at)).toEqual(O.some({ from: picked, to: O.none() }))
    const range = setInstantDays(oneDay, at, O.some({ from: "2024-01-15", to: O.some("2024-02-15") }))
    sameAsTheMenu(range, "Between", ["2024-01-15", "2024-02-15"])
    expect(kept(range)).toEqual(Result.succeed(onDays((day) => day >= "2024-01-15" && day <= "2024-02-15")))
    expect(Result.map(kept(range), A.isReadonlyArrayNonEmpty)).toEqual(Result.succeed(true))
    expect(instantDaysChosen(range, at)).toEqual(O.some({ from: "2024-01-15", to: O.some("2024-02-15") }))
    sameAsTheMenu(setInstantDays(range, at, O.some({ from: picked, to: O.some(picked) })), "Is", [picked])
    assertNone(setInstantDays(range, at, O.none()).where)
    // A quick choice replaces the days picked.
    assertNone(setWithin(range, at, O.some("Last7Days")).where)
  })
})

describe("the sort menu", () => {
  const key: {
    (direction: "Asc" | "Desc"): (property: string) => PropertyOrdering
    (property: string, direction: "Asc" | "Desc"): PropertyOrdering
  } = dual(2, (property: string, direction: "Asc" | "Desc") =>
    PropertyOrdering.make({ property: name(property), direction: O.some(direction) })
  )

  it("changes a key's field or direction in its place, and never sorts one field twice", () => {
    const sorted = setOrderBy(TableQuery.empty, [key("category", "Asc"), key("unitCost", "Desc")])
    expect(updateSortKey(sorted, name("category"), { property: name("name") }).orderBy).toEqual([
      key("name", "Asc"),
      key("unitCost", "Desc")
    ])
    expect(updateSortKey(sorted, name("unitCost"), { direction: "Asc" }).orderBy).toEqual([
      key("category", "Asc"),
      key("unitCost", "Asc")
    ])
    expect(updateSortKey(sorted, name("category"), { property: name("unitCost") })).toBe(sorted)
  })

  it("shows the table's own order when none is chosen, sets it aside while searching, and keeps none when it is chosen", () => {
    const own = [key("sku", "Asc")]
    expect(orderShown(TableQuery.empty, own)).toEqual(own)
    expect(orderShown(setSearch(TableQuery.empty, "tape"), own)).toEqual([])
    const byCost = setOrderBy(TableQuery.empty, [key("unitCost", "Desc")])
    expect(orderShown(byCost, own)).toEqual([key("unitCost", "Desc")])
    expect(withOrderShown(TableQuery.empty, own).orderBy).toEqual(own)
    // Choosing the table's own order keeps nothing chosen, so the address writes no sort; Reset sorting goes back to it.
    expect(chooseOrder(byCost, own, own).orderBy).toEqual([])
    expect(chooseOrder(byCost, [key("sku", "Desc")], own).orderBy).toEqual([key("sku", "Desc")])
    expect(orderShown(setOrderBy(byCost, []), own)).toEqual(own)
  })

  it("keeps the filter and the search when the keys are set in a new order", () => {
    const query = TableQuery.make({ where: O.some(FilterBehavior.eq("category", "Supplies")), search: "tape" })
    const next = setOrderBy(query, [key("unitCost", "Desc"), key("category", "Asc")])
    expect([next.where, next.search, next.orderBy]).toEqual([
      query.where,
      "tape",
      [key("unitCost", "Desc"), key("category", "Asc")]
    ])
  })
})

describe("the filter menu's conditions", () => {
  it("writes the conditions under the join it is given, and none as no filter", () => {
    const a = FilterBehavior.eq("category", "Supplies")
    const b = FilterBehavior.lt("quantityOnHand", 500)
    expect(withConditions(TableQuery.empty, "Or", [a, b]).where).toEqual(O.some(FilterBehavior.some([a, b])))
    expect(withConditions(TableQuery.empty, "And", [a]).where).toEqual(O.some(FilterBehavior.every([a])))
    assertNone(withConditions(TableQuery.make({ where: O.some(a) }), "And", []).where)
  })
})
