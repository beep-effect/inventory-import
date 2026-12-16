/**
 * The reader of what a match put out of force (`outOfForce` in `Rematch`), over the columns at each matching and every
 * decision with the matching it was made on. One case for each kind of part (an accept, an undone fix, a Replace, a
 * Keep-stored, a keep of one of two, and a group's patch), then the cases of `StaleDecisions.test.ts` and
 * `MatchTakeBacks.test.ts` that are about what a match takes back, read again by matching. Not carried: the tries of
 * one optimistic write (`heldToTries`, `answeredAcrossTries`, `stillAsRead`, `DraftBusy`), an import matched before
 * moves were kept (every matching's columns are on the import's events), a row a save names on no revision (every
 * decision has its matching), a `madeOn` key beside a save, the save's and the confirm's refusals, and the draft's own
 * list of take-backs: those are the D1 write's, and stay with it until it goes.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ReaderLocale } from "@beep/locale/ReaderLocale"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { CompareAtMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
import {
  Compared,
  columnsAtOf,
  comparisonsChanged,
  outOfForce,
  planMatch,
  takenBackAt,
  takenBackOfMatch
} from "@inventory/catalog-domain/Import/Rematch.rules"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { MatchingColumns, readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import type { GroupMade, OwnMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
import { DecisionsMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
import { ColumnsText, FieldColumns, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import type { CurrentActor } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, marcus, stage, stagedTableOf } from "./support.ts"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

/** The headings of `StaleDecisions.test.ts`'s file, the same columns in the same places. */
const headings = [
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
const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable => stagedTableOf({ fileName, headings, lines }))

const item = { category: "packaging", uom: "EA", quantity_on_hand: "10" }
/** What the organization already has: two items, confirmed from a first file. */
const stocked = tableOf(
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
const reviewed = tableOf(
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
const pick: {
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
const to: {
  (heading: Heading): (field: Field) => MappingChoice
  (field: Field, heading: Heading): MappingChoice
} = dual(2, (field: Field, heading: Heading): MappingChoice => pick(field, O.some(heading)))

/** What fills each field under these picks of `table`, as a screen writes it into a match. */
const columnsUnder: {
  (choices: ReadonlyArray<MappingChoice>): (table: StagedTable) => FieldColumns
  (table: StagedTable, choices: ReadonlyArray<MappingChoice>): FieldColumns
} = dual(2, (table: StagedTable, choices: ReadonlyArray<MappingChoice>): FieldColumns =>
  fieldColumnsOf(matchColumns({ table, choices }))
)

/** The import's matchings: the staging's (matching 0), then one for each list of picks, the change 10 times the match. */
const matchings: {
  (matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): (table: StagedTable) => ColumnsAt
  (table: StagedTable, matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): ColumnsAt
} = dual(2, (table: StagedTable, matches: ReadonlyArray<ReadonlyArray<MappingChoice>>): ColumnsAt =>
  A.map([[], ...matches], (choices, matching) =>
    MatchingColumns.make({ matching, change: matching * 10, columns: columnsUnder(table, choices) })
  )
)

const own: {
  (flags: RowDecisionFlags.Encoded): (madeOn: number) => OwnMade
  (madeOn: number, flags: RowDecisionFlags.Encoded): OwnMade
} = dual(2, (madeOn: number, flags: RowDecisionFlags.Encoded): OwnMade => ({
  change: madeOn * 10 + 1,
  madeOn,
  decision: RowDecision.fromFlags(flags)
}))
const ownRows: {
  (madeOn: number): (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>) => Record<string, OwnMade>
  (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>, madeOn: number): Record<string, OwnMade>
} = dual(2, (set: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>, madeOn: number): Record<string, OwnMade> =>
  R.map(set, (flags) => own(madeOn, flags))
)

const group = (input: {
  readonly change: number
  readonly madeOn: number
  readonly undoneAt?: number
  readonly parts: ReadonlyArray<{ readonly patch: Patch; readonly rows: ReadonlyArray<string> }>
}): GroupMade => ({ undoneAt: 0, ...input })

const acceptOf = (column: Field) => Patch.cases.Accept.make({ kind: "Accept", column, lift: false })
const editOf: {
  (value: string): (column: Field) => Extract<Patch, { readonly kind: "Edit" }>
  (column: Field, value: string): Extract<Patch, { readonly kind: "Edit" }>
} = dual(2, (column: Field, value: string): Extract<Patch, { readonly kind: "Edit" }> =>
  Patch.cases.Edit.make({ kind: "Edit", column, value })
)
const storedOf = (choice: "Keep" | "Replace") => Patch.cases.Stored.make({ kind: "Stored", choice })
const keep = Patch.cases.Keep.make({ kind: "Keep" })

/** The reader over `table`, comparing with `storedItems` (none unless a case needs them). */
const read = (input: {
  readonly table?: StagedTable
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
    suggestions: [],
    itemsOf: itemsOfRow,
    columnsAt: given.columnsAt,
    made: DecisionsMade.make({ own: given.own, groups: given.groups })
  })
}

/** Each part taken back as `[row, field, kind, matching, group's change or none]`. */
const named = (found: ReturnType<typeof read>) =>
  A.map(found.takenBack, (part) => [part.rowId, part.field, part.kind, part.matching, part.group] as const)

const none = O.none<number>()

type Staging = ReturnType<typeof stage>
type Committing = ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>
/** What staging the two files and confirming the first can fail with, and what it reads, the actor provided. */
type StoringError = Effect.Error<Staging> | Effect.Error<Committing>
type StoringNeeds = Exclude<
  Effect.Services<Staging> | Effect.Services<Committing> | Effect.Services<typeof importsEndpoints>,
  CurrentActor | ReaderLocale
>

/** The organization's two items, and `table` staged: the stored items its review compares with. */
const storedFor = Effect.fn("storedFor")(function* (
  table: StagedTable
): Effect.fn.Return<ReadonlyArray<ItemFields>, StoringError, StoringNeeds> {
  const imports = yield* importsEndpoints
  const first = yield* stage(stocked).pipe(as(marcus))
  yield* imports
    .commit({
      params: { id: first.id },
      payload: ConfirmRequest.make(
        { ...confirmPress(), revision: first.revision, madeOn: {}, set: {}, clear: [] },
        { disableChecks: true }
      )
    })
    .pipe(as(marcus))
  const view = yield* stage(table).pipe(as(marcus))
  return view.storedItems
})

describe("one part of each kind, made on matching 1, and a match at matching 2", () => {
  // Unit cost matched again at 2; the SKU too, for the kinds that rest on it.
  const cost = matchings(reviewed, [[to("uom", "Pack unit")], [to("uom", "Pack unit"), to("unitCost", "Net cost")]])
  const sku = matchings(reviewed, [[to("uom", "Pack unit")], [to("uom", "Pack unit"), to("sku", "Alt code")]])

  it("an accept: out of force and named when its field moved, in force when it did not", () => {
    const found = read({ columnsAt: cost, own: ownRows({ "row-2": { accepted: ["unitCost", "uom"] } }, 1) })
    expect(named(found)).toEqual([["row-2", "unitCost", "Accept", 2, none]])
    expect(found.reads).toEqual({ "row-2": RowDecision.fromFlags({ accepted: ["uom"] }) })
  })

  it("an undone fix: out of force and named when its field moved, in force when it did not", () => {
    const found = read({ columnsAt: cost, own: ownRows({ "row-6": { reverted: ["unitCost", "name"] } }, 1) })
    expect(named(found)).toEqual([["row-6", "unitCost", "Undo", 2, none]])
    expect(found.reads).toEqual({ "row-6": RowDecision.fromFlags({ reverted: ["name"] }) })
  })

  it("a Replace and a Keep-stored: out of force when the SKU moved, the rest of the decision in force", () => {
    const found = read({
      columnsAt: sku,
      own: ownRows({ "row-2": { stored: "Replace", accepted: ["name"] }, "row-3": { stored: "Keep" } }, 1)
    })
    expect(named(found)).toEqual([
      ["row-2", "sku", "Stored", 2, none],
      ["row-3", "sku", "Stored", 2, none]
    ])
    expect(found.reads).toEqual({
      "row-2": RowDecision.fromFlags({ accepted: ["name"] }),
      "row-3": RowDecision.fromFlags({})
    })
  })

  it("a keep of one of two: out of force when the SKU moved; the row is open again, or left out still", () => {
    const found = read({
      columnsAt: sku,
      own: ownRows({ "row-4": { kept: true }, "row-5": { out: true, kept: true } }, 1)
    })
    expect(named(found)).toEqual([
      ["row-4", "sku", "Twin", 2, none],
      ["row-5", "sku", "Twin", 2, none]
    ])
    expect(found.reads).toEqual({ "row-4": RowDecision.fromFlags({}), "row-5": RowDecision.fromFlags({ out: true }) })
  })

  it("a group's patch: the parts on a moved field out of force on each of its rows and named; the rest stands", () => {
    // Out of force, named.
    const found = read({
      columnsAt: cost,
      groups: [
        group({
          change: 15,
          madeOn: 1,
          parts: [
            { patch: acceptOf("unitCost"), rows: ["row-2", "row-3"] },
            { patch: editOf("name", "Crate"), rows: ["row-2", "row-3"] }
          ]
        })
      ]
    })
    expect(named(found)).toEqual([
      ["row-2", "unitCost", "Accept", 2, O.some(15)],
      ["row-3", "unitCost", "Accept", 2, O.some(15)]
    ])
    const typed = RowDecision.fromFlags({ edits: { name: "Crate" } })
    expect(found.reads).toEqual({ "row-2": typed, "row-3": typed })
  })

  it("nothing made on the matching that has the match, or a later one, is taken back", () => {
    const found = read({
      columnsAt: sku,
      own: ownRows({ "row-2": { stored: "Replace", accepted: ["sku"] }, "row-4": { kept: true } }, 2),
      groups: [group({ change: 25, madeOn: 2, parts: [{ patch: keep, rows: ["row-5"] }] })]
    })
    expect(found.takenBack).toEqual([])
  })
})

describe("a group in force when a match lands", () => {
  const sku = matchings(reviewed, [[to("sku", "Alt code")]])

  it("its Replace, Keep-stored and keep are taken back from each of its rows when the SKU moved; its edit stands", () => {
    const found = read({
      columnsAt: sku,
      groups: [
        group({
          change: 5,
          madeOn: 0,
          parts: [
            { patch: storedOf("Replace"), rows: ["row-2"] },
            { patch: storedOf("Keep"), rows: ["row-3"] },
            { patch: keep, rows: ["row-4"] },
            { patch: editOf("name", "Twin"), rows: ["row-4"] }
          ]
        })
      ]
    })
    expect(named(found)).toEqual([
      ["row-2", "sku", "Stored", 1, O.some(5)],
      ["row-3", "sku", "Stored", 1, O.some(5)],
      ["row-4", "sku", "Twin", 1, O.some(5)]
    ])
    // A row the group gave nothing else reads as nothing said, as the fold reads a row no part is laid on.
    expect(found.reads).toEqual({ "row-4": RowDecision.fromFlags({ edits: { name: "Twin" } }) })
  })

  it("a group taken back before the match gives nothing to take; one taken back after it had its parts taken", () => {
    const parts = [{ patch: acceptOf("sku"), rows: ["row-2"] }]
    const before = read({ columnsAt: sku, groups: [group({ change: 5, madeOn: 0, undoneAt: 8, parts })] })
    const after = read({ columnsAt: sku, groups: [group({ change: 5, madeOn: 0, undoneAt: 12, parts })] })
    expect([before.takenBack, named(after)]).toEqual([[], [["row-2", "sku", "Accept", 1, O.some(5)]]])
    // Taken back, it gives the row nothing either way.
    expect([before.reads, after.reads]).toEqual([{}, {}])
  })

  it("a group the row's own decision came after is not laid over it, and gives it nothing to take", () => {
    const found = read({
      columnsAt: sku,
      own: { "row-2": { change: 7, madeOn: 0, decision: RowDecision.fromFlags({ edits: { name: "Mine" } }) } },
      groups: [group({ change: 5, madeOn: 0, parts: [{ patch: storedOf("Replace"), rows: ["row-2", "row-3"] }] })]
    })
    expect(named(found)).toEqual([["row-3", "sku", "Stored", 1, O.some(5)]])
    expect(found.reads).toEqual({ "row-2": RowDecision.fromFlags({ edits: { name: "Mine" } }) })
  })

  it("over a row's own decision, both are judged, each part named as whose it was", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("uom", "Pack unit")]]),
      own: ownRows({ "row-6": { reverted: ["uom"] } }, 0),
      groups: [group({ change: 3, madeOn: 0, parts: [{ patch: acceptOf("uom"), rows: ["row-6"] }] })]
    })
    expect(named(found)).toEqual([
      ["row-6", "uom", "Undo", 1, none],
      ["row-6", "uom", "Accept", 1, O.some(3)]
    ])
    expect(found.reads).toEqual({ "row-6": RowDecision.fromFlags({}) })
  })
})

describe("accepts made before their field's column was matched again", () => {
  // The unit matched at 1, the cost at 2.
  const columnsAt = matchings(reviewed, [
    [to("uom", "Pack unit")],
    [to("uom", "Pack unit"), to("unitCost", "Net cost")]
  ])
  const set = {
    "row-55": { accepted: ["unitCost", "uom"], edits: { name: "Steel Tube 1in" } },
    "row-18": { reverted: ["name"] }
  }

  it("are taken out and named; the rest of the decision, and every other row, is in force", () => {
    const found = read({ columnsAt, own: ownRows(set, 1) })
    expect(named(found)).toEqual([["row-55", "unitCost", "Accept", 2, none]])
    expect(found.reads).toEqual({
      "row-55": RowDecision.fromFlags({ accepted: ["uom"], edits: { name: "Steel Tube 1in" } }),
      "row-18": RowDecision.fromFlags({ reverted: ["name"] })
    })
  })

  it("are in force when the row was decided on the matching that has the match, or a later one", () => {
    expect(read({ columnsAt, own: ownRows(set, 2) }).takenBack).toEqual([])
  })

  it("names every accept of every field matched since, on a row decided before any match", () => {
    expect(named(read({ columnsAt, own: ownRows(set, 0) }))).toEqual([
      ["row-55", "uom", "Accept", 1, none],
      ["row-55", "unitCost", "Accept", 2, none]
    ])
  })

  it("are judged row by row: an older row never makes a newer row's accept stale", () => {
    const found = read({
      columnsAt,
      own: {
        ...ownRows({ "row-55": { accepted: ["unitCost"] } }, 2),
        ...ownRows({ "row-9": { accepted: ["unitCost"] } }, 1)
      }
    })
    expect(named(found)).toEqual([["row-9", "unitCost", "Accept", 2, none]])
  })

  it("are stale too when their field only moved off its column (another field took it), with no pick of its own", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("name", "uom")]]),
      own: ownRows(
        {
          "row-55": { accepted: ["uom"] },
          "row-6": { reverted: ["uom"] },
          "row-2": { accepted: ["tags"] }
        },
        0
      )
    })
    expect(named(found)).toEqual([
      ["row-55", "uom", "Accept", 1, none],
      ["row-6", "uom", "Undo", 1, none]
    ])
  })
})

describe("a field matched to the column it already reads, or away and back", () => {
  const everyKind = {
    "row-2": { stored: "Replace", accepted: ["unitCost"] },
    "row-3": { stored: "Keep" },
    "row-4": { kept: true },
    "row-5": { out: true },
    "row-6": { reverted: ["uom"] }
  } as const

  it("picked by hand to the very column its heading gave: nothing is taken back, whatever the kind", () => {
    const same = matchings(reviewed, [[to("sku", "sku"), to("unitCost", "unit_cost"), to("uom", "uom")]])
    expect(read({ columnsAt: same, own: ownRows(everyKind, 0) }).takenBack).toEqual([])
  })

  it("a field that reads no column, said on purpose to read none: nothing either", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[pick("tags", O.none())]]),
      own: ownRows({ "row-2": { accepted: ["tags"], reverted: ["tags"] } }, 0)
    })
    expect(found.takenBack).toEqual([])
  })

  it("the SKU away and back: what rests on it is taken back at the first match, and nothing more at the second", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("sku", "Alt code")], [to("sku", "sku")]]),
      own: ownRows({ "row-2": { stored: "Replace" }, "row-3": { stored: "Keep" }, "row-4": { kept: true } }, 0)
    })
    expect(named(found)).toEqual([
      ["row-2", "sku", "Stored", 1, none],
      ["row-3", "sku", "Stored", 1, none],
      ["row-4", "sku", "Twin", 1, none]
    ])
  })

  it("the unit away and back: an accept and an undone fix made before both are taken back", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("uom", "Pack unit")], [to("uom", "uom")]]),
      own: ownRows({ "row-2": { accepted: ["uom"] }, "row-6": { reverted: ["uom"] } }, 0)
    })
    expect(named(found)).toEqual([
      ["row-2", "uom", "Accept", 1, none],
      ["row-6", "uom", "Undo", 1, none]
    ])
  })

  it("the SKU and then the unit away and back: each part of each kind made before all four is taken back once", () => {
    // The retired D1 re-match test, "a field matched to another column and back to the one it read", at the match.
    const found = read({
      columnsAt: matchings(reviewed, [
        [to("sku", "Alt code")],
        [to("sku", "sku")],
        [to("sku", "sku"), to("uom", "Pack unit")],
        [to("sku", "sku"), to("uom", "uom")]
      ]),
      own: ownRows(
        {
          "row-2": { stored: "Replace", accepted: ["uom"] },
          "row-3": { stored: "Keep" },
          "row-4": { kept: true },
          "row-6": { reverted: ["uom"] }
        },
        0
      )
    })
    expect(named(found)).toEqual([
      ["row-2", "sku", "Stored", 1, none],
      ["row-3", "sku", "Stored", 1, none],
      ["row-4", "sku", "Twin", 1, none],
      ["row-2", "uom", "Accept", 3, none],
      ["row-6", "uom", "Undo", 3, none]
    ])
    const undecided = RowDecision.fromFlags({})
    expect(found.reads).toEqual({ "row-2": undecided, "row-3": undecided, "row-4": undecided, "row-6": undecided })
  })
})

describe("a Replace or Keep-stored across a re-match of another column", () => {
  layer(App)("Refuse if it changes the row", (it) => {
    it.effect(
      "is taken back only where the row's comparison with its stored item changed; the other stands",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const storedItems = yield* storedFor(reviewed)
        const found = read({
          storedItems,
          columnsAt: matchings(reviewed, [[to("unitCost", "List cost")]]),
          own: ownRows({ "row-2": { stored: "Replace" }, "row-3": { stored: "Replace" } }, 0)
        })
        expect(named(found)).toEqual([["row-3", "unitCost", "Stored", 1, none]])
        expect(found.reads).toEqual({
          "row-2": RowDecision.fromFlags({ stored: "Replace" }),
          "row-3": RowDecision.fromFlags({})
        })
      })
    )

    it.effect(
      "a group's Replace the same way: only on the row whose comparison changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const storedItems = yield* storedFor(reviewed)
        const found = read({
          storedItems,
          columnsAt: matchings(reviewed, [[to("unitCost", "List cost")]]),
          groups: [group({ change: 4, madeOn: 0, parts: [{ patch: storedOf("Replace"), rows: ["row-2", "row-3"] }] })]
        })
        expect(named(found)).toEqual([["row-3", "unitCost", "Stored", 1, O.some(4)]])
        expect(found.reads).toEqual({ "row-2": RowDecision.fromFlags({ stored: "Replace" }) })
      })
    )

    it.effect(
      "is judged at each match against the column the field read before it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const storedItems = yield* storedFor(reviewed)
        // "List cost" at 1 (row 3 reads the stored 3), "Net cost" at 2 (9.00 again, as "unit_cost" read).
        const columnsAt = matchings(reviewed, [[to("unitCost", "List cost")], [to("unitCost", "Net cost")]])
        const made = (madeOn: number) =>
          named(read({ storedItems, columnsAt, own: ownRows({ "row-3": { stored: "Replace" } }, madeOn) }))
        // Made on 0: the first match changed the comparison, so it was taken back then; the second does not put it
        // back. (A save's judgement of a decision waiting across both, `withoutStaleDecisions`, compares 0 with now and
        // lets it stand: in the model no act waits across a match, it is refused `MatchedSince`.)
        expect(made(0)).toEqual([["row-3", "unitCost", "Stored", 1, none]])
        // Made while the cost read "List cost": the second match changed the comparison.
        expect(made(1)).toEqual([["row-3", "unitCost", "Stored", 2, none]])
      })
    )

    it.effect(
      "is judged on its own field only: an accept or undone fix of a second field moved changes nothing of it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        // Each row's cost reads the same under "Net cost" as under "unit_cost", and its unit "EA" under "uom" as "ea"
        // under "Pack unit", which a rule writes in capitals.
        const table = tableOf(
          [
            {
              ...item,
              sku: "AAA-0001",
              name: "Oak Crate",
              unit_cost: "12.50",
              "Net cost": "12.50",
              "Pack unit": "ea"
            },
            { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3", "Net cost": "3", "Pack unit": "ea" }
          ],
          "two-moves.csv"
        )
        const storedItems = yield* storedFor(table)
        const found = read({
          table,
          storedItems,
          columnsAt: matchings(table, [
            [to("unitCost", "Net cost")],
            [to("unitCost", "Net cost"), to("uom", "Pack unit")]
          ]),
          own: ownRows(
            {
              "row-2": { stored: "Replace", accepted: ["uom"] },
              "row-3": { stored: "Replace", reverted: ["uom"] }
            },
            0
          )
        })
        expect(named(found)).toEqual([
          ["row-2", "uom", "Accept", 2, none],
          ["row-3", "uom", "Undo", 2, none]
        ])
      })
    )

    it.effect(
      "is named by the field whose own move changes the comparison, though one match moved two",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        // Row 2's unit reads the same under both unit columns; its cost reads the stored 3 only under "unit_cost".
        const table = tableOf(
          [{ ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "3", "Net cost": "9.00", "Pack unit": "EA" }],
          "named.csv"
        )
        const storedItems = yield* storedFor(table)
        const found = read({
          table,
          storedItems,
          columnsAt: matchings(table, [[to("uom", "Pack unit"), to("unitCost", "Net cost")]]),
          own: ownRows({ "row-2": { stored: "Replace" } }, 0)
        })
        expect(named(found)).toEqual([["row-2", "unitCost", "Stored", 1, none]])
      })
    )

    it.effect(
      "is taken back when the row stops reading under the new column, though no difference changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        // Row 3 differs from its stored item on the name only; its cost reads 3 as stored. "Net cost" says "call".
        const table = tableOf(
          [
            { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "99.00" },
            { ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "3", "Net cost": "call" }
          ],
          "call.csv"
        )
        const storedItems = yield* storedFor(table)
        const found = read({
          table,
          storedItems,
          columnsAt: matchings(table, [[to("unitCost", "Net cost")]]),
          own: ownRows({ "row-3": { stored: "Replace" } }, 0)
        })
        expect(named(found)).toEqual([["row-3", "unitCost", "Stored", 1, none]])
      })
    )

    it.effect(
      "is taken back when the row agreed with its stored item and stops reading: no difference either side",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const table = tableOf(
          [{ ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3", "Net cost": "call" }],
          "agreeing.csv"
        )
        const storedItems = yield* storedFor(table)
        const found = read({
          table,
          storedItems,
          columnsAt: matchings(table, [[to("unitCost", "Net cost")]]),
          own: ownRows({ "row-2": { stored: "Keep" } }, 0)
        })
        expect(named(found)).toEqual([["row-2", "unitCost", "Stored", 1, none]])
      })
    )

    it.effect(
      "is taken back when one match moves two fields and the row stops reading under both",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const table = tableOf(
          [{ ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "4.58", "Net cost": "9.99" }],
          "displaced.csv"
        )
        const storedItems = yield* storedFor(table)
        // The quantity takes the cost's column: "4.58" is no count, and the cost reads no column.
        const found = read({
          table,
          storedItems,
          columnsAt: matchings(table, [[to("quantityOnHand", "unit_cost")]]),
          own: ownRows({ "row-2": { stored: "Replace" } }, 0)
        })
        expect(A.map(named(found), ([row, , kind]) => [row, kind])).toEqual([["row-2", "Stored"]])
      })
    )
  })
})

describe("an undone fix, and a field moved off its column, across a re-match", () => {
  it("an undone fix of the unit matched to another column is taken back; the typed name stands", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("uom", "Pack unit")]]),
      own: ownRows({ "row-6": { reverted: ["uom"], edits: { name: "Hemp Rope 10m" } } }, 0)
    })
    expect(named(found)).toEqual([["row-6", "uom", "Undo", 1, none]])
    expect(found.reads).toEqual({ "row-6": RowDecision.fromFlags({ edits: { name: "Hemp Rope 10m" } }) })
  })

  it("the unit moved off when Name takes its column: its accept and undone fix are taken back", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("name", "uom")]]),
      own: ownRows({ "row-6": { reverted: ["uom"] }, "row-2": { accepted: ["uom"] } }, 0)
    })
    expect(named(found)).toEqual([
      ["row-6", "uom", "Undo", 1, none],
      ["row-2", "uom", "Accept", 1, none]
    ])
  })
})

describe("what one match took back, as the view names it", () => {
  const sku = matchings(reviewed, [[to("sku", "Alt code")]])

  it("a SKU re-match: the Replaces and Keep-storeds, and the keeps of one of two, each with its rows", () => {
    const found = read({
      columnsAt: sku,
      own: ownRows(
        {
          "row-3": { stored: "Replace" },
          "row-2": { stored: "Keep" },
          "row-4": { kept: true },
          "row-5": { out: true, kept: true },
          "row-6": { edits: { name: "Hemp Rope 10m" } }
        },
        0
      )
    })
    const entries = takenBackOfMatch({
      revision: 10,
      by: "Dana Whitfield",
      matched: "sku",
      reads: (field) => O.isSome(readAt(sku, { matching: 1, columnCount: headings.length })(field)),
      savedAt: {},
      notApplied: takenBackAt(found, 1)
    })
    expect(A.map(entries, (entry) => [entry.field, entry.kind, entry.count, entry.rows, entry.reads])).toEqual([
      ["sku", "Stored", 2, ["row-2", "row-3"], O.some(true)],
      ["sku", "Twin", 2, ["row-4", "row-5"], O.some(true)]
    ])
    // A second match names nothing more of what was taken already.
    expect(takenBackAt(found, 2)).toEqual([])
  })

  it("names at most 200 rows, the first in the file's order, and counts them all", () => {
    const rows = A.reverse(A.makeBy(205, (index) => `row-${index + 2}`))
    const found = read({
      columnsAt: matchings(reviewed, [[to("uom", "Net cost")]]),
      own: R.fromIterableWith(rows, (row) => [row, own(0, { accepted: ["uom"] })] as const)
    })
    const [only] = takenBackOfMatch({
      revision: 10,
      by: "Dana Whitfield",
      matched: "uom",
      reads: () => true,
      savedAt: {},
      notApplied: takenBackAt(found, 1)
    })
    expect([only?.kind, only?.count, only?.rows.length, only?.rows[0], only?.rows[9], only?.rows[199]]).toEqual([
      "Accept",
      205,
      200,
      "row-2",
      "row-11",
      "row-201"
    ])
  })

  it("counts only the rows it can name: a decision under a key that is no row id is neither counted nor named", () => {
    const found = read({ columnsAt: sku, own: ownRows({ "row-2": { kept: true }, "not-a-row": { kept: true } }, 0) })
    const entries = takenBackOfMatch({
      revision: 10,
      by: "Dana Whitfield",
      matched: "sku",
      reads: () => true,
      savedAt: {},
      notApplied: takenBackAt(found, 1)
    })
    expect(A.map(entries, (entry) => [entry.count, entry.rows])).toEqual([[1, ["row-2"]]])
  })

  it("whether the field named reads a column after it: one that lost its column, and one given it back", () => {
    const columnsAt = matchings(reviewed, [[to("name", "uom")], [pick("name", O.none())]])
    const reads: {
      (field: Field): (matching: number) => boolean
      (matching: number, field: Field): boolean
    } = dual(2, (matching: number, field: Field): boolean =>
      O.isSome(readAt(columnsAt, { matching, columnCount: headings.length })(field))
    )
    const found = read({
      columnsAt,
      own: {
        ...ownRows({ "row-2": { accepted: ["uom", "name"] } }, 0),
        ...ownRows({ "row-3": { accepted: ["uom", "name"] } }, 1)
      }
    })
    expect(named(found)).toEqual([
      ["row-2", "uom", "Accept", 1, none],
      ["row-2", "name", "Accept", 1, none],
      ["row-3", "uom", "Accept", 2, none],
      ["row-3", "name", "Accept", 2, none]
    ])
    expect([reads(1, "name"), reads(1, "uom"), reads(2, "name"), reads(2, "uom")]).toEqual([true, false, false, true])
  })
})

describe("the columns at each matching, from the import's events", () => {
  it.effect(
    "are the staging's, then each match's, each read by the one encoder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | readonly MatchingColumns[]> {
      const text = (choices: ReadonlyArray<MappingChoice>) => ColumnsText.encodeEffect(columnsUnder(reviewed, choices))
      const staged = ImportStaged.Event.make({
        organizationId: "org-1",
        fileName: "items.csv",
        rows: 5,
        columns: yield* text([]),
        by: "m"
      })
      const matched = ColumnMatched.Event.make({
        change: 4,
        matching: 1,
        columns: yield* text([to("sku", "Alt code")]),
        by: "m"
      })
      const read = yield* columnsAtOf([staged, matched])
      expect(read).toEqual(
        A.map(matchings(reviewed, [[to("sku", "Alt code")]]), (entry) =>
          entry.matching === 1 ? MatchingColumns.make(Struct.assign(entry, { change: 4 })) : entry
        )
      )
      // A text the encoder did not write is not read as columns.
      const broken = ColumnMatched.Event.make({ change: 5, matching: 2, columns: "sku=B", by: "m" })
      const refused = yield* Effect.flip(columnsAtOf([staged, matched, broken]))
      expect(refused).toBeInstanceOf(S.SchemaError)
    })
  )
})

// One step of a review: a match of a field to a column (or none, -1), or a decision on a row of one kind.
const kinds: ReadonlyArray<RowDecisionFlags.Encoded> = [
  { stored: "Replace" },
  { stored: "Keep" },
  { kept: true },
  { out: true, kept: true },
  { accepted: ["uom"] },
  { reverted: ["uom"] },
  { stored: "Replace", accepted: ["unitCost"] },
  { stored: "Keep", reverted: ["name"] },
  { accepted: ["sku", "name"], edits: { name: "Typed" } }
]
class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    match: S.Boolean.pipe(S.annotateKey({ description: "A match, or else a decision" })),
    // literal-case: These are field keys as they appear in the stored record.
    field: S.Literals(["sku", "name", "uom", "unitCost", "quantityOnHand"]).pipe(
      S.annotateKey({ description: "The field matched" })
    ),
    column: S.Int.check(S.isBetween({ minimum: -1, maximum: headings.length - 1 })).pipe(
      S.annotateKey({ description: "The column it is matched to; -1 for none" })
    ),
    row: S.Int.check(S.isBetween({ minimum: 0, maximum: reviewed.rows.length - 1 })).pipe(
      S.annotateKey({ description: "The row decided, from 0" })
    ),
    kind: S.Int.check(S.isBetween({ minimum: 0, maximum: kinds.length - 1 })).pipe(
      S.annotateKey({ description: "Which of the kinds of decision" })
    )
  }).annotate({ description: "One step of a review: a match or a decision" })
) {}
type Taken = {
  readonly rowId: string
  readonly field: string
  readonly kind: string
  readonly matching: number
}
const keyOf = (part: Taken) => `${part.matching}:${part.rowId}:${part.field}:${part.kind}`

describe("what a match took back, read from the columns at each matching", () => {
  layer(App)("is what today's match takes back from the stored decisions", (it) => {
    // Today's match (`planMatch`, which judges with `withoutStaleDecisions`) over the stored decisions, one match after
    // another, beside the reader over the same matches as their columns and the same decisions with their matchings.
    // Each row is decided once: the reader reads the decisions that stand, and today's store rewrites a decision a
    // match took from. Groups are not in it: today's store has none, so a group's parts are the cases above alone.
    it.effect(
      "for any matches and decisions on the file, in any order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoringError, StoringNeeds> {
        const storedItems = yield* storedFor(reviewed)
        const { rows: _rows, ...fromTable } = reviewed
        const head = StagedHead.make(fromTable)
        const compare: CompareAtMatch = (asked) =>
          Effect.succeed(
            Compared.make({
              changed: comparisonsChanged({
                table: reviewed,
                ...asked,
                storedItems,
                createdIds: [],
                suggestions: [],
                itemsOf: itemsOfRow
              }),
              read: noItemsRead
            })
          )
        const property = Effect.fn("property")(function* (
          steps: ReadonlyArray<Step>
        ): Effect.fn.Return<boolean, StorageUnavailable> {
          const startChoices: ReadonlyArray<MappingChoice> = []
          const startMoves: ReadonlyArray<ColumnMove> = []
          const startDecisions: SavedDecisions = R.empty()
          const startTaken: ReadonlyArray<Taken> = []
          const startOwn: R.ReadonlyRecord<string, OwnMade> = R.empty<string, OwnMade>()
          const initial = {
            today: {
              choices: startChoices,
              moves: startMoves,
              decisions: startDecisions,
              revision: 0,
              takenBack: startTaken
            },
            model: {
              change: 0,
              matching: 0,
              columns: columnsUnder(reviewed, []),
              columnsAt: matchings(reviewed, []),
              own: startOwn
            }
          }
          const { today, model } = yield* Effect.reduce(
            steps,
            () => initial,
            Effect.fnUntraced(function* (
              state: typeof initial,
              step: Step
            ): Effect.fn.Return<typeof initial, StorageUnavailable> {
              const { today, model } = state
              if (step.match) {
                const planned = yield* planMatch({
                  head,
                  choices: today.choices,
                  moves: today.moves,
                  decisions: today.decisions,
                  savedAt: {},
                  choice: { field: step.field, column: step.column < 0 ? O.none() : O.some(step.column) },
                  revision: today.revision,
                  compare
                })
                const columns = columnsUnder(reviewed, planned.choices)
                const change = model.change + 1
                const matching = model.matching + 1
                // The same columns again are no match: the model records nothing.
                const next = FieldColumns.equivalence(model.columns, columns)
                  ? model
                  : {
                      ...model,
                      change,
                      matching,
                      columns,
                      columnsAt: [...model.columnsAt, MatchingColumns.make({ matching, change, columns })]
                    }
                return {
                  model: next,
                  today: {
                    choices: planned.choices,
                    moves: planned.moves,
                    decisions: R.union(today.decisions, planned.rewrites, (_, next) => next),
                    revision: planned.at,
                    takenBack: [
                      ...today.takenBack,
                      ...A.map(planned.notApplied, (part) => Struct.assign(part, { matching: next.matching }))
                    ]
                  }
                }
              }
              const rowId = `row-${step.row + 2}`
              if (R.has(model.own, rowId)) return state
              const decision = A.get(kinds, step.kind).pipe(O.getOrThrow, RowDecision.fromFlags)
              const change = model.change + 1
              return {
                model: {
                  ...model,
                  change,
                  own: R.set(model.own, rowId, { change, madeOn: model.matching, decision })
                },
                today: { ...today, decisions: R.set(today.decisions, rowId, decision), revision: today.revision + 1 }
              }
            })
          )
          const found = read({ storedItems, columnsAt: model.columnsAt, own: model.own })
          const sorted = (parts: ReadonlyArray<Taken>) => A.sort(A.map(parts, keyOf), Order.String)
          expect(sorted(found.takenBack)).toEqual(sorted(today.takenBack))
          expect(found.reads).toEqual(today.decisions)
          return true
        })
        const result = yield* Arbitrary.checkEffect(
          Arbitrary.array(Arbitrary.schema(Step), { maxLength: 8 }),
          property,
          {
            runs: 200
          }
        )
        expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
      })
    )
  })
})
