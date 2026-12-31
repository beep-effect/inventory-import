/**
 * One import matched to columns again and again, for the tests of what a match puts out of force: its file, the columns
 * at each matching, the decisions made on them, and the reader (`outOfForce`) with its parts as plain rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { outOfForce } from "@inventory/catalog-domain/Import/Rematch.rules"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import type { GroupMade, OwnMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
import { DecisionsMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
import { FieldColumns, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import type { TableToReview } from "@inventory/catalog-domain/Review/values/ReviewTable.value"

import { stagedTableOf } from "./support.ts"

/** Headings the app knows, then four columns a person may match by hand instead. */
export const headings = [
  "sku",
  "name",
  "description",
  "category",
  "uom",
  "unit_cost",
  "quantity_on_hand",
  "Alt code",
  "List cost",
  "Net cost",
  "Pack unit"
] as const
type Heading = (typeof headings)[number]
type Line = Partial<Record<Heading, string>>
const column = (heading: Heading): number => O.getOrThrow(A.findFirstIndex(headings, (one) => one === heading))
export const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable => stagedTableOf({ fileName, headings, lines }))

export const item = { category: "packaging", uom: "EA", quantity_on_hand: "10" }
/** What the organization already has: two items, confirmed from a first file. */
export const stocked = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "12.50" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3" }
  ],
  "stocked.csv"
)
/**
 * Row 2's cost differs from the stored item's in every cost column; row 3's cost reads the stored 3 only in "List
 * cost". Rows 4 and 5 share a SKU, but not an alternative code. Row 6 has a unit a rule fixes, and "kg" in "Pack unit".
 */
export const reviewed = tableOf(
  [
    {
      ...item,
      sku: "AAA-0001",
      name: "Oak Crate",
      unit_cost: "99.00",
      "List cost": "99.00",
      "Net cost": "99.00",
      "Alt code": "ZZZ-0001"
    },
    {
      ...item,
      sku: "AAA-0002",
      name: "Steel Bolt",
      unit_cost: "9.00",
      "List cost": "3",
      "Net cost": "9.00",
      "Alt code": "ZZZ-0002"
    },
    { ...item, sku: "BBB-0001", name: "Twin A", unit_cost: "1", "Alt code": "YYY-0001" },
    { ...item, sku: "BBB-0001", name: "Twin B", unit_cost: "2", "Alt code": "YYY-0002" },
    {
      ...item,
      sku: "CCC-0001",
      name: "Hemp Rope",
      uom: "each",
      unit_cost: "4",
      "Alt code": "XXX-0001",
      "Pack unit": "kg"
    }
  ],
  "reviewed.csv"
)

/** A pick by hand of a heading's column for a field, or of none. */
export const pick: {
  (heading: O.Option<Heading>): (field: Field) => MappingChoice
  (field: Field, heading: O.Option<Heading>): MappingChoice
} = dual(2, (field: Field, heading: O.Option<Heading>): MappingChoice =>
  MappingChoice.make({
    field,
    column: O.map(heading, column),
    by: "Person",
    at: 0
  })
)
export const to: {
  (heading: Heading): (field: Field) => MappingChoice
  (field: Field, heading: Heading): MappingChoice
} = dual(2, (field: Field, heading: Heading): MappingChoice => pick(field, O.some(heading)))

/** What fills each field under these picks of `table`, as a screen writes it into a match. */
export const columnsUnder: {
  (choices: ReadonlyArray<MappingChoice>): (table: StagedTable) => FieldColumns
  (table: StagedTable, choices: ReadonlyArray<MappingChoice>): FieldColumns
} = dual(2, (table: StagedTable, choices: ReadonlyArray<MappingChoice>): FieldColumns =>
  fieldColumnsOf(matchColumns({ table, choices }))
)

/** The import's matchings: the staging's (matching 0), then one for each list of picks, the change 10 times the match. */
export const matchings: {
  (matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): (table: StagedTable) => ColumnsAt
  (table: StagedTable, matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): ColumnsAt
} = dual(2, (table: StagedTable, matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): ColumnsAt =>
  A.map([[], ...matches], (choices, matching) =>
    MatchingColumns.make({ matching, change: matching * 10, columns: columnsUnder(table, choices) })
  )
)

export const own: {
  (flags: RowDecisionFlags.Encoded): (madeOn: number) => OwnMade
  (madeOn: number, flags: RowDecisionFlags.Encoded): OwnMade
} = dual(2, (madeOn: number, flags: RowDecisionFlags.Encoded): OwnMade => ({
  change: madeOn * 10 + 1,
  madeOn,
  decision: RowDecision.fromFlags(flags)
}))
export const ownRows: {
  (madeOn: number): (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>) => Record<string, OwnMade>
  (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>, madeOn: number): Record<string, OwnMade>
} = dual(2, (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>, madeOn: number): Record<string, OwnMade> =>
  R.map(set, (flags) => own(madeOn, flags))
)

export const group = (input: {
  readonly change: number
  readonly madeOn: number
  readonly undoneAt?: number
  readonly parts: ReadonlyArray<{ readonly patch: Patch; readonly rows: ReadonlyArray<string> }>
}): GroupMade => ({ undoneAt: 0, ...input })

export const acceptOf = (column: Field) => Patch.cases.Accept.make({ kind: "Accept", column, lift: false })
export const editOf: {
  (value: string): (column: Field) => Extract<Patch, { readonly kind: "Edit" }>
  (column: Field, value: string): Extract<Patch, { readonly kind: "Edit" }>
} = dual(2, (column: Field, value: string): Extract<Patch, { readonly kind: "Edit" }> =>
  Patch.cases.Edit.make({ kind: "Edit", column, value })
)
export const storedOf = (choice: "Keep" | "Replace") => Patch.cases.Stored.make({ kind: "Stored", choice })
export const keep = Patch.cases.Keep.make({ kind: "Keep" })

/** The reader over `table`, comparing with `storedItems` (none unless a case needs them). */
export const read = (input: {
  readonly table?: TableToReview
  readonly storedItems?: ReadonlyArray<ItemFields>
  readonly columnsAt: ColumnsAt
  readonly own?: R.ReadonlyRecord<string, OwnMade>
  readonly groups?: ReadonlyArray<GroupMade>
}) => {
  const given = { table: reviewed, storedItems: [], own: {}, groups: [], ...input }
  return outOfForce({
    table: given.table,
    storedItems: given.storedItems,
    createdIds: [],
    takenKeys: [],
    suggestions: [],
    itemsOf: itemsOfRow,
    columnsAt: given.columnsAt,
    made: DecisionsMade.make({ own: given.own, groups: given.groups })
  })
}

/** Each part taken back as `[row, field, kind, matching, group's change or none]`. */
export const named = (found: ReturnType<typeof read>) =>
  A.map(found.takenBack, (part) => [part.rowId, part.field, part.kind, part.matching, part.group] as const)

export const none = O.none<number>()
