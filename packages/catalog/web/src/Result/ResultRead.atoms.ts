/**
 * One import's Result as the step reads it: the model's numbers and rows once the confirm's items are written, "Writing
 * your items" while they are being written, or the result its view keeps when no confirm of it is in force. The one
 * thing not to break: nothing is counted before it is stored, and a result whose counts are not its rows is refused,
 * never shown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { apiNow, apiRuntime } from "@inventory/client/Api.runtime"
import { ConsistencyTimeout } from "@inventory/client/ConsistencyTimeout.schema"
import type { Commit } from "@inventory/client/Receipt.schema"
import { failureOf } from "@inventory/client/SayError.rules"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { atLeastShown, importMatching } from "../Import/Imports.atoms.ts"
import { beingTakenBack, unwritten, writingTakesLong } from "./ResultStep.rules.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type CountsError = Effect.Error<ReturnType<MemberClient["ImportResultCounts"]>>
type OutcomesError = Effect.Error<ReturnType<MemberClient["ImportOutcomes"]>>
/** What the model's read can fail with: every refusal but `ImportNotFound`, which the import's own read says. */
type ModelReadError = Exclude<CountsError, { readonly _tag: "ImportNotFound" }> | OutcomesError | S.SchemaError
/** What today's read of the import can fail with. */
type ViewReadError = Atom.Failure<ReturnType<typeof importViewOf>>

export type ResultAnswer = Data.TaggedEnum<{
  readonly Counted: { readonly result: ImportResult }
  readonly Writing: { readonly confirmed: O.Option<{ readonly importedBy: string; readonly importedAt: DateTime.Utc }> }
  readonly Stored: { readonly result: O.Option<ImportResult> }
}>

/**
 * What the Result step shows for one import, with its constructors, matcher (`ResultAnswer.$match`) and guards.
 *
 * **Details**
 *
 * `Counted` is the model's answer once the confirm's items are written: its counts and every row, made into the
 * `ImportResult` the step draws. `Writing` is the model's answer while they are being written, with who confirmed and
 * when, and no count. A model whose wait for its projection ran out is still a write in progress: it keeps who and when
 * of the model's last answer, and has neither where the model has not answered yet. `Stored` is today's read of the import (`ImportView.result`), for an import with no confirm in force.
 *
 * @category models
 */
export const ResultAnswer = Data.taggedEnum<ResultAnswer>()

/** Rows asked for a page: the most the query hands out, so a file of 50,000 rows is 100 reads. */
const pageSize = 500

/** How long the step waits before asking again while the items are being written or taken back. */
const writingAskedAgainAfter = "2 seconds"

/** A result made of the counts and the rows, refused unless the counts are the rows of each outcome (`addsUp`). */
const countedResult = S.decodeEffect(S.toType(ImportResult))

/** Every row of the import, a page at a time, to the last page, in the order the model hands them out. */
const everyRow = (input: {
  readonly client: MemberClient
  readonly importId: ImportId
  readonly atLeast: ReadonlyArray<Commit>
}): Effect.Effect<Array<RowOutcome>, OutcomesError> =>
  Stream.paginate(O.none<string>(), (after) =>
    Effect.map(
      input.client.ImportOutcomes(
        { importId: input.importId },
        O.match(after, {
          onNone: () => ({ atLeast: input.atLeast, take: pageSize }),
          onSome: (cursor) => ({ atLeast: input.atLeast, take: pageSize, after: cursor })
        })
      ),
      (page) => [page.entries, O.map(O.fromNullOr(page.cursor), O.some)] as const
    )
  ).pipe(Stream.runCollect)

/**
 * The model's answer for one import, or none where the step keeps today's read: the model has no confirm of the import
 * in force, or no record of it (`ImportNotFound`), and then that read fails the same way and the step says it is gone.
 */
const modelAnswer = Effect.fnUntraced(function* (input: {
  readonly client: MemberClient
  readonly importId: ImportId
  readonly atLeast: ReadonlyArray<Commit>
}): Effect.fn.Return<O.Option<ResultAnswer>, ModelReadError> {
  const counts = yield* input.client.ImportResultCounts({ importId: input.importId }, { atLeast: input.atLeast }).pipe(
    Effect.asSome,
    Effect.catchTag("ImportNotFound", () => Effect.succeedNone)
  )
  if (O.isNone(counts)) return O.none()
  return yield* ResultCounts.match(counts.value, {
    // The model holds the import and no confirm of it while the step is open on a confirmed import: today's read has
    // the result its confirm stored, and showing that loses nothing.
    NotConfirmed: (): Effect.Effect<O.Option<ResultAnswer>> => Effect.succeedNone,
    Writing: ({ importedBy, importedAt }): Effect.Effect<O.Option<ResultAnswer>> =>
      Effect.succeedSome(ResultAnswer.Writing({ confirmed: O.some({ importedBy, importedAt }) })),
    Written: (written): Effect.Effect<O.Option<ResultAnswer>, OutcomesError | S.SchemaError> =>
      everyRow(input).pipe(
        Effect.flatMap((rows) =>
          countedResult({
            importedBy: written.importedBy,
            importedAt: written.importedAt,
            created: written.created,
            updated: written.updated,
            already: written.already,
            notImported: written.notImported,
            takenBack: written.takenBack,
            fixed: { rows: written.fixedRows, cells: written.fixedCells },
            rows
          })
        ),
        Effect.map((result) => O.some(ResultAnswer.Counted({ result })))
      )
  })
})

/**
 * The model's answer for one import, asked no older than the import's status the page shows and any confirm this page
 * sent; asked again by itself after a wait for the projection ran out (`back`).
 */
const modelAnswerOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, get, atLeast) => modelAnswer({ client, importId: id, atLeast: atLeastShown({ id, get, atLeast }) }),
    { reactivityKeys: catalogKeys.import(id), keep: "Page" }
  )
)

/** One import as the page read it last, kept for the page: what tells a change it has not seen. */
const lastReadOf = perKey((_id: ImportId) =>
  Atom.make(O.none<Pick<ImportView, "change" | "revision" | "status">>()).pipe(Atom.keepAlive)
)

/** Who confirmed the items being written and when, as the model said last; none before it said so. */
const confirmedOnLast = (answer: O.Option<O.Option<ResultAnswer>>) =>
  answer.pipe(
    O.flatten,
    O.filter(ResultAnswer.$is("Writing")),
    O.flatMap(({ confirmed }) => confirmed)
  )

/**
 * Mounted by the import page, whatever step it draws: what the model answered of a confirm is let go when an open
 * import turns out confirmed, so a confirm never shows the counts and rows of the one before a reopen, and is asked
 * again when the import moved on without the page seeing it open (a take-back, or a reopen and a confirm in another
 * tab). An import that moved on and is being written again was confirmed again: who and when of the confirm before go.
 *
 * @category constructors
 */
export const followAnswerOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get): void => {
      const { registry } = get
      const answer = modelAnswerOf(id)
      get.subscribe(
        importViewOf(id),
        (read) => {
          const now = AsyncResult.value(read)
          if (O.isNone(now)) return
          const last = registry.get(lastReadOf(id))
          registry.set(lastReadOf(id), now)
          if (O.isNone(last) || ImportStatus.is.Open(now.value.status)) return
          const before = answer.peek(registry)
          const movedOn = !ImportPlace.same(last.value, now.value)
          const confirmedAgain = movedOn && unwritten(now.value) && before.pipe(confirmedOnLast, O.isSome)
          if (ImportStatus.is.Open(last.value.status) || confirmedAgain) answer.letGo(registry)
          else if (movedOn && O.isSome(before)) registry.refresh(answer)
        },
        { immediate: true }
      )
    }),
    0
  )
)

/** Whether a read failed because the model's wait for its projection ran out: the items are still being written. */
const timedOut = <A, E>(read: AsyncResult.AsyncResult<A, E>): boolean =>
  AsyncResult.isFailure(read) && read.cause.pipe(failureOf, O.exists(ConsistencyTimeout.is))

/** Whether the model's last answer, with nothing asked now, is that the items are still being written. */
const stillWriting = <E>(read: AsyncResult.AsyncResult<O.Option<ResultAnswer>, E>): boolean =>
  !read.waiting &&
  (timedOut(read) || (AsyncResult.isSuccess(read) && O.exists(read.value, ResultAnswer.$is("Writing"))))

/**
 * While the items are being written, the model is asked again after a short wait, each time it answers so, until they
 * are written: the step keeps saying "Writing your items" meanwhile.
 */
const writingAskedAgainOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) =>
    stillWriting(get(modelAnswerOf(id)))
      ? Effect.sleep(writingAskedAgainAfter).pipe(
          Effect.andThen(Effect.sync(() => get.registry.refresh(modelAnswerOf(id))))
        )
      : Effect.void
  )
)

/** Whether the model answered that it has nothing to show of the import. */
const nothingShown = <E>(read: AsyncResult.AsyncResult<O.Option<ResultAnswer>, E>): boolean =>
  AsyncResult.isSuccess(read) && O.isNone(read.value)

/** Whether the page's last read of an import found it confirmed with no result of it yet. */
const readUnwritten = (view: Atom.Type<ReturnType<typeof importViewOf>>): boolean =>
  view.pipe(AsyncResult.value, O.exists(unwritten))

/**
 * While no result of a confirmed import is stored, its view is asked again after a short wait, each time it answers
 * so: the server goes on writing a confirm after the press's own request has ended. The model is asked with it while
 * it has nothing to show.
 */
const unwrittenAskedAgainOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) => {
    const view = get(importViewOf(id))
    if (view.waiting || !AsyncResult.isSuccess(view) || !unwritten(view.value)) return Effect.void
    return Effect.sleep(writingAskedAgainAfter).pipe(
      Effect.andThen(
        Effect.sync(() => {
          const { registry } = get
          if (nothingShown(registry.get(modelAnswerOf(id)))) registry.refresh(modelAnswerOf(id))
          registry.refresh(importViewOf(id))
        })
      )
    )
  })
)

/** Whether the page read an import while it was being taken back and has not read its numbers since, kept for the page. */
const takeBackAwaitedOf = perKey((_id: ImportId) => Atom.make(false).pipe(Atom.keepAlive))

/**
 * While an import is being taken back, its view is asked again after a short wait, each time it answers so. The first
 * view that holds the take-back's numbers has the model asked again too: its last answer counts the rows as they were
 * before, and the import's place, which `followAnswerOf` goes by, does not move when a take-back ends.
 */
const takeBackAskedAgainOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) => {
    const { registry } = get
    const view = get(importViewOf(id))
    if (view.waiting || !AsyncResult.isSuccess(view)) return Effect.void
    if (beingTakenBack(view.value)) {
      return Effect.sync(() => registry.set(takeBackAwaitedOf(id), true)).pipe(
        Effect.andThen(Effect.sleep(writingAskedAgainAfter)),
        Effect.andThen(Effect.sync(() => registry.refresh(importViewOf(id))))
      )
    }
    return Effect.sync(() => {
      if (!registry.get(takeBackAwaitedOf(id))) return
      registry.set(takeBackAwaitedOf(id), false)
      registry.refresh(modelAnswerOf(id))
    })
  })
)

/** The confirm the import's view was last read again for, by its moment, kept for the page: one confirm asks once. */
const readAgainForOf = perKey((_id: ImportId) => Atom.make(O.none<DateTime.Utc>()).pipe(Atom.keepAlive))

/** What the model's last answer, with nothing asked now, says a confirm wrote: when it was confirmed, and how many items. */
const wroteItems = <E>(
  read: AsyncResult.AsyncResult<O.Option<ResultAnswer>, E>
): O.Option<{ readonly at: DateTime.Utc; readonly items: number }> =>
  read.waiting
    ? O.none()
    : read.pipe(
        AsyncResult.value,
        O.flatten,
        O.filter(ResultAnswer.$is("Counted")),
        O.map(({ result }) => ({ at: result.importedAt, items: result.created + result.updated }))
      )

/** What the page's last read of a confirmed import says: whether it was confirmed once only, and the items reached. */
interface ReachedOnView {
  readonly confirmedOnce: boolean
  readonly items: number
}

/** The items the page's last read of a confirmed import says a take-back would reach, changed ones included. */
const itemsReached = (view: Atom.Type<ReturnType<typeof importViewOf>>): O.Option<ReachedOnView> =>
  view.waiting
    ? O.none()
    : view.pipe(
        AsyncResult.value,
        O.filter(({ status }) => ImportStatus.is.Imported(status)),
        O.map(({ history, takeBack }) => ({
          confirmedOnce: A.filter(history, ImportEvent.guards.Confirmed).length <= 1,
          items: takeBack.removable + takeBack.restorable + takeBack.changedCount
        }))
      )

/**
 * Reads the import's view again once the model says a confirm's items are written, as a view read before they were
 * names too few or none, so Take back appears, with the whole count, without a reload. The view counts the items of every
 * confirm in force and the model's answer those of the newest, so only an import confirmed once is left alone when its
 * view names as many as were written; after a second confirm the numbers cannot tell, and the view is always read again.
 * Once for each confirm: a view that still names fewer is not asked again, and an import the model has nothing of, or
 * refused, is never asked for.
 */
const viewAfterWrittenOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) => {
    const wrote = wroteItems(get(modelAnswerOf(id)))
    const reached = itemsReached(get(importViewOf(id)))
    return Effect.sync(() => {
      const { registry } = get
      if (O.isNone(wrote) || O.isNone(reached)) return
      const { at, items } = wrote.value
      if (reached.value.confirmedOnce && reached.value.items >= items) return
      if (O.exists(registry.get(readAgainForOf(id)), (asked) => DateTime.Equivalence(asked, at))) return
      registry.set(readAgainForOf(id), O.some(at))
      registry.refresh(importViewOf(id))
    })
  })
)

/**
 * One import's Result as the step shows it: the model's answer when the model has a confirm of it, the result its view
 * keeps when it has none, and "Writing your items" while the model's wait ran out or neither holds the result of a
 * confirmed import yet, said from today's read alone until the model's first answer. Any other failure is the read's
 * failure.
 *
 * @category constructors
 */
export const resultAnswerOf = perKey((id: ImportId) =>
  Atom.readable((get): AsyncResult.AsyncResult<ResultAnswer, ModelReadError | ViewReadError> => {
    const read = modelAnswerOf(id)
    // The import's status watch, kept open while the step is: its position is what the model's read waits for, so a
    // reload or a take-back is never answered from counts older than the status the page already holds.
    get.mount(importMatching.shown(id))
    get.mount(read.back)
    get.mount(writingAskedAgainOf(id))
    get.mount(unwrittenAskedAgainOf(id))
    get.mount(takeBackAskedAgainOf(id))
    get.mount(viewAfterWrittenOf(id))
    const model = get(read)
    // The model holds its first answer back while it writes, so the person is told of the write and not shown a skeleton.
    if (timedOut(model) || (AsyncResult.isInitial(model) && readUnwritten(get(importViewOf(id))))) {
      const confirmed = model.pipe(AsyncResult.value, confirmedOnLast)
      return AsyncResult.success<ResultAnswer>(ResultAnswer.Writing({ confirmed }), { waiting: model.waiting })
    }
    return AsyncResult.flatMap(model, (answer, answered) =>
      O.match(answer, {
        onSome: (shown) => AsyncResult.success<ResultAnswer>(shown, { waiting: answered.waiting }),
        onNone: () =>
          AsyncResult.map(get(importViewOf(id)), (view): ResultAnswer =>
            unwritten(view)
              ? ResultAnswer.Writing({ confirmed: O.none() })
              : ResultAnswer.Stored({ result: view.result })
          )
      })
    )
  })
)

/** Looks at the clock each minute until the items of a confirm are being written for an hour, and then ends. */
const hourAwaitedOf = perKey((confirmedMillis: number) => {
  const confirmedAt = DateTime.makeUnsafe(confirmedMillis)
  return apiRuntime.atom(
    DateTime.now.pipe(
      Effect.map((now) => writingTakesLong({ confirmedAt, now })),
      Effect.repeat({ until: (passed: boolean) => passed, schedule: Schedule.spaced("1 minute") })
    )
  )
})

/**
 * Whether the items of the confirm made at this moment, in milliseconds, are being written for an hour or more.
 *
 * **Details**
 *
 * It turns true while the step is open, with no new answer of the server, within a minute of the hour. It goes by the
 * confirm's moment alone, so the same answer read again changes nothing. The clock is looked at each minute, and not
 * waited on for the whole hour, because a computer that slept meanwhile would end one long wait late.
 *
 * @category constructors
 */
export const writingLongOf = perKey((confirmedMillis: number) =>
  Atom.readable((get): boolean => {
    const passed = get(hourAwaitedOf(confirmedMillis))
    const confirmedAt = DateTime.makeUnsafe(confirmedMillis)
    return AsyncResult.isSuccess(passed) || writingTakesLong({ confirmedAt, now: apiNow(get.registry) })
  })
)

/**
 * The result the step draws, as the last answer held it: the same object while the answers say the same, so the rows
 * worked out from it are worked out once per answer. None while there is none to draw (being written, not read yet).
 *
 * @category constructors
 */
export const shownResultOf = perKey((id: ImportId) =>
  Atom.withEquality(
    Atom.readable((get) =>
      get(resultAnswerOf(id)).pipe(
        AsyncResult.value,
        O.flatMap((answer) =>
          ResultAnswer.$match(answer, {
            Counted: ({ result }) => O.some(result),
            Writing: () => O.none<ImportResult>(),
            Stored: ({ result }) => result
          })
        )
      )
    ),
    O.makeEquivalence((a: ImportResult, b: ImportResult) => a === b)
  )
)
