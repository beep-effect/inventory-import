/**
 * The Result step's read: the model's counts and every page of its rows once the confirm's items are written, "Writing
 * your items" with no rows while they are being written or the model's wait for them ran out, and the result today's
 * read stored for an import the model has no record of.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import { vi } from "vitest"

import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { writing, written } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  ResultAnswer,
  followAnswerOf,
  resultAnswerOf,
  shownResultOf
} from "@inventory/catalog-web/Result/ResultRead.atoms"
import { shownRowsOf } from "@inventory/catalog-web/Result/ResultStep.atoms"
import { resultTitle } from "@inventory/catalog-web/Result/ResultStep.rules"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { ResultModel } from "../support/resultModel.ts"
import { noModelRecord, resultModelWith } from "../support/resultModel.ts"

const importedAt = DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
const bolt = RowOutcome.cases.Created.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" })
const nut = RowOutcome.cases.Created.make({ rowNumber: 3, part: O.none(), sku: "NUT", name: "Hex nut" })
const screw = RowOutcome.cases.Created.make({ rowNumber: 6, part: O.none(), sku: "SCREW", name: "Wood screw" })
const washer = RowOutcome.cases.Already.make({
  rowNumber: 4,
  part: O.none(),
  sku: "WASHER",
  name: "Washer",
  reason: OutcomeReason.cases.AsWritten.make({ text: "Already stored." })
})
const pin = RowOutcome.cases.NotImported.make({
  rowNumber: 5,
  part: O.none(),
  sku: "PIN",
  name: "Cotter pin",
  reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
  decidedBy: DecidedBy.cases.Nobody.make({})
})

/** What today's read of the import stored: one row created, which none of the model's answers below says. */
const stored = ImportResult.make({
  importedBy: "Dana Whitfield",
  importedAt,
  created: 1,
  updated: 0,
  already: 0,
  notImported: 0,
  takenBack: 0,
  fixed: { rows: 0, cells: 0 },
  rows: [bolt]
})

/** A page on a confirmed import, whose today's read answers `result` and whose model is `model`. */
const resultPage = (input: { readonly model: ResultModel; readonly result: O.Option<ImportResult> }) =>
  registryOnTestClock({
    ...registryStart,
    model: O.some(input.model.client),
    endpoints: {
      imports: { get: () => Effect.succeed(viewAt({ change: 4, status: "Imported", result: input.result })) }
    }
  })

/** The rows of a confirm that created some and found the others already there, as the model counts them. */
const createdAt = (of: { readonly at: DateTime.Utc; readonly rows: ReadonlyArray<RowOutcome> }) =>
  written({
    importedBy: "Dana Whitfield",
    importedAt: of.at,
    created: A.filter(of.rows, RowOutcome.guards.Created).length,
    updated: 0,
    already: A.filter(of.rows, RowOutcome.guards.Already).length,
    notImported: 0,
    takenBack: A.filter(of.rows, RowOutcome.guards.TakenBack).length,
    rows: of.rows.length,
    fixedRows: 0,
    fixedCells: 0
  })

/** A created row as a later confirm of the same import finds it: already there. */
const foundAgain = (row: { readonly rowNumber: number; readonly sku: string; readonly name: string }) =>
  RowOutcome.cases.Already.make({
    rowNumber: row.rowNumber,
    part: O.none(),
    sku: row.sku,
    name: row.name,
    reason: OutcomeReason.cases.AsWritten.make({ text: "Already stored." })
  })

/** An answer the model sent that could not be read. */
const unread = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Error decoding HTTP response", cause: undefined })
})

/** One confirm in an import's history. Only that it is there matters here, not its numbers. */
const confirmEvent = ImportEvent.cases.Confirmed.make({
  batchId: ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c71"),
  by: "Dana Whitfield",
  at: importedAt,
  created: 1,
  updated: 0,
  already: 0,
  notImported: 0
})

/** One take-back in an import's history, as `confirmEvent` is one confirm. */
const tookBackEvent = ImportEvent.cases.TakenBack.make({
  batchId: confirmEvent.batchId,
  by: "Dana Whitfield",
  at: importedAt,
  removed: 1,
  restored: 0,
  kept: 0
})

/** An import's view, confirmed `confirms` times, naming `removable` items that a take-back would remove. */
const viewNaming = (of: { readonly change: number; readonly removable: number; readonly confirms: number }) =>
  viewAt({
    change: of.change,
    status: "Imported",
    history: A.replicate(confirmEvent, of.confirms),
    result: O.some(stored),
    takeBack: TakeBackState.make({
      confirms: [],
      removable: of.removable,
      restorable: 0,
      changed: [],
      changedCount: 0,
      kept: [],
      keptCount: 0
    })
  })

/**
 * The Result step open on a confirmed import, whose view is `first` when it is read first and the next of `later` at
 * each read after, the last one again once they are used up. `reads` counts the reads, and `leave` goes to another step.
 */
const countedPage = Effect.fnUntraced(function* (input: {
  readonly model: ResultModel
  readonly first: ImportView
  readonly later: ReadonlyArray<ImportView>
}): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly reads: MutableRef.MutableRef<number>
    readonly leave: () => void
  },
  never,
  Scope.Scope
> {
  const reads = MutableRef.make(0)
  const views = A.prepend(input.later, input.first)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    model: O.some(input.model.client),
    endpoints: {
      imports: {
        get: () =>
          Effect.suspend(() => {
            const read = MutableRef.getAndUpdate(reads, Num.increment)
            return A.get(views, Num.min(read, views.length - 1)).pipe(Effect.fromOption, Effect.orDie)
          })
      }
    }
  })
  registry.mount(followAnswerOf(importId))
  registry.mount(importViewOf(importId))
  const leave = registry.mount(resultAnswerOf(importId))
  yield* settle
  return { registry, reads, leave }
})

/** How many items the page says a take-back would remove. */
const removableOn = (registry: AtomRegistry.AtomRegistry) =>
  registry.get(importViewOf(importId)).pipe(
    AsyncResult.value,
    O.map(({ takeBack }) => takeBack.removable)
  )

describe("the Result step's read", () => {
  it.effect(
    "makes the model's counts and every page of its rows, in order, into a result that adds up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* resultModelWith({
        counts: Effect.succeed(
          written({
            importedBy: "Dana Whitfield",
            importedAt,
            created: 2,
            updated: 0,
            already: 1,
            notImported: 1,
            takenBack: 0,
            rows: 4,
            fixedRows: 1,
            fixedCells: 2
          })
        ),
        pages: [[bolt, nut], [washer], [pin]]
      })
      // Today's read holds no result: whatever the step shows comes from the model.
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(shownResultOf(importId))
      const answer = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      expect(ResultAnswer.$is("Counted")(answer)).toBe(true)
      const shown = registry.get(shownResultOf(importId))
      assertSome(
        O.map(shown, (result) => ({
          counts: [result.created, result.updated, result.already, result.notImported, result.takenBack],
          fixed: result.fixed,
          rows: result.rows,
          addsUp: ImportResult.is(result)
        })),
        { counts: [2, 0, 1, 1, 0], fixed: { rows: 1, cells: 2 }, rows: [bolt, nut, washer, pin], addsUp: true }
      )
      // Each page asked with the cursor the one before handed out, to the last.
      expect(MutableRef.get(model.asked)).toEqual([O.none(), O.some("1"), O.some("2")])
    })
  )

  it.effect(
    "refuses counts the rows do not add up to, and shows no result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      // The model says two rows were created; its pages hold one.
      const model = yield* resultModelWith({
        counts: Effect.succeed(
          written({
            importedBy: "Dana Whitfield",
            importedAt,
            created: 2,
            updated: 0,
            already: 0,
            notImported: 0,
            takenBack: 0,
            rows: 2,
            fixedRows: 0,
            fixedCells: 0
          })
        ),
        pages: [[bolt]]
      })
      const registry = yield* resultPage({ model, result: O.some(stored) })
      registry.mount(shownResultOf(importId))
      const read = yield* Effect.flip(
        AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      )
      assertTrue(S.isSchemaError(read))
      expect(registry.get(shownResultOf(importId))).toEqual(O.none())
    })
  )

  it.effect(
    "keeps the result today's read stored for an import the model has no record of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const registry = yield* resultPage({ model: yield* noModelRecord, result: O.some(stored) })
      registry.mount(shownResultOf(importId))
      const answer = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      expect(answer).toEqual(ResultAnswer.Stored({ result: O.some(stored) }))
      expect(registry.get(shownResultOf(importId))).toEqual(O.some(stored))
    })
  )

  it.effect(
    "says the items are being written, with who and when and no rows, while the model says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* resultModelWith({
        counts: Effect.succeed(writing({ importedBy: "Dana Whitfield", importedAt })),
        pages: [[bolt]]
      })
      // Today's read already holds a result: while the model says the items are being written, it is not shown.
      const registry = yield* resultPage({ model, result: O.some(stored) })
      registry.mount(importViewOf(importId))
      registry.mount(shownRowsOf(importId))
      const answer = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      yield* settle
      expect(answer).toEqual(ResultAnswer.Writing({ confirmed: O.some({ importedBy: "Dana Whitfield", importedAt }) }))
      expect(registry.get(shownResultOf(importId))).toEqual(O.none())
      expect(registry.get(shownRowsOf(importId))).toEqual([])
      // No page of rows is asked while the items are being written.
      expect(MutableRef.get(model.asked)).toEqual([])
    })
  )

  it.effect(
    "says the items are being written while today's read of a confirmed import has no result, and shows it once stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* noModelRecord
      const result = MutableRef.make(O.none<ImportResult>())
      const registry = yield* registryOnTestClock({
        ...registryStart,
        model: O.some(model.client),
        endpoints: {
          imports: {
            get: () => Effect.sync(() => viewAt({ change: 4, status: "Imported", result: MutableRef.get(result) }))
          }
        }
      })
      registry.mount(shownResultOf(importId))
      const first = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      expect(first).toEqual(ResultAnswer.Writing({ confirmed: O.none() }))
      // A read of the import wrote the confirm: the step asks again by itself and shows what is stored.
      MutableRef.set(result, O.some(stored))
      yield* TestClock.adjust("2 seconds")
      yield* settle
      const second = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId), { suspendOnWaiting: true })
      expect(second).toEqual(ResultAnswer.Stored({ result: O.some(stored) }))
    })
  )

  it.effect(
    "says the items are being written before the model's first answer, when today's read has no result of the confirm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      // The model holds its answer back, as it does until its projection reaches the confirm.
      const model = yield* resultModelWith({ counts: Effect.never, pages: [] })
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(resultAnswerOf(importId))
      const answer = yield* AtomRegistry.getResult(registry, resultAnswerOf(importId))
      expect(answer).toEqual(ResultAnswer.Writing({ confirmed: O.none() }))
    })
  )

  it.effect(
    "shows the second confirm's counts and rows after a reopen, never the first's again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const confirm = MutableRef.make({ rows: [bolt], fixedRows: 0 })
      const model = yield* resultModelWith({
        counts: Effect.sync(() => {
          const { fixedRows, rows } = MutableRef.get(confirm)
          return written({
            importedBy: "Dana Whitfield",
            importedAt,
            created: rows.length,
            updated: 0,
            already: 0,
            notImported: 0,
            takenBack: 0,
            rows: rows.length,
            fixedRows,
            fixedCells: fixedRows
          })
        }),
        // The rows of whichever confirm the model holds when it is asked.
        get pages() {
          return [MutableRef.get(confirm).rows]
        }
      })
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(followAnswerOf(importId))
      registry.mount(importViewOf(importId))
      const seen = MutableRef.make<ReadonlyArray<number>>([])
      // The Result step, drawn from here until it is left: every count of created rows it shows.
      const openResult = () =>
        registry.subscribe(
          shownResultOf(importId),
          (shown) => {
            MutableRef.update(seen, (counts) => [
              ...counts,
              ...shown.pipe(
                O.map((one) => one.created),
                O.toArray
              )
            ])
          },
          { immediate: true }
        )
      const leave = openResult()
      yield* settle
      expect(MutableRef.getAndSet(seen, [])).toEqual([1])
      // Reopened: the page is on Review, and the Result step is no longer drawn.
      registry.set(importViewOf(importId), viewAt({ change: 5, status: "Open" }))
      leave()
      yield* settle
      // The second confirm, learned of from the import's view while the page was on Review.
      MutableRef.set(confirm, { rows: [bolt, nut], fixedRows: 1 })
      registry.set(importViewOf(importId), viewAt({ change: 6, status: "Imported" }))
      openResult()
      yield* settle
      expect(MutableRef.get(seen)).toEqual([2])
    })
  )

  it.effect(
    "asks the model again when the import moved on with the Result step open, as a take-back or another tab moves it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const asked = MutableRef.make(0)
      const model = yield* resultModelWith({
        counts: Effect.sync(() => {
          MutableRef.update(asked, Num.increment)
          return writing({ importedBy: "Dana Whitfield", importedAt })
        }),
        pages: []
      })
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(followAnswerOf(importId))
      registry.mount(resultAnswerOf(importId))
      yield* settle
      const before = MutableRef.get(asked)
      registry.set(importViewOf(importId), viewAt({ change: 5, status: "TakenBack" }))
      yield* settle
      expect(MutableRef.get(asked)).toBe(before + 1)
      registry.set(importViewOf(importId), viewAt({ change: 6, status: "TakenBack" }))
      yield* settle
      expect(MutableRef.get(asked)).toBe(before + 2)
    })
  )

  it.effect(
    "says the items are being written, never a result of zeros or a failure, when the model's wait for them ran out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* resultModelWith({
        counts: Effect.fail(
          Domain.ConsistencyTimeout.make({ stream: `Import/${importId}`, version: 4, view: "DraftRows", key: importId })
        ),
        pages: [[bolt]]
      })
      const registry = yield* resultPage({ model, result: O.some(stored) })
      registry.mount(importViewOf(importId))
      registry.mount(shownRowsOf(importId))
      registry.mount(resultAnswerOf(importId))
      yield* settle
      // Nobody can say who confirmed it or when before the counts are read.
      assertSome(
        AsyncResult.value(registry.get(resultAnswerOf(importId))),
        ResultAnswer.Writing({ confirmed: O.none() })
      )
      expect(registry.get(shownResultOf(importId))).toEqual(O.none())
      expect(registry.get(shownRowsOf(importId))).toEqual([])
      expect(MutableRef.get(model.asked)).toEqual([])
    })
  )

  it.effect(
    "says nothing of a first answer cut off on its way: the step is still being asked for, and the next one is shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      // Only a page in a browser asks again.
      vi.stubGlobal("window", new EventTarget())
      yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
      const asked = MutableRef.make(0)
      const answered = createdAt({ at: importedAt, rows: [bolt] })
      const model = yield* resultModelWith({
        counts: Effect.suspend(() =>
          MutableRef.updateAndGet(asked, Num.increment) === 1 ? Effect.fail(unread) : Effect.succeed(answered)
        ),
        pages: [[bolt]]
      })
      const registry = yield* resultPage({ model, result: O.some(stored) })
      registry.mount(importViewOf(importId))
      registry.mount(resultAnswerOf(importId))
      yield* settle
      expect([MutableRef.get(asked), registry.get(resultAnswerOf(importId))]).toEqual([1, AsyncResult.initial(true)])
      yield* TestClock.adjust("2 seconds")
      yield* settle
      const shown = AsyncResult.value(registry.get(resultAnswerOf(importId)))
      expect([MutableRef.get(asked), O.exists(shown, ResultAnswer.$is("Counted"))]).toEqual([2, true])
    })
  )

  it.effect(
    "keeps who confirmed and when while the model's wait runs out, and forgets them once the import is confirmed again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const counts = MutableRef.make<ReturnType<ResultModel["client"]["ImportResultCounts"]>>(
        Effect.succeed(writing({ importedBy: "Dana Whitfield", importedAt }))
      )
      const model = yield* resultModelWith({ counts: Effect.suspend(() => MutableRef.get(counts)), pages: [] })
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(followAnswerOf(importId))
      registry.mount(resultAnswerOf(importId))
      yield* settle
      MutableRef.set(
        counts,
        Effect.fail(
          Domain.ConsistencyTimeout.make({ stream: `Import/${importId}`, version: 4, view: "DraftRows", key: importId })
        )
      )
      yield* TestClock.adjust("2 seconds")
      yield* settle
      const shown = () => AsyncResult.value(registry.get(resultAnswerOf(importId)))
      assertSome(shown(), ResultAnswer.Writing({ confirmed: O.some({ importedBy: "Dana Whitfield", importedAt }) }))
      // Written, opened again and confirmed in another tab: the moment the page knows is the first confirm's.
      registry.set(importViewOf(importId), viewAt({ change: 6, status: "Imported" }))
      yield* settle
      assertSome(shown(), ResultAnswer.Writing({ confirmed: O.none() }))
    })
  )

  it.effect(
    "never shows who confirmed first once the import was confirmed again and written in another tab",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const counts = MutableRef.make<ReturnType<ResultModel["client"]["ImportResultCounts"]>>(
        Effect.succeed(writing({ importedBy: "Dana Whitfield", importedAt }))
      )
      const model = yield* resultModelWith({ counts: Effect.suspend(() => MutableRef.get(counts)), pages: [] })
      const registry = yield* resultPage({ model, result: O.none() })
      registry.mount(followAnswerOf(importId))
      registry.mount(resultAnswerOf(importId))
      yield* settle
      const shown = () => AsyncResult.value(registry.get(resultAnswerOf(importId)))
      assertSome(shown(), ResultAnswer.Writing({ confirmed: O.some({ importedBy: "Dana Whitfield", importedAt }) }))
      // The model is slow to answer, and the page reads the import as the second confirm left it: written.
      const slow = yield* Deferred.make<void>()
      const ranOut = Domain.ConsistencyTimeout.make({
        stream: `Import/${importId}`,
        version: 8,
        view: "DraftRows",
        key: importId
      })
      MutableRef.set(counts, Deferred.await(slow).pipe(Effect.andThen(Effect.fail(ranOut))))
      registry.set(importViewOf(importId), viewAt({ change: 8, status: "Imported", result: O.some(stored) }))
      yield* settle
      expect(shown()).toEqual(O.none())
      yield* Deferred.succeed(slow, undefined)
      yield* settle
      assertSome(shown(), ResultAnswer.Writing({ confirmed: O.none() }))
    })
  )

  it.effect(
    "reads the import again, once, when its items turn from being written to written, so Take back appears by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const counts = MutableRef.make<ResultCounts>(writing({ importedBy: "Dana Whitfield", importedAt }))
      const model = yield* resultModelWith({ counts: Effect.sync(() => MutableRef.get(counts)), pages: [[bolt, nut]] })
      const { reads, registry } = yield* countedPage({
        model,
        first: viewNaming({ change: 4, removable: 0, confirms: 1 }),
        later: [viewNaming({ change: 4, removable: 2, confirms: 1 })]
      })
      expect([removableOn(registry), MutableRef.get(reads)]).toEqual([O.some(0), 1])
      // The items are written: the model says so when the step next asks it.
      MutableRef.set(counts, createdAt({ at: importedAt, rows: [bolt, nut] }))
      yield* TestClock.adjust("2 seconds")
      yield* settle
      expect([removableOn(registry), MutableRef.get(reads)]).toEqual([O.some(2), 2])
    })
  )

  it.effect(
    "reads an import that names fewer items than its confirm wrote once more, and then leaves it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* resultModelWith({
        counts: Effect.succeed(createdAt({ at: importedAt, rows: [bolt, nut] })),
        pages: [[bolt, nut]]
      })
      const { reads } = yield* countedPage({
        model,
        first: viewNaming({ change: 4, removable: 1, confirms: 1 }),
        later: []
      })
      yield* TestClock.adjust("1 minute")
      yield* settle
      expect(MutableRef.get(reads)).toBe(2)
    })
  )

  it.effect.each([
    {
      name: "creates one item more, read while it was being written",
      first: [bolt],
      second: [foundAgain(bolt), nut],
      between: 0,
      after: 2
    },
    {
      name: "creates one item more, read before the model had it",
      first: [bolt],
      second: [foundAgain(bolt), nut],
      between: 1,
      after: 2
    },
    { name: "creates nothing", first: [bolt], second: [foundAgain(bolt)], between: 0, after: 1 },
    {
      name: "creates fewer than the first",
      first: [bolt, nut],
      second: [foundAgain(bolt), foundAgain(nut), screw],
      between: 2,
      after: 3
    }
  ])(
    "reads the import again, once, for a second confirm that $name",
    Effect.fnUntraced(function* ({ after, between, first, second }): Effect.fn.Return<void, unknown, Scope.Scope> {
      const rows = MutableRef.make<ReadonlyArray<RowOutcome>>(first)
      const counts = MutableRef.make<ResultCounts>(createdAt({ at: importedAt, rows: first }))
      const model = yield* resultModelWith({
        counts: Effect.sync(() => MutableRef.get(counts)),
        // The rows of whichever confirm the model holds when it is asked.
        get pages() {
          return [MutableRef.get(rows)]
        }
      })
      const { leave, reads, registry } = yield* countedPage({
        model,
        first: viewNaming({ change: 4, removable: first.length, confirms: 1 }),
        later: [
          viewNaming({ change: 6, removable: between, confirms: 2 }),
          viewNaming({ change: 6, removable: after, confirms: 2 })
        ]
      })
      // The first confirm's items are all named: nothing to read again.
      expect(MutableRef.get(reads)).toBe(1)
      // Opened again: the page is on Review, and the Result step is no longer drawn.
      registry.set(importViewOf(importId), viewAt({ change: 5, status: "Open" }))
      leave()
      yield* settle
      MutableRef.set(rows, second)
      MutableRef.set(counts, createdAt({ at: DateTime.add(importedAt, { minutes: 5 }), rows: second }))
      // The page learns of the second confirm from a view read before its items were counted, and draws the step again.
      registry.refresh(importViewOf(importId))
      yield* settle
      expect([removableOn(registry), MutableRef.get(reads)]).toEqual([O.some(between), 2])
      registry.mount(resultAnswerOf(importId))
      yield* settle
      expect([removableOn(registry), MutableRef.get(reads)]).toEqual([O.some(after), 3])
      yield* TestClock.adjust("1 minute")
      yield* settle
      expect(MutableRef.get(reads)).toBe(3)
    })
  )

  it.effect(
    "never shows the title of one side of a take-back over the counts of the other, whichever read ends first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const takenBackRow = RowOutcome.cases.TakenBack.make({
        rowNumber: 2,
        part: O.none(),
        sku: "BOLT",
        name: "Hex bolt"
      })
      const rows = MutableRef.make<ReadonlyArray<RowOutcome>>([bolt])
      const counted = MutableRef.make(0)
      const model = yield* resultModelWith({
        counts: Effect.sync(() => {
          MutableRef.update(counted, Num.increment)
          return createdAt({ at: importedAt, rows: MutableRef.get(rows) })
        }),
        get pages() {
          return [MutableRef.get(rows)]
        }
      })
      const imported = viewAt({ change: 4, status: "Imported", history: [confirmEvent], result: O.some(stored) })
      const tookBack = viewAt({
        change: 4,
        status: "TakenBack",
        history: [confirmEvent, tookBackEvent],
        result: O.some(ImportResult.make({ ...stored, created: 0, takenBack: 1, rows: [takenBackRow] }))
      })
      const { registry } = yield* countedPage({ model, first: imported, later: [] })
      /** The title and the count under it, as one drawing of the step has them. */
      const drawn = () => {
        const view = registry.get(importViewOf(importId)).pipe(AsyncResult.value, O.map(resultTitle))
        return [view, O.map(registry.get(shownResultOf(importId)), (shown) => shown.takenBack)]
      }
      const before = [O.some("Imported items.csv"), O.some(0)]
      const after = [O.some("Took back items.csv"), O.some(1)]
      expect(drawn()).toEqual(before)
      // The view ends first: the model still holds the counts of before the take-back.
      registry.set(importViewOf(importId), tookBack)
      expect(drawn()).toEqual(after)
      yield* settle
      // The other way round: the model is read again once it has counted the take-back, and the view was read before.
      MutableRef.set(rows, [takenBackRow])
      const reads = MutableRef.get(counted)
      registry.set(importViewOf(importId), imported)
      registry.set(importViewOf(importId), ImportView.make(Struct.assign(imported, { change: 5 })))
      yield* settle
      expect(MutableRef.get(counted)).toBe(reads + 1)
      expect(drawn()).toEqual(before)
      registry.set(importViewOf(importId), tookBack)
      yield* settle
      expect(drawn()).toEqual(after)
    })
  )

  it.effect(
    "asks again by itself while the import is being taken back, and shows the model's new counts with its numbers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const takenBackRow = RowOutcome.cases.TakenBack.make({
        rowNumber: 2,
        part: O.none(),
        sku: "BOLT",
        name: "Hex bolt"
      })
      const rows = MutableRef.make<ReadonlyArray<RowOutcome>>([bolt])
      const model = yield* resultModelWith({
        counts: Effect.sync(() => createdAt({ at: importedAt, rows: MutableRef.get(rows) })),
        get pages() {
          return [MutableRef.get(rows)]
        }
      })
      // The take-back's end does not move the import's change.
      const viewWith = (history: ReadonlyArray<ImportEvent>) => viewAt({ change: 4, status: "TakenBack", history })
      const running = viewWith([confirmEvent, tookBackEvent, confirmEvent])
      const { reads, registry } = yield* countedPage({
        model,
        first: running,
        later: [running, viewWith([confirmEvent, tookBackEvent, confirmEvent, tookBackEvent])]
      })
      const takenBack = () => O.map(registry.get(shownResultOf(importId)), (shown) => shown.takenBack)
      expect([takenBack(), MutableRef.get(reads)]).toEqual([O.some(0), 1])
      yield* TestClock.adjust("2 seconds")
      yield* settle
      expect([takenBack(), MutableRef.get(reads)]).toEqual([O.some(0), 2])
      MutableRef.set(rows, [takenBackRow])
      yield* TestClock.adjust("2 seconds")
      yield* settle
      expect([takenBack(), MutableRef.get(reads)]).toEqual([O.some(1), 3])
      yield* TestClock.adjust("1 minute")
      yield* settle
      expect(MutableRef.get(reads)).toBe(3)
    })
  )

  it.effect(
    "never reads the import again for one the model has no record of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { reads } = yield* countedPage({
        model: yield* noModelRecord,
        first: viewNaming({ change: 4, removable: 0, confirms: 1 }),
        later: []
      })
      yield* TestClock.adjust("1 minute")
      yield* settle
      expect(MutableRef.get(reads)).toBe(1)
    })
  )
})
