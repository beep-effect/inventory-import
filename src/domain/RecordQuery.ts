import { Schema } from "effect"
import { StoredRecord } from "./Record.ts"
import { RecordSearchText } from "./RecordSearch.ts"

// ONE QUESTION ABOUT THE RECORDS: which page, in what order, and narrowed how. The table on the Records page asks
// it and the server answers it in SQL, so a list of 50,000 records is never sent to the browser to be sorted there. The
// shape is the data table kit's own query (page, page size, sorting, filters, how the filters join), so what the
// table holds is what the server reads.
//
// The one thing not to break: a column is named only by an id from the lists below. The server turns an id into a
// column through a fixed table and a value into a bound parameter; nothing the browser sends is ever SQL.

/** The columns the Records table can be sorted by, by the id the table gives each. */
export const recordSortColumns = ["name", "code", "quantity", "unit", "price", "date", "createdAt"] as const
/** A column the Records table can be sorted by. */
export const RecordSortColumn = Schema.Literals(recordSortColumns).annotate({
  description: "A column the Records table can be sorted by"
})
/** The decoded value of `RecordSortColumn`: a column the Records table can be sorted by. */
export type RecordSortColumn = typeof RecordSortColumn.Type

/**
 * How each column that can be filtered is compared: `text` is searched, `select` is one of a fixed list, and
 * `number` is a number as the person types it; a price is typed in dollars ("12.50") and compared in whole cents.
 */
export const recordFilterVariants = {
  name: "text",
  code: "text",
  note: "text",
  unit: "select",
  quantity: "number",
  price: "number"
} as const
/** A column the Records table can be filtered by. */
export const RecordFilterColumn = Schema.Literals(["name", "code", "note", "unit", "quantity", "price"]).annotate({
  description: "A column the Records table can be filtered by"
})
/** The decoded value of `RecordFilterColumn`: a column the Records table can be filtered by. */
export type RecordFilterColumn = typeof RecordFilterColumn.Type

/** The comparisons the data table kit can ask for. Which of them a column honours depends on its variant. */
export const FilterOperator = Schema.Literals([
  "iLike",
  "notILike",
  "eq",
  "ne",
  "inArray",
  "notInArray",
  "isEmpty",
  "isNotEmpty",
  "lt",
  "lte",
  "gt",
  "gte",
  "isBetween"
]).annotate({ description: "The comparisons the data table kit can ask for" })
/** The decoded value of `FilterOperator`: the comparisons the data table kit can ask for. */
export type FilterOperator = typeof FilterOperator.Type

/** What kind of value a filter carries, as the data table kit names it. */
export const FilterVariant = Schema.Literals(["text", "number", "date", "boolean", "select"]).annotate({
  description: "What kind of value a filter carries, as the data table kit names it"
})
/** The decoded value of `FilterVariant`: what kind of value a filter carries, as the data table kit names it. */
export type FilterVariant = typeof FilterVariant.Type

const FilterText = Schema.String.check(Schema.isMaxLength(200))

/** One column of the order: its id, and whether it runs from high to low. */
export const RecordSort = Schema.Struct({
  id: RecordSortColumn,
  desc: Schema.Boolean.annotate({ description: "True: from high to low, Z to A" })
}).annotate({
  identifier: "RecordSort",
  description: "One column of the order: its id, and whether it runs from high to low"
})
/** The decoded value of `RecordSort`: one column of the order. */
export type RecordSort = typeof RecordSort.Type

/**
 * One filter as the data table kit holds it. `value` is one text, or a list for "any of these" and for a range
 * (two entries, either of which may be empty for an open end). A filter whose operator does not suit its column is
 * ignored, never an error: the table can hold a half-typed filter.
 */
export const RecordFilter = Schema.Struct({
  id: RecordFilterColumn,
  value: Schema.Union([FilterText, Schema.Array(FilterText).check(Schema.isMaxLength(50))]).annotate({
    description: "One text, or a list: any of these, or the two ends of a range (either may be empty for an open end)"
  }),
  variant: FilterVariant,
  operator: FilterOperator,
  filterId: Schema.optional(Schema.String.check(Schema.isMaxLength(64))).annotate({
    description: "The table's own name for this filter. The server does not read it"
  })
}).annotate({ identifier: "RecordFilter", description: "One filter as the data table kit holds it" })
/** The decoded value of `RecordFilter`: one filter as the data table kit holds it. */
export type RecordFilter = typeof RecordFilter.Type

/** The page sizes the table offers. The largest is the most rows one answer carries. */
export const recordPageSizes = [10, 20, 30, 40, 50] as const

/** Which page of the records, in what order, narrowed how. */
export const RecordQuery = Schema.Struct({
  page: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100000 })).annotate({
    description: "Counted from 1"
  }),
  perPage: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })),
  sorting: Schema.Array(RecordSort).check(Schema.isMaxLength(5)).annotate({
    description: "First entry first. Empty means by code, as the full list is, or best match first while searching"
  }),
  filters: Schema.Array(RecordFilter).check(Schema.isMaxLength(20)),
  joinOperator: Schema.Literals(["and", "or"]).annotate({
    description: "Whether a row must pass every filter or any one of them"
  }),
  search: RecordSearchText.annotate({
    description:
      "Words every record shown must hold in its name, code or note, in any order, whatever the filters' join. With no order chosen, the best matches come first"
  })
}).annotate({ description: "Which page of the records, in what order, narrowed how" })
/** The decoded value of `RecordQuery`: which page of the records, in what order, narrowed how. */
export type RecordQuery = typeof RecordQuery.Type

/** One page of records, and how many pages and records the same filters give in all. */
export const RecordPage = Schema.Struct({
  data: Schema.Array(StoredRecord).annotate({ description: "The records on this page, in the order asked for" }),
  pageCount: Schema.Int.annotate({ description: "How many pages the same filters give at this page size" }),
  total: Schema.Int.annotate({ description: "Records that pass the filters, on every page together" })
}).annotate({
  identifier: "RecordPage",
  description: "One page of records, and how many pages and records the same filters give in all"
})
/** The decoded value of `RecordPage`: one page of records, and how many pages and records the same filters give in all. */
export type RecordPage = typeof RecordPage.Type

const Count = Schema.Struct({
  value: Schema.String.annotate({ description: "The value as stored" }),
  count: Schema.Int.annotate({ description: "How many records have it" })
}).annotate({ description: "One value in use, and how many records have it" })
const Range = Schema.Struct({
  min: Schema.NullOr(Schema.Finite).annotate({ description: "The lowest value; null when no record has one" }),
  max: Schema.NullOr(Schema.Finite).annotate({ description: "The highest value; null when no record has one" })
}).annotate({ description: "The lowest and highest value; null when no record has one" })

/**
 * What the filters can offer for this organization's records: each unit in use with how many records have it, and
 * the lowest and highest quantity and price (whole cents). Counted over all the records, not the filtered ones.
 */
export const RecordFacets = Schema.Struct({
  total: Schema.Int.annotate({ description: "How many records the organization has, unfiltered" }),
  unit: Schema.Array(Count).annotate({ description: "Each unit in use, and how many records have it" }),
  quantity: Range.annotate({ description: "The lowest and highest quantity; null when there are no records" }),
  price: Range.annotate({ description: "The lowest and highest price, in whole cents; null when no record has one" })
}).annotate({
  identifier: "RecordFacets",
  description:
    "What the filters can offer for this organization's records: each unit in use with how many records have it, and the lowest and highest quantity and price"
})
/** The decoded value of `RecordFacets`: what the filters can offer for this organization's records. */
export type RecordFacets = typeof RecordFacets.Type
