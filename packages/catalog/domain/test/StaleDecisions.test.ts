/**
 * The rules the old save and confirm judge a stored decision by against the matches recorded on the import: an
 * accept made before its field's column was matched again, each kind of decision on its row's revision, the column a
 * field read at a past revision, and a request's earlier tries held. Pure tests of `Rematch.rules.ts`. What a match
 * takes back is tested where it now lives, in the model's reader (`OutOfForce.test.ts`); the match itself is the
 * model's `MatchColumn`, so no case here sends one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import {
  ComparisonChanged,
  ComparisonQuestion,
  columnAt,
  columnsOf,
  heldToTries,
  movesOfMatch,
  withoutStaleDecisions
} from "@inventory/catalog-domain/Import/Rematch.rules"

import { stagedTableOf } from "./support.ts"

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
type Line = Partial<Record<(typeof headings)[number], string>>
const column = (heading: (typeof headings)[number]): number =>
  O.getOrThrow(A.findFirstIndex(headings, (candidate) => candidate === heading))

const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable => stagedTableOf({ fileName, headings, lines }))

const item = { category: "packaging", uom: "EA", quantity_on_hand: "10" }
/**
 * The file reviewed. Row 2's cost differs from the stored item's in every cost column; row 3's cost reads the stored
 * 3 only in "List cost". Rows 4 and 5 share a SKU, but not an alternative code. Row 6 has a unit a rule fixes.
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

const flags = (set: Readonly<Record<string, RowDecisionFlags.Encoded>>) => R.map(set, decisionFromFlags)

describe("a request's earlier tries, held", () => {
  const replace = decisionFromFlags({ stored: "Replace" })
  const question = ComparisonQuestion.make({
    rowId: "row-3",
    fields: [{ field: "unitCost" as const, made: 4 }],
    decided: 3,
    then: replace,
    now: replace
  })

  const { rows: _rows, ...fromTable } = reviewed
  const head = StagedHead.make(fromTable)
  const net = column("Net cost")
  const choice: {
    (at: number): (index: number) => MappingChoice
    (index: number, at: number): MappingChoice
  } = dual(2, (index: number, at: number): MappingChoice =>
    MappingChoice.make({
      field: "unitCost",
      column: O.some(index),
      by: "Person",
      at
    })
  )
  const move: {
    (index: number, at: number): (was: number) => ColumnMove
    (was: number, index: number, at: number): ColumnMove
  } = dual(3, (was: number, index: number, at: number): ColumnMove =>
    ColumnMove.make({
      field: "unitCost",
      at,
      was: O.some(was),
      column: O.some(index),
      knownFrom: O.none()
    })
  )
  // A match of unit cost to "Net cost", asked of a draft at revision 4.
  const firstTry = heldToTries({
    earlier: O.none(),
    head,
    choices: [choice(net, 5)],
    moves: [move(column("unit_cost"), net, 5)],
    questions: [question],
    changed: []
  })
  const later = (asked: {
    readonly choices: ReadonlyArray<MappingChoice>
    readonly moves: ReadonlyArray<ColumnMove>
    readonly made: number
    readonly decided?: number
  }) =>
    heldToTries({
      earlier: O.some(firstTry.held),
      head,
      choices: asked.choices,
      moves: asked.moves,
      questions: [
        ComparisonQuestion.make(
          Struct.assign(question, {
            fields: [{ field: "unitCost", made: asked.made }],
            decided: { decided: question.decided, ...asked }.decided
          } as const)
        )
      ],
      changed: [ComparisonChanged.make({ rowId: "row-3", field: "unitCost" })]
    }).changed

  it("hold down a take-back a later try finds while the columns are the same (an item changed in between)", () => {
    expect(later({ choices: [choice(net, 5)], moves: [move(column("unit_cost"), net, 5)], made: 4 })).toEqual([])
  })

  it("never hold down a decision made again in between, even to the same choice: it takes the later try's answer", () => {
    expect(
      later({ choices: [choice(net, 7)], moves: [move(column("unit_cost"), net, 7)], made: 6, decided: 6 })
    ).toEqual([{ rowId: "row-3", field: "unitCost" }])
  })

  it("hold it down across a save on another row, which moves the revision the match is stamped with and no column", () => {
    expect(later({ choices: [choice(net, 6)], moves: [move(column("unit_cost"), net, 6)], made: 5 })).toEqual([])
  })

  it("hold it down across another person's pick of the column a field already reads, which changes none", () => {
    const pinned = MappingChoice.make({ field: "name", column: O.some(column("name")), by: "Person", at: 0 })
    expect(later({ choices: [pinned, choice(net, 6)], moves: [move(column("unit_cost"), net, 6)], made: 5 })).toEqual(
      []
    )
  })

  it("never hold down a take-back once another person's match changed the columns between two tries", () => {
    const list = column("List cost")
    expect(
      later({
        choices: [choice(net, 6)],
        moves: [move(column("unit_cost"), list, 5), move(list, net, 6)],
        made: 5
      })
    ).toEqual([{ rowId: "row-3", field: "unitCost" }])
    // A field that only reads another column (no move of this draft's says so) starts them afresh too.
    expect(later({ choices: [choice(list, 6)], moves: [move(column("unit_cost"), net, 6)], made: 5 })).toEqual([
      { rowId: "row-3", field: "unitCost" }
    ])
  })
})

describe("the column a field read at a past revision, and when it moved", () => {
  const { rows: _rows, ...fromTable } = reviewed
  const staged = StagedHead.make(fromTable)
  it("a field moved off its column by another field's match moves too, stamped with the same revision", () => {
    // Name takes the column headed "uom": the unit has no other heading, so it reads no column from then on.
    const after: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "name", column: O.some(column("uom")), by: "Person", at: 4 })
    ]
    expect(movesOfMatch({ head: staged, before: [], after, kept: [], at: 4 })).toEqual([
      { field: "name", at: 4, was: O.some(column("name")), column: O.some(column("uom")), knownFrom: O.none() },
      { field: "uom", at: 4, was: O.some(column("uom")), column: O.none(), knownFrom: O.none() }
    ])
  })

  it("a field matched by hand to the column it already reads does not move", () => {
    const after: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "name", column: O.some(column("name")), by: "Person", at: 4 })
    ]
    expect(movesOfMatch({ head: staged, before: [], after, kept: [], at: 4 })).toEqual([])
  })

  it("the first move of a field matched before moves were kept says from which revision its `was` is known", () => {
    const before: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "unitCost", column: O.some(column("List cost")), by: "Person", at: 4 })
    ]
    const choices: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "unitCost", column: O.some(column("Net cost")), by: "Person", at: 9 })
    ]
    const moves = movesOfMatch({ head: staged, before, after: choices, kept: [], at: 9 })
    expect(moves).toEqual([
      {
        field: "unitCost",
        at: 9,
        was: O.some(column("List cost")),
        column: O.some(column("Net cost")),
        knownFrom: O.some(4)
      }
    ])
    const at = columnAt({ choices, moves, now: columnsOf({ head: staged, choices }) })
    // On 3 it read a column nobody kept; from 4 on "List cost", and from 9 on "Net cost".
    expect([at("unitCost", 3), at("unitCost", 4), at("unitCost", 8), at("unitCost", 9)]).toEqual([
      O.none(),
      O.some(O.some(column("List cost"))),
      O.some(O.some(column("List cost"))),
      O.some(O.some(column("Net cost")))
    ])
    // The next one is known as any move is.
    const next: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "unitCost", column: O.some(column("unit_cost")), by: "Person", at: 11 })
    ]
    expect(movesOfMatch({ head: staged, before: choices, after: next, kept: moves, at: 11 })).toEqual([
      {
        field: "unitCost",
        at: 11,
        was: O.some(column("Net cost")),
        column: O.some(column("unit_cost")),
        knownFrom: O.none()
      }
    ])
  })

  it("is exact after several re-matches: the `was` of the first move after the revision, else the column now", () => {
    const choices: ReadonlyArray<MappingChoice> = [
      MappingChoice.make({ field: "unitCost", column: O.some(column("Net cost")), by: "Person", at: 7 })
    ]
    const moves: ReadonlyArray<ColumnMove> = [
      ColumnMove.make({
        field: "unitCost",
        at: 4,
        was: O.some(column("unit_cost")),
        column: O.some(column("List cost")),
        knownFrom: O.none()
      }),
      ColumnMove.make({
        field: "unitCost",
        at: 7,
        was: O.some(column("List cost")),
        column: O.some(column("Net cost")),
        knownFrom: O.none()
      })
    ]
    const at = columnAt({ choices, moves, now: columnsOf({ head: staged, choices }) })
    expect([at("unitCost", 3), at("unitCost", 4), at("unitCost", 6), at("unitCost", 7), at("name", 0)]).toEqual([
      O.some(O.some(column("unit_cost"))),
      O.some(O.some(column("List cost"))),
      O.some(O.some(column("List cost"))),
      O.some(O.some(column("Net cost"))),
      O.some(O.some(column("name")))
    ])
    // A choice made after the revision with no move kept (matched before moves were kept): not known.
    expect(columnAt({ choices, moves: [], now: () => O.some(0) })("unitCost", 3)).toEqual(O.none())
  })

  it.prop("ColumnMove generates only valid values", [Arbitrary.schema(ColumnMove)], ([move]) => {
    expect(S.is(ColumnMove)(move)).toBe(true)
  })
})

describe("accepts made before their field's column was matched again, as the save and the confirm judge them", () => {
  // Unit cost matched by hand at 12, the unit at 3; each match kept its move, as the stores write them.
  const choices: ReadonlyArray<MappingChoice> = [
    MappingChoice.make({ field: "unitCost", column: O.some(7), by: "Person", at: 12 }),
    MappingChoice.make({ field: "uom", column: O.some(4), by: "Person", at: 3 })
  ]
  const moves: ReadonlyArray<ColumnMove> = [
    ColumnMove.make({ field: "uom", at: 3, was: O.some(10), column: O.some(4), knownFrom: O.none() }),
    ColumnMove.make({ field: "unitCost", at: 12, was: O.some(5), column: O.some(7), knownFrom: O.none() })
  ]
  const set = flags({
    "row-55": { accepted: ["unitCost", "uom"], edits: { name: "Steel Tube 1in" } },
    "row-18": { reverted: ["name"] }
  })
  type Judged = ReturnType<typeof withoutStaleDecisions>
  const judgeWith: {
    (decisions: typeof set): (madeOn: Readonly<Record<string, number>>) => Judged
    (madeOn: Readonly<Record<string, number>>, decisions: typeof set): Judged
  } = dual(2, (madeOn: Readonly<Record<string, number>>, decisions: typeof set): Judged =>
    withoutStaleDecisions({ choices, moves, madeOn, set: decisions, changed: [] })
  )
  const judge = (madeOn: Readonly<Record<string, number>>) => judgeWith(madeOn, set)

  it("are taken out and named; the rest of the decision, and every other row, is applied", () => {
    const made = judge({ "row-55": 11, "row-18": 11 })
    expect(made.notApplied).toEqual([{ rowId: "row-55", field: "unitCost", kind: "Accept" }])
    expect(made.applied).toEqual({
      "row-55": decisionFromFlags({ accepted: ["uom"], edits: { name: "Steel Tube 1in" } }),
      "row-18": set["row-18"]
    })
  })

  it("are applied when the row was decided on the revision that has the match, or a later one", () => {
    expect(judge({ "row-55": 12, "row-18": 12 })).toEqual({ applied: set, notApplied: [] })
  })

  it("names every accept of every field matched since, on a row decided before any match", () => {
    expect(judge({ "row-55": 2, "row-18": 2 }).notApplied).toEqual([
      { rowId: "row-55", field: "unitCost", kind: "Accept" },
      { rowId: "row-55", field: "uom", kind: "Accept" }
    ])
  })

  it("are judged row by row: an old row never makes a newer row's accept stale, and a row named on no revision counts as made on 0", () => {
    const three = flags({
      "row-55": { accepted: ["unitCost"] },
      "row-9": { accepted: ["unitCost"] },
      "row-3": { accepted: ["unitCost"] }
    })
    // Row 9 waited from revision 10, before unit cost was matched again at 12; row 55 was accepted on 12.
    expect(judgeWith({ "row-55": 12, "row-9": 10 }, three).notApplied).toEqual([
      { rowId: "row-9", field: "unitCost", kind: "Accept" },
      { rowId: "row-3", field: "unitCost", kind: "Accept" }
    ])
  })

  it("are stale too when their field only moved off its column (another field took it), with no choice of its own", () => {
    const made = withoutStaleDecisions({
      choices: [MappingChoice.make({ field: "name", column: O.some(4), by: "Person", at: 6 })],
      moves: [
        ColumnMove.make({ field: "name", at: 6, was: O.some(1), column: O.some(4), knownFrom: O.none() }),
        ColumnMove.make({ field: "uom", at: 6, was: O.some(4), column: O.none(), knownFrom: O.none() })
      ],
      madeOn: { "row-55": 5 },
      set: flags({ "row-55": { accepted: ["uom"] } }),
      changed: []
    })
    expect(made.notApplied).toEqual([{ rowId: "row-55", field: "uom", kind: "Accept" }])
  })
})

describe("each kind of decision judged on its row's revision", () => {
  const choices: ReadonlyArray<MappingChoice> = [
    MappingChoice.make({ field: "sku", column: O.some(7), by: "Person", at: 5 })
  ]
  const set = flags({
    "row-2": { stored: "Replace", accepted: ["name"], reverted: ["uom"] },
    "row-4": { kept: true },
    "row-5": { out: true, kept: true }
  })
  it("after a SKU re-match: Replace, keep-one-of-two taken back; the rest stands; a newer row stands whole", () => {
    const made = withoutStaleDecisions({
      choices,
      moves: [],
      madeOn: { "row-2": 4, "row-4": 4, "row-5": 5 },
      set,
      changed: []
    })
    expect(made.notApplied).toEqual([
      { rowId: "row-2", field: "sku", kind: "Stored" },
      { rowId: "row-4", field: "sku", kind: "Twin" }
    ])
    expect(made.applied).toEqual({
      "row-2": decisionFromFlags({ accepted: ["name"], reverted: ["uom"] }),
      "row-4": decisionFromFlags({}),
      "row-5": set["row-5"]
    })
  })

  it("after another field's re-match: a Replace only where `changed` names its row, with that field", () => {
    const moved: ReadonlyArray<ColumnMove> = [
      ColumnMove.make({ field: "unitCost", at: 5, was: O.some(5), column: O.some(8), knownFrom: O.none() })
    ]
    const both = flags({ "row-2": { stored: "Replace" }, "row-3": { stored: "Keep" } })
    const made = withoutStaleDecisions({
      choices: [],
      moves: moved,
      madeOn: { "row-2": 4, "row-3": 4 },
      set: both,
      changed: [ComparisonChanged.make({ rowId: "row-3", field: "unitCost" })]
    })
    expect(made.notApplied).toEqual([{ rowId: "row-3", field: "unitCost", kind: "Stored" }])
    expect(made.applied).toEqual({ "row-2": both["row-2"], "row-3": decisionFromFlags({}) })
  })
})
