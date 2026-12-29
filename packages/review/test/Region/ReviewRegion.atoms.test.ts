import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { SortingState, Updater } from "@tanstack/react-table"
// The review region with no screen: its atoms in a registry, a table made and drawn as the screen's hook makes and
// draws one, the grid's own virtual list in a frame, and the person's actions called as a button, a key or a toast calls
// them. The rules here are the ones a wrong result breaks without a word: a decision that is not undone or brought
// back, a caller told twice or not at all, a second search that shows the first one's rows, a filled button on a
// heading that is not on screen, and a region that has left the page still writing the decisions of the one that took
// its place.
import { constructTable, functionalUpdate } from "@tanstack/react-table"
// The table's own store, driven as the table drives it: a devDependency for this test, refused in src by the atoms lint
// (the package's `.oxlintrc.json` allows it in tests).
import { batch, createAtom, shallow } from "@tanstack/store"
import { createRenderPhaseSource, renderPhaseReactivity } from "@tanstack/table-core/reactivity"
import { table_publishExternalState, table_setOptions } from "@tanstack/table-core/static-functions"
import { afterEach, beforeEach, onTestFinished, vi } from "vitest"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"
import { unsafeAssert } from "@beep/unsafe-assert"

import { proposing, saved } from "@inventory/review/Draft/DraftStart.rules"
import { choicesOf } from "@inventory/review/Draft/DraftWords.rules"
import { waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { Entry } from "@inventory/review/Draft/values/Entry.value"
import type { HistoryPress } from "@inventory/review/Draft/values/HistoryStep.value"
import { HistoryStep } from "@inventory/review/Draft/values/HistoryStep.value"
import type { HistoryBinding } from "@inventory/review/Draft/values/ReviewHistory.value"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { Step } from "@inventory/review/Draft/values/Step.value"
import { grid as gridAtom } from "@inventory/review/Grid/ReviewGrid.atoms"
import { reasonColumn } from "@inventory/review/Grid/ReviewGrid.data"
import { Place } from "@inventory/review/Queue/values/Place.value"
import { Wanted } from "@inventory/review/Region/Moves.rules"
import { preloadPhoneDrawer } from "@inventory/review/Region/PhoneDrawer.browser"
import { regionLayout } from "@inventory/review/Region/RegionLayout.atoms"
import type { RegionReader } from "@inventory/review/Region/RegionReader.atoms"
import { regionTable as regionTableAtom } from "@inventory/review/Region/RegionTable.atoms"
import {
  deciding,
  noHistory,
  noRecheck,
  noRowAction,
  noWordsGiven,
  proposes,
  region as regionAtom
} from "@inventory/review/Region/ReviewRegion.atoms"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Why } from "@inventory/review/Region/values/Why.value"
import { progressOf, progressUnticked } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import { progressWith } from "@inventory/review/SavedProgress/SavedProgress.rules"
import type { UntickedRows } from "@inventory/review/SavedProgress/values/UntickedRows.value"
import { columns, makeRows, problemKinds, recheck } from "@inventory/review/fixtures/fabrication"
import { StorageTwin } from "@inventory/ui/StorageTwin"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { makeQueue } from "../../src/Queue/ReviewQueue.runtime.ts"

const preloadLogs: Array<{ readonly level: string; readonly message: unknown; readonly cause: Cause.Cause<unknown> }> =
  []
const preloadLogger = Logger.make(({ cause, logLevel, message }) => {
  preloadLogs.push({ level: logLevel, message, cause })
})

layer(Logger.layer([preloadLogger]))("the speculative phone drawer load", (it) => {
  it.effect(
    "logs one typed Debug failure and completes when the import rejects",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        const unavailable = new Error("The chunk was unavailable")
        const load = vi.fn().mockRejectedValue(unavailable)
        const loaded = yield* preloadPhoneDrawer(load)
        expect(loaded).toBeUndefined()
        expect(load).toHaveBeenCalledOnce()
        expect(preloadLogs).toHaveLength(1)
        const [record] = preloadLogs
        assertDefined(record)
        expect(record.level).toBe("Debug")
        expect(record.message).toEqual(["The phone drawer's code, fetched ahead, did not load"])
        const failure = Cause.findErrorOption(record.cause)
        assertTrue(O.isSome(failure))
        expect(failure.value).toMatchObject({ cause: unavailable })
      },
      Effect.provideService(References.MinimumLogLevel, "Debug")
    )
  )
})

/** The time a write of saved progress is saved at here: one fixed time, since nothing here reads it. */
const savedAt = (_registry: AtomRegistry.AtomRegistry): DateTime.Utc => DateTime.makeUnsafe(0)

/** A key as the page hears it. */
type Key = {
  readonly key: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  readonly defaultPrevented: boolean
  readonly target: EventTarget | null
  readonly preventDefault: () => void
}

// A desk-wide page with no sidebar cookie (the region asks the page how much room it has when it is first read), the
// page's key listeners and its next frames kept so the test can raise a key and let a frame pass, and the toasts
// kept, so the test can press the Undo a bulk step offers.
const page = vi.hoisted(() => {
  const items: Record<string, string> = {}
  const keys: Array<(event: Key) => void> = []
  let frames: Array<() => void> = []
  Object.assign(globalThis, {
    document: {
      cookie: "",
      activeElement: null,
      addEventListener: (_type: string, heard: (event: Key) => void) => keys.push(heard),
      removeEventListener: (_type: string, heard: (event: Key) => void) => {
        const at = A.findFirstIndex(keys, (key) => key === heard)
        O.map(at, (at) => keys.splice(at, 1))
      },
      querySelector: () => null,
      getElementById: () => null,
      // No canvas: a text's width is then its length, which is all a width needs to be here.
      createElement: () => ({ getContext: () => null })
    },
    window: {
      innerWidth: 1440,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(items, key),
        setItem: (key: string, value: string) => {
          items[key] = value
        },
        removeItem: (key: string) => {
          delete items[key]
        }
      }
    },
    HTMLElement: class {},
    requestAnimationFrame: (next: () => void) => frames.push(next)
  })
  const toasts: Array<{
    readonly id: string
    readonly label: string
    readonly actionLabel: string | undefined
    readonly undo: () => void
  }> = []
  const dismissed: Array<unknown> = []
  return {
    keys,
    get frames() {
      return frames
    },
    resetFrames: () => {
      frames = []
    },
    toasts,
    dismissed
  }
})
vi.mock("@inventory/ui/components/toast", () => ({
  toast: Object.assign(
    (label: string, options?: { readonly action?: { readonly label: string; readonly onAction: () => void } }) => {
      const id = `${page.toasts.length + 1}`
      page.toasts.push({ id, label, actionLabel: options?.action?.label, undo: () => options?.action?.onAction() })
      return id
    },
    { dismiss: (id: unknown) => page.dismissed.push(id), error: vi.fn(() => "1") }
  ),
  Toaster: () => null
}))

beforeEach(page.resetFrames)
afterEach(page.resetFrames)

/** Lets every frame asked for so far pass, and the ones those ask for. */
const passFrames = () => {
  for (let round = 0; round < 8 && A.isReadonlyArrayNonEmpty(page.frames); round += 1) {
    for (const frame of page.frames.splice(0)) frame()
  }
}

type KeyModifiers = { readonly ctrl: boolean; readonly shift: boolean }

/** Raises a key on the page; says whether somebody took it. */
const noModifiers = { ctrl: false, shift: false }
const press: {
  (held: KeyModifiers, target: EventTarget | null): (key: string) => boolean
  (key: string, held: KeyModifiers, target: EventTarget | null): boolean
} = dual(3, (key: string, held: KeyModifiers, target: EventTarget | null): boolean => {
  const defaultPrevented = MutableRef.make(false)
  const event: Key = {
    key,
    ctrlKey: held.ctrl === true,
    metaKey: false,
    altKey: false,
    shiftKey: held.shift === true,
    get defaultPrevented() {
      return MutableRef.get(defaultPrevented)
    },
    target,
    preventDefault: () => {
      MutableRef.set(defaultPrevented, true)
    }
  }
  for (const heard of A.copy(page.keys)) heard(event)
  return event.defaultPrevented
})

/** A node to hand the region's section callback: the region only asks whether it was given one. */
const node = new HTMLElement()

/** One region in a registry of its own, with the caller's decisions atom counting every write it is sent. */
const SearchName = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

const startWorld = { kinds: problemKinds, rows: makeRows({ size: 178 }) }
const makeWorld = (given: {
  readonly kinds: ReadonlyArray<ProblemKind>
  readonly rows: ReadonlyArray<ReviewRow>
  /** False for a caller that takes the acts and keeps no state of its own: what it is handed changes nothing here. */
  readonly keeps?: boolean
  readonly history?: HistoryBinding
  readonly unticked?: Atom.Writable<UntickedRows>
}) => {
  // The registry as the app makes it: an atom nobody mounts is kept for its idle time, unless it has none of its own.
  const tasks: Array<() => void> = []
  const registry = AtomRegistry.make({
    defaultIdleTTL: 400,
    scheduleTask: (task) => {
      tasks.push(task)
      return () => {
        const at = A.findFirstIndex(tasks, (queued) => queued === task)
        O.map(at, (at) => tasks.splice(at, 1))
      }
    }
  })
  /** Lets the registry do what it put off to after the change at hand. */
  const settle = () => {
    for (const task of tasks.splice(0)) task()
  }
  const rows = given.rows
  const held = Atom.make<ReviewState>(proposing(rows))
  const told: Array<ReviewState> = []
  const decisions = Atom.writable(
    (get) => get(held),
    (ctx, next: ReviewState) => {
      told.push(next)
      if (given.keeps !== false) ctx.set(held, next)
    }
  )
  // Every act the region hands on, in the order it hands them.
  const acts: Array<Act> = []
  const keepAct = Atom.writable(
    () => undefined,
    (_ctx, act: Act) => {
      acts.push(act)
    }
  )
  const rowSource = Atom.make(rows)
  const readOnly = Atom.make(false)
  const region = registry.get(
    regionAtom({
      rows: rowSource,
      columns: Atom.make(columns),
      recheck: Atom.make(O.some(recheck)),
      decisions: held,
      keepState: decisions,
      ...(P.isUndefined(given.unticked) ? {} : { unticked: given.unticked }),
      keepAct,
      history: O.fromUndefinedOr(given.history),
      problemKinds: Atom.make(given.kinds),
      ruleFixes: Atom.make<"Propose" | "Apply">("Propose"),
      words: Atom.make({}),
      rowAction: Atom.make(O.none()),
      readOnly,
      id: "test"
    })
  )
  // The table as the screen's hook makes it: the reactivity React's adapter uses (options are plain data, staged when
  // the table is drawn; state is published after the draw), and the sort and the search held by the caller, as the
  // data table's hook holds them, and handed back as the table's controlled state.
  const features = {
    coreReactivityFeature: renderPhaseReactivity({ createAtom, batch }),
    ...dataTableFeatures
  }
  const sorting: SortingState = []
  const state = { sorting, globalFilter: "" }
  const options = () => ({
    features,
    data: registry.get(region.tableData),
    columns: registry.get(region.columnDefs),
    getRowId: (view: RowView) => view.row.id,
    state: { sorting: state.sorting, globalFilter: state.globalFilter },
    // As React state: the handler keeps the new value, and the table hears of it when the screen is next drawn.
    onSortingChange: (updater: Updater<SortingState>) => {
      state.sorting = functionalUpdate(updater, state.sorting)
    },
    onGlobalFilterChange: (updater: Updater<unknown>) => {
      const next: unknown = functionalUpdate(updater, state.globalFilter)
      state.globalFilter = P.isString(next) ? next : ""
    }
  })
  const core = constructTable<typeof dataTableFeatures, RowView>(options())
  const source = createRenderPhaseSource(core.store, shallow)
  /** One draw of the screen's hook: the options staged, and after it (its layout effect) the state published. */
  const draw = () => {
    table_setOptions(core, (before) => ({ ...before, ...options() }), { syncExternalState: false })
    const controlled = core.options.state
    const snapshot = source.get()
    // What the region's parts read while they are drawn.
    registry.get(regionTable.ordered)
    source.markCommitted(snapshot)
    assertDefined(controlled)
    table_publishExternalState(core, controlled, shallow)
  }
  // The hook hands the screen a copy of the table, made when it is first drawn: the region is given that.
  const table = { ...core, options: options() }
  // The region's table and its grid are atoms the screen keeps mounted while the region is drawn.
  const reader = Atom.make<RegionReader>(English)
  const tableAtom = regionTableAtom({ region, table, reader })
  const keepTable = registry.mount(tableAtom)
  const regionTable = registry.get(tableAtom)
  draw()
  const gridOf = gridAtom({ region, table: regionTable })
  const keepGrid = registry.mount(gridOf)
  const grid = registry.get(gridOf)
  // What the screen keeps mounted while the region is drawn.
  const release = [
    keepTable,
    keepGrid,
    registry.mount(regionTable.moves),
    registry.mount(region.views),
    registry.mount(region.ui),
    registry.subscribe(regionTable.moves, regionTable.settleSoon)
  ]
  const attachments: Array<() => void> = []
  const needs = () => registry.get(region.counts).needs
  const ordered = () => A.map(registry.get(regionTable.ordered), (view) => view.row.id)
  /** The person searches or sorts: the table's own setter, then the screen drawn again. */
  const search = (text: string) => {
    table.setGlobalFilter(text)
    draw()
  }
  const setSort = (sorting: SortingState) => {
    table.setSorting(sorting)
    draw()
  }
  return {
    registry,
    region,
    regionTable,
    grid,
    reader,
    table,
    core,
    told,
    acts,
    held,
    needs,
    ordered,
    release,
    attachments,
    dispose: () =>
      Effect.sync(() => {
        for (const stop of attachments.splice(0)) stop()
        for (const stop of A.reverse(release.splice(0))) stop()
      }).pipe(Effect.ensuring(Effect.sync(() => registry.dispose()))),
    readOnly,
    rowSource,
    rows,
    settle,
    search,
    setSort
  }
}

/** Mounts a region until the current test finishes. */
const world = (given: Parameters<typeof makeWorld>[0]) => {
  const at = makeWorld(given)
  onTestFinished(() => Effect.runSync(at.dispose()))
  return at
}

const attach = (at: ReturnType<typeof makeWorld>) => {
  const detach = at.region.attach(node)
  const leave = () => {
    for (const stop of at.attachments.splice(0)) stop()
  }
  if (P.isNotUndefined(detach)) at.attachments.push(detach)
  return { ...at, leave }
}

/** A world whose region's section is on the page, as it is once the region is drawn. */
const onPage = (given: Parameters<typeof world>[0]) => attach(world(given))

/** The first group of identical fixes waiting under "Needs you". */
const firstGroup = (at: ReturnType<typeof world>) => {
  const group = waitingGroups({ views: at.registry.get(at.region.views), kind: O.none() })[0]
  assertDefined(group)
  return group
}

describe("the review region's atoms", () => {
  it.effect(
    "leaves frames and the key listener to the case that mounted them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const at = yield* Effect.acquireRelease(
        Effect.sync(() => attach(makeWorld(startWorld))),
        (at) => at.dispose()
      )
      at.release.push(at.registry.mount(at.regionTable.keys))
      requestAnimationFrame(() => expect.unreachable("a finished case's frame ran"))
      expect(page.frames.length).toBeGreaterThan(0)
      expect(page.keys).toHaveLength(1)
    }, Effect.scoped)
  )

  it("starts the next case with no queued frames or inherited key listener", () => {
    expect(page.frames).toEqual([])
    expect(page.keys).toEqual([])
    passFrames()
  })

  it("hands undo and redo to the caller when it keeps the recorded history", () => {
    const undo = HistoryStep.make({ step: "first", change: 4, label: "First edit", kind: "Row", rows: ["row-1"] })
    const redo = HistoryStep.make({ step: "second", change: 5, label: "Second edit", kind: "Group", rows: ["row-2"] })
    const presses: Array<HistoryPress> = []
    const stacks = Atom.make(ReviewHistory.make({ undo: [undo], redo: [redo] }))
    const onPress = Atom.writable(
      () => undefined,
      (_ctx, press: HistoryPress) => {
        presses.push(press)
      }
    )
    const at = onPage({ ...startWorld, history: { stacks, onPress } })
    const state = at.registry.get(at.region.input.decisions)

    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    at.regionTable.run(Action.cases.Redo.make({}), O.none())

    expect(presses).toEqual([
      { direction: "Undo", step: undo },
      { direction: "Redo", step: redo }
    ])
    expect(at.told).toEqual([])
    expect(at.acts).toEqual([])
    expect(at.registry.get(at.region.input.decisions)).toBe(state)
  })

  it("undoes and brings back a decision on the caller's atom, telling the caller once per change", () => {
    const at = onPage(startWorld)
    const before = at.needs()
    const group = firstGroup(at)
    const start = saved(at.registry.get(at.region.input.decisions))

    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
    expect(at.needs()).toBe(before - group.rowIds.length)
    expect(at.told).toHaveLength(1)
    expect(at.registry.get(at.region.input.decisions)).toBe(at.told[0])

    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    expect(at.needs()).toBe(before)
    expect(at.told).toHaveLength(2)
    const told = at.told[1]
    assertDefined(told)
    expect(saved(told)).toEqual(start)

    at.regionTable.run(Action.cases.Redo.make({}), O.none())
    expect(at.needs()).toBe(before - group.rowIds.length)
    expect(at.told).toHaveLength(3)

    // With nothing to bring back, the caller is told nothing.
    at.regionTable.run(Action.cases.Redo.make({}), O.none())
    expect(at.told).toHaveLength(3)
  })

  it("hears the undo key while it is on the page, and nothing once its section has left", () => {
    const at = onPage(startWorld)
    const group = firstGroup(at)
    const heard = page.keys.length
    const stopKeys = at.registry.mount(at.regionTable.keys)
    expect(page.keys).toHaveLength(heard + 1)

    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
    expect(at.told).toHaveLength(1)
    const editor = Object.assign(new HTMLElement(), { tagName: "INPUT" })
    const dialog = new HTMLElement()
    const descendant = Object.assign(new HTMLElement(), {
      closest: (selector: string) => (Str.includes("[role=dialog]")(selector) ? dialog : null)
    })
    expect(press("z", { ...noModifiers, ctrl: true }, editor)).toBe(false)
    expect(press("z", { ...noModifiers, ctrl: true }, descendant)).toBe(false)
    expect(at.told).toHaveLength(1)

    // On the page, Ctrl+Z is the region's: it takes the key and undoes the step.
    expect(press("z", { ...noModifiers, ctrl: true }, null)).toBe(true)
    expect(at.told).toHaveLength(2)
    expect(press("z", { ctrl: true, shift: true }, null)).toBe(true)
    expect(at.told).toHaveLength(3)

    const ui = at.registry.get(at.region.ui)
    const nav = at.registry.get(at.region.nav)
    // The bulk step's toast is still up when the region goes (the import was confirmed, or the region was drawn
    // again from a newer draft): the region takes it down, and its Undo, pressed all the same, reaches nobody.
    const offered = page.toasts[page.toasts.length - 1]
    assertDefined(at.leave)
    at.leave()
    assertDefined(offered)
    expect(page.dismissed).toContain(offered.id)
    offered.undo()
    // A key raised while the listener is still there reaches nobody either, and is left for whoever is on the page:
    // the region does not take it.
    expect(press("z", { ...noModifiers, ctrl: true }, null)).toBe(false)
    expect(press("y", { ...noModifiers, ctrl: true }, null)).toBe(false)
    expect(press("j", noModifiers, null)).toBe(false)
    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    const rowId = group.rowIds[0]
    assertDefined(rowId)
    at.regionTable.actions.leaveOut(rowId)
    at.regionTable.groupActions.toggle(rowId)
    at.regionTable.step(false)

    expect(at.told).toHaveLength(3)
    expect(at.registry.get(at.region.ui)).toBe(ui)
    expect(at.registry.get(at.region.nav)).toBe(nav)

    // And the listener goes as soon as nothing mounts the keys: with the change at hand, not after the registry's
    // idle time, in which a key would still reach a region that has gone.
    stopKeys()
    at.settle()
    expect(page.keys).toHaveLength(heard)
  })

  for (const completion of ["Success", "Failure"] as const) {
    it.effect(
      `keeps the held download pending through delivery (${completion}) and accepts another press once finished`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const at = onPage(startWorld)
        const started = yield* Deferred.make<void>()
        const delivered = yield* Deferred.make<void>()
        const cleared = yield* Deferred.make<void>()
        const deliver = vi.fn(() =>
          Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(delivered)))
        )
        const delivery = { ready: Effect.void, take: () => deliver }
        const request = { fileName: "not-imported.csv", reader: English.words, delivery }
        const stop = at.registry.subscribe(at.region.downloading, (pending) => {
          if (!pending) Deferred.doneUnsafe(cleared, Effect.void)
        })
        onTestFinished(stop)
        at.region.saveNotImported(request)
        expect(at.registry.get(at.region.downloading)).toBe(true)
        at.region.saveNotImported(request)
        yield* Deferred.await(started)
        expect(at.registry.get(at.region.downloading)).toBe(true)
        expect(deliver).toHaveBeenCalledOnce()
        if (completion === "Success") yield* Deferred.succeed(delivered, undefined)
        else yield* Deferred.die(delivered, new Error("The receipt did not arrive"))
        yield* Deferred.await(cleared)
        expect(at.registry.get(at.region.downloading)).toBe(false)
        expect(deliver).toHaveBeenCalledOnce()

        const again = yield* Deferred.make<void>()
        const settledAgain = yield* Deferred.make<void>()
        onTestFinished(
          at.registry.subscribe(at.region.downloading, (pending) => {
            if (!pending) Deferred.doneUnsafe(settledAgain, Effect.void)
          })
        )
        at.region.saveNotImported({
          ...request,
          delivery: { ready: Effect.void, take: () => () => Deferred.succeed(again, undefined).pipe(Effect.asVoid) }
        })
        yield* Deferred.await(again)
        yield* Deferred.await(settledAgain)
        expect(at.registry.get(at.region.downloading)).toBe(false)
      })
    )
  }

  it.effect(
    "takes the held rows once the delivery is ready, in the step it asks who delivers them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const at = onPage(startWorld)
      const ready = yield* Deferred.make<void>()
      const file = yield* Deferred.make<{ readonly csv: string; readonly rows: number }>()
      const heldRows = () => A.countBy(at.registry.get(at.region.views), (view) => !RowView.guards.Ready(view))
      const take = vi.fn(() => {
        const heldThen = heldRows()
        // A decision made once the rows are taken is not in the file.
        at.regionTable.run(Action.cases.Undo.make({}), O.none())
        return ({ csv, rows }: { readonly csv: string; readonly rows: number }) => {
          expect(rows).toBe(heldThen)
          return Deferred.succeed(file, { csv, rows }).pipe(Effect.asVoid)
        }
      })
      const before = heldRows()
      const left = yield* Effect.fromOption(A.findFirst(at.registry.get(at.region.views), RowView.guards.Ready)).pipe(
        Effect.orDie
      )
      at.region.saveNotImported({
        fileName: "not-imported.csv",
        reader: English.words,
        delivery: { ready: Deferred.await(ready), take }
      })
      at.regionTable.actions.leaveOut(left.row.id)
      expect(heldRows()).toBe(before + 1)
      expect(take).not.toHaveBeenCalled()
      yield* Deferred.succeed(ready, undefined)
      const { csv, rows } = yield* Deferred.await(file)
      expect(take).toHaveBeenCalledOnce()
      expect(rows).toBe(before + 1)
      expect(csv).toContain(`\n${left.row.line},`)
      expect(heldRows()).toBe(before)
    })
  )

  it("undoes the latest bulk decision from its toast and restores the rows", () => {
    const at = onPage(startWorld)
    const formatters = Formatters.make(
      Reader.make({ tag: readerTags.spanish, zone: DateTime.zoneMakeNamedUnsafe("Europe/Madrid") })
    )
    at.registry.set(at.reader, { formatters, words: wordsFor(formatters) })
    const group = firstGroup(at)
    const statuses = () =>
      A.map(
        A.filter(at.registry.get(at.region.views), (view) => A.contains(group.rowIds, view.row.id)),
        (view) => view.status
      )
    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
    expect(statuses()).toEqual(A.replicate("Ready", group.rowIds.length))
    const toast = A.last(page.toasts)
    assertTrue(O.isSome(toast))
    expect(toast.value.actionLabel).toBe("Deshacer")
    const accepted = `${group.rowIds.length} correcciones aceptadas`
    expect(toast.value.label).toBe(accepted)
    expect(at.registry.get(at.region.ui).said).toBe(accepted)
    toast.value.undo()
    expect(at.told).toHaveLength(2)
    expect(statuses()).toEqual(A.replicate("Needs", group.rowIds.length))
    expect(at.registry.get(at.region.ui).said).toBe(`Deshecho: ${accepted}`)

    at.regionTable.run(Action.cases.Redo.make({}), O.none())
    expect(at.registry.get(at.region.ui).said).toBe(`Rehecho: ${accepted}`)
    expect(statuses()).toEqual(A.replicate("Ready", group.rowIds.length))

    const state = at.registry.get(at.held)
    const historical = 'Recorded before migration {"count":8}'
    at.registry.set(at.held, {
      ...state,
      undo: A.map(state.undo, (step) => ({ ...step, notice: O.none(), label: historical }))
    })
    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    expect(at.registry.get(at.region.ui).said).toBe(`Deshecho: ${historical}`)
    passFrames()
  })

  it("ignores an older bulk toast while a newer decision is in force", () => {
    const at = onPage(startWorld)
    const group = firstGroup(at)
    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
    const toast = A.last(page.toasts)
    assertTrue(O.isSome(toast))
    const row = A.findFirst(at.rows, (row) => O.isNone(ReviewRow.problemOf(row)) && !A.contains(group.rowIds, row.id))
    assertTrue(O.isSome(row))
    at.regionTable.run(Action.cases.Edit.make({ rowId: row.value.id, column: "name", value: "New name" }), O.none())
    const before = at.registry.get(at.held)
    expect(O.map(HashMap.get(before.decisions, row.value.id), (decision) => decision.edits.name)).toEqual(
      O.some("New name")
    )
    expect(
      A.every(group.rowIds, (id) =>
        before.decisions.pipe(
          HashMap.get(id),
          O.exists((decision) => A.contains(decision.accepted, group.column))
        )
      )
    ).toBe(true)
    toast.value.undo()
    expect(at.told).toHaveLength(2)
    expect(at.registry.get(at.held)).toBe(before)
    passFrames()
  })

  it("keeps a recorded bulk toast's undo until that step is last, and drops it once a newer step is in force", () => {
    const presses: Array<HistoryPress> = []
    const stacks = Atom.make(ReviewHistory.make({ undo: [], redo: [] }))
    const onPress = Atom.writable(
      () => undefined,
      (_ctx, press: HistoryPress) => {
        presses.push(press)
      }
    )
    const history: HistoryBinding = { stacks, onPress }
    const offered = (at: ReturnType<typeof onPage>) => {
      const count = page.toasts.length
      const group = firstGroup(at)
      at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
      expect(page.toasts).toHaveLength(count + 1)
      const toast = page.toasts[count]
      const act = at.acts[0]
      assertDefined(toast)
      assertDefined(act)
      return {
        toast,
        group,
        step: HistoryStep.make({ step: act.step, change: 1, label: "Accepted", kind: "Group", rows: group.rowIds })
      }
    }

    const waiting = onPage({ ...startWorld, history })
    const kept = offered(waiting)
    kept.toast.undo()
    kept.toast.undo()
    expect(presses).toEqual([])
    waiting.registry.set(stacks, ReviewHistory.make({ undo: [kept.step], redo: [] }))
    expect(presses).toEqual([{ direction: "Undo", step: kept.step }])

    const ready = onPage({ ...startWorld, history })
    const shown = offered(ready)
    ready.registry.set(stacks, ReviewHistory.make({ undo: [shown.step], redo: [] }))
    shown.toast.undo()
    expect(presses).toEqual([
      { direction: "Undo", step: kept.step },
      { direction: "Undo", step: shown.step }
    ])

    const older = HistoryStep.make({ step: "older-step", change: 2, label: "Older", kind: "Row", rows: ["row-1"] })
    const behind = Atom.make(ReviewHistory.make({ undo: [older], redo: [] }))
    const heldBack = onPage({ ...startWorld, history: { stacks: behind, onPress } })
    const buried = offered(heldBack)
    buried.toast.undo()
    expect(presses).toHaveLength(2)
    heldBack.registry.set(behind, ReviewHistory.make({ undo: [older, buried.step], redo: [] }))
    heldBack.registry.set(behind, ReviewHistory.make({ undo: [buried.step], redo: [] }))
    expect(presses).toHaveLength(2)

    const left = onPage({ ...startWorld, history })
    const gone = offered(left)
    gone.toast.undo()
    assertDefined(left.leave)
    left.leave()
    left.registry.set(stacks, ReviewHistory.make({ undo: [gone.step], redo: [] }))
    expect(presses).toHaveLength(2)
    passFrames()
  })

  it("steps to the next problem and back, and enters a folded kind at its last row when stepping backward", () => {
    const kind = ProblemKind.make({ id: "ask", label: "Ask", tone: "Decision", fixable: true })
    const rows = A.map(["first", "second", "last"], (id, index) =>
      ReviewRow.make({
        id,
        line: index + 2,
        cells: { name: id },
        standing: ReviewRow.standingOf(Problem.makeOption({ kind: kind.id }))
      })
    )
    const at = onPage({ kinds: [kind], rows })
    const revealed = () => O.map(at.registry.get(at.region.reveal), (reveal) => reveal.rowId)
    const step = (back: boolean) => {
      at.regionTable.step(back)
      at.settle()
      passFrames()
    }
    step(false)
    expect(revealed()).toEqual(O.some("first"))
    step(false)
    expect(revealed()).toEqual(O.some("second"))
    step(true)
    expect(revealed()).toEqual(O.some("first"))
    at.region.change(() => ({ folded: HashSet.make(kind.id) }))
    at.registry.set(at.region.nav, { wanted: O.none(), stepped: O.none() })
    step(true)
    expect(revealed()).toEqual(O.some("last"))
    expect(HashSet.has(at.registry.get(at.region.ui).folded, kind.id)).toBe(false)
    passFrames()
  })

  it("opens on the first fixable blocker, retains the tab after fixing it, and opens ready files on All", () => {
    const kind = ProblemKind.make({ id: "block", label: "Blocked", tone: "Blocker", fixable: true })
    const at = onPage({ kinds: [kind], rows: [] })
    expect(at.registry.get(at.region.filter)).toBe("Needs")
    const blocker = ReviewRow.make({
      id: "blocker",
      line: 2,
      cells: { name: "Before", unit: "pcs", cost: "1" },
      standing: ReviewRow.standingOf(
        Problem.makeOption({ kind: kind.id, answer: { kind: "Type", column: "name" }, tone: O.some("Blocker") })
      )
    })
    at.registry.set(at.rowSource, [blocker])
    expect(at.registry.get(at.region.filter)).toBe("Cannot")
    const opening = at.registry.get(at.region.opened)
    expect(opening).toEqual(O.some({ filter: "Cannot", needs: 0, decisions: 0 }))
    expect(A.map(at.registry.get(at.region.list), (view) => view.row.id)).toEqual(["blocker"])
    at.regionTable.run(Action.cases.Edit.make({ rowId: blocker.id, column: "name", value: "After" }), O.none())
    expect(at.registry.get(at.region.counts)).toMatchObject({ blocked: 0, ready: 1 })
    expect(at.registry.get(at.region.filter)).toBe("Cannot")
    expect(at.registry.get(at.region.opened)).toBe(opening)
    const ready = onPage({ kinds: [], rows: [ReviewRow.make({ id: "ready", line: 2, cells: {} })] })
    expect(ready.registry.get(ready.region.filter)).toBe("All")
    expect(ready.registry.get(ready.region.opened)).toEqual(O.some({ filter: "All", needs: 0, decisions: 0 }))
    passFrames()
  })

  it("counts two opening decisions and three live decisions after a proposal group is split", () => {
    const groupRows = A.take(
      A.filter(startWorld.rows, (row) =>
        O.exists(ReviewRow.problemOf(row), (problem) =>
          O.exists(Problem.fixOf(problem), (fix) => O.contains(fix.group, "unit:each"))
        )
      ),
      2
    )
    const standalone = ReviewRow.make({
      id: "standalone",
      line: 200,
      cells: {},
      standing: ReviewRow.standingOf(Problem.makeOption({ kind: "unit" }))
    })
    const at = onPage({ kinds: startWorld.kinds, rows: [...groupRows, standalone] })
    const opening = at.registry.get(at.region.opened)
    expect(opening).toEqual(O.some({ filter: "Needs", needs: 3, decisions: 2 }))
    expect(at.registry.get(at.region.left)).toBe(2)

    at.region.change(() => ({ split: HashSet.make("unit:each") }))
    expect(at.registry.get(at.region.left)).toBe(3)
    expect(at.registry.get(at.region.opened)).toBe(opening)
  })

  it.effect(
    "selects the three layouts at the existing breakpoints",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const width = window.innerWidth
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          window.innerWidth = width
        })
      )
      for (const [pixels, layout] of [
        [1357, "Wide"],
        [1356, "Medium"],
        [1024, "Medium"],
        [1023, "Narrow"]
      ] as const) {
        window.innerWidth = pixels
        const registry = yield* Effect.acquireRelease(
          Effect.sync(() => AtomRegistry.make()),
          (registry) => Effect.sync(() => registry.dispose())
        )
        expect(registry.get(regionLayout)).toBe(layout)
      }
    }, Effect.scoped)
  )

  it("does nothing before its section is on the page either", () => {
    const at = world(startWorld)
    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: firstGroup(at).id, except: [] }), O.none())
    const rowId = firstGroup(at).rowIds[0]
    assertDefined(rowId)
    at.regionTable.groupActions.toggle(rowId)
    expect(at.told).toHaveLength(0)
    expect([...at.registry.get(at.region.excluded)]).toEqual([])
  })

  it("keeps a fix-group untick through saved progress and applies the fix only to the ticked rows", () => {
    const scope = O.some({ organizationId: "prairie", memberId: "dana", screen: "import:fix-ticks" })
    const progress = progressOf(scope)
    const unticked = scope.pipe(Atom.make, progressUnticked(savedAt))
    const first = onPage({ ...startWorld, unticked })
    const group = firstGroup(first)
    const [untickedRow, tickedRow] = group.rowIds
    assertDefined(untickedRow)
    assertDefined(tickedRow)
    first.regionTable.groupActions.toggle(untickedRow)
    expect(first.told).toEqual([])
    first.registry.update(progress, (before) =>
      progressWith({ before, change: { decided: 2 }, now: savedAt(first.registry) })
    )
    first.settle()
    first.leave()

    const reopened = onPage({ ...startWorld, unticked })
    expect(reopened.registry.get(unticked)).toEqual(R.singleton(group.id, [untickedRow]))
    expect([...reopened.registry.get(reopened.region.excluded)]).toEqual([untickedRow])
    expect(O.map(reopened.registry.get(progress), (saved) => saved.decided)).toEqual(O.some(2))
    reopened.regionTable.groupActions.accept(group.id)
    const after = reopened.told[0]
    assertDefined(after)
    expect(HashMap.has(after.decisions, untickedRow)).toBe(false)
    expect(HashMap.has(after.decisions, tickedRow)).toBe(true)

    reopened.regionTable.groupActions.toggle(untickedRow)
    expect(reopened.registry.get(unticked)).toEqual({})
    reopened.regionTable.groupActions.toggle(untickedRow)
    reopened.registry.set(progress, O.none())
    reopened.settle()
    expect(reopened.registry.get(reopened.region.unticked)).toEqual({})
    const reset = onPage({ ...startWorld, unticked })
    expect([...reset.registry.get(reset.region.excluded)]).toEqual([])
  })

  it("hides saved unticks for absent groups and rows, and never writes the pruned answer back", () => {
    const first = world(startWorld)
    const group = firstGroup(first)
    const [rowId] = group.rowIds
    assertDefined(rowId)
    const saved = {
      [group.id]: [rowId, "missing-row"],
      "missing-group": [rowId]
    }
    const unticked = Atom.make<UntickedRows>(saved)
    const at = onPage({ ...startWorld, unticked })
    // Read: only the row still in its group counts as unticked.
    expect(at.registry.get(at.region.unticked)).toEqual(R.singleton(group.id, [rowId]))
    expect([...at.registry.get(at.region.excluded)]).toEqual([rowId])
    // Stored: what the person saved, untouched.
    expect(at.registry.get(unticked)).toEqual(saved)

    // While the rows load there is no group: nothing is unticked on screen, and nothing saved is lost.
    at.registry.set(at.rowSource, [])
    expect(at.registry.get(at.region.unticked)).toEqual({})
    expect(at.registry.get(unticked)).toEqual(saved)
    at.registry.set(at.rowSource, at.rows)
    expect([...at.registry.get(at.region.excluded)]).toEqual([rowId])

    // A row that leaves its group and comes back is still the one the person refused.
    at.registry.set(
      at.rowSource,
      A.filter(at.rows, (row) => row.id !== rowId)
    )
    expect([...at.registry.get(at.region.excluded)]).toEqual([])
    at.registry.set(at.rowSource, at.rows)
    expect([...at.registry.get(at.region.excluded)]).toEqual([rowId])

    // Ticking it again writes the read answer, which leaves the stale entries behind.
    at.regionTable.groupActions.toggle(rowId)
    expect(at.registry.get(unticked)).toEqual({})
  })

  it("works the rows out once per change of the decisions, and not for a change that is not theirs", () => {
    const at = onPage(startWorld)
    let worked = 0
    at.release.push(at.registry.subscribe(at.region.views, () => (worked += 1)))
    const first = at.registry.get(at.region.views)

    // Reading again, a tab, a search and a change that changes nothing work nothing out.
    at.region.change(() => ({ search: "bolt" }))
    at.region.change(() => ({ picked: O.some("All") }))
    at.region.change(() => ({ picked: O.some("All") }))
    expect(at.registry.get(at.region.views)).toBe(first)
    expect(worked).toBe(0)

    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: firstGroup(at).id, except: [] }), O.none())
    expect(worked).toBe(1)
  })

  it("keeps the view of every row a decision did not touch, where a kind cannot be settled here", () => {
    // One kind nothing on this screen can settle: the test of that is made once for the region and its table. Made
    // twice, each decision built every undecided row again and handed every row a new view.
    const kinds = A.map(problemKinds, (kind) => (kind.id === "below" ? Struct.assign(kind, { fixable: false }) : kind))
    const at = onPage({ ...startWorld, kinds })
    const group = firstGroup(at)
    const before = at.registry.get(at.region.views)
    const decided = at.registry.get(at.region.input.decisions).decisions
    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())
    const after = at.registry.get(at.region.views)
    // The rows nobody has decided anything on, not even to hold a rule's fix back as a proposal; a row that shares
    // its SKU with another is read again with every decision, since the other's may settle it.
    const untouched = A.filter(
      before,
      (view) =>
        !A.contains(group.rowIds, view.row.id) &&
        !HashMap.has(decided, view.row.id) &&
        !O.exists(ReviewRow.problemOf(view.row), (problem) => O.isSome(problem.rivals))
    )
    expect(untouched.length).toBeGreaterThan(100)
    const kept = A.filter(untouched, (view) => A.some(after, (present) => present === view))
    expect(kept).toHaveLength(untouched.length)
  })

  it("draws nothing for a change that changes nothing", () => {
    const at = onPage(startWorld)
    let drawn = 0
    at.release.push(at.registry.subscribe(at.region.ui, () => (drawn += 1)))
    at.region.change(() => ({}))
    at.region.change((before) => ({ search: before.search, folded: before.folded }))
    expect(drawn).toBe(0)
    at.region.change(() => ({ search: "nut" }))
    expect(drawn).toBe(1)
  })

  it("filters the rows by the facets the person ticked before the table has them, and counts each choice", () => {
    const at = onPage(startWorld)
    at.region.change(() => ({ picked: O.some("All") }))
    const all = at.registry.get(at.regionTable.ordered).length
    const facet = at.registry.get(at.region.facets)[0]
    assertDefined(facet)
    const option = facet.options[0]
    assertDefined(option)

    at.region.change(() => ({ facetPicked: R.singleton(facet.column.id, [option.key]) }))
    const shown = at.registry.get(at.regionTable.ordered)
    expect(shown.length).toBe(option.n)
    expect(shown.length).toBeLessThan(all)
    // The table is given the filtered rows; it holds no filter of its own.
    expect(at.registry.get(at.region.tableData)).toHaveLength(option.n)
    expect(at.table.atoms.columnFilters.get()).toEqual([])
    for (const view of shown) {
      const value: string | undefined = view.cells[facet.column.id]
      assertDefined(value)
      expect(A.contains(option.values, value)).toBe(true)
    }
    // The choices and their counts are of the view showing, not of what is ticked: every choice is still offered.
    const currentFacet = at.registry.get(at.region.facets)[0]
    assertDefined(currentFacet)
    expect(currentFacet.options).toEqual(facet.options)
    // A search narrows what the facet left, and the tab's own list is untouched.
    expect(at.registry.get(at.region.list)).toHaveLength(all)

    at.region.change(() => ({ facetPicked: {} }))
    expect(at.registry.get(at.regionTable.ordered).length).toBe(all)
    // Nothing ticked: the table holds the very rows of the list.
    expect(at.registry.get(at.region.shown)).toBe(at.registry.get(at.region.list))
  })

  it("unions selected spellings within a column and intersects the selected facet columns", () => {
    const at = onPage({
      kinds: [],
      rows: A.map(
        [
          { id: "bar-north", category: " bar ", supplier: "North" },
          { id: "fastener-north", category: "Fasteners", supplier: "North" },
          { id: "bar-south", category: "Bar", supplier: "South" },
          { id: "weld-north", category: "Welding", supplier: "North" },
          { id: "bar-west", category: "Bar", supplier: "West" }
        ],
        ({ id, category, supplier }, index) => ReviewRow.make({ id, line: index + 2, cells: { category, supplier } })
      )
    })
    const categories = A.findFirst(at.registry.get(at.region.facets), (facet) => facet.column.id === "category")
    assertTrue(O.isSome(categories))
    expect(categories.value.options).toEqual([
      { key: "bar", label: "Bar", values: [" bar ", "Bar"], n: 3 },
      { key: "fasteners", label: "Fasteners", values: ["Fasteners"], n: 1 },
      { key: "welding", label: "Welding", values: ["Welding"], n: 1 }
    ])
    at.region.change(() => ({ facetPicked: { category: ["bar", "fasteners"], supplier: ["north"] } }))
    expect(at.ordered()).toEqual(["bar-north", "fastener-north"])
  })

  it("drops a facet selection when an edit removes its last source spelling", () => {
    const at = onPage({
      kinds: [],
      rows: [
        ReviewRow.make({ id: "bars", line: 2, cells: { category: "Bar" } }),
        ReviewRow.make({ id: "fasteners", line: 3, cells: { category: "Fasteners" } })
      ]
    })
    const category = () => {
      const facet = A.findFirst(at.registry.get(at.region.facets), (facet) => facet.column.id === "category")
      assertTrue(O.isSome(facet))
      return facet.value
    }
    at.region.change(() => ({ facetPicked: { category: ["bar"] } }))
    expect(category().picked).toEqual(["bar"])
    expect(at.ordered()).toEqual(["bars"])

    at.regionTable.run(Action.cases.Edit.make({ rowId: "bars", column: "category", value: "Welding" }), O.none())
    expect(A.map(category().options, (option) => option.key)).toEqual(["fasteners", "welding"])
    expect(category().picked).toEqual([])
    expect(at.ordered()).toEqual(["bars", "fasteners"])
  })

  it("gives the table the rows in the change that works them out, so no read of the order writes its options", () => {
    const at = onPage(startWorld)
    // Only the region's table stays: nothing reads the order until the reads below, the first since the change.
    for (const stop of at.release.splice(1)) stop()
    at.region.change(() => ({ picked: O.some("All") }))
    const options = at.core.options
    expect(options.data).toBe(at.registry.get(at.region.tableData))

    const ordered = at.registry.get(at.regionTable.ordered)
    at.registry.get(at.regionTable.lines)
    at.registry.get(at.regionTable.flagged)
    expect(at.core.options).toBe(options)
    // And the order read is of these rows, not of the ones the table held before.
    expect(ordered).toHaveLength(at.registry.get(at.region.tableData).length)
    expect(A.map(ordered, (view) => view.row.id)).toEqual(
      A.map(at.registry.get(at.region.tableData), (view) => view.row.id)
    )
  })

  it("shows the rows of each search in turn and restores the list when cleared", () => {
    const at = onPage(startWorld)
    at.region.change(() => ({ picked: O.some("All") }))
    const all = at.ordered()
    const nameOf = (id: string) => {
      const row = A.findFirst(at.rows, (row) => row.id === id)
      assertTrue(O.isSome(row), "expected a present test value")
      const name = row.value.cells.name
      assertDefined(name)
      const read = O.getSuccess(SearchName.decodeResult(name))
      assertTrue(O.isSome(read), "a fixture name is search text")
      return read.value
    }
    // Two words from the file's own names that find different rows.
    const words = A.dedupe(A.flatMap(all, (id) => Str.split(nameOf(id), " ")))
    const found = (word: string) =>
      A.join(
        A.filter(all, (id) => Str.includes(word)(nameOf(id))),
        ","
      )
    const narrows = (word: string) => word.length > 3 && Str.isNonEmpty(found(word)) && found(word) !== A.join(all, ",")
    const firstWord = A.findFirst(words, narrows)
    assertTrue(O.isSome(firstWord), "expected a present test value")
    const first = firstWord.value
    const secondWord = A.findFirst(words, (word) => narrows(word) && found(word) !== found(first))
    assertTrue(O.isSome(secondWord), "expected a present test value")
    const second = secondWord.value

    at.search(first)
    const afterFirst = at.ordered()
    expect(afterFirst.length).toBeGreaterThan(0)
    expect(afterFirst.length).toBeLessThan(all.length)
    expect(A.join(afterFirst, ",")).toBe(found(first))

    at.search(second)
    const afterSecond = at.ordered()
    expect(afterSecond).not.toEqual(afterFirst)
    expect(afterSecond.length).toBeGreaterThan(0)
    expect(A.join(afterSecond, ",")).toBe(found(second))

    at.search("")
    expect(at.ordered()).toEqual(all)
  })

  it("sorts numeric names in both directions and restores file order", () => {
    const at = onPage({
      kinds: [],
      rows: A.map([10, 1, 2], (n, index) =>
        ReviewRow.make({ id: `item-${n}`, line: index + 2, cells: { name: `Item ${n}` } })
      )
    })
    expect(at.ordered()).toEqual(["item-10", "item-1", "item-2"])
    at.setSort([{ id: "name", desc: false }])
    expect(at.ordered()).toEqual(["item-1", "item-2", "item-10"])
    at.setSort([{ id: "name", desc: true }])
    expect(at.ordered()).toEqual(["item-10", "item-2", "item-1"])
    at.setSort([])
    expect(at.ordered()).toEqual(["item-10", "item-1", "item-2"])
  })

  it("goes to the next kind on the work list when the kind the table chose by itself is finished", () => {
    const at = onPage(startWorld)
    // Nothing is picked on the work list: the table shows the first kind with rows left.
    const work = at.registry.get(at.region.work)
    const onScreen = at.registry.get(at.region.activeKind)
    expect(onScreen).toEqual(O.map(A.head(work), (item) => item.kind.id))
    expect(at.registry.get(at.region.ui).kind).toEqual(O.none())
    const waiting = A.filter(work, (item) => item.left > 0)
    const next = waiting[1]
    const after = waiting[2]
    assertDefined(next)
    assertDefined(after)

    // Every row of the kind on screen is settled in one step.
    const mine = A.filter(at.registry.get(at.region.list), (view) => view.status === "Needs")
    at.regionTable.groupActions.leaveOut(A.map(mine, (view) => view.row.id))
    // The move carries the kind the person was on, not the one the table has moved on to by itself.
    expect(at.registry.get(at.region.nav).wanted).toEqual(O.some(Wanted.Advance({ from: onScreen })))
    passFrames()
    expect(at.registry.get(at.region.ui).kind).toEqual(O.some(next.kind.id))
    expect(at.registry.get(at.region.activeKind)).toEqual(O.some(next.kind.id))
    expect(at.registry.get(at.region.activeKind)).not.toEqual(O.some(after.kind.id))
  })
})

describe("what a caller that says nothing is taken to say", () => {
  it("lets the person decide, proposes the rules' fixes, and has no check, own answer, words or history", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(deciding)).toBe(false)
    expect(registry.get(proposes)).toBe("Propose")
    expect(registry.get(noRecheck)).toEqual(O.none())
    expect(registry.get(noRowAction)).toEqual(O.none())
    expect(registry.get(noWordsGiven)).toEqual({})
    expect(registry.get(noHistory)).toMatchObject({ undo: [], redo: [] })
    registry.dispose()
  })
})

describe("a phone queue's atoms", () => {
  it("shows the first decision, draws 30 rows of a plain list, and moves to the next card after a decision", () => {
    const at = onPage(startWorld)
    const queue = makeQueue(at.region)
    at.release.push(at.registry.mount(queue.card), at.registry.mount(queue.decisions))
    expect(at.registry.get(queue.place)).toMatchObject({ at: 0, shown: 30 })
    const first = at.registry.get(queue.decisions)[0]
    assertDefined(first)
    const key = Entry.match(first, {
      Group: ({ group }) => `g:${group.id}`,
      Row: ({ view }) => view.row.id,
      Kind: () => "",
      Rest: () => ""
    })
    // The first card the queue shows has taken no other card's place.
    expect(at.registry.get(queue.card)).toMatchObject({ key, moved: false })
    Entry.match(first, {
      Group: ({ group }) => at.regionTable.groupActions.accept(group.id),
      Row: ({ view }) => at.regionTable.actions.leaveOut(view.row.id),
      Kind: () => undefined,
      Rest: () => undefined
    })
    const next = at.registry.get(queue.card)
    expect(next.key).not.toBe(key)
    expect(next.moved).toBe(true)
  })

  it("opens a tab at its first card and keeps how many rows a plain list draws", () => {
    const ask = ProblemKind.make({ id: "ask", label: "Ask", tone: "Decision", fixable: true })
    const row = (input: { readonly id: string; readonly line: number; readonly blocked: boolean }) =>
      ReviewRow.make({
        id: input.id,
        line: input.line,
        cells: { name: input.id },
        standing: ReviewRow.standingOf(
          Problem.makeOption({
            kind: ask.id,
            answer: { kind: "Type", column: "name" },
            ...(input.blocked ? { tone: O.some("Blocker") } : {})
          })
        )
      })
    const needs = ["n1", "n2", "n3"]
    const blocked = ["b1", "b2", "b3", "b4"]
    const at = onPage({
      kinds: [ask],
      rows: [
        ...A.map(needs, (id, index) => row({ id, line: index + 2, blocked: false })),
        ...A.map(blocked, (id, index) => row({ id, line: index + 10, blocked: true }))
      ]
    })
    expect(at.registry.get(at.region.filter)).toBe("Needs")
    const queue = makeQueue(at.region)
    at.release.push(at.registry.mount(queue.card), at.registry.mount(queue.decisions))
    const ids = () =>
      A.map(at.registry.get(queue.decisions), (entry) =>
        Entry.match(entry, {
          Group: ({ group }) => group.id,
          Row: ({ view }) => view.row.id,
          Kind: () => "",
          Rest: () => ""
        })
      )
    expect(ids()).toEqual(needs)
    at.registry.set(queue.place, Place.make({ at: 2, shown: 12 }))
    expect(at.registry.get(queue.card).key).toBe("n3")
    expect(at.registry.get(queue.place)).toMatchObject({ at: 2, shown: 12 })

    at.region.change(() => ({ picked: O.some("Cannot") }))
    expect(at.registry.get(at.region.filter)).toBe("Cannot")
    expect(ids()).toEqual(blocked)
    expect(at.registry.get(queue.place)).toMatchObject({ at: 0, shown: 12 })
    expect(at.registry.get(queue.card).key).toBe("b1")

    at.region.change(() => ({ picked: O.some("Needs") }))
    expect(at.registry.get(queue.place)).toMatchObject({ at: 0, shown: 12 })
    expect(at.registry.get(queue.card).key).toBe("n1")
  })
})

describe("a press handed on as one act", () => {
  /** The sample's group of unit spellings that mean each. */
  const eachGroup = (at: ReturnType<typeof world>) => {
    const group = A.findFirst(
      waitingGroups({ views: at.registry.get(at.region.views), kind: O.none() }),
      (candidate) => candidate.id === "unit:each"
    )
    assertTrue(O.isSome(group))
    return group.value
  }

  it("hands a group accept on once, as one group act naming its 9 rows under one step, and writes no decisions", () => {
    const at = onPage({ ...startWorld, keeps: false })
    const start = at.registry.get(at.region.input.decisions)
    const group = eachGroup(at)
    expect(group.rowIds).toHaveLength(9)

    at.regionTable.run(Action.cases.AcceptGroup.make({ groupId: group.id, except: [] }), O.none())

    expect(at.acts).toHaveLength(1)
    const act = at.acts[0]
    assertDefined(act)
    assertTrue(Act.guards.Group(act))
    expect(Step.is(act.step)).toBe(true)
    expect(act.count).toBe(9)
    expect(act.label).toBe("9 fixes accepted")
    // One part: every row got the same patch, the proposed unit accepted, with no undone rule fix to put back.
    const parts: ReadonlyArray<ActPart> = [
      ActPart.make({ patch: { kind: "Accept", column: "unit", lift: false }, rows: group.rowIds })
    ]
    expect(act.parts).toEqual(parts)
    // The caller's decisions are the caller's: the region handed the state on and wrote nothing itself.
    expect(at.registry.get(at.held)).toBe(start)
    expect(at.registry.get(at.region.input.decisions)).toBe(start)
    expect(at.told).toHaveLength(1)
  })

  it("hands on one group act for the safe rows of a kind and leaves its guess undecided", () => {
    const kind = ProblemKind.make({ id: "unit", label: "Unit", tone: "Decision", fixable: true })
    const proposal: {
      (line: number, column: string, confidence: "High" | "Low"): (id: string) => ReviewRow
      (id: string, line: number, column: string, confidence: "High" | "Low"): ReviewRow
    } = dual(4, (id: string, line: number, column: string, confidence: "High" | "Low"): ReviewRow => {
      const fix = Fix.make({
        kind: kind.id,
        column,
        to: "after",
        by: O.some(confidence === "High" ? "Rule" : "Model"),
        confidence: O.some(confidence),
        why: Why.make({ basis: "The fixture offers an answer." })
      })
      return ReviewRow.make({
        id,
        line,
        cells: { name: id, unit: "before", cost: "before" },
        applied: confidence === "High" ? [fix] : [],
        standing: ReviewRow.standingOf(
          Problem.makeOption({ kind: kind.id, answer: { kind: "Fix", column: O.some(column), fix: fix } })
        )
      })
    })
    const at = onPage({
      kinds: [kind],
      rows: [
        proposal("safe-unit", 2, "unit", "High"),
        proposal("guess", 3, "unit", "Low"),
        proposal("safe-cost", 4, "cost", "High")
      ]
    })
    const heading = A.findFirst(at.registry.get(at.grid.entries), Entry.guards.Kind)
    assertTrue(O.isSome(heading))
    expect(heading.value.rowIds).toEqual(["safe-unit", "guess", "safe-cost"])
    expect(heading.value.safe).toEqual(["safe-unit", "safe-cost"])
    at.regionTable.groupActions.acceptRows(heading.value.safe)
    expect(at.acts).toHaveLength(1)
    expect(at.acts[0]).toMatchObject({
      type: "Group",
      count: 2,
      parts: [
        { patch: { kind: "Accept", column: "unit", lift: true }, rows: ["safe-unit"] },
        { patch: { kind: "Accept", column: "cost", lift: true }, rows: ["safe-cost"] }
      ]
    })
    expect(HashMap.has(at.registry.get(at.held).decisions, "guess")).toBe(false)
  })

  it("hands an edit on once, as one row act with the row's whole decision", () => {
    const at = onPage(startWorld)
    const row = eachGroup(at).rowIds[0]
    assertDefined(row)

    at.regionTable.run(Action.cases.Edit.make({ rowId: row, column: "unit", value: "pcs" }), O.some(row))

    expect(at.acts).toHaveLength(1)
    const act = at.acts[0]
    assertDefined(act)
    assertTrue(Act.guards.Row(act))
    expect(act.row).toBe(row)
    expect(act.label).toBe("Value changed")
    expect(act.decision.edits).toEqual({ unit: "pcs" })
    expect(HashMap.get(at.registry.get(at.held).decisions, row)).toEqual(O.some(act.decision))
  })

  it("makes a new step for every press, and hands on no act for an undo, a redo or a press that changes nothing", () => {
    const at = onPage(startWorld)
    const group = eachGroup(at)
    const [first, second] = group.rowIds
    assertDefined(first)
    assertDefined(second)

    at.regionTable.run(Action.cases.Accept.make({ rowIds: [first] }), O.some(first))
    at.regionTable.run(Action.cases.Accept.make({ rowIds: [second] }), O.some(second))
    expect(A.map(at.acts, (act) => act.type)).toEqual(["Row", "Row"])
    expect(A.dedupe(A.map(at.acts, (act) => act.step))).toHaveLength(2)

    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    at.regionTable.run(Action.cases.Redo.make({}), O.none())
    at.regionTable.run(Action.cases.PutBack.make({ rowId: first }), O.some(first))
    expect(at.acts).toHaveLength(2)
    // The state still went to whoever keeps it: the two accepts, the undo and the redo.
    expect(at.told).toHaveLength(4)
  })
})

describe('what "Put back" says', () => {
  /** A region with the first row that asks which of two copies to keep, its rival, and the presses on them. */
  const withRivals = Effect.fnUntraced(function* (given: Pick<Parameters<typeof world>[0], "keeps">): Effect.fn.Return<
    {
      readonly at: ReturnType<typeof onPage>
      readonly copy: ReviewRow
      readonly twin: ReviewRow
      readonly leaveOut: (row: ReviewRow) => void
      readonly putBack: (row: ReviewRow) => void
      readonly said: () => string
      readonly standing: (row: ReviewRow) => O.Option<RowView["status"]>
    },
    Cause.NoSuchElementError
  > {
    const at = onPage({ ...startWorld, ...given })
    const copy = yield* Effect.fromOption(
      A.findFirst(at.rows, (row) => O.exists(ReviewRow.problemOf(row), ({ kind }) => kind === "copy"))
    )
    const rival = yield* ReviewRow.problemOf(copy).pipe(O.flatMap(Problem.firstRivalOf(copy.id)), Effect.fromOption)
    const twin = yield* Effect.fromOption(A.findFirst(at.rows, (row) => row.id === rival))
    return {
      at,
      copy,
      twin,
      leaveOut: ({ id }) => at.regionTable.run(Action.cases.LeaveOut.make({ rowIds: [id] }), O.some(id)),
      putBack: ({ id }) => at.regionTable.run(Action.cases.PutBack.make({ rowId: id }), O.some(id)),
      said: () => at.registry.get(at.region.ui).said,
      standing: ({ id }) =>
        A.findFirst(at.registry.get(at.region.views), (view) => view.row.id === id).pipe(O.map((view) => view.status))
    }
  })

  it.effect(
    "is that the row stays out, and why, where its rival was kept, and that it is back where it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const { at, copy, leaveOut, putBack, said, standing, twin } = yield* withRivals({})
      at.regionTable.run(Action.cases.Keep.make({ rowId: copy.id }), O.some(copy.id))
      leaveOut(copy)
      leaveOut(twin)
      putBack(copy)
      expect(said()).toBe("Row put back")
      expect(standing(copy)).toEqual(O.some("Ready"))

      putBack(twin)
      expect(standing(twin)).toEqual(O.some("Out"))
      const kept = ReviewRow.nameOf(copy)
      expect(said()).toBe(`Row ${ReviewRow.nameOf(twin)} stays out. Row ${kept} was kept, so this row is left out.`)
    })
  )

  it.effect(
    "is nothing until the decision has arrived, and never replaces the message of a newer press",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const { at, copy, leaveOut, putBack, said, twin } = yield* withRivals({ keeps: false })
      const undecided = at.registry.get(at.held)
      leaveOut(copy)
      const [left] = at.told
      assertDefined(left)
      at.registry.set(at.held, left)

      putBack(copy)
      expect(said()).toBe("")
      at.registry.set(at.held, undecided)
      expect(said()).toBe("Row put back")

      at.registry.set(at.held, left)
      putBack(copy)
      leaveOut(twin)
      at.registry.set(at.held, undecided)
      expect(said()).toBe("1 row left out")
    })
  )
})

describe("the review grid's atoms", () => {
  /** A frame 400 px tall, scrolled where the test says, that tells the list when it is scrolled. */
  const framed = () => {
    const heard: Array<EventListener> = []
    const frame = {
      offsetWidth: 1000,
      offsetHeight: 400,
      scrollTop: 0,
      scrollLeft: 0,
      scrollHeight: 100000,
      clientHeight: 400,
      ownerDocument: { defaultView: { setTimeout: () => 0, clearTimeout: () => undefined } },
      addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === "scroll" && typeof listener === "function") heard.push(listener)
      },
      removeEventListener: () => undefined,
      scrollTo: () => undefined
    } satisfies Pick<
      HTMLDivElement,
      | "offsetWidth"
      | "offsetHeight"
      | "scrollTop"
      | "scrollLeft"
      | "scrollHeight"
      | "clientHeight"
      | "addEventListener"
      | "removeEventListener"
      | "scrollTo"
    > & { readonly ownerDocument: { readonly defaultView: Pick<Window, "setTimeout" | "clearTimeout"> } }
    return {
      frame,
      scrollTo: (top: number) => {
        frame.scrollTop = top
        for (const listener of heard) listener(new Event("scroll"))
      }
    }
  }

  /** The grid's own virtual list, given its frame as the grid's draw gives it one, and never drawn again. */
  const listed = (at: ReturnType<typeof world>) => {
    const { frame, scrollTo } = framed()
    at.grid.frame(
      unsafeAssert<HTMLDivElement>(
        frame,
        "This fixture implements the scroll, size and event operations used by the virtualizer; TypeScript requires unrelated HTMLDivElement members."
      )
    )
    return { virtual: at.grid.list, scrollTo }
  }

  const leadable = (line: Atom.Type<ReturnType<typeof world>["grid"]["entries"]>[number]) =>
    Entry.guards.Group(line) && !line.applied && O.isNone(choicesOf(line.group))

  it("keeps the columns' parts while a decision changes no width, so the rows drawn are not drawn again", () => {
    const at = onPage(startWorld)
    at.release.push(at.registry.mount(at.grid.parts), at.registry.mount(at.grid.plan))
    const parts = at.registry.get(at.grid.parts)
    const plan = at.registry.get(at.grid.plan)
    const row = A.findFirst(at.registry.get(at.region.list), (view) => view.status === "Needs")
    assertTrue(O.isSome(row), "expected a present test value")
    at.regionTable.actions.leaveOut(row.value.row.id)
    expect(at.told).toHaveLength(1)
    expect(at.registry.get(at.grid.parts)).toBe(parts)
    expect(at.registry.get(at.grid.plan)).toBe(plan)
    at.regionTable.run(Action.cases.Undo.make({}), O.none())
    expect(at.registry.get(at.grid.parts)).toBe(parts)
    // A new width is a new plan: the table's room changed.
    at.region.change(() => ({ picked: O.some("All") }))
    expect(at.registry.get(at.grid.parts)).not.toBe(parts)
  })

  it("names the lead from the lines in view, and follows the list, the lines and what the person may do", () => {
    const at = onPage(startWorld)
    at.release.push(at.registry.mount(at.grid.lead), at.registry.mount(at.grid.leadInView))
    // Before the list has a frame nothing is in view, and nothing leads.
    expect(at.registry.get(at.grid.lead)).toEqual(O.none())

    const { scrollTo, virtual } = listed(at)
    const lines = () => at.registry.get(at.grid.entries)
    const groupsAt = () => A.filter(lines(), leadable)
    const first = groupsAt()[0]
    assertDefined(first)
    assertTrue(Entry.guards.Group(first), "the fixture has a rule group waiting")
    // The first rule group waiting is in view: its accept is the screen's filled button, and Import waits.
    expect(at.registry.get(at.grid.lead)).toEqual(O.some(first.group.id))
    expect(at.registry.get(at.grid.leadInView)).toBe(true)

    // Scrolled far past every heading, nothing in view can lead: the role goes back to Import.
    scrollTo(60000)
    expect(O.map(at.registry.get(at.grid.seen), (seen) => seen.startIndex > 20)).toEqual(O.some(true))
    const far = at.registry.get(at.grid.seen)
    const inView = O.match(far, {
      onNone: A.empty,
      onSome: (seen) => A.take(A.drop(lines(), seen.startIndex), seen.endIndex - seen.startIndex + 1)
    })
    expect(at.registry.get(at.grid.lead)).toEqual(
      A.findFirst(inView, leadable).pipe(
        O.filter(Entry.guards.Group),
        O.map((line) => line.group.id)
      )
    )
    scrollTo(0)
    expect(at.registry.get(at.grid.lead)).toEqual(O.some(first.group.id))

    // The group is accepted: the lines are fewer, and the list is not drawn again (it says nothing of a range that
    // changes because the number of lines did). The lead is the next group in view all the same.
    const before = lines().length
    at.regionTable.groupActions.accept(first.group.id)
    expect(lines().length).toBeLessThan(before)
    const next = A.head(groupsAt())
    assertTrue(O.isSome(next), "expected a present test value")
    expect(at.registry.get(at.grid.lead)).toEqual(
      next.pipe(
        O.filter(Entry.guards.Group),
        O.map((line) => line.group.id)
      )
    )
    expect(virtual.options.count).toBe(lines().length)

    // While the confirm step is open its own button is the filled one; someone only looking is offered none.
    at.region.change(() => ({ confirmOpen: true }))
    expect(at.registry.get(at.grid.leadInView)).toBe(false)
    at.region.change(() => ({ confirmOpen: false }))
    expect(at.registry.get(at.grid.leadInView)).toBe(true)
    at.registry.set(at.readOnly, true)
    expect(at.registry.get(at.grid.leadInView)).toBe(false)
    at.registry.set(at.readOnly, false)
    // On another tab no heading leads.
    at.region.change(() => ({ picked: O.some("All") }))
    expect(at.registry.get(at.grid.lead)).toEqual(O.none())
  })

  it("gives the virtual list its lines' number in the decision that changes them, so no read of the view writes it", () => {
    const at = onPage(startWorld)
    const { virtual } = listed(at)
    // Nothing mounts the lead or the lines drawn: the reads below are the first to ask since the decision.
    const lines = () => at.registry.get(at.grid.entries)
    const found = A.findFirst(lines(), leadable)
    assertTrue(O.isSome(found), "expected a present test value")
    const first = found.value
    assertDefined(first)
    assertTrue(Entry.guards.Group(first), "the fixture has a rule group waiting")
    const setOptions = vi.spyOn(virtual, "setOptions")
    const before = lines().length

    at.regionTable.groupActions.accept(first.group.id)
    // Given the new number in the decision itself, before anything read what is in view.
    expect(setOptions).toHaveBeenCalled()
    expect(lines().length).toBeLessThan(before)
    expect(virtual.options.count).toBe(lines().length)

    setOptions.mockClear()
    const options = virtual.options
    at.registry.get(at.grid.leadInView)
    at.registry.get(at.grid.seen)
    const drawn = at.registry.get(at.grid.drawn)
    expect(setOptions).not.toHaveBeenCalled()
    expect(virtual.options).toBe(options)
    // What is read is of these lines: the lead is the first rule group in view among them, and every line drawn is one.
    const next = A.findFirst(lines(), leadable)
    expect(at.registry.get(at.grid.lead)).toEqual(
      next.pipe(
        O.filter(Entry.guards.Group),
        O.map((line) => line.group.id)
      )
    )
    expect(drawn.items.length).toBeGreaterThan(0)
    expect(A.every(drawn.items, (item) => item.index < lines().length)).toBe(true)
    setOptions.mockRestore()
  })

  it("says why under Left out as under All, and gives a row left out for a kept row room for its two answers", () => {
    const at = onPage(startWorld)
    at.release.push(at.registry.mount(at.grid.parts), at.registry.mount(at.grid.actionsWidth))
    const shown = () => {
      const parts = at.registry.get(at.grid.parts)
      return A.map([...parts.columns, ...parts.under, ...parts.folded], (column) => column.id)
    }
    const ready = A.findFirst(at.registry.get(at.region.views), (view) => view.status === "Ready")
    assertTrue(O.isSome(ready), "expected a present test value")
    at.regionTable.actions.leaveOut(ready.value.row.id)
    at.region.change(() => ({ picked: O.some("Out") }))
    expect(A.map(at.registry.get(at.region.list), (view) => view.status)).toEqual(["Out"])
    // A row the person left out: the Reason column is there, and "Put back" needs only the quiet width.
    expect(shown()).toContain(reasonColumn.id)
    const quiet = at.registry.get(at.grid.actionsWidth)
    // A row left out for a kept row: its two answers ("see row N", the question's own typing button) take more.
    const asks = A.findFirst(at.registry.get(at.region.views), (view) =>
      O.exists(RowView.openProblem(view), (problem) => O.isSome(problem.rivals))
    )
    assertTrue(O.isSome(asks), "expected a present test value")
    at.regionTable.actions.keep(asks.value.row.id)
    expect(A.map(at.registry.get(at.region.list), (view) => view.status)).toEqual(["Out", "Out"])
    expect(A.filter(at.registry.get(at.region.list), (view) => O.isSome(RowView.rivalOf(view))).length).toBe(1)
    expect(shown()).toContain(reasonColumn.id)
    expect(at.registry.get(at.grid.actionsWidth)).toBeGreaterThan(quiet)
  })

  it("remeasures changed line signatures and resets scroll only for a changed first key and a larger length change", () => {
    const row: {
      (line: number, name: string): (id: string) => ReviewRow
      (id: string, line: number, name: string): ReviewRow
    } = dual(3, (id: string, line: number, name: string): ReviewRow => ReviewRow.make({ id, line, cells: { name } }))
    const first = row("first", 2, "first")
    const second = row("second", 3, "second")
    const third = row("third", 4, "third")
    const fourth = row("fourth", 5, "fourth")
    const at = onPage({ kinds: [], rows: [first, second] })
    at.release.push(at.registry.mount(at.grid.measured), at.registry.mount(at.grid.top))
    const revisions = () => [at.registry.get(at.grid.measured), at.registry.get(at.grid.top)]
    expect(revisions()).toEqual([0, 0])

    at.registry.set(at.rowSource, [row("first", 2, "Edited"), second])
    expect(revisions()).toEqual([0, 0])

    at.registry.set(at.rowSource, [first, second, third, fourth])
    expect(revisions()).toEqual([1, 0])

    at.registry.set(at.rowSource, [second, third, fourth])
    expect(revisions()).toEqual([2, 0])

    at.registry.set(at.rowSource, [fourth])
    expect(revisions()).toEqual([3, 1])
  })

  it("carries the same group heading across rows and past a detail line", () => {
    const at = onPage(startWorld)
    const group = firstGroup(at)
    const [first, second] = group.rowIds
    assertDefined(first)
    assertDefined(second)
    const views = at.registry.get(at.region.views)
    const standalone = A.findFirst(views, (view) => view.status === "Ready")
    const firstView = A.findFirst(views, (view) => view.row.id === first)
    const secondView = A.findFirst(views, (view) => view.row.id === second)
    assertTrue(O.isSome(standalone))
    assertTrue(O.isSome(firstView))
    assertTrue(O.isSome(secondView))
    const kinds = at.registry.get(at.region.input.problemKinds)
    const [firstKind, nextKind] = kinds
    assertDefined(firstKind)
    assertDefined(nextKind)
    const heading = Entry.cases.Kind.make({ kind: firstKind, rowIds: group.rowIds, safe: [], collapsed: false })
    const next = Entry.cases.Kind.make({ ...heading, kind: nextKind })
    const lines = Atom.make<ReadonlyArray<Entry>>([
      Entry.cases.Row.make({ view: standalone.value }),
      heading,
      Entry.cases.Group.make({ group, applied: false }),
      Entry.cases.Row.make({ view: firstView.value }),
      Entry.cases.Row.make({ view: secondView.value }),
      Entry.cases.Rest.make({ count: 1 }),
      Entry.cases.Row.make({ view: standalone.value }),
      next,
      Entry.cases.Row.make({ view: standalone.value })
    ])
    const grid = at.registry.get(
      gridAtom({
        region: { ...at.region, gridRoom: Atom.make(200) },
        table: { ...at.regionTable, lines }
      })
    )
    grid.toggle(second)
    const headings = at.registry.get(grid.headings)
    const grouped = O.some({ group: O.some(group), sectioned: true })
    expect(headings).toEqual([
      O.some({ group: O.none(), sectioned: false }),
      O.none(),
      O.none(),
      grouped,
      grouped,
      O.none(),
      O.none(),
      grouped,
      O.none(),
      O.some({ group: O.none(), sectioned: true })
    ])
    expect(headings[3]).toBe(headings[4])
    expect(headings[4]).toBe(headings[7])
  })

  it("scrolls the list to the row the region asks to see, with one function for the grid's life", () => {
    const at = onPage(startWorld)
    const { virtual } = listed(at)
    const asked: Array<number> = []
    virtual.scrollToIndex = (index) => {
      asked.push(index)
    }
    at.release.push(at.registry.subscribe(at.region.reveal, at.grid.bring))
    const entries = at.registry.get(at.grid.entries)
    const group = firstGroup(at)
    const rowId = group.rowIds[0]
    assertDefined(rowId)
    const heading = A.findFirstIndex(entries, (entry) => Entry.guards.Group(entry) && entry.group.id === group.id)
    assertTrue(O.isSome(heading))
    const index = heading.value + 1
    const next = entries[index]
    assertDefined(next)
    assertTrue(Entry.guards.Row(next))
    expect(next.view.row.id).toBe(rowId)
    at.registry.set(at.region.reveal, O.some({ rowId, n: 1 }))
    expect(asked).toEqual([index])
    at.registry.set(at.region.reveal, O.some({ rowId, n: 2 }))
    expect(asked).toEqual([index, index])
    // A row that is not among the lines is not scrolled to.
    at.registry.set(at.region.reveal, O.some({ rowId: "no-such-row", n: 3 }))
    expect(asked).toEqual([index, index])
  })
})
