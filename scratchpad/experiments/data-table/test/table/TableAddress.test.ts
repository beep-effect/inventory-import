import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64Url from "effect/encoding/Base64Url"

import type { OneValueOperator, SeveralValueOperator } from "@beep/table-schema/Condition"
import { Condition as ConditionSchema } from "@beep/table-schema/Condition"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import type { AddressEntry } from "@beep/table-schema/TableAddress"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { ColumnView, TableView } from "@beep/table-schema/TableView"

import { columnFormats } from "@inventory/data-table/FormatChoice.rules"
import { groupableColumns } from "@inventory/data-table/Group.rules"
import { toFilter } from "@inventory/data-table/QueryEdit.rules"
import {
  ownsQueryKey,
  ownsViewKey,
  readQuery,
  readView,
  replaceOwned,
  writeQuery,
  writeView
} from "@inventory/data-table/TableAddress.rules"
import {
  chooseTotal,
  groupByPin,
  groupRowsBy,
  hideColumn,
  initialView,
  switchCoverage,
  switchTypeIcons,
  toggleGroup
} from "@inventory/data-table/TableView.rules"
import { calculationsOf } from "@inventory/data-table/TotalChoice.rules"

import { passed } from "../../../../../packages/foundation/ui-system/data-table/test/Checks.fixture.ts"
import { itemsLayout, itemsTable } from "../../DataTable.data.tsx"

const columns = Result.match(itemsTable, { onFailure: () => [], onSuccess: (table) => table.columns })
const page = { prefix: "", columns }
const beside = { prefix: "audit", columns }
const name = PropertyApiName.make

const one: {
  (operator: OneValueOperator, value: string | number | boolean): (property: string) => FilterModel.ObjectFilter
  (property: string, operator: OneValueOperator, value: string | number | boolean): FilterModel.ObjectFilter
} = dual(3, (property: string, operator: OneValueOperator, value: string | number | boolean) =>
  toFilter(ConditionSchema.cases.One.make({ property: name(property), operator, value }))
)
const several: {
  (
    operator: SeveralValueOperator,
    values: A.NonEmptyReadonlyArray<string>
  ): (property: string) => FilterModel.ObjectFilter
  (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<string>): FilterModel.ObjectFilter
} = dual(3, (property: string, operator: SeveralValueOperator, values: A.NonEmptyReadonlyArray<string>) =>
  toFilter(ConditionSchema.cases.Several.make({ property: name(property), operator, values }))
)

const anyCategory = several("category", "IsAnyOf", ["Supplies", "Packaging"])
const containsName = one("name", "Contains", "steel")
const quantityBetween = toFilter(
  ConditionSchema.cases.Two.make({ property: name("quantityOnHand"), operator: "Between", from: 10, to: 500 })
)
const noneOfUom = several("uom", "IsNoneOf", ["BX", "EA"])
const isName = one("name", "Is", 'Crate, large "x"')

// Conditions the filter menu writes on today's Items columns, one of each shape and kind of value.
const pool: A.NonEmptyReadonlyArray<FilterModel.ObjectFilter> = [
  anyCategory,
  containsName,
  one("name", "DoesNotContain", "tape"),
  one("sku", "StartsWith", "XR"),
  quantityBetween,
  one("quantityOnHand", "Lt", 500),
  one("unitCost", "Gte", "4.50"),
  one("lotTracked", "Is", true),
  one("firstReceivedOn", "Gte", "2024-01-03"),
  several("tags", "HasAnyOf", ["fragile", "hazmat"]),
  several("tags", "HasAllOf", ["fragile", "heavy"]),
  several("tags", "HasNoneOf", ["fragile"]),
  noneOfUom,
  toFilter(ConditionSchema.cases.None.make({ property: name("firstReceivedOn"), operator: "IsNotSet" })),
  isName
]

const sortable = A.filter(columns, (column) => column.sortable)

const query = ({
  chips,
  or,
  ...parts
}: {
  readonly chips?: ReadonlyArray<FilterModel.ObjectFilter>
  readonly or?: boolean
  readonly orderBy?: ReadonlyArray<PropertyOrdering>
  readonly search?: string
}) =>
  TableQuery.make({
    ...parts,
    where: O.fromUndefinedOr(chips).pipe(
      O.filter(A.isReadonlyArrayNonEmpty),
      O.map((filters) => (or === true ? FilterBehavior.some(filters) : FilterBehavior.every(filters)))
    )
  })

// A query as JSON text, to compare two by what they say.
const queryJson = S.encodeResult(TableQuery.pipe(S.fromJsonString))
const sameQuery: {
  (b: TableQuery): (a: TableQuery) => boolean
  (a: TableQuery, b: TableQuery): boolean
} = dual(
  2,
  (a: TableQuery, b: TableQuery): boolean => Result.getOrThrow(queryJson(a)) === Result.getOrThrow(queryJson(b))
)

describe("a table's query in the address", () => {
  it("writes today's compact keys: the sort, the search, one key a filtered column, the join", () => {
    expect(
      writeQuery(
        query({
          chips: [anyCategory, quantityBetween, containsName],
          or: true,
          orderBy: [
            PropertyOrdering.make({ property: name("sku"), direction: O.some("Asc") }),
            PropertyOrdering.make({ property: name("name"), direction: O.some("Desc") })
          ],
          search: "steel"
        }),
        page
      )
    ).toEqual([
      ["sort", "sku.asc,name.desc"],
      ["search", "steel"],
      ["category", "in.Supplies,Packaging"],
      ["quantityOnHand", "between.10,500"],
      ["name", "ilike.steel"],
      ["joinOperator", "or"]
    ])
  })

  it("puts the table's prefix before each key, and quotes a value as today's list does", () => {
    expect(writeQuery(query({ chips: [isName, noneOfUom] }), beside)).toEqual([
      ["audit.name", 'eq.Crate, large "x"'],
      ["audit.uom", "not.in.BX,EA"]
    ])
    // A list's values are free text (the unit's are codes, which a comma never is).
    expect(writeQuery(query({ chips: [several("tags", "HasAnyOf", ["B,X", 'E"A'])] }), page)).toEqual([
      ["tags", 'has."B,X","E""A"']
    ])
  })

  it("writes a tree the keys cannot say back exactly whole, in where", () => {
    // A quick facet's "supplies or not set" is no condition of the menu's.
    const facet = FilterBehavior.some([
      FilterBehavior.oneOf("category", ["Supplies"]),
      FilterBehavior.isNull("category")
    ])
    const written = writeQuery(query({ chips: [facet] }), page)
    expect(A.map(written, ([key]) => key)).toEqual(["where"])
    expect(sameQuery(readQuery(written, page).value, query({ chips: [facet] }))).toBe(true)
  })

  it("refuses a bad key with its reason and reads the rest as if it were absent", () => {
    const read = readQuery(
      [
        ["quantityOnHand", "lt.lots"],
        ["category", "in.Supplies"],
        ["joinOperator", "xor"],
        ["where", "%%%"],
        ["tab", "Todays"]
      ],
      page
    )
    expect([
      read.refused,
      sameQuery(read.value, query({ chips: [several("category", "IsAnyOf", ["Supplies"])] }))
    ]).toEqual([['joinOperator: "xor"', "where: not base64url", 'quantityOnHand: "lots" is not an Integer'], true])
    // The article follows the type's name.
    expect(readQuery([["unitCost", "lt.cheap"]], page).refused).toEqual(['unitCost: "cheap" is not a Decimal'])
  })

  it.effect(
    "reads back every query of the menu's conditions it wrote, in compact keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const indexOf = (count: number) => S.Int.check(S.isBetween({ minimum: 0, maximum: count - 1 }))
      const indexes = Arbitrary.schema(indexOf(pool.length).pipe(S.Array))
      const sortKeys = Arbitrary.schema(
        S.Tuple([indexOf(sortable.length), S.Literals(["Asc", "Desc", "None"])]).pipe(S.Array)
      )
      const queries = Arbitrary.map(
        Arbitrary.all([
          indexes,
          Arbitrary.schema(S.Boolean),
          sortKeys,
          Arbitrary.schema(S.Enum({ Blank: "", Steel: "steel", Comma: "a,b" }))
        ]),
        ([picked, or, keys, search]) =>
          query({
            chips: A.map(picked, (index) => A.get(pool, index).pipe(O.getOrThrow)),
            or,
            orderBy: A.map(
              A.dedupeWith(keys, (a, b) => a[0] === b[0]),
              ([index, direction]) =>
                PropertyOrdering.make({
                  property: name(A.get(sortable, index).pipe(O.getOrThrow).property.name),
                  direction: direction === "None" ? O.none() : O.some(direction)
                })
            ),
            search
          })
      )
      const result = yield* Arbitrary.checkEffect(
        queries,
        (asked) => {
          const written = writeQuery(asked, page)
          const back = readQuery(written, page)
          return (
            !A.some(written, ([key]) => key === "where") &&
            A.isReadonlyArrayEmpty(back.refused) &&
            sameQuery(back.value, asked)
          )
        },
        { runs: 200 }
      )
      passed(result)
    })
  )

  it.effect(
    "reads back any query at all it wrote, or refuses by name what the table does not hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const notHeld = ["is not a column of this table", "cannot be sorted", "is not one of its values", "is after"]
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(TableQuery),
        (asked) => {
          const back = readQuery(writeQuery(asked, beside), beside)
          return A.isReadonlyArrayEmpty(back.refused)
            ? sameQuery(back.value, asked)
            : A.every(back.refused, (why) => A.some(notHeld, (words) => Str.includes(words)(why)))
        },
        { runs: 200 }
      )
      passed(result)
    })
  )

  it("holds each key to the table: a sort to a sortable column, a code to its values, a range in order", () => {
    const refusedOf = (entries: ReadonlyArray<AddressEntry>) => readQuery(entries, page).refused
    expect(refusedOf([["sort", "!!!"]])).toEqual(['sort: "!!!" is not a column of this table'])
    expect(refusedOf([["sort", "nosuch.desc"]])).toEqual(['sort: "nosuch" is not a column of this table'])
    expect(refusedOf([["sort", "tags.asc"]])).toEqual(["sort: tags cannot be sorted"])
    expect(refusedOf([["category", "in.Nope"]])).toEqual(['category: "Nope" is not one of its values'])
    expect(refusedOf([["quantityOnHand", "between.500,5"]])).toEqual(['quantityOnHand: "500" is after "5"'])
    // The other keys still apply.
    const kept = readQuery(
      [
        ["sort", "nosuch.desc"],
        ["category", "in.Supplies"]
      ],
      page
    )
    expect(sameQuery(kept.value, query({ chips: [several("category", "IsAnyOf", ["Supplies"])] }))).toBe(true)
  })

  it("refuses a where naming another table's column, and a column key beside a where, each by name", () => {
    const instant = writeQuery(query({ chips: [one("instant", "Gt", "2024-01-01T00:00:00.000Z")], or: true }), page)
    const where = A.filter(instant, ([key]) => key === "where")
    expect(readQuery(where, page).refused).toEqual(['where: "instant" is not a column of this table'])
    const both = readQuery(A.append(where, ["category", "in.Supplies"] as const), {
      ...page,
      columns: A.append(columns, {
        ...A.get(columns, 0).pipe(O.getOrThrow),
        property: { ...A.get(columns, 0).pipe(O.getOrThrow).property, name: "instant" }
      })
    })
    expect(both.refused).toEqual(["category: left out, the address holds the whole filter in where"])
  })

  it("refuses a where too long or nested too deep to decode, and never throws", () => {
    const nested = (depth: number) => {
      const json = `${Str.repeat(depth)('{"type":"Not","filter":')}{"type":"IsNull","property":{"type":"Property","apiName":"name"},"value":true}${Str.repeat(depth)("}")}`
      return Base64Url.encode(json)
    }
    expect(readQuery([["where", nested(3000)]], page).refused).toEqual(["where: longer than 4000 characters"])
    expect(() => readQuery([["where", nested(60)]], page)).not.toThrow()
  })

  it("replaces only the table's own keys, keeping the others in place", () => {
    const current: ReadonlyArray<AddressEntry> = [
      ["tab", "Todays"],
      ["sort", "sku.asc"],
      ["audit.sort", "name.asc"],
      ["category", "in.Supplies"]
    ]
    expect(replaceOwned(current, ownsQueryKey(page), [["search", "steel"]])).toEqual([
      ["tab", "Todays"],
      ["audit.sort", "name.asc"],
      ["search", "steel"]
    ])
  })
})

// A change a person makes to one column's view, as the property below generates it.
const ViewChange = S.Literals(["Hidden", "Shown", "Start", "None", "Format0", "Format1", "Format5", "Default"])
type ViewChange = typeof ViewChange.Type

// The catalogue slot each format change picks.
const formatSlots: Partial<Record<ViewChange, number>> = { Format0: 0, Format1: 1, Format5: 5 }

/** Whether a column is hidden after a change. */
const hiddenAfter = (input: { readonly now: ColumnView; readonly change: ViewChange }): boolean =>
  input.change === "Hidden" ? true : input.change === "Shown" ? false : input.now.hidden

describe("a table's view in the address", () => {
  const base = itemsLayout.pipe(Result.getOrThrow, initialView(1440 - 255, 74))
  const formats = columnFormats(columns)
  const options = { prefix: "", base, formats }
  const choose: {
    (property: string, id: O.Option<string>): (view: TableView) => TableView
    (view: TableView, property: string, id: O.Option<string>): TableView
  } = dual(3, (view: TableView, property: string, id: O.Option<string>) =>
    TableView.make({
      columns: A.map(view.columns, (column) =>
        column.property === property
          ? ColumnView.make(Struct.assign(column, { format: O.map(id, FormatChoiceId.make) }))
          : column
      )
    })
  )

  it("writes nothing for the view the table opened with, and the hidden and held columns when they differ", () => {
    const hidden = hideColumn(base, name("sku"))
    expect([writeView(base, options), writeView(hidden, options)]).toEqual([
      [],
      [["hide", "sku,reorderPoint,lotTracked,tags,firstReceivedOn,discontinuedOn,dimensions,createdAt"]]
    ])
  })

  it("keeps writing show while the view only shows columns it opened hidden, whichever control changed the view", () => {
    // Opened at ?show=reorderPoint,firstReceivedOn, then a format chosen from a heading's menu.
    const opened = readView([["show", "reorderPoint,firstReceivedOn"]], options)
    expect(opened.refused).toEqual([])
    const formatted = choose(opened.value, "quantityOnHand", O.some("Number.Scale.Thousands"))
    expect(writeView(formatted, options)).toEqual([
      ["show", "reorderPoint,firstReceivedOn"],
      ["format", "quantityOnHand.Number.Scale.Thousands"]
    ])
    expect(readView(writeView(formatted, options), options).value).toEqual(formatted)
  })

  it("writes no empty key: every column shown again is written as the columns shown that it opened hidden", () => {
    const shown = TableView.make({
      columns: A.map(base.columns, (column) => ColumnView.make(Struct.assign(column, { hidden: false })))
    })
    expect(writeView(shown, options)).toEqual([
      ["show", "reorderPoint,lotTracked,tags,firstReceivedOn,discontinuedOn,dimensions,createdAt"]
    ])
    expect(readView(writeView(shown, options), options).value).toEqual(shown)
  })

  it("refuses a column the table does not have", () => {
    const read = readView(
      [
        ["hide", "sku,nope"],
        ["pin", "name.middle"]
      ],
      options
    )
    expect(read.refused).toEqual(['hide: no column "nope"', 'pin: "name.middle"'])
  })

  it("writes a chosen format as its column and id, reads it back, and writes no key once it is cleared", () => {
    const thousands = choose(base, "quantityOnHand", O.some("Number.Scale.Thousands"))
    const dated = choose(thousands, "firstReceivedOn", O.some("Date.DateFormatDate"))
    expect(writeView(dated, options)).toEqual([
      ["format", "quantityOnHand.Number.Scale.Thousands,firstReceivedOn.Date.DateFormatDate"]
    ])
    expect(readView(writeView(dated, options), options)).toEqual({ value: dated, refused: [] })
    const cleared = choose(dated, "quantityOnHand", O.none())
    const address: ReadonlyArray<AddressEntry> = [["q", "x"], ...writeView(dated, options)]
    const once = replaceOwned(address, ownsViewKey(""), writeView(cleared, options))
    expect(once).toEqual([
      ["q", "x"],
      ["format", "firstReceivedOn.Date.DateFormatDate"]
    ])
    const twice = replaceOwned(once, ownsViewKey(""), writeView(choose(cleared, "firstReceivedOn", O.none()), options))
    expect(twice).toEqual([["q", "x"]])
    expect(readView(twice, options).value).toEqual(base)
  })

  it("refuses a format of no column, or one its column does not offer, and reads the rest", () => {
    const read = readView(
      [
        [
          "format",
          "nope.Number.Standard,sku.Number.Standard,quantityOnHand.Number.Bogus,unitCost.Number.Currency.Compact"
        ]
      ],
      options
    )
    expect(read.refused).toEqual([
      'format: no column "nope"',
      'format: "sku.Number.Standard" is not a format of sku',
      'format: "quantityOnHand.Number.Bogus" is not a format of quantityOnHand'
    ])
    expect(read.value).toEqual(choose(base, "unitCost", O.some("Number.Currency.Compact")))
  })

  it("refuses a choice a column that reads a unit no longer lists, as any choice it does not offer", () => {
    const read = readView(
      [["format", "quantityOnHand.Number.Ratio.Percentage,reorderPoint.Number.Ratio.BasisPoints"]],
      options
    )
    expect(read.refused).toEqual([
      'format: "quantityOnHand.Number.Ratio.Percentage" is not a format of quantityOnHand',
      'format: "reorderPoint.Number.Ratio.BasisPoints" is not a format of reorderPoint'
    ])
    expect(read.value).toEqual(base)
  })

  it("keeps Active's and Lot tracked's declared words in the address and reads them back", () => {
    const chosen = choose(choose(base, "isActive", O.some("Boolean.Words")), "lotTracked", O.some("Boolean.Words"))
    expect(writeView(chosen, options)).toEqual([["format", "isActive.Boolean.Words,lotTracked.Boolean.Words"]])
    expect(readView(writeView(chosen, options), options)).toEqual({ value: chosen, refused: [] })
  })

  it("reads a link written before formats as it read then", () => {
    const old: ReadonlyArray<AddressEntry> = [
      ["hide", "sku"],
      ["pin", "name.start"]
    ]
    expect(readView(old, options)).toEqual(readView(old, { prefix: "", base }))
  })

  it.effect(
    "reads back every view it wrote",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const at = S.Int.check(S.isBetween({ minimum: 0, maximum: base.columns.length - 1 }))
      const changes = Arbitrary.schema(S.Tuple([at, ViewChange]).pipe(S.Array))
      // The column's k-th choice, if its catalogue has one.
      const nth: {
        (k: number): (property: string) => O.Option<FormatChoiceId>
        (property: string, k: number): O.Option<FormatChoiceId>
      } = dual(2, (property: string, k: number) =>
        O.flatMap(
          A.findFirst(formats, (column) => column.property === property),
          (column) => A.get(column.choices, k)
        )
      )
      // A column's format after a change: none for the default, the slot's choice when its catalogue has one.
      const formatAfter = (input: {
        readonly now: ColumnView
        readonly change: ViewChange
      }): O.Option<FormatChoiceId> =>
        input.change === "Default"
          ? O.none()
          : O.match(O.fromUndefinedOr(formatSlots[input.change]), {
              onNone: () => input.now.format,
              onSome: (k) => O.orElse(nth(input.now.property, k), () => input.now.format)
            })
      const views = Arbitrary.map(changes, (list) =>
        TableView.make({
          columns: A.map(base.columns, (column, index) =>
            A.reduce(
              A.filter(list, ([at]) => at === index),
              column,
              (now, [, change]) =>
                ColumnView.make(
                  Struct.assign(now, {
                    hidden: hiddenAfter({ now, change }),
                    // A person pins to the start only; a link's pin to the end is refused (its own test).
                    pin: change === "Start" || change === "None" ? change : now.pin,
                    format: formatAfter({ now, change })
                  })
                )
            )
          )
        })
      )
      const json = S.encodeResult(TableView.pipe(S.fromJsonString))
      const encode = (view: TableView) => Result.getOrThrow(json(view))
      // No held column writes no key, so it reads back as the opened view's held columns (`listKey`); a view comes
      // back grouped by where its columns are held, as it is drawn.
      const expected = (view: TableView) =>
        groupByPin(
          TableView.make({
            columns: A.map(view.columns, (column, index) =>
              ColumnView.make(
                Struct.assign(column, {
                  pin: A.some(view.columns, (found) => found.pin !== "None")
                    ? column.pin
                    : A.get(base.columns, index).pipe(O.getOrThrow).pin
                })
              )
            )
          })
        )
      const result = yield* Arbitrary.checkEffect(
        views,
        (view) => {
          const back = readView(writeView(view, options), options)
          return A.isReadonlyArrayEmpty(back.refused) && encode(back.value) === encode(expected(view))
        },
        { runs: 200 }
      )
      passed(result)
    })
  )
})

describe("the totals row's choices in the address", () => {
  const base = itemsLayout.pipe(Result.getOrThrow, initialView(1440 - 255, 74))
  const totals = A.map(columns, (column) => ({
    property: column.property.name,
    calculations: calculationsOf(column.metrics)
  }))
  const options = { prefix: "", base, formats: columnFormats(columns), totals }

  it("writes a calculation as its column and name, the coverage line as on, and reads both back", () => {
    const summed = chooseTotal(
      chooseTotal(base, name("unitCost"), O.some("Sum")),
      name("firstReceivedOn"),
      O.some("Median")
    )
    const covered = switchCoverage(summed)
    expect(writeView(covered, options)).toEqual([
      ["total", "unitCost.Sum,firstReceivedOn.Median"],
      ["coverage", "on"]
    ])
    expect(readView(writeView(covered, options), options)).toEqual({ value: covered, refused: [] })
  })

  it("writes no key once each is cleared, keeping the others in place", () => {
    const chosen = switchCoverage(chooseTotal(base, name("unitCost"), O.some("Avg")))
    const address: ReadonlyArray<AddressEntry> = [["q", "x"], ...writeView(chosen, options)]
    const cleared = switchCoverage(chooseTotal(chosen, name("unitCost"), O.none()))
    const after = replaceOwned(address, ownsViewKey(""), writeView(cleared, options))
    expect(after).toEqual([["q", "x"]])
    expect(readView(after, options).value).toEqual(base)
  })

  it("reads an address written before the totals row as it read it", () => {
    const old: ReadonlyArray<AddressEntry> = [
      ["hide", "sku"],
      ["format", "quantityOnHand.Number.Scale.Thousands"]
    ]
    const read = readView(old, options)
    expect(read.refused).toEqual([])
    expect([read.value.coverage, A.every(read.value.columns, (column) => O.isNone(column.total))]).toEqual([
      false,
      true
    ])
  })

  it("refuses a calculation of no column, one its column does not offer, or another coverage, and reads the rest", () => {
    const read = readView(
      [
        ["total", "nope.Sum,name.Sum,unitCost.Bogus,quantityOnHand.Median"],
        ["coverage", "yes"]
      ],
      options
    )
    expect(read.refused).toEqual([
      'total: no column "nope"',
      'total: "name.Sum" is not a calculation of name',
      'total: "unitCost.Bogus" is not a calculation of unitCost',
      'coverage: "yes"'
    ])
    expect(read.value).toEqual(chooseTotal(base, name("quantityOnHand"), O.some("Median")))
  })

  it("writes the type icons as on only while they are, reads them back, and refuses another value with a note", () => {
    const iconed = switchTypeIcons(base)
    expect([writeView(base, options), writeView(iconed, options)]).toEqual([[], [["icons", "on"]]])
    expect(readView(writeView(iconed, options), options)).toEqual({ value: iconed, refused: [] })
    const read = readView(
      [
        ["icons", "yes"],
        ["hide", "sku"]
      ],
      options
    )
    expect([read.refused, read.value.typeIcons, read.value.columns[1]?.hidden]).toEqual([['icons: "yes"'], false, true])
  })

  it("refuses a second calculation for a column, keeping the first, and a second format too", () => {
    const read = readView(
      [
        ["total", "unitCost.Avg,unitCost.Sum"],
        ["format", "quantityOnHand.Number.Scale.Thousands,quantityOnHand.Number.Standard"]
      ],
      options
    )
    expect(read.refused).toEqual([
      'format: "quantityOnHand.Number.Standard" is a second format of quantityOnHand',
      'total: "unitCost.Sum" is a second calculation of unitCost'
    ])
    expect(
      O.flatMap(
        A.findFirst(read.value.columns, (column) => column.property === "unitCost"),
        (column) => column.total
      )
    ).toEqual(O.some("Avg"))
  })
})

describe("grouping in the address", () => {
  const base = itemsLayout.pipe(Result.getOrThrow, initialView(1440 - 255, 74))
  const options = { prefix: "", base, groupable: groupableColumns(columns) }

  it("offers grouping on every column of a scalar type, never on a list or a group of fields", () => {
    expect(options.groupable).not.toContain("tags")
    expect(options.groupable).not.toContain("vendors")
    expect(options.groupable).not.toContain("dimensions")
    expect(options.groupable).toEqual(expect.arrayContaining(["category", "uom", "unitCost", "createdAt", "isActive"]))
  })

  it("writes the grouping and the closed groups, each path quoted as one item, and reads them back", () => {
    const grouped = groupRowsBy(base, [name("category"), name("uom")])
    const closed = toggleGroup(toggleGroup(toggleGroup(grouped, ["Supplies"]), ["Packaging", "BX"]), ["Supplies", ""])
    const written = writeView(closed, options)
    expect(written).toEqual([
      ["group", "category,uom"],
      ["closed", 'Supplies,"Packaging,BX","Supplies,"""""']
    ])
    expect(readView(written, options)).toEqual({ value: closed, refused: [] })
  })

  it("writes no key once the grouping is cleared, and clearing it opens every group", () => {
    const closed = toggleGroup(groupRowsBy(base, [name("category")]), ["Supplies"])
    const address: ReadonlyArray<AddressEntry> = [["q", "x"], ...writeView(closed, options)]
    const cleared = groupRowsBy(closed, [])
    expect(cleared.closed).toEqual([])
    const after = replaceOwned(address, ownsViewKey(""), writeView(cleared, options))
    expect(after).toEqual([["q", "x"]])
    expect(readView(after, options).value).toEqual(base)
  })

  it("refuses a list, a group of fields, no column and a column twice, and keeps the rest", () => {
    const read = readView([["group", "tags,dimensions,nope,category,category"]], options)
    expect(read.refused).toEqual([
      'group: rows are not grouped by "tags" (a list or a group of fields)',
      'group: rows are not grouped by "dimensions" (a list or a group of fields)',
      'group: no column "nope"',
      'group: "category" twice'
    ])
    expect(read.value.groupBy).toEqual(["category"])
  })

  it("reads an address written before grouping as it read it", () => {
    const old: ReadonlyArray<AddressEntry> = [
      ["hide", "sku"],
      ["coverage", "on"]
    ]
    const read = readView(old, options)
    expect([read.refused, read.value.groupBy, read.value.closed]).toEqual([[], [], []])
  })
})
