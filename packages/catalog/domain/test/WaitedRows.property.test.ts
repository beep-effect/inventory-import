/**
 * Rows of a save that waited, over any order of what two people do (Benjamin, 2026-11-20: "Hold it, show both, ask"):
 * nothing is written unasked over what somebody else decided. Each person saves with the decisions they know the server
 * may hold (`over`), loses answers, matches columns there and back, stocks items and takes them back, confirms and
 * reopens. The run keeps who last pressed each row (a save that wrote it, changed or not) and when each screen read the
 * import. After every save, a row not named as decided otherwise was last pressed by its sender, or by somebody else in
 * a save her screen had already read when she decided it, or holds what she named as it reads or what she writes; it was
 * also stored, just before, as a decision she named, her own, or one the server held at her screen's revision. A row
 * named is left as it was. Over the in-memory twins, the store's own state read for what was stored.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  ColumnNotFound,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { AlreadyImported } from "@inventory/catalog-contract/Import/Import.rejection"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision, decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { Decided } from "@inventory/catalog-domain/Import/values/Decided.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, dana, marcus, runsOf, stage, stagedTableOf, takeBackPress } from "./support.ts"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "Alt code", "Net cost"] as const
type Line = Partial<Record<(typeof headings)[number], string>>
const column = (heading: (typeof headings)[number]): number =>
  O.getOrThrow(A.findFirstIndex(headings, (candidate) => candidate === heading))
const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable => stagedTableOf({ fileName, headings, lines }))
const item = { category: "packaging", uom: "EA", quantity_on_hand: "10" }

const picks = {
  ReplaceSack: { stored: "Replace", edits: { name: "Sack" } },
  KeepSack: { stored: "Keep", edits: { name: "Sack" } },
  Sack: { edits: { name: "Sack" } },
  Out: { out: true },
  Nothing: {},
  Replace: { stored: "Replace" },
  Keep: { stored: "Keep" },
  Both: { stored: "Replace", accepted: ["unitCost"] }
} satisfies Record<string, RowDecisionFlags.Encoded>

const Who = S.Literals(["Dana", "Marcus"])
type Who = typeof Who.Type
const rowPress = {
  who: Who,
  // literal-case: These are the existing fixture row identifiers.
  row: S.Literals(["row-2", "row-3"]),
  pick: S.Literals(["ReplaceSack", "KeepSack", "Sack", "Out", "Nothing", "Replace", "Keep", "Both"])
}
class Save extends S.Opaque<Save, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Save"), ...rowPress, lost: S.Boolean }).annotate({
    identifier: "Save",
    description: "A save that may have lost its reply"
  })
) {}

class Live extends S.Opaque<Live, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Live"), ...rowPress }).annotate({
    identifier: "Live",
    description: "A live row press followed by a fresh read"
  })
) {}

const StepKind = LiteralKit([
  "Save",
  "Live",
  "Read",
  "MatchCost",
  "MatchCostBack",
  "MatchSku",
  "MatchSkuBack",
  "Stock",
  "Unstock",
  "Confirm"
]).annotate({ description: "What happened while a row decision could be waiting" })

const Step = StepKind.mapMembers(() =>
  Tuple.make(
    Save,
    Live,
    S.Struct({ kind: S.tag("Read"), who: Who }),
    S.Struct({ kind: S.tag("MatchCost") }),
    S.Struct({ kind: S.tag("MatchCostBack") }),
    S.Struct({ kind: S.tag("MatchSku") }),
    S.Struct({ kind: S.tag("MatchSkuBack") }),
    S.Struct({ kind: S.tag("Stock") }),
    S.Struct({ kind: S.tag("Unstock") }),
    S.Struct({ kind: S.tag("Confirm") })
  )
).pipe(S.toTaggedUnion("kind"))
type Step = typeof Step.Type

const same = S.toEquivalence(RowDecision)
const nothingSaid = decisionFromFlags({})
// A row with no decision is alike to one whose decision says nothing.
const said = (decision: O.Option<RowDecision>): RowDecision =>
  O.match(decision, { onNone: () => nothingSaid, onSome: identity })
const alike: {
  (b: O.Option<RowDecision>): (a: O.Option<RowDecision>) => boolean
  (a: O.Option<RowDecision>, b: O.Option<RowDecision>): boolean
} = dual(2, (a: O.Option<RowDecision>, b: O.Option<RowDecision>): boolean => same(said(a), said(b)))

/**
 * What a person's screen holds: the revision it read, when in the run it read it (`readAt`, the step), what it read of
 * each row, and saves whose fate it does not know.
 */
type Screen = {
  readonly revision: number
  readonly readAt: number
  readonly read: Readonly<Record<string, O.Option<RowDecision>>>
  readonly unknown: Readonly<Record<string, ReadonlyArray<RowDecision>>>
}

/** The last press of a row: who sent the save that wrote it, changed or not, and at which step of the run. */
type Press = { readonly who: string; readonly at: number }

/** A stored decision as the twin holds it: what it says, who made it (an id) and the revision it was saved at. */
type Held = { readonly decision: RowDecision; readonly authorId: string; readonly savedAt: number }

const rows = ["row-2", "row-3"] as const
const members: Readonly<Record<Who, Member>> = { Dana: dana, Marcus: marcus }

/** One run: the sacks staged with SKUs of its own, and each step done in turn as its person. */
const played = Effect.fnUntraced(function* (
  steps: ReadonlyArray<Step>
): Effect.fn.Return<
  void,
  | AcceptsTakenBack
  | AlreadyImported
  | ColumnNotFound
  | DraftBusy
  | DraftMoved
  | FileProblem
  | Forbidden
  | ImportNotFound
  | Cause.NoSuchElementError
  | RevisionAhead
  | UploadNotFound
  | StorageUnavailable,
  Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
> {
  const imports = yield* importsEndpoints
  const ref = yield* CatalogMemoryRef
  const sack = "P-SACK"
  const canvas = "P-CANVAS"
  const sacks = tableOf(
    [
      { ...item, sku: sack, name: "Jute Sack", unit_cost: "5", "Net cost": "7", "Alt code": sack },
      { ...item, sku: canvas, name: "Canvas Sack", unit_cost: "3", "Net cost": "3", "Alt code": canvas }
    ],
    "sacks.csv"
  )
  const stockTable = tableOf(
    [
      { ...item, sku: sack, name: "Jute Sack", unit_cost: "5" },
      { ...item, sku: canvas, name: "Canvas Sack", unit_cost: "3" }
    ],
    "stock.csv"
  )
  const view = yield* stage(sacks).pipe(as(marcus))
  const params = { id: view.id }
  // The step the run is at: a screen read at step n read after every press of the steps before it.
  const clock = yield* Ref.make(0)
  const pressed = yield* Ref.make<Readonly<Record<string, Press>>>({})
  const press: {
    (row: string): (who: Member) => Effect.Effect<void, StorageUnavailable>
    (who: Member, row: string): Effect.Effect<void, StorageUnavailable>
  } = dual(2, (who: Member, row: string): Effect.Effect<void> =>
    Effect.flatMap(Ref.get(clock), (at) => Ref.update(pressed, (all) => ({ ...all, [row]: { who: who.id, at } })))
  )
  const readScreen = Effect.fnUntraced(function* (
    who: Member
  ): Effect.fn.Return<Screen, ImportNotFound | StorageUnavailable> {
    const now = yield* imports.get({ query: { row: [] }, params }).pipe(as(who))
    const readAt = yield* Ref.get(clock)
    const screen: Screen = {
      revision: now.revision,
      readAt,
      read: R.fromEntries(A.map(rows, (row) => [row, R.get(now.decisions, row)] as const)),
      unknown: {}
    }
    return screen
  })
  const screens = yield* Ref.make<Readonly<Record<Who, Screen>>>({
    Dana: yield* readScreen(dana),
    Marcus: yield* readScreen(marcus)
  })
  const stocks = yield* Ref.make<ReadonlyArray<ImportId>>([])
  const held = Effect.map(Ref.get(ref), (state): Readonly<Record<string, Held>> =>
    O.match(
      A.findFirst(state.drafts, (entry) => entry.draft.id === view.id),
      {
        onNone: R.empty,
        onSome: (entry) =>
          R.fromEntries(
            A.map(
              entry.decisions,
              (one) => [one.rowId, { decision: one.decision, authorId: one.authorId, savedAt: one.savedAt }] as const
            )
          )
      }
    )
  )
  type Matched = Effect.Effect<
    Effect.Success<ReturnType<typeof imports.match>>,
    Effect.Error<ReturnType<typeof imports.match>>
  >
  const match: {
    (heading: (typeof headings)[number]): (field: Field) => Matched
    (field: Field, heading: (typeof headings)[number]): Matched
  } = dual(2, (field: Field, heading: (typeof headings)[number]): Matched =>
    imports.match({ params, payload: { field, column: O.some(column(heading)) } }).pipe(as(marcus))
  )
  const stock = Effect.gen(function* () {
    const staged = yield* stage(stockTable).pipe(as(marcus))
    const done = yield* Effect.result(
      imports
        .commit({
          params: { id: staged.id },
          payload: ConfirmRequest.make(
            { ...confirmPress(), revision: staged.revision, madeOn: {}, set: {}, clear: [] },
            { disableChecks: true }
          )
        })
        .pipe(as(marcus))
    )
    yield* Result.match(done, { onFailure: Effect.fail, onSuccess: () => Ref.update(stocks, A.append(staged.id)) })
  })
  const unstock = Effect.gen(function* () {
    const kept = yield* Ref.get(stocks)
    yield* O.match(A.last(kept), {
      onNone: () => Effect.void,
      onSome: Effect.fnUntraced(function* (
        id: ImportId
      ): Effect.fn.Return<void, DraftBusy | DraftMoved | ImportNotFound | Forbidden | StorageUnavailable> {
        yield* Ref.set(stocks, A.dropRight(kept, 1))
        yield* imports.takeBack({ params: { id }, payload: takeBackPress() }).pipe(as(marcus))
      })
    })
  })
  const confirm = Effect.gen(function* () {
    const now = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
    yield* imports
      .commit({
        params,
        payload: ConfirmRequest.make(
          { ...confirmPress(), revision: now.revision, madeOn: {}, set: {}, clear: [] },
          { disableChecks: true }
        )
      })
      .pipe(as(marcus), Effect.catchTags({ AlreadyImported: () => Effect.void, AcceptsTakenBack: () => Effect.void }))
    yield* imports.reopen({ params }).pipe(as(marcus))
  })
  // A live press: the last one stands, nothing named over. The screen reads the import again after it.
  const live = Effect.fnUntraced(function* (
    step: Live
  ): Effect.fn.Return<void, ImportNotFound | DraftBusy | Forbidden | RevisionAhead | StorageUnavailable> {
    const who = members[step.who]
    const now = yield* imports.get({ query: { row: [] }, params }).pipe(as(who))
    const done = yield* Effect.result(
      imports
        .decide({
          params,
          payload: SaveRequest.make(
            {
              over: {},
              madeOn: { [step.row]: now.revision },
              set: { [step.row]: decisionFromFlags(picks[step.pick]) },
              clear: []
            },
            { disableChecks: true }
          )
        })
        .pipe(as(who))
    )
    yield* Result.match(done, {
      onFailure: (error) => (S.is(AlreadyImported)(error) ? Effect.void : Effect.fail(error)),
      onSuccess: () => press(who, step.row)
    })
    const screen = yield* readScreen(who)
    yield* Ref.update(screens, (all) => ({ ...all, [step.who]: screen }))
  })
  const save = Effect.fnUntraced(function* (
    step: Save
  ): Effect.fn.Return<void, ImportNotFound | DraftBusy | Forbidden | RevisionAhead | StorageUnavailable> {
    const who = members[step.who]
    const screen = (yield* Ref.get(screens))[step.who]
    const decision = decisionFromFlags(picks[step.pick])
    const waited = R.get(screen.unknown, step.row).pipe(A.fromOption, A.flatten)
    const named: ReadonlyArray<O.Option<RowDecision>> = [
      O.flatten(R.get(screen.read, step.row)),
      ...A.map(waited, O.some)
    ]
    const before = yield* held
    const presses = yield* Ref.get(pressed)
    const last = R.get(presses, step.row)
    const saved = yield* Effect.result(
      imports
        .decide({
          params,
          payload: SaveRequest.make(
            {
              madeOn: { [step.row]: screen.revision },
              set: { [step.row]: decision },
              clear: [],
              over: { [step.row]: named }
            },
            { disableChecks: true }
          )
        })
        .pipe(as(who))
    )
    const after = yield* held
    const was = R.get(before, step.row)
    const now = R.get(after, step.row)
    const decided = yield* Result.match(saved, {
      onFailure: (error) => (S.is(AlreadyImported)(error) ? Effect.succeedNone : Effect.fail(error)),
      onSuccess: (answer) => Effect.succeedSome(A.map(answer.decidedSince, (row) => row.rowId))
    })
    const left = !O.exists(decided, (named) => !A.contains(named, step.row))
    if (left) {
      // Named, or nothing written: left exactly as it was.
      expect(O.map(now, (one) => [one.decision, one.savedAt])).toEqual(O.map(was, (one) => [one.decision, one.savedAt]))
    } else {
      yield* press(who, step.row)
      const stored = O.map(was, (one) => one.decision)
      const asNamed = A.some(named, (one) => alike(stored, one))
      const asWritten = alike(
        stored,
        O.map(now, (one) => one.decision)
      )
      // Nobody else pressed the row after her screen read it, unless what is stored is what she named or writes.
      const pressedOk = asNamed || asWritten || !O.exists(last, (one) => one.who !== who.id && one.at >= screen.readAt)
      const storedOk =
        asNamed ||
        asWritten ||
        O.exists(was, (one) => one.authorId === who.id) ||
        O.exists(was, (one) => one.savedAt >= 1 && one.savedAt <= screen.revision)
      expect({ step, named, stored, last, pressedOk, storedOk }).toEqual({
        step,
        named,
        stored,
        last,
        pressedOk: true,
        storedOk: true
      })
    }
    // A lost answer leaves the decision among those the screen does not know the fate of; any other reads again.
    const next =
      step.lost && !left
        ? { ...screen, unknown: { ...screen.unknown, [step.row]: [...waited, decision] } }
        : yield* readScreen(who)
    yield* Ref.update(screens, (all) => ({ ...all, [step.who]: next }))
  })
  yield* Effect.forEach(
    steps,
    (step) =>
      Ref.update(clock, (at) => at + 1).pipe(
        Effect.andThen(() =>
          Step.match(step, {
            Save: save,
            Live: live,
            Read: ({ who }) =>
              Effect.flatMap(readScreen(members[who]), (screen) =>
                Ref.update(screens, (all) => ({ ...all, [who]: screen }))
              ),
            MatchCost: () => match("unitCost", "Net cost"),
            MatchCostBack: () => match("unitCost", "unit_cost"),
            MatchSku: () => match("sku", "Alt code"),
            MatchSkuBack: () => match("sku", "sku"),
            Stock: () => stock,
            Unstock: () => unstock,
            Confirm: () => confirm
          })
        )
      ),
    { concurrency: 1, discard: true }
  )
})

describe("a row that waited, over any order of saves, lost answers, matches, items and confirms", () => {
  describe("is never written over what somebody else decided", () => {
    it.effect.prop(
      "a row not named was last pressed by its sender or before her screen read it, and stored as a decision she named",
      [S.Array(Step).check(S.isMinLength(12), S.isMaxLength(30))],
      // Each generated history starts with its own empty store, including when a failing case is shrunk.
      ([steps]) =>
        Layer.build(App).pipe(
          Effect.flatMap((context) => played(steps).pipe(Effect.provideContext(context))),
          Effect.scoped
        ),
      // 2,000 runs took 24 s alone on two pinned cores, the stand-in for CI's runner: 180 s leaves room for the rest of
      // the check running beside it, and a hang still fails within the job's 15 minutes. A pull request's CI runs 500
      // (`runsOf`); the push to main and the nightly run 2,000.
      { timeout: 180_000, arbitrary: { runs: runsOf({ full: 2000, short: 500 }) } }
    )
  })
})

const example = [Step.cases.Save.make({ who: "Dana", row: "row-2", pick: "Sack", lost: false })]
const beforeWrite = Invariant.make({ message: "Injected defect before the decision write" })
const withDecide = (
  replacement: Effect.Effect<Decided>
): Layer.Layer<Effect.Services<typeof importsEndpoints> | CatalogMemoryRef> =>
  Layer.effect(
    ImportStore,
    Effect.map(ImportStore, (store) =>
      ImportStore.of({
        ...store,
        decide: dual<
          ImportStore["Service"]["decide"],
          (...args: Parameters<ImportStore["Service"]["decide"]>) => Effect.Effect<Decided>
        >(5, () => replacement)
      })
    )
  ).pipe(Layer.provideMerge(App))

layer(withDecide(Effect.die(beforeWrite)))("a defective save", (it) => {
  it.effect(
    "fails the scenario with the defect even if the row stays unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, Effect.Services<ReturnType<typeof played>>> {
      const cause = yield* played(example).pipe(Effect.sandbox, Effect.flip)
      expect(Cause.hasDies(cause)).toBe(true)
      expect(Cause.findDefect(cause)).toEqual(Result.succeed(beforeWrite))
    })
  )
})

layer(withDecide(Effect.succeed(Decided.cases.Closed.make({}))))("a refused save", (it) => {
  it.effect("accepts the typed refusal and checks that the row stays unchanged", () => played(example))
})
