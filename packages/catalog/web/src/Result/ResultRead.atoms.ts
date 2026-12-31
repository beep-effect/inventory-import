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
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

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
import { State } from "@inventory/catalog-domain/Import/Import.state"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { ConsistencyTimeout } from "@inventory/client/ConsistencyTimeout.schema"
import type { Commit } from "@inventory/client/Receipt.schema"
import { failureOf } from "@inventory/client/SayError.rules"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { atLeastShown, importMatching } from "../Import/Imports.atoms.ts"
import { beingTakenBack, resultUnderTitle, unwritten, writingTakesLong } from "./ResultStep.rules.ts"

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
 * of the model's last answer, and has neither where the model has not answered yet, nor once the import's status shows
 * a later change than that answer was read for. `Stored` is today's read of the import (`ImportView.result`), for an
 * import with no confirm in force.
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

/** Who confirmed the items being written and when, as the model said last; none before it said so. */
const confirmedOnLast = (answer: O.Option<O.Option<ResultAnswer>>) =>
  answer.pipe(
    O.flatten,
    O.filter(ResultAnswer.$is("Writing")),
    O.flatMap(({ confirmed }) => confirmed)
  )

/**
 * When the model last said that the items of a confirm are still being written, the moment of that confirm, and the
 * change of the import its answer was read for; none where the page knew no change yet.
 */
type SaidWriting = {
  readonly confirmedAt: DateTime.Utc
  readonly at: DateTime.Utc
  readonly change: O.Option<number>
}

/** What the model last said of a write of the import that it knows the confirm of, kept for the page. */
const saidWritingOf = perKey((_id: ImportId) => Atom.make(O.none<SaidWriting>()).pipe(Atom.keepAlive))

/** Keeps that the model said now that the items of this confirm are being written; none forgets what it said before. */
const keepSaidWriting = Effect.fnUntraced(function* (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly importId: ImportId
  readonly confirm: O.Option<Pick<SaidWriting, "confirmedAt" | "change">>
}): Effect.fn.Return<void> {
  const at = yield* DateTime.now
  const said = O.map(input.confirm, ({ change, confirmedAt }): SaidWriting => ({ confirmedAt, at, change }))
  input.registry.set(saidWritingOf(input.importId), said)
})

/** The import's last change as its status watch shows it; none before the watch answered, or of an import removed. */
const changeOnStatus = (status: Atom.Type<ReturnType<typeof importMatching.shown>>): O.Option<number> =>
  status.pipe(
    AsyncResult.value,
    O.flatMap(({ state }) => O.fromNullOr(state)),
    O.filter(State.isAnyOf(["Open", "Imported", "TakenBack"])),
    O.map(({ changes }) => changes)
  )

/** The change of the import a read asked now is for: the status's it waits for, or the view's before there is one. */
const changeReadFor = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): O.Option<number> => {
  const { id, registry } = input
  const status = importMatching.shown(id)
  const onStatus = registry.getNodes().has(status) ? changeOnStatus(registry.get(status)) : O.none()
  return O.orElse(onStatus, () => O.map(importViewOf(id).peek(registry), ({ change }) => change))
}

/**
 * Whether the import's status shows a later change than the one the model was read for when it last named a confirm:
 * the items being written now may be of a later confirm, so nobody is named until the model answers for that change.
 */
const confirmPassedOf = perKey((id: ImportId) =>
  Atom.readable((get): boolean =>
    O.exists(get(saidWritingOf(id)), (said) =>
      get(importMatching.shown(id)).pipe(
        changeOnStatus,
        O.exists((now) => !O.exists(said.change, (change) => now <= change))
      )
    )
  )
)

/**
 * The model's answer for one import, asked no older than the import's status the page shows and any confirm this page
 * sent; asked again by itself after a wait for the projection ran out (`back`).
 */
const modelAnswerOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, get, atLeast) => {
      const { registry } = get
      const change = changeReadFor({ registry, id })
      return modelAnswer({ client, importId: id, atLeast: atLeastShown({ id, get, atLeast }) }).pipe(
        Effect.tap((answer) => {
          const confirm = O.some(answer).pipe(
            confirmedOnLast,
            O.map(({ importedAt }) => ({ confirmedAt: importedAt, change }))
          )
          return keepSaidWriting({ registry, importId: id, confirm })
        }),
        // A wait that ran out says it too, of the confirm the model named last.
        Effect.tapErrorTag("ConsistencyTimeout", () =>
          keepSaidWriting({ registry, importId: id, confirm: registry.get(saidWritingOf(id)) })
        )
      )
    },
    { reactivityKeys: catalogKeys.importRead(id), keep: "Page" }
  )
)

/** What the page keeps of a read of an import: enough to tell whether the import moved on since. */
type LastRead = Pick<ImportView, "change" | "status">

/** One import as the page read it last, kept for the page: what tells a change it has not seen. */
const lastReadOf = perKey((_id: ImportId) => Atom.make(O.none<LastRead>()).pipe(Atom.keepAlive))

/**
 * Whether the model's answer is of a confirm before the one the page reads now: the import was open when the page read
 * it last, or it moved on while the answer was of a write.
 */
const answerEnds = (input: {
  readonly last: LastRead
  readonly movedOn: boolean
  readonly before: O.Option<O.Option<ResultAnswer>>
}): boolean =>
  ImportStatus.is.Open(input.last.status) || (input.movedOn && input.before.pipe(confirmedOnLast, O.isSome))

/**
 * Mounted by the import page, whatever step it draws: what the model answered of a confirm is let go when an open
 * import turns out confirmed, so a confirm never shows the counts and rows of the one before a reopen, and is asked
 * again when the import moved on without the page seeing it open (a take-back, or a reopen and a confirm in another
 * tab). An import that moved on while the page held an answer of a write lets that answer go: who confirmed it and when
 * may be of a confirm before.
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
          if (answerEnds({ last: last.value, movedOn, before })) {
            registry.set(saidWritingOf(id), O.none())
            answer.letGo(registry)
          } else if (movedOn && O.isSome(before)) registry.refresh(answer)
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

/** The model's answer as the step draws it, under the title of the page's last read of the import. */
const drawnAnswer = (input: {
  readonly answer: ResultAnswer
  readonly view: O.Option<ImportView>
  readonly passed: boolean
}): ResultAnswer =>
  ResultAnswer.$match(input.answer, {
    Counted: (counted) =>
      input.view.pipe(
        O.flatMap((view) => resultUnderTitle({ view, counted: counted.result })),
        O.match({ onNone: () => counted, onSome: (result) => ResultAnswer.Counted({ result }) })
      ),
    Writing: (writing) => (input.passed ? ResultAnswer.Writing({ confirmed: O.none() }) : writing),
    Stored: (stored) => stored
  })

/**
 * One import's Result as the step shows it: the model's answer when the model has a confirm of it (its view's own
 * counts while the two tell of different sides of a take-back), the result its view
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
    const tryAhead = get(read.back)
    get.mount(writingAskedAgainOf(id))
    get.mount(unwrittenAskedAgainOf(id))
    get.mount(takeBackAskedAgainOf(id))
    get.mount(viewAfterWrittenOf(id))
    const asked = get(read)
    // An answer that could not be read and is about to be asked for again reads as being asked: nothing is said of it
    // yet. An answer held from before stays, with what follows it.
    const isAskedYet = tryAhead && asked.pipe(AsyncResult.value, O.isNone)
    const model: typeof asked = isAskedYet ? AsyncResult.initial(true) : asked
    const passed = get(confirmPassedOf(id))
    // The model holds its first answer back while it writes, so the person is told of the write and not shown a skeleton.
    if (timedOut(model) || (AsyncResult.isInitial(model) && readUnwritten(get(importViewOf(id))))) {
      const confirmed = passed ? O.none() : model.pipe(AsyncResult.value, confirmedOnLast)
      return AsyncResult.success<ResultAnswer>(ResultAnswer.Writing({ confirmed }), { waiting: model.waiting })
    }
    return AsyncResult.flatMap(model, (answer, answered) =>
      O.match(answer, {
        onSome: (shown) =>
          AsyncResult.success(drawnAnswer({ answer: shown, view: AsyncResult.value(get(importViewOf(id))), passed }), {
            waiting: answered.waiting
          }),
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

/**
 * Whether the model said, an hour or more after the confirm, that the items are still being written.
 *
 * **Details**
 *
 * The model is asked again every two seconds while the step is open, so this turns true by itself on an open page. A
 * wait of the model that ran out counts as saying so. It goes by when the model said it, never by the time now: an
 * answer held from before the hour says nothing of the write since, which may have ended long ago.
 *
 * @category constructors
 */
export const writingLongOf = perKey((id: ImportId) =>
  Atom.map(
    saidWritingOf(id),
    O.exists(({ confirmedAt, at }) => writingTakesLong({ confirmedAt, now: at }))
  )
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
