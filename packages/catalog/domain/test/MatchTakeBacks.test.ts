/**
 * What a draft keeps of its matches' take-backs (every entry while the import is open, counted only by the rows it can
 * name), what a judgement read and whether it is still so, and that a `madeOn` key naming no row of the save is not
 * read, over the twins. What a match takes back is tested in the model's reader (`OutOfForce.test.ts`); the match is
 * the model's `MatchColumn`, so no case here sends one.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { AcceptsTakenBack, DraftBusy, RevisionAhead } from "@inventory/catalog-contract/Import/Import.rejection"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { stillAsRead, takenBackOfMatch, withTakeBacks } from "@inventory/catalog-domain/Import/Rematch.rules"
import { ItemsAsRead, noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, marcus, stagedTableOf } from "./support.ts"
import { stage } from "./support.ts"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)
const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "Alt code", "Net cost"] as const
type Line = Partial<Record<(typeof headings)[number], string>>

const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable => stagedTableOf({ fileName, headings, lines }))

const item = { category: "packaging", uom: "EA", quantity_on_hand: "10" }
const stocked = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "12.50" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3" }
  ],
  "stocked.csv"
)
/** Rows 2 and 3 have a stored item; rows 4 and 5 share a SKU; row 6 is new. */
const reviewed = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "99.00", "Alt code": "ZZZ-0001" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "3", "Alt code": "ZZZ-0002", "Net cost": "call" },
    { ...item, sku: "BBB-0001", name: "Twin A", unit_cost: "1", "Alt code": "YYY-0001" },
    { ...item, sku: "BBB-0001", name: "Twin B", unit_cost: "2", "Alt code": "YYY-0002" },
    { ...item, sku: "CCC-0001", name: "Hemp Rope", unit_cost: "4", "Alt code": "XXX-0001" }
  ],
  "reviewed.csv"
)

const flags = (set: Readonly<Record<string, RowDecisionFlags.Encoded>>) => R.map(set, decisionFromFlags)

/** The two items stocked and confirmed, then `table` staged: the import to decide and match on. */
const seeded = Effect.fn("seeded")(function* (table: StagedTable): Effect.fn.Return<
  {
    readonly imports: Effect.Success<typeof importsEndpoints>
    readonly view: ImportView
    readonly params: { readonly id: ImportId }
  },
  | AcceptsTakenBack
  | AlreadyImported
  | DraftBusy
  | DraftMoved
  | FileProblem
  | Forbidden
  | ImportNotFound
  | Cause.NoSuchElementError
  | RevisionAhead
  | UploadNotFound
  | StorageUnavailable,
  Effect.Services<typeof importsEndpoints>
> {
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
  return { imports, view, params: { id: view.id } }
})

describe("a madeOn key that names no row of the save", () => {
  layer(App)("is not read", (it) => {
    it.effect(
      "a save and a confirm are judged on the rows they set only, and not refused for a key beside them",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | {
            readonly revision: number
            readonly changed: boolean
            readonly notApplied: ReadonlyArray<StaleAccept>
            readonly decidedSince: ReadonlyArray<DecidedSince>
          }
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { imports, view, params } = yield* seeded(reviewed)
        const set = flags({ "row-2": { out: true } })
        const saved = yield* imports
          .decide({
            params,
            payload: SaveRequest.make(
              {
                over: {},
                madeOn: { "row-2": view.revision, "row-99": 999_999 },
                set,
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        expect(saved.changed).toBe(true)
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              {
                ...confirmPress(),
                revision: saved.revision,
                madeOn: { "row-2": saved.revision, "not-a-row": 999_999 },
                set,
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        expect(confirmed.status).toBe("Imported")
        // A row it does set, named on a revision the draft has not reached, is still refused.
        const { params: other } = yield* seeded(reviewed)
        const ahead = yield* Effect.flip(
          imports
            .decide({
              params: other,
              payload: SaveRequest.make(
                { over: {}, madeOn: { "row-2": 999_999 }, set, clear: [] },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect(S.is(RevisionAhead)(ahead)).toBe(true)
      })
    )
  })
})

describe("what a draft keeps of its matches' take-backs", () => {
  const entry = (revision: number): MatchTakeBack =>
    MatchTakeBack.make({
      revision,
      by: "Dana Whitfield",
      field: "unitCost",
      kind: "Accept",
      count: 1,
      rows: [RowId.make("row-2")],
      matched: O.none(),
      reads: O.none(),
      saved: O.none()
    })
  it("keeps every entry while the import is open: a 101st does not let go of the first", () => {
    const kept = A.makeBy(100, (index) => entry(index + 1))
    const after = withTakeBacks({ kept, added: [entry(101)] })
    expect([after.length, A.head(after), A.last(after)]).toEqual([101, O.some(entry(1)), O.some(entry(101))])
  })

  it("counts only the rows it can name: a taken-back key that is not a row id is neither counted nor named", () => {
    const entries = takenBackOfMatch({
      revision: 13,
      by: "Dana Whitfield",
      matched: "sku",
      reads: () => true,
      savedAt: { "row-9": 11, "row-4": 6 },
      notApplied: [
        StaleAccept.make({ rowId: "row-9", field: "sku", kind: "Stored" }, { disableChecks: true }),
        StaleAccept.make({ rowId: "not-a-row", field: "sku", kind: "Stored" }, { disableChecks: true }),
        StaleAccept.make({ rowId: "row-4", field: "sku", kind: "Stored" }, { disableChecks: true }),
        // A field and kind with no row the screen can show has no entry at all.
        StaleAccept.make({ rowId: "row-0", field: "uom", kind: "Accept" }, { disableChecks: true })
      ]
    })
    expect(A.map(entries, (taken) => [taken.field, taken.kind, taken.count, taken.rows, taken.saved])).toEqual([
      ["sku", "Stored", 2, ["row-4", "row-9"], O.some({ "row-4": 6, "row-9": 11 })]
    ])
  })
})

describe("what a judgement read, and whether it is still so", () => {
  const item = { id: "00000000-0000-4000-8000-000000000401", sku: "AAA-0002", revision: 1 }
  const suggestion = "00000000-0000-4000-8000-000000000402"
  const read = ItemsAsRead.cases.Performed.make({
    keys: ["AAA-0002"],
    items: [{ id: ItemId.make(item.id), revision: 1 }],
    created: [{ rowNumber: 3, part: 0 }],
    suggestions: [SuggestionId.make(suggestion)]
  })
  const now = { items: [item], created: [{ rowNumber: 3, part: 0 }], suggestions: [suggestion] }

  it("is a schema of its own: an item's id is an ItemId, and nothing read is a value it built", () => {
    expect([S.is(ItemsAsRead)(read), S.is(ItemsAsRead)(noItemsRead), noItemsRead.asked]).toEqual([true, true, false])
    expect(S.is(ItemsAsRead)({ ...read, items: [{ id: "item-1", revision: 1 }] })).toBe(false)
  })

  it("is still so only while the items, the created rows and the suggestions it read are all as read", () => {
    const states = [
      now,
      { ...now, items: [{ ...item, revision: 2 }] },
      { ...now, created: [] },
      { ...now, suggestions: [suggestion, "00000000-0000-4000-8000-000000000403"] }
    ]
    expect(A.map(states, stillAsRead(read))).toEqual([true, false, false, false])
    // Nothing read: nothing is checked.
    expect(stillAsRead(noItemsRead)({ ...now, created: [] })).toBe(true)
  })
})
