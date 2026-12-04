import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { itemsMetadata, itemsSearch, itemsTable } from "../DataTable.data.ts"
import type { ScalarValue } from "../core/Value/Value.model.ts"
import {
  Condition,
  ConditionOperator,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "./Condition.ts"
import { interpret } from "./Interpret.rules.ts"
import {
  DraftProblem,
  addCondition,
  addSortKey,
  clearFilters,
  conditionOfDraft,
  conditionsOf,
  cycleSort,
  fromFilter,
  joinOf,
  operandOf,
  operatorsFor,
  removeCondition,
  removeSortKey,
  removeSortOf,
  reverseSortKey,
  setJoin,
  setSearch,
  sortOnly,
  sortPriority,
  replaceCondition,
  toFilter
} from "./QueryEdit.rules.ts"
import { TableQuery } from "./TableQuery.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const table = Result.getOrThrow(itemsTable)
const properties = metadata.objectType.properties
const name = (text: string) => PropertyApiName.make(text)

const column = (property: string) =>
  O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === property))

const none = (property: string, operator: NoValueOperator) =>
  Condition.cases.None.make({ property: name(property), operator })
const one = (property: string, operator: OneValueOperator, value: ScalarValue) =>
  Condition.cases.One.make({ property: name(property), operator, value })
const two = (property: string, operator: TwoValueOperator, from: ScalarValue, to: ScalarValue) =>
  Condition.cases.Two.make({ property: name(property), operator, from, to })
const several = (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<ScalarValue>) =>
  Condition.cases.Several.make({ property: name(property), operator, values })

// One condition of every operator, each on a column of the items table that offers it.
const everyOperator: ReadonlyArray<Condition> = [
  one("name", "Contains", "tape"),
  one("name", "StartsWith", "steel"),
  one("name", "EndsWith", "größe"),
  several("category", "IsAnyOf", ["Supplies", "Packaging"]),
  several("category", "IsNoneOf", ["Supplies"]),
  two("quantityOnHand", "Between", 10, 500),
  one("quantityOnHand", "AtLeast", 10),
  one("quantityOnHand", "AtMost", 499),
  one("firstReceivedOn", "OnOrAfter", "2024-01-01"),
  one("firstReceivedOn", "OnOrBefore", "2024-12-31"),
  two("firstReceivedOn", "DateBetween", "2024-01-01", "2024-12-31"),
  one("lotTracked", "Is", true),
  one("tags", "Has", "hazmat"),
  none("firstReceivedOn", "IsNotSet"),
  none("firstReceivedOn", "IsSet")
]

const supplies = Filter.eq("category", "Supplies")
const underFiveHundred = Filter.lte("quantityOnHand", 499)
const lotTracked = Filter.eq("lotTracked", true)

const query = (where: Filter.ObjectFilter) => TableQuery.make({ where: O.some(where) })

describe("a condition and the port's tree", () => {
  it("covers every operator once, and each operator is in exactly one case", () => {
    expect(A.dedupe(A.map(everyOperator, (found) => found.operator))).toHaveLength(15)
    const cases = [NoValueOperator, OneValueOperator, TwoValueOperator, SeveralValueOperator]
    expect(
      A.map(ConditionOperator.literals, (operator) => A.filter(cases, (kit) => A.contains(kit.literals, operator)).length)
    ).toEqual(A.makeBy(15, () => 1))
  })

  it("reads back every condition it writes, and each one passes the port's checks", () => {
    A.forEach(everyOperator, (written) => {
      const filter = toFilter(written)
      expect(fromFilter(filter, properties)).toEqual(O.some(written))
      expect(Result.isSuccess(interpret(query(filter), [], metadata, { locale: "en", search: itemsSearch }))).toBe(
        true
      )
    })
  })

  it("writes the port's shapes: a text leaf, a Not of an In, an And of two bounds, an IsNull", () => {
    const typeOf = (written: Condition) => toFilter(written).type
    expect(A.map(everyOperator, typeOf)).toEqual([
      "ContainsText",
      "StartsWith",
      "EndsWith",
      "In",
      "Not",
      "And",
      "Gte",
      "Lte",
      "Gte",
      "Lte",
      "And",
      "Eq",
      "Contains",
      "IsNull",
      "IsNull"
    ])
  })

  // A condition holds exactly the values its operator takes: an empty "is any of" (which would keep every row), a range
  // with one end, two values for "contains" or a value for "is set" cannot be decoded, so none reaches `toFilter`.
  it("cannot hold values its operator does not take, an empty 'is any of' first", () => {
    const decode = S.decodeUnknownResult(Condition)
    expect(
      A.map(
        [
          { _tag: "Several", property: "category", operator: "IsAnyOf", values: [] },
          { _tag: "Two", property: "quantityOnHand", operator: "Between", from: 10 },
          { _tag: "One", property: "name", operator: "Contains", value: ["a", "b"] },
          { _tag: "None", property: "firstReceivedOn", operator: "IsSet", value: "x" },
          { _tag: "One", property: "quantityOnHand", operator: "Between", value: 10 }
        ],
        (input) => Result.isFailure(decode(input, { onExcessProperty: "error" }))
      )
    ).toEqual([true, true, true, true, true])
  })

  it("cannot edit a strict bound, a lone Or or a range over two properties", () => {
    expect([
      fromFilter(Filter.lt("quantityOnHand", 500), properties),
      fromFilter(Filter.some([supplies, lotTracked]), properties),
      fromFilter(Filter.every([Filter.gte("quantityOnHand", 1), Filter.lte("unitCost", "2")]), properties)
    ]).toEqual([O.none(), O.none(), O.none()])
  })
})

describe("the chips", () => {
  it("reads no chips from no filter, the children of the top join, or the one filter", () => {
    expect([
      conditionsOf(TableQuery.empty),
      conditionsOf(query(Filter.every([supplies, lotTracked]))),
      conditionsOf(query(supplies))
    ]).toEqual([[], [supplies, lotTracked], [supplies]])
    expect([joinOf(TableQuery.empty), joinOf(query(Filter.some([supplies, lotTracked])))]).toEqual([
      "And",
      "Or"
    ])
  })

  // The join switch is drawn from two chips on; with none there is nowhere to keep a join, so it starts as "And".
  it("stores one chip as the join of one, so the join survives the chips going and coming", () => {
    const one = pipe(TableQuery.empty, addCondition(supplies), addCondition(lotTracked), setJoin("Or"), removeCondition(1))
    const many = pipe(TableQuery.empty, addCondition(supplies), setJoin("Or"), addCondition(lotTracked))
    expect([one.where, joinOf(many), conditionsOf(many)]).toEqual([
      O.some(Filter.some([supplies])),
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
    const replaced = replaceCondition(three, 1, Filter.gte("quantityOnHand", 10))
    const removed = removeCondition(three, 0)
    expect([conditionsOf(replaced), joinOf(replaced)]).toEqual([
      [supplies, Filter.gte("quantityOnHand", 10), lotTracked],
      "Or"
    ])
    expect([conditionsOf(removed), joinOf(removed)]).toEqual([[underFiveHundred, lotTracked], "Or"])
    expect(replaceCondition(three, 7, supplies)).toBe(three)
  })

  it("flips the join with the same chips, and leaves no filter when the last chip or every chip goes", () => {
    const both = pipe(TableQuery.empty, addCondition(supplies), addCondition(underFiveHundred))
    expect(setJoin(both, "Or").where).toEqual(O.some(Filter.some([supplies, underFiveHundred])))
    expect(removeCondition(addCondition(TableQuery.empty, supplies), 0).where).toEqual(O.none())
    const sorted = sortOnly(both, name("name"), "Asc")
    const cleared = clearFilters(setSearch(sorted, "steel"))
    expect([cleared.where, cleared.orderBy, cleared.search]).toEqual([O.none(), sorted.orderBy, "steel"])
  })
})

describe("the sort", () => {
  const directions = (found: TableQuery) =>
    A.map(found.orderBy, (ordering) => [ordering.property, O.getOrElse(ordering.direction, () => "Asc")])

  it("replaces the sort from a heading, or turns the column already sorting in its place", () => {
    const two = pipe(TableQuery.empty, sortOnly(name("category"), "Asc"), addSortKey(name("unitCost")))
    expect(directions(two)).toEqual([
      ["category", "Asc"],
      ["unitCost", "Asc"]
    ])
    expect(directions(sortOnly(two, name("unitCost"), "Desc"))).toEqual([
      ["category", "Asc"],
      ["unitCost", "Desc"]
    ])
    expect(directions(sortOnly(two, name("name"), "Desc"))).toEqual([["name", "Desc"]])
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
      directions(A.reduce(A.makeBy(times, () => name("unitCost")), start, (found, property) => cycleSort(found, property)))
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
    expect([setSearch(TableQuery.empty, "steel tube").search, setSearch(TableQuery.empty, Str.padEnd(250, "y")("x")).search.length]).toEqual(
      ["steel tube", 200]
    )
  })
})

describe("what the filter popup offers", () => {
  it("offers each items column the operators its inputs write", () => {
    expect(
      A.map(["name", "category", "quantityOnHand", "unitCost", "lotTracked", "tags", "firstReceivedOn"], (property) => [
        property,
        operatorsFor(column(property))
      ])
    ).toEqual([
      ["name", ["Contains", "StartsWith", "EndsWith"]],
      ["category", ["IsAnyOf", "IsNoneOf"]],
      ["quantityOnHand", ["Between", "AtLeast", "AtMost"]],
      ["unitCost", ["Between", "AtLeast", "AtMost"]],
      ["lotTracked", ["Is"]],
      ["tags", ["Has", "IsNotSet", "IsSet"]],
      ["firstReceivedOn", ["OnOrAfter", "OnOrBefore", "DateBetween", "IsNotSet", "IsSet"]]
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
    const written = (operator: ConditionOperator, property: string, typed: ReadonlyArray<string>) =>
      conditionOfDraft(column(property), operator, typed)
    expect([
      written("IsSet", "firstReceivedOn", ["stray"]),
      written("AtMost", "quantityOnHand", [" 499 "]),
      written("Between", "quantityOnHand", ["10", "500"]),
      written("Between", "quantityOnHand", ["500", "10"]),
      written("Between", "quantityOnHand", ["10", "10"]),
      written("DateBetween", "firstReceivedOn", ["2024-12-31", "2024-01-01"]),
      written("Between", "unitCost", ["10.5", "9.75"]),
      written("IsAnyOf", "category", ["Supplies", " ", "Packaging"]),
      written("IsAnyOf", "category", [" "])
    ]).toEqual([
      Result.succeed(none("firstReceivedOn", "IsSet")),
      Result.succeed(one("quantityOnHand", "AtMost", 499)),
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
