/**
 * What a refresh brings back. The rules that would hurt if wrong: progress saved for one person in one organization is
 * never read for anyone else; the decisions and the undo history come back exactly as they were left; a draft that no
 * longer decodes is never shown half; and what this browser kept before the atoms kept it is still read.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Logger from "effect/Logger"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import type { KeyValueStoreError } from "effect/persistence/KeyValueStore"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { localStore } from "@beep/browser/Storage"
import { throwInTest } from "@beep/test-throw"

import { act } from "@inventory/review/Draft/Act.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { density } from "@inventory/review/Grid/Density.atoms"
import { storedJson } from "@inventory/review/Kept/Kept.browser"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import {
  FileNotKept,
  dropFile,
  loadFile,
  loadFileForResume,
  saveFile
} from "@inventory/review/SavedProgress/SavedFile.browser"
import { fileKeepingOf, fileNotKeptOf, progressOf } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import {
  keepFailed,
  keeping,
  progressKey,
  restoredReview,
  storedReview
} from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressWith } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"
import { StoredReview } from "@inventory/review/SavedProgress/values/StoredReview.value"
import { StorageTwin } from "@inventory/ui/StorageTwin"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

// The browser's storage, which outlives a refresh. `refuse` makes it a full disk: every write throws.
const browser = vi.hoisted(() => {
  const items: Record<string, string> = {}
  const state = { items, refuse: false, calls: 0 }
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (key: string) => {
          state.calls += 1
          return StorageTwin.getItem(state.items, key)
        },
        setItem: (key: string, value: string) => {
          state.calls += 1
          if (state.refuse) throwInTest(new Error("QuotaExceededError"))
          state.items[key] = value
        },
        removeItem: (key: string) => {
          state.calls += 1
          delete state.items[key]
        }
      }
    }
  })
  return state
})

/** A test's pages share one scheduler, and a disposed page loses its queued work. */
const testPages = () => {
  const tasks = MutableHashSet.empty<() => void>()
  const page = Effect.acquireRelease(
    Effect.sync(() => {
      const pending = MutableHashSet.empty<() => void>()
      const registry = AtomRegistry.make({
        defaultIdleTTL: 400,
        scheduleTask: (task) => {
          const run = () => {
            MutableHashSet.remove(pending, run)
            MutableHashSet.remove(tasks, run)
            task()
          }
          MutableHashSet.add(pending, run)
          MutableHashSet.add(tasks, run)
          return () => {
            MutableHashSet.remove(pending, run)
            MutableHashSet.remove(tasks, run)
          }
        }
      })
      return { registry, pending }
    }),
    ({ registry, pending }) =>
      Effect.sync(() => {
        registry.dispose()
        for (const task of pending) MutableHashSet.remove(tasks, task)
        MutableHashSet.clear(pending)
      })
  ).pipe(Effect.map(({ registry }) => registry))
  const settle = Effect.sync(() => {
    for (const task of tasks) task()
  })
  return { page, settle }
}
const fresh = Effect.sync(() => {
  browser.items = {}
  browser.refuse = false
  browser.calls = 0
})

const progress = (step: string): SavedProgress =>
  SavedProgress.make({
    version: 1,
    step,
    file: O.some(
      StoredFile.make({
        name: "items.csv",
        size: ByteSize.bytes(1797),
        lastModified: DateTime.makeUnsafe(1_763_000_000_000),
        sheet: O.none()
      })
    ),
    review: O.some(
      StoredReview.make({ decisions: { "row-9": ReviewDecision.make({ edits: { qty: "2000" } }) }, undo: [] })
    ),
    decided: 1,
    needed: 4,
    savedAt: DateTime.makeUnsafe("2026-11-17T12:00:00.000Z")
  })

class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, memberId: S.String, screen: S.String })
) {}

describe("saved progress", () => {
  it.effect(
    "decodes old progress with every row ticked and round-trips unticked rows by fix group",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old: SavedProgress.Encoded = {
        version: 1,
        step: "review",
        file: null,
        review: null,
        decided: 0,
        needed: 3,
        savedAt: "2026-11-29T12:00:00.000Z"
      }
      const decoded = yield* SavedProgress.decodeEffect(old)
      expect(decoded.unticked).toEqual({})

      const unticked = { "unit:each": ["row-1", "row-3"], "cost:30.46": ["row-2"] }
      const withTicks = SavedProgress.make(Struct.assign(decoded, { unticked }))
      const text = yield* SavedProgress.FromJson.encodeEffect(withTicks)
      const read = yield* SavedProgress.FromJson.decodeEffect(text)
      expect(read).toEqual(withTicks)
      expect(read.unticked).toEqual(unticked)
    })
  )

  it.prop(
    "gives two different people, organizations or screens two different keys",
    { a: Scope, b: Scope },
    ({ a, b }) => {
      const same = a.organizationId === b.organizationId && a.memberId === b.memberId && a.screen === b.screen
      expect(progressKey(a) === progressKey(b)).toBe(same)
    }
  )

  it.effect(
    "never reads one member's progress for another member or another organization, and a clear leaves nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      const dana = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
      // Written with nobody reading it, as a Confirm or a decision made outside any screen writes it.
      const first = yield* page
      first.set(progressOf(O.some(dana)), O.some(progress("review")))
      yield* settle
      expect(R.keys(browser.items)).toEqual([progressKey(dana)])
      const next = yield* page
      expect(O.map(next.get(progressOf(O.some(dana))), (kept) => kept.step)).toEqual(O.some("review"))
      expect(next.get(progressOf(O.some({ ...dana, memberId: "mem_marcus" })))).toEqual(O.none())
      expect(next.get(progressOf(O.some({ ...dana, organizationId: "org_northline" })))).toEqual(O.none())
      yield* settle
      // Looking at somebody's progress that is not there writes nothing under their key.
      expect(R.keys(browser.items)).toEqual([progressKey(dana)])
      next.set(progressOf(O.some(dana)), O.none())
      yield* settle
      expect(R.keys(browser.items)).toEqual([])
      expect((yield* page).get(progressOf(O.some(dana)))).toEqual(O.none())
    }, Effect.scoped)
  )

  it.prop("escapes separators and literal percent escapes in scope keys", { scope: Scope }, ({ scope }) => {
    const left = { ...scope, organizationId: `${scope.organizationId}:`, memberId: scope.memberId }
    const right = { ...scope, memberId: `:${scope.memberId}` }
    expect(progressKey(left)).not.toBe(progressKey(right))
    expect(progressKey(left)).not.toBe(progressKey({ ...left, organizationId: `${scope.organizationId}%3A` }))
  })

  it.effect(
    "reads a version-one draft with undo saved before redo existed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      const scope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
      browser.items["progress:v1:org_prairie:mem_dana:import"] =
        '{"version":1,"step":"review","file":null,"review":{"decisions":{"row-148":{"accepted":["sku"]}},"undo":[{"label":"1 fix accepted","before":[["row-148",null]],"focus":"row-148"}]},"decided":1,"needed":0,"savedAt":"2026-11-19T02:14:56.999Z"}'
      const here = yield* page
      const read = here.get(progressOf(O.some(scope)))
      yield* settle
      assertTrue(O.isSome(read), "Expected progress at the literal version-one key")
      const review = read.value.review
      assertTrue(O.isSome(review), "Expected a restored draft")
      const state = restoredReview(review.value)
      expect(O.map(HashMap.get(state.decisions, "row-148"), (decision) => decision.accepted)).toEqual(O.some(["sku"]))
      expect(A.map(state.undo, (step) => [step.label, step.focus])).toEqual([["1 fix accepted", O.some("row-148")]])
      expect(state.redo).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "writes nothing until a scope is present",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      const here = yield* page
      const unresolved = progressOf(O.none())
      here.set(unresolved, O.some(progress("review")))
      yield* settle
      expect(here.get(unresolved)).toEqual(O.none())
      yield* settle
      expect(browser.calls).toBe(0)
    }, Effect.scoped)
  )

  it.effect(
    "keeps the file and the draft through successive partial saves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      const here = yield* page
      const scope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
      const at = progressOf(O.some(scope))
      const { file, review } = progress("review")
      const now = yield* DateTime.now
      here.update(at, (before) => progressWith({ before, change: { file, review, step: "review" }, now }))
      here.update(at, (before) => progressWith({ before, change: { decided: 2 }, now }))
      here.update(at, (before) => progressWith({ before, change: { needed: 4 }, now }))
      yield* settle
      const text = browser.items[progressKey(scope)]
      assertDefined(text)
      const saved = yield* SavedProgress.FromJson.decodeEffect(text)
      expect([saved.step, saved.file, saved.review, saved.decided, saved.needed]).toEqual([
        "review",
        file,
        review,
        2,
        4
      ])
    }, Effect.scoped)
  )

  it.effect(
    "does not offer a stored draft that no longer decodes, and the next write replaces it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      const scope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
      browser.items[progressKey(scope)] = '{"version":0,"step":"review"}'
      const first = yield* page
      expect(first.get(progressOf(O.some(scope)))).toEqual(O.none())
      first.set(progressOf(O.some(scope)), O.some(progress("match")))
      yield* settle
      expect(O.map((yield* page).get(progressOf(O.some(scope))), (kept) => kept.step)).toEqual(O.some("match"))
    }, Effect.scoped)
  )

  it.effect(
    "holds progress for the visit and warns without logging the draft or its key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      const log = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(console, "log").mockImplementation(() => {})),
        (log) => Effect.sync(() => log.mockRestore())
      )
      yield* fresh
      browser.refuse = true
      const scope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
      const here = yield* page
      here.mount(progressOf(O.some(scope)))
      here.set(progressOf(O.some(scope)), O.some(progress("review")))
      yield* settle
      expect(O.map(here.get(progressOf(O.some(scope))), (kept) => kept.step)).toEqual(O.some("review"))
      expect(R.keys(browser.items)).toEqual([])
      const warnings = A.filter(log.mock.calls, ([level]) => Str.includes("WARN")(String(level)))
      expect(warnings.length).toBeGreaterThan(0)
      for (const warning of warnings) expect(A.drop(warning, 1)).toEqual(["The browser would not save review progress"])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the row height, and reads the bare word an older page of the app kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof Effect.scope>> {
      const { page, settle } = testPages()
      yield* fresh
      browser.items["review-density"] = "comfortable"
      const first = yield* page
      expect(first.get(density)).toBe("Comfortable")
      first.set(density, "Compact")
      yield* settle
      expect((yield* page).get(density)).toBe("Compact")
      // With nothing kept it is Compact, and reading it keeps that.
      yield* fresh
      expect((yield* page).get(density)).toBe("Compact")
    }, Effect.scoped)
  )

  it.effect(
    "normalizes only bare legacy words when reading stored text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, KeyValueStoreError> {
      yield* fresh
      const storage = localStore()
      assertTrue(O.isSome(storage), "Expected the browser's test storage")
      browser.items = {
        bare: "comfortable",
        quoted: '"compact"',
        nil: "null",
        yes: "true",
        no: "false",
        malformed: "not json"
      }
      const read = (key: string) => storedJson(key)(storage.value)
      const normalized = yield* Effect.forEach(["bare", "quoted", "nil", "yes", "no", "malformed", "missing"], read, {
        concurrency: 1
      })
      expect(normalized).toEqual(['"comfortable"', '"compact"', "null", "true", "false", "not json", undefined])
    })
  )

  // Rows with a problem in one column; the person types values and leaves rows out in any order.
  const rows: ReadonlyArray<ReviewRow> = A.makeBy(6, (i) =>
    ReviewRow.make({
      id: `row-${i + 2}`,
      line: i + 2,
      cells: { name: `Item ${i}`, qty: "" },
      standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "blank", answer: { kind: "Type", column: "qty" } })))
    })
  )
  class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
    S.Struct({
      row: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })),
      leaveOut: S.Boolean,
      value: S.String.check(S.isMaxLength(12))
    })
  ) {}

  it.effect.prop(
    "brings back every decision and the whole undo and redo history after a trip through storage",
    {
      steps: S.Array(Step).check(S.isMaxLength(12)),
      undos: S.Int.check(S.isBetween({ minimum: 0, maximum: 3 }))
    },
    Effect.fnUntraced(function* ({ steps, undos }): Effect.fn.Return<void, S.SchemaError> {
      const press: {
        (action: Action): (state: ReviewState) => ReviewState
        (state: ReviewState, action: Action): ReviewState
      } = dual(
        2,
        (state: ReviewState, action: Action) =>
          act({
            columns: reviewColumns,
            recheck: O.none(),
            fixable: fixableBy([]),
            rejects: false,
            rows,
            state,
            action
          }).state
      )
      const written = A.reduce(steps, ReviewState.empty, (state, step) => {
        const row = rows[step.row]
        assertDefined(row)
        const action = step.leaveOut
          ? Action.cases.LeaveOut.make({ rowIds: [row.id] })
          : Action.cases.Edit.make({ rowId: row.id, column: "qty", value: step.value })
        return press(state, action)
      })
      const undone = A.reduce(undos === 0 ? [] : A.makeBy(undos, () => Action.cases.Undo.make({})), written, press)
      // And one redo, so the redo history makes the trip too.
      const state = undos > 1 ? press(undone, Action.cases.Redo.make({})) : undone
      // What a refresh does: the decisions handed out, kept as JSON text, decoded and handed back.
      const text = yield* StoredReview.FromJson.encodeEffect(storedReview(state))
      const stored = yield* StoredReview.FromJson.decodeEffect(text)
      const back = restoredReview(stored)
      const plainOf = (decisions: ReviewState["decisions"]) => R.fromEntries(decisions)
      const history = (of: ReviewState) =>
        A.map(of.undo, (step) => [step.label, R.fromEntries(step.before), step.focus])
      expect(plainOf(back.decisions)).toEqual(plainOf(state.decisions))
      expect(history(back)).toEqual(history(state))
      const redoHistory = (of: ReviewState) =>
        A.map(of.redo, (step) => [step.label, R.fromEntries(step.before), step.focus])
      expect(redoHistory(back)).toEqual(redoHistory(state))
      // Undo after the refresh takes back the same step it would have taken before it.
      if (A.isReadonlyArrayNonEmpty(state.undo)) {
        expect(
          plainOf(
            act({
              columns: reviewColumns,
              recheck: O.none(),
              fixable: fixableBy([]),
              rejects: false,
              rows,
              state: back,
              action: Action.cases.Undo.make({})
            }).state.decisions
          )
        ).toEqual(
          plainOf(
            act({
              columns: reviewColumns,
              recheck: O.none(),
              fixable: fixableBy([]),
              rejects: false,
              rows,
              state,
              action: Action.cases.Undo.make({})
            }).state.decisions
          )
        )
      }
    })
  )
})

// A request can finish before the transaction commits. Writes become readable only on commit.
const indexedFiles = (refused: boolean) => {
  const records: Record<string, unknown> = {}
  const opening: Array<() => void> = []
  const transactions: Array<{ readonly commit: () => void; readonly abort: () => void; readonly error: () => void }> =
    []
  const modes: Array<IDBTransactionMode> = []
  let storeExists = false
  const db = {
    createObjectStore: (name: string) => {
      expect(name).toBe("files")
      storeExists = true
    },
    close: () => undefined,
    transaction: dual(2, (name: string, mode: IDBTransactionMode) => {
      modes.push(mode)
      expect(name).toBe("files")
      expect(storeExists).toBe(true)
      let write = () => {}
      const tx = {
        oncomplete: () => undefined,
        onabort: () => undefined,
        onerror: () => undefined,
        objectStore: () => ({
          get: (key: string) => ({ result: records[key] }),
          put: (value: unknown, key: string) => {
            if (mode !== "readwrite") return throwInTest(new DOMException("Read-only transaction", "ReadOnlyError"))
            write = () => {
              records[key] = value
            }
            return { result: key }
          },
          delete: (key: string) => {
            if (mode !== "readwrite") return throwInTest(new DOMException("Read-only transaction", "ReadOnlyError"))
            write = () => {
              delete records[key]
            }
            return { result: undefined }
          }
        })
      }
      transactions.push({
        commit: () => {
          write()
          tx.oncomplete()
        },
        abort: () => {
          tx.onabort()
        },
        error: () => {
          tx.onerror()
        }
      })
      return tx
    })
  }
  const factory = {
    open: () => {
      const request = {
        result: db,
        onupgradeneeded: () => undefined,
        onsuccess: () => undefined,
        onerror: () => undefined
      }
      opening.push(() => {
        if (refused) request.onerror()
        else {
          if (!storeExists) request.onupgradeneeded()
          request.onsuccess()
        }
      })
      return request
    }
  }
  const transact = Effect.fnUntraced(function* <A, E>(input: {
    readonly work: Effect.Effect<A, E>
    readonly end: "commit" | "abort" | "error"
  }): Effect.fn.Return<A, E> {
    const fiber = yield* Effect.forkChild(input.work, { startImmediately: true })
    const open = opening.shift()
    assertDefined(open)
    open()
    const transaction = transactions.shift()
    assertDefined(transaction)
    expect(fiber.pollUnsafe()).toBeUndefined()
    transaction[input.end]()
    return yield* Fiber.join(fiber)
  })
  return { factory, records, transact, opening, transactions, modes }
}

describe("the spreadsheet kept in IndexedDB", () => {
  const scope: ProgressScope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }

  it.effect(
    "saves, replaces and drops a file in one scope at transaction completion",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, FileNotKept> {
        const db = indexedFiles(false)
        vi.stubGlobal("indexedDB", db.factory)
        const first = new File(["first"], "first.csv")
        const updated = new File(["second"], "second.csv")
        yield* db.transact({ work: saveFile(scope, first), end: "commit" })
        const loaded = yield* db.transact({ work: loadFile(scope), end: "commit" })
        expect(loaded).toEqual(O.some(first))
        const isolated = yield* db.transact({
          work: loadFile({ ...scope, memberId: "mem_marcus" }),
          end: "commit"
        })
        expect(isolated).toEqual(O.none())
        yield* db.transact({ work: saveFile(scope, updated), end: "commit" })
        const replaced = yield* db.transact({ work: loadFile(scope), end: "commit" })
        expect(replaced).toEqual(O.some(updated))
        yield* db.transact({ work: dropFile(scope), end: "commit" })
        const dropped = yield* db.transact({ work: loadFile(scope), end: "commit" })
        expect(dropped).toEqual(O.none())
        expect(db.modes).toEqual([
          "readwrite",
          "readonly",
          "readonly",
          "readwrite",
          "readonly",
          "readwrite",
          "readonly"
        ])
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "reports an asynchronously refused open without starting a transaction",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<File>> {
        const db = indexedFiles(true)
        vi.stubGlobal("indexedDB", db.factory)
        const fiber = yield* Effect.forkChild(loadFile(scope), { startImmediately: true })
        const open = db.opening.shift()
        assertDefined(open)
        open()
        const failure = yield* fiber.pipe(Fiber.join, Effect.flip)
        expect(failure).toEqual(FileNotKept.make())
        expect(db.transactions).toEqual([])
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  const warnings: Array<unknown> = []
  const logger = Logger.make(({ fiber, logLevel, message }) => {
    if (logLevel !== "Warn") return
    const span = Context.getOption(fiber.context, Tracer.ParentSpan)
    warnings.push({
      message,
      span: span.pipe(
        O.filter((span) => span instanceof Tracer.NativeSpan),
        O.map((span) => span.name)
      )
    })
  })

  layer(Logger.layer([logger]))("the saved file warnings", (it) => {
    it.effect(
      "warns for invalid or refused files and keeps absent and valid files quiet",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void> {
          const db = indexedFiles(false)
          vi.stubGlobal("indexedDB", db.factory)
          const missing = yield* db.transact({ work: loadFileForResume(scope), end: "commit" })
          expect(missing).toEqual(O.none())

          const file = new File(["inventory"], "items.csv")
          db.records[progressKey(scope)] = file
          const valid = yield* db.transact({ work: loadFileForResume(scope), end: "commit" })
          expect(valid).toEqual(O.some(file))
          expect(warnings).toEqual([])

          db.records[progressKey(scope)] = { name: "private value" }
          const invalid = yield* db.transact({ work: loadFileForResume(scope), end: "commit" })
          expect(invalid).toEqual(O.none())
          expect(warnings).toEqual([
            { message: ["The browser kept an invalid file"], span: O.some("savedProgress.loadFile") }
          ])

          const refused = yield* db.transact({ work: loadFileForResume(scope), end: "abort" })
          expect(refused).toEqual(O.none())
          expect(warnings).toEqual([
            { message: ["The browser kept an invalid file"], span: O.some("savedProgress.loadFile") },
            { message: ["The browser would not read the kept file"], span: O.some("savedProgress.loadFileForResume") }
          ])
        },
        Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
      )
    )
  })

  it.effect(
    "keeps the original file when the replacement transaction reports an error",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, void | FileNotKept> {
        const db = indexedFiles(false)
        vi.stubGlobal("indexedDB", db.factory)
        const original = new File(["first"], "first.csv")
        yield* db.transact({ work: saveFile(scope, original), end: "commit" })
        const failure = yield* Effect.flip(
          db.transact({ work: saveFile(scope, new File(["second"], "second.csv")), end: "error" })
        )
        expect(failure).toEqual(FileNotKept.make())
        const loaded = yield* db.transact({ work: loadFile(scope), end: "commit" })
        expect(loaded).toEqual(O.some(original))
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "fails with FileNotKept when storage is absent or a transaction aborts",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, void | FileNotKept | O.Option<File>> {
        vi.stubGlobal("indexedDB", undefined)
        const absent = yield* Effect.flip(loadFile(scope))
        expect(absent).toEqual(FileNotKept.make())
        const db = indexedFiles(false)
        vi.stubGlobal("indexedDB", db.factory)
        const readAborted = yield* Effect.flip(db.transact({ work: loadFile(scope), end: "abort" }))
        expect(readAborted).toEqual(FileNotKept.make())
        const writeAborted = yield* Effect.flip(
          db.transact({
            work: saveFile(scope, new File(["held"], "items.csv")),
            end: "abort"
          })
        )
        expect(writeAborted).toEqual(FileNotKept.make())
        const afterAbort = yield* db.transact({ work: loadFile(scope), end: "commit" })
        expect(afterAbort).toEqual(O.none())
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )
})

// Whether the chosen file was not kept is one atom per progress key (`perKey`), held for the life of the page: the same
// key reads the same atom, so a refusal said beside one file stays until it is let go, and another key starts unsaid.
describe("whether the chosen file was not kept", () => {
  it("is one atom per key, false at first and apart from every other key", () => {
    const registry = AtomRegistry.make()
    const key = progressKey({ organizationId: "org_prairie", memberId: "mem_dana", screen: "import" })
    expect(fileNotKeptOf(key)).toBe(fileNotKeptOf(key))
    expect(registry.get(fileNotKeptOf(key))).toBe(false)
    const save = Symbol("save")
    registry.set(fileKeepingOf(key), keepFailed(save)(keeping(save)))
    expect(registry.get(fileNotKeptOf(key))).toBe(true)
    expect(registry.get(fileNotKeptOf(""))).toBe(false)
    registry.dispose()
  })
})
