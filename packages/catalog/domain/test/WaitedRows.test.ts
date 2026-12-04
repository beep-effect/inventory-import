/**
 * Rows of a save that waited: such a row is written only while what is stored of it is one of the decisions the sender
 * knows the server may hold. Anything else is somebody's decision made since: it stays, the save names it, and the
 * save's other rows are written. The comparison and the write are one thing, whatever lands in between. Over the
 * in-memory twins; the same on D1 is in the app's WaitedRows slow test. A match is the model's `MatchColumn` and never
 * reaches this save, so no case here sends one.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { AcceptsTakenBack, DraftMoved, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import {
  AlreadyImported,
  DraftBusy,
  ImportNotFound,
  RevisionAhead
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecisionFlags, decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ComparedAt, ImportStore, draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { Decided } from "@inventory/catalog-domain/Import/values/Decided.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { InstrumentedImports, instrumentedImports } from "./instrumentedImports.ts"
import { as, confirmPress, dana, elena, marcus, priya, stage, stagedTableOf, takeBackPress } from "./support.ts"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)
const WithDoubles = Layer.provideMerge(instrumentedImports, App)
type InstrumentedNeeds = Effect.Services<typeof importsEndpoints> | InstrumentedImports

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
/** Row 2 compares the same with its stored item under both cost columns; row 3 otherwise; rows 4 and 5 are new. */
const reviewed = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "99.00", "Net cost": "99.00", "Alt code": "ZZZ-0001" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "3", "Net cost": "9.00", "Alt code": "ZZZ-0002" },
    { ...item, sku: "BBB-0001", name: "Hemp Rope", unit_cost: "1", "Net cost": "1", "Alt code": "YYY-0001" },
    { ...item, sku: "BBB-0002", name: "Nylon Rope", unit_cost: "2", "Net cost": "2", "Alt code": "YYY-0002" }
  ],
  "reviewed.csv"
)

const flags = (set: Readonly<Record<string, RowDecisionFlags.Encoded>>) => R.map(set, decisionFromFlags)
const some = (decision: RowDecisionFlags.Encoded) => O.some(decisionFromFlags(decision))

/** The two items stocked, then the reviewed file staged; and what people do with it, each as themselves. */
const seeded = Effect.gen(function* () {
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
  const view = yield* stage(reviewed).pipe(as(marcus))
  return { imports, view, ...people(imports, view.id) }
})

type Imports = Effect.Success<typeof importsEndpoints>

/** What a save through the endpoints answers. */
type SaveAnswer = Effect.Success<ReturnType<Imports["decide"]>>

// A save of rows as a screen sends it: what it sets and clears, the revision they were made on, and what they waited
// over. A part the test leaves out is empty.
const Written = S.toEncoded(RowDecisionFlags)
class Save extends S.Opaque<Save, { readonly brand: unique symbol }>()(
  S.Struct({
    on: S.Int,
    set: S.Record(S.String, Written).pipe(S.withConstructorDefault(Effect.succeed({}))),
    clear: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    over: S.Record(S.String, Written.pipe(S.Option, S.Array)).pipe(S.withConstructorDefault(Effect.succeed({})))
  })
) {}
const request = (input: (typeof Save)["~type.make.in"]) => {
  const save = Save.make(input)
  const set = flags(save.set)
  const { clear } = save
  return SaveRequest.make(
    {
      madeOn: R.fromEntries(A.map([...R.keys(set), ...clear], (row) => [row, save.on] as const)),
      set,
      clear,
      over: R.map(save.over, A.map(O.map(decisionFromFlags)))
    },
    { disableChecks: true }
  )
}

interface People {
  readonly params: { readonly id: ImportId }
  readonly marcusSaves: (
    save: Omit<(typeof Save)["~type.make.in"], "on">
  ) => Effect.Effect<SaveAnswer, Effect.Error<ReturnType<Imports["decide"]>>>
  readonly danaSaves: (
    save: (typeof Save)["~type.make.in"]
  ) => Effect.Effect<SaveAnswer, Effect.Error<ReturnType<Imports["decide"]>>>
  readonly stored: (
    rows: ReadonlyArray<string>
  ) => Effect.Effect<ReadonlyArray<O.Option<RowDecision>>, ImportNotFound | StorageUnavailable>
}

const people: {
  (id: ImportId): (imports: Imports) => People
  (imports: Imports, id: ImportId): People
} = dual(2, (imports: Imports, id: ImportId): People => {
  const params = { id }
  return {
    params,
    /** Marcus saves live, on whatever the draft is at: the colleague. */
    marcusSaves: Effect.fnUntraced(function* (
      save: Omit<(typeof Save)["~type.make.in"], "on">
    ): Effect.fn.Return<
      SaveAnswer,
      AlreadyImported | DraftBusy | Forbidden | ImportNotFound | RevisionAhead | StorageUnavailable
    > {
      const now = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
      return yield* imports.decide({ params, payload: request({ ...save, on: now.revision }) }).pipe(as(marcus))
    }),
    /** Dana's save, with the rows that waited. */
    danaSaves: (save: (typeof Save)["~type.make.in"]) =>
      imports.decide({ params, payload: request(save) }).pipe(as(dana)),
    stored: (rows: ReadonlyArray<string>) =>
      Effect.map(imports.get({ query: { row: [] }, params }).pipe(as(dana)), (now) =>
        A.map(rows, (row) => R.get(now.decisions, row))
      )
  }
})

const named = (since: ReadonlyArray<DecidedSince>) => A.map(since, ({ rowId, theirs }) => [rowId, theirs] as const)

describe("a row that waited", () => {
  layer(App)("is written only while what is stored is one of the decisions named", (it) => {
    it.effect(
      "decided by somebody else since: not written, named with theirs, and the save's other rows are written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        const saved = yield* danaSaves({
          on: view.revision,
          set: { "row-4": { edits: { name: "Hemp Rope 10m" } }, "row-5": { out: true }, "row-2": { stored: "Keep" } },
          over: { "row-4": [O.none()], "row-5": [O.none()] }
        })
        expect([named(saved.decidedSince), saved.changed, saved.revision]).toEqual([
          [["row-4", some({ out: true })]],
          true,
          view.revision + 2
        ])
        const now = yield* stored(["row-4", "row-5", "row-2"])
        expect(now).toEqual([some({ out: true }), some({ out: true }), some({ stored: "Keep" })])
      })
    )

    it.effect(
      "what is stored is one of those named: written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        const saved = yield* danaSaves({
          on: view.revision,
          set: { "row-4": { out: true, edits: { name: "Hemp Rope 10m" } } },
          over: { "row-4": [O.none(), O.some({ edits: { name: "Rope" } }), O.some({ out: true })] }
        })
        expect([saved.decidedSince, saved.changed]).toEqual([[], true])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([some({ out: true, edits: { name: "Hemp Rope 10m" } })])
      })
    )

    it.effect(
      "a decision that says nothing and no decision are the same, whichever is stored and whichever is named",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        // Left out and put back by Marcus: what is stored of row 4 says nothing. Row 5 has no decision.
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        yield* marcusSaves({ set: { "row-4": {} } })
        const saved = yield* danaSaves({
          on: view.revision,
          set: { "row-4": { out: true }, "row-5": { out: true } },
          over: { "row-4": [O.none()], "row-5": [O.some({})] }
        })
        expect(saved.decidedSince).toEqual([])
        const now = yield* stored(["row-4", "row-5"])
        expect(now).toEqual([some({ out: true }), some({ out: true })])
        // A stored decision that says nothing, named by neither: the row is held, and nothing is said to be theirs.
        yield* marcusSaves({ set: { "row-4": {} } })
        const held = yield* danaSaves({
          on: view.revision,
          set: { "row-4": { edits: { name: "Rope" } } },
          over: { "row-4": [O.some({ out: true })] }
        })
        expect(named(held.decidedSince)).toEqual([["row-4", O.none()]])
      })
    )

    it.effect(
      "cleared while somebody else decided it since: theirs stays; cleared over what was named: gone",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        const first = yield* marcusSaves({ set: { "row-4": { out: true }, "row-5": { out: true } } })
        yield* marcusSaves({ set: { "row-4": { edits: { name: "Rope" } } } })
        const saved = yield* danaSaves({
          on: first.revision,
          clear: ["row-4", "row-5"],
          over: { "row-4": [O.some({ out: true })], "row-5": [O.some({ out: true })] }
        })
        expect([named(saved.decidedSince), saved.changed]).toEqual([
          [["row-4", some({ edits: { name: "Rope" } })]],
          true
        ])
        const now = yield* stored(["row-4", "row-5"])
        expect(now).toEqual([some({ edits: { name: "Rope" } }), O.none()])
        // Cleared again over the same: the clear that was written finds its own.
        const again = yield* danaSaves({
          on: view.revision,
          clear: ["row-5"],
          over: { "row-5": [O.some({ out: true })] }
        })
        expect([again.decidedSince, again.changed]).toEqual([[], false])
      })
    )

    it.effect(
      "sent twice (the answer was lost): the second changes nothing and names nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, danaSaves, stored } = yield* seeded
        const save: (typeof Save)["~type.make.in"] = {
          on: view.revision,
          set: { "row-4": { out: true }, "row-2": { stored: "Replace" } },
          over: { "row-4": [O.none()], "row-2": [O.none()] }
        }
        const first = yield* danaSaves(save)
        const second = yield* danaSaves(save)
        expect([first.changed, second]).toEqual([
          true,
          { revision: first.revision, changed: false, notApplied: [], decidedSince: [] }
        ])
        const now = yield* stored(["row-4", "row-2"])
        expect(now).toEqual([some({ out: true }), some({ stored: "Replace" })])
      })
    )

    it.effect(
      "Use mine: named again with theirs among them, it is written over theirs",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        const mine: (typeof Save)["~type.make.in"] = {
          on: view.revision,
          set: { "row-4": { edits: { name: "Rope" } } },
          over: { "row-4": [O.none()] }
        }
        const held = yield* danaSaves(mine)
        const theirs = O.getOrThrow(A.head(held.decidedSince)).theirs
        expect(theirs).toEqual(some({ out: true }))
        const used = yield* danaSaves({ ...mine, over: { "row-4": [O.none(), O.some({ out: true })] } })
        expect([used.decidedSince, used.changed]).toEqual([[], true])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([some({ edits: { name: "Rope" } })])
      })
    )
  })
})

describe("a row that did not wait", () => {
  layer(App)("is a live press: the last one stands", (it) => {
    it.effect(
      "a row beside those named in `over`, and a key of `over` that names no row of the save, are not compared",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const { view, marcusSaves, danaSaves, stored } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true }, "row-5": { out: true } } })
        const saved = yield* danaSaves({
          on: view.revision,
          set: { "row-4": { edits: { name: "Rope" } } },
          over: { "row-5": [O.none()], "not-a-row": [O.none()] }
        })
        expect([saved.decidedSince, saved.changed]).toEqual([[], true])
        const now = yield* stored(["row-4", "row-5"])
        expect(now).toEqual([some({ edits: { name: "Rope" } }), some({ out: true })])
      })
    )
  })
})

/** A sack whose cost reads 5 under "unit_cost" and 7 under "Net cost". */
const sackLine = { ...item, sku: "CCC-0001", name: "Jute Sack", unit_cost: "5", "Net cost": "7" }
/** One whose cost reads 3 under both. */
const canvasLine = { ...item, sku: "CCC-0002", name: "Canvas Sack", unit_cost: "3", "Net cost": "3" }
const sacks = tableOf(
  [sackLine, canvasLine, { ...item, sku: "DDD-0001", name: "Burlap Sack", unit_cost: "2" }],
  "sacks.csv"
)
const sackStock = tableOf(
  [
    { ...item, sku: "CCC-0001", name: "Jute Sack", unit_cost: "5" },
    { ...item, sku: "CCC-0002", name: "Canvas Sack", unit_cost: "3" }
  ],
  "sack-stock.csv"
)
const mine = { stored: "Replace", edits: { name: "Sack" } } satisfies RowDecisionFlags.Encoded

/** Another import that stocks the sack, confirmed by Marcus; `takeBack` takes it back again. */
const stockSack = Effect.gen(function* () {
  const imports = yield* importsEndpoints
  const staged = yield* stage(sackStock).pipe(as(marcus))
  const params = { id: staged.id }
  yield* imports
    .commit({
      params,
      payload: ConfirmRequest.make(
        { ...confirmPress(), revision: staged.revision, madeOn: {}, set: {}, clear: [] },
        { disableChecks: true }
      )
    })
    .pipe(as(marcus))
  return {
    takeBack: imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
  }
})

/** The sacks staged, as each person works on them. */
const seededSacks = Effect.gen(function* () {
  const imports = yield* importsEndpoints
  const view = yield* stage(sacks).pipe(as(marcus))
  return { imports, view, ...people(imports, view.id) }
})

describe("what lands between a save's comparison and its write", () => {
  /** The endpoints a windowed store serves, and how many saves it was asked for. */
  type Windowed = { readonly imports: Imports; readonly tries: MutableRef.MutableRef<number> }
  /** The endpoints on a store whose first saves find `between` landed just before them; `tries` counts them. */
  const windowed: {
    (times: number): (between: Effect.Effect<unknown>) => Effect.Effect<Windowed, never, InstrumentedNeeds>
    (between: Effect.Effect<unknown>, times: number): Effect.Effect<Windowed, never, InstrumentedNeeds>
  } = dual(
    2,
    Effect.fn("windowed")(function* (
      between: Effect.Effect<unknown>,
      times: number
    ): Effect.fn.Return<Windowed, never, InstrumentedNeeds> {
      const inner = yield* ImportStore
      const tries = MutableRef.make(0)
      const store = ImportStore.of({
        ...inner,
        decide: dual(
          5,
          (
            self: Parameters<ImportStore["Service"]["decide"]>[0],
            actor: Parameters<ImportStore["Service"]["decide"]>[1],
            delta: Parameters<ImportStore["Service"]["decide"]>[2],
            read: Parameters<ImportStore["Service"]["decide"]>[3],
            expected: Parameters<ImportStore["Service"]["decide"]>[4]
          ) => {
            const perform = Effect.fn("windowed.decide")(function* (
              ...args: Parameters<ImportStore["Service"]["decide"]>
            ): Effect.fn.Return<Decided, StorageUnavailable> {
              if (MutableRef.updateAndGet(tries, (n) => n + 1) <= times) yield* between
              return yield* inner.decide(...args)
            })
            return perform(self, actor, delta, read, expected)
          }
        )
      })
      const fixture = yield* InstrumentedImports
      const imports = fixture.withImportStore(store)
      return { imports, tries }
    })
  )
  const waiting = (on: number): (typeof Save)["~type.make.in"] => ({
    on,
    set: { "row-4": { edits: { name: "Rope" } } },
    over: { "row-4": [O.none()] }
  })

  layer(WithDoubles, { buildPerTest: true })("is never written over, and never confirmed under it", (it) => {
    it.effect(
      "a colleague's decision of the row: compared again, and named with theirs",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { view, params, marcusSaves, stored } = yield* seeded
        const { imports, tries } = yield* windowed(Effect.orDie(marcusSaves({ set: { "row-4": { out: true } } })), 1)
        const saved = yield* people(imports, params.id).danaSaves(waiting(view.revision))
        expect([MutableRef.get(tries), named(saved.decidedSince)]).toEqual([2, [["row-4", some({ out: true })]]])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([some({ out: true })])
      })
    )

    it.effect(
      "a colleague's decision of another row: compared again, and written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { view, params, marcusSaves, stored } = yield* seeded
        const { imports, tries } = yield* windowed(Effect.orDie(marcusSaves({ set: { "row-5": { out: true } } })), 1)
        const saved = yield* people(imports, params.id).danaSaves(waiting(view.revision))
        expect([MutableRef.get(tries), saved.decidedSince]).toEqual([2, []])
        const now = yield* stored(["row-4", "row-5"])
        expect(now).toEqual([some({ edits: { name: "Rope" } }), some({ out: true })])
      })
    )

    it.effect(
      "a colleague's put-back of a row held a moment before: the answer is of one revision, and the row is written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { view, params, marcusSaves, stored } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        // Only held rows: there is nothing to write, and still the answer is not of a draft that moved on.
        const { imports, tries } = yield* windowed(Effect.orDie(marcusSaves({ clear: ["row-4"] })), 1)
        const saved = yield* people(imports, params.id).danaSaves(waiting(view.revision))
        expect([MutableRef.get(tries), saved.decidedSince]).toEqual([2, []])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([some({ edits: { name: "Rope" } })])
      })
    )

    it.effect(
      "a confirm: refused as any save of an import already confirmed is",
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
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { imports: plain, view, params } = yield* seeded
        const confirmed = plain
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), revision: view.revision, madeOn: {}, set: {}, clear: [] },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const { imports } = yield* windowed(Effect.orDie(confirmed), 1)
        const refused = yield* Effect.flip(people(imports, params.id).danaSaves(waiting(view.revision)))
        expect(S.is(AlreadyImported)(refused)).toBe(true)
      })
    )

    it.effect(
      "on every try: refused as busy after `draftTries`, with nothing written; without `over`, not at all",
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
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { imports: plain, view, params, stored } = yield* seeded
        const flip = Effect.gen(function* () {
          const now = yield* plain.get({ query: { row: [] }, params }).pipe(as(marcus))
          const out = O.isSome(R.get(now.decisions, "row-5"))
          yield* people(plain, params.id).marcusSaves(out ? { clear: ["row-5"] } : { set: { "row-5": { out: true } } })
        }).pipe(Effect.orDie)
        const { imports, tries } = yield* windowed(flip, draftTries * 2)
        const refused = yield* Effect.flip(people(imports, params.id).danaSaves(waiting(view.revision)))
        expect([S.is(DraftBusy)(refused), MutableRef.get(tries)]).toEqual([true, draftTries])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([O.none()])
        // A live press has nothing compared: a save that lands before it is no reason to try again.
        const { over: _over, ...live } = waiting(view.revision)
        const saved = yield* people(imports, params.id).danaSaves(live)
        expect([saved.changed, MutableRef.get(tries)]).toEqual([true, draftTries + 1])
      })
    )

    it.effect(
      "overtaken on every try by the same person's other tab: the words do not say it was somebody else",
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
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { imports: plain, view, params } = yield* seeded
        // Dana's other tab puts row 5 out and back, as herself, before each try of this one.
        const otherTab = Effect.gen(function* () {
          const now = yield* plain.get({ query: { row: [] }, params }).pipe(as(dana))
          const out = O.isSome(R.get(now.decisions, "row-5"))
          yield* plain
            .decide({
              params,
              payload: request(
                out ? { on: now.revision, clear: ["row-5"] } : { on: now.revision, set: { "row-5": { out: true } } }
              )
            })
            .pipe(as(dana))
        }).pipe(Effect.orDie)
        const { imports } = yield* windowed(otherTab, draftTries)
        const refused = yield* Effect.flip(people(imports, params.id).danaSaves(waiting(view.revision)))
        expect(S.is(DraftBusy)(refused) ? refused.reason : refused).toEqual(
          "This import kept being changed (in another tab or by someone else) while your request was worked out, so nothing was written. Try again in a moment."
        )
      })
    )

    it.effect(
      "the store itself answers `moved` for the revision it was compared at, an empty delta included",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
      > {
        const { view, marcusSaves, stored } = yield* seeded
        const store = yield* ImportStore
        yield* marcusSaves({ set: { "row-5": { out: true } } })
        const found = yield* store.find(view.id, dana.organizationId)
        const draft = O.getOrThrow(found)
        const held = yield* store.decisions(view.id, dana.organizationId)
        const at = O.some(ComparedAt.make({ revision: view.revision, saves: held.saves }))
        const refused = yield* store.decide(
          draft,
          dana,
          DecisionDelta.make({ set: flags({ "row-4": { out: true } }), clear: [] }, { disableChecks: true }),
          noItemsRead,
          at
        )
        const nothing = yield* store.decide(
          draft,
          dana,
          DecisionDelta.make({ set: {}, clear: [] }, { disableChecks: true }),
          noItemsRead,
          at
        )
        expect([refused, nothing]).toEqual([Decided.cases.Moved.make({}), Decided.cases.Moved.make({})])
        const now = yield* stored(["row-4"])
        expect(now).toEqual([O.none()])
      })
    )
  })
})

describe("who may send a save with rows that waited", () => {
  layer(App)("as any save", (it) => {
    it.effect(
      "a viewer is refused; another organization finds no import, and is told nothing of what is stored",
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
        const { imports, view, params, marcusSaves } = yield* seeded
        yield* marcusSaves({ set: { "row-4": { out: true } } })
        const payload = request({
          on: view.revision,
          set: { "row-4": { edits: { name: "Rope" } } },
          over: { "row-4": [O.none()] }
        })
        const viewer = yield* Effect.flip(imports.decide({ params, payload }).pipe(as(priya)))
        const stranger = yield* Effect.flip(imports.decide({ params, payload }).pipe(as(elena)))
        expect([S.is(Forbidden)(viewer), S.is(ImportNotFound)(stranger)]).toEqual([true, true])
      })
    )
  })
})

describe("a row that waited, and who last saved what is stored", () => {
  // Each on a store of its own: an item one stocks is never another's.
  const alone: {
    (body: () => Effect.Effect<void, unknown, Layer.Success<typeof App>>): (name: string) => void
    (name: string, body: () => Effect.Effect<void, unknown, Layer.Success<typeof App>>): void
  } = dual(2, (name: string, body: () => Effect.Effect<void, unknown, Layer.Success<typeof App>>): void =>
    layer(App)(name, (it) => it.effect(name, body))
  )

  /** The sacks staged and stocked, and a save as each person sends it: waited (`sends`) or live (`presses`). */
  const sackSeen = Effect.gen(function* () {
    yield* stockSack
    const seeded = yield* seededSacks
    const { imports, view, params } = seeded
    const sends = (who: Member) => (save: (typeof Save)["~type.make.in"]) =>
      imports.decide({ params, payload: request(save) }).pipe(as(who))
    const presses = (who: Member) =>
      Effect.fnUntraced(function* (
        save: Omit<(typeof Save)["~type.make.in"], "on">
      ): Effect.fn.Return<
        SaveAnswer,
        AlreadyImported | DraftBusy | Forbidden | ImportNotFound | RevisionAhead | StorageUnavailable
      > {
        const now = yield* imports.get({ query: { row: [] }, params }).pipe(as(who))
        return yield* sends(who)({ ...save, on: now.revision })
      })
    // Who row 2 is credited to and the revision it was saved at, and who last saved it, as the store holds them.
    const credit = Effect.gen(function* () {
      const store = yield* ImportStore
      const held = yield* store.decisions(view.id, dana.organizationId)
      return {
        by: R.get(held.deciders, "row-2"),
        savedAt: R.get(held.savedAt, "row-2"),
        last: R.get(held.lastSavedBy, "row-2")
      }
    })
    return { ...seeded, sends, presses, credit }
  })
  alone(
    "the store answers `moved` when a save of what is stored came after the rows were compared",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | FileProblem
      | Forbidden
      | UploadNotFound
      | AlreadyImported
      | DraftBusy
      | ImportNotFound
      | RevisionAhead
      | AcceptsTakenBack
      | DraftMoved
      | Cause.NoSuchElementError
      | StorageUnavailable,
      SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
    > {
      const { view, presses, sends } = yield* sackSeen
      yield* sends(dana)({ on: view.revision, set: { "row-2": mine } })
      const store = yield* ImportStore
      const found = yield* store.find(view.id, dana.organizationId)
      const draft = O.getOrThrow(found)
      const held = yield* store.decisions(view.id, dana.organizationId)
      const his = yield* presses(marcus)({ set: { "row-2": mine } })
      expect([his.changed, his.revision]).toEqual([false, draft.revision])
      const refused = yield* store.decide(
        draft,
        dana,
        DecisionDelta.make({ set: flags({ "row-2": { out: true } }), clear: [] }, { disableChecks: true }),
        noItemsRead,
        O.some(ComparedAt.make({ revision: draft.revision, saves: held.saves }))
      )
      expect(refused).toEqual(Decided.cases.Moved.make({}))
    })
  )
})
