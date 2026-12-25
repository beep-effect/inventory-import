/**
 * The reader of what a match put out of force (`outOfForce` in `Rematch`), over the columns at each matching and every
 * decision with the matching it was made on. One case for each kind of part (an accept, an undone fix, a Replace, a
 * Keep-stored, a keep of one of two, and a group's patch), then what a match takes back and what it leaves: a field
 * matched away and back, a field moved off its column by another's match, a stored item compared otherwise. The sentence
 * a person reads of it is the web package's (`Review/TakeBack.test.ts`).
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ReaderLocale } from "@beep/locale/ReaderLocale"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { columnsAtOf } from "@inventory/catalog-domain/Import/Rematch.rules"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import type { CurrentActor } from "@inventory/kernel/Actor"

import {
  acceptOf,
  columnsUnder,
  editOf,
  group,
  item,
  keep,
  matchings,
  named,
  none,
  ownRows,
  pick,
  read,
  reviewed,
  stocked,
  storedOf,
  tableOf,
  to
} from "./matchedColumns.ts"
import { as, confirmPress, marcus, stage } from "./support.ts"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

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
      payload: ConfirmRequest.make(confirmPress())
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
        // back. No act waits across a match: one made on an older matching is refused `MatchedSince`.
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
