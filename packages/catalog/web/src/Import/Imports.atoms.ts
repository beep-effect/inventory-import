/**
 * The imports as atoms: the open and past imports, removing one, its column match and the review the model projects,
 * and the requests that change an import (reopen, take back, the ask for suggestions). The rule this file protects:
 * what one screen learned from a request's answer is put in place for the next screen, which then does not wait on
 * another; nothing of a removed import is kept in the tab; and a press the model predicts is decided by
 * the import's own `predict`, never by a rule of the screen's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import type * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView, OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import type { WholeReview } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { wholeReview } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import type * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import type { PassOutcome } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { apiNow, apiRuntime, invalidate, later, outlivesThePage, press } from "@inventory/client/Api.runtime"
import { newRequestId } from "@inventory/client/Call.runtime"
import { member as memberAtom, memberKey } from "@inventory/client/Member.atoms"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import type { PendingChange, Prediction } from "@inventory/client/Model.runtime"
import type { Sent } from "@inventory/client/Model.schema"
import { PredictAt } from "@inventory/client/Model.schema"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { Commit } from "@inventory/client/Receipt.schema"
import { navigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import type { CatalogClient, Client } from "../Catalog.runtime.ts"
import { catalogApi, catalogModel } from "../Catalog.runtime.ts"
import { forgetDraft } from "../Draft/Draft.runtime.ts"
import { expectItemsSettled } from "../Items/ItemsSettled.atoms.ts"
import { importTableOf, importViewOf, openWorkbookOf, takeBacksOutOf } from "./ImportView.atoms.ts"
import { afterImportChange } from "./Imports.data.ts"
import { askedWhenRefused } from "./ReaderRefused.runtime.ts"

/** What an import's request can fail with: the endpoint's refusals, and a write not sent after a switch of organization. */
type ImportEndpointError<K extends keyof Client["imports"]> =
  | Effect.Error<ReturnType<Client["imports"][K]>>
  | NotSentElsewhere

/**
 * The imports open for review as the server lists them, removals under way included: for code that looks at the list
 * without asking for it (`peek`), or asks for it again. A screen shows `openImports`.
 *
 * @category constants
 */
export const openImportList = catalogApi.query((api) => api.imports.open(), {
  keep: "Unwatched",
  reactivityKeys: O.some(catalogKeys.openImports)
})

/**
 * The imports open for review, newest first, each a file of its own: the first screen offers to continue or
 * remove each. The server names the newest few and counts the rest (`older`). Shown through removals.
 *
 * @category constants
 */
export const openImports = shown(openImportList)

/**
 * The line of no import: where the address names none.
 *
 * @category constants
 */
export const noLine = Atom.make(O.none<OpenImportLine>())

/**
 * What the list this tab holds says of one import, looked at once and never asked for: the file's name and size while
 * the import itself is on its way.
 *
 * @category constructors
 */
export const lineHeldOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    // Another member's list is looked at anew: the one held before may name a file of the organization just left.
    get(memberKey)
    return O.flatMap(openImportList.peek(get.registry), ({ imports }) => A.findFirst(imports, (line) => line.id === id))
  })
)

/**
 * The line an import's Remove dialog was opened with, for as long as it is open: what the person is asked about, and
 * the change their press names. The list may be read again meanwhile, and a later line would have them remove what they
 * were not told of.
 *
 * @category constructors
 */
export const removalAskedOf = perKey((_id: ImportId) =>
  Atom.make(O.none<OpenImportLine>()).pipe(Atom.setIdleTTL(Duration.zero))
)

/**
 * The imports confirmed at least once, last confirmed first, each with how many of its items are stored now: the way
 * back to a past import's result from the first screen. The catalog's model answers it (`PastImports`), counts the
 * older ones, and is asked with the receipts this read owes.
 *
 * @category constants
 */
export const pastImports = catalogModel.queried((client, _get, atLeast) => client.PastImports({}, { atLeast }), {
  keep: "Unwatched",
  reactivityKeys: catalogKeys.pastImports
})

/** Goes to the first screen when the address names this import, and stays where it is otherwise. */
const leaveIfNamed = (id: ImportId): void => {
  if (new URLSearchParams(window.location.search).get("import") === id) navigate("/", { replace: false })
}

/**
 * Removes an open import with nothing it wrote in force: its staged rows and the decisions made on it. The server
 * refuses one that is closed, has items in force, is still being taken back or whose last import may not be finished.
 * Optimistic: the card goes the moment the person confirms, and comes back in its place, with the reason, if the server
 * refuses. Either way the list is asked for again, which also brings in an older file, and
 * takes away one somebody else removed meanwhile. One write per import, so removing one file leaves the others'
 * Remove buttons alone. An import that is already gone (someone else removed it, or the first answer was lost and the
 * request went again) is what the person asked for: it counts as removed. Afterwards the tab keeps nothing of it: its
 * view and its staged rows are let go, its draft is emptied and the workbook it was read from is forgotten.
 *
 * @category constructors
 */
export const removeImportOf = perKey((id: ImportId) =>
  optimisticWrite({
    // The address may still name it (its own Upload step): the page leaves it first, or it would go on asking for
    // an import that is gone.
    // The press's own id, made once and sent again with any retry, and the change the list named beside the history the
    // person was asked with: never a later one a count has told of, which would remove what they were not told of.
    send: (line: OpenImportLine) =>
      Effect.sync(() => leaveIfNamed(id)).pipe(
        Effect.andThen(
          Effect.sync(() => RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: line.change }))
        ),
        Effect.flatMap((payload) =>
          catalogApi.send((api) => outlivesThePage(api.imports.remove({ params: { id }, payload })))
        ),
        Effect.catchTag("ImportNotFound", () => Effect.void)
      ),
    changes: [
      optimisticChange(openImports, (list: OpenImports, _line: OpenImportLine) =>
        Struct.assign(list, {
          imports: A.filter(list.imports, (entry) => entry.id !== id)
        })
      )
    ],
    failed: (line) => `${line.fileName} was not removed.`,
    onAnswer: dual(3, (_answer: void, line: OpenImportLine, registry: AtomRegistry.AtomRegistry): void => {
      // Said when the server answers, not after the list has been read again: that read can take seconds.
      toast(`Removed ${line.fileName}`)
      importViewOf(id).letGo(registry)
      importTableOf(id).letGo(registry)
      // The draft goes too, with the rows kept for it by this tab, by tabs that are gone and by an older page; a tab
      // still open erases its own when it finds the import gone.
      forgetDraft({ registry, id })
      registry.set(openWorkbookOf(id), O.none())
    }),
    readAgainAfterRefusal: true,
    // One that was imported and taken back is among the past imports until it is removed. The open list is read again
    // as the change above it is.
    settled: O.some([...catalogKeys.pastImports, ...catalogKeys.activity])
  })
)

type StatusEntry = Parameters<typeof ImportStatus.evolve>[1]
type StatusState = Parameters<typeof ImportStatus.evolve>[0]
type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
/** What the page predicts of a press on an import: the events of a column match or of an ask for suggestions. */
type PredictedEvent = ColumnMatched.Event | SuggestionRecorded.Event
type ImportPrediction = Prediction<PredictedEvent, StatusEntry["envelope"]>
const ImportPrediction = Data.taggedEnum<ImportPrediction>()

/**
 * The live import status with this tab's outstanding column match and ask for suggestions shown.
 *
 * @category constants
 */
export const importMatching = catalogModel.predicted({
  watch: dual(2, (client: MemberClient, id: ImportId) => client.ImportStatus.watch(id).pipe(askedWhenRefused)),
  events: dual(3, (client: MemberClient, id: ImportId, after: number) =>
    client.ImportStatus.events(id, { after }).pipe(askedWhenRefused)
  ),
  // The watch can bring a recorded ask for suggestions (the event that is not a column match) before its press is
  // settled: an ask the status already counts is not counted again, or the passes asked for would read one too many,
  // as a pass that has ended.
  // The view's input is one per event, so each kind of event is given to `evolve` on its own.
  fold: dual(4, (id: ImportId, state: StatusState, event: PredictedEvent, envelope: StatusEntry["envelope"]) => {
    if (ColumnMatched.Event.is(event))
      return ImportStatus.evolve(state, { name: "Import", event, source: Import.ref(id), envelope })
    if (Open.is(state) && state.suggestions >= event.pass) return state
    return ImportStatus.evolve(state, { name: "Import", event, source: Import.ref(id), envelope })
  })
})

/**
 * What follows one import's live status, for `perKey` to key: an atom that, for as long as it is mounted, gives `seen`
 * the import's state, now if it is known and at each change. A status that could not be read says nothing. `alongside`
 * runs once when the atom is mounted, after the status is followed, for what else that atom follows.
 *
 * @category constructors
 */
export const followStatus =
  (input: {
    readonly seen: (now: {
      readonly registry: AtomRegistry.AtomRegistry
      readonly id: ImportId
      readonly state: StatusState
    }) => void
    readonly alongside?: ((mounted: { readonly get: Atom.AtomContext; readonly id: ImportId }) => void) | undefined
  }) =>
  (id: ImportId): Atom.Atom<void> =>
    Atom.setIdleTTL(
      Atom.readable((get): void => {
        const registry = get.registry
        get.subscribe(
          importMatching.shown(id),
          (status) => {
            if (AsyncResult.isSuccess(status)) input.seen({ registry, id, state: status.value.state })
          },
          { immediate: true }
        )
        O.map(O.fromUndefinedOr(input.alongside), (follow) => follow({ get, id }))
      }),
      0
    )

/** The command ids of the column matches this page pressed on one import: its other presses are not matches. */
const columnMatchPresses = perKey((_id: ImportId) => Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive))

/**
 * The column matches this page pressed on one import that its status still shows on their way, oldest first: what
 * keeps a second match from being pressed. An ask for suggestions on its way is not one.
 *
 * @category constructors
 */
export const matchPendingOf = perKey((id: ImportId) =>
  Atom.readable((get): ReadonlyArray<string> => {
    const matches = get(columnMatchPresses(id))
    return A.filter(get(importMatching.pending(id)), (commandId) => HashSet.has(matches, commandId))
  })
)

/** A column match's change on the import's status, with its command id kept among the page's column matches. */
const countedAsMatch = (change: PendingChange<MatchColumn.Command>): PendingChange<MatchColumn.Command> => {
  const put: PendingChange<MatchColumn.Command>["put"] = dual(
    3,
    (
      registry: AtomRegistry.AtomRegistry,
      command: MatchColumn.Command,
      pressed: { readonly sent: Sent; readonly now: DateTime.Utc }
    ): void => {
      registry.update(columnMatchPresses(command.importId), HashSet.add<string>(pressed.sent.commandId))
      change.put(registry, command, pressed)
    }
  )
  return { put, answered: change.answered }
}

/** The import's state a press is predicted on: the one the screen shows, or the import's first while it has none. */
const stateOrInitial = (state: StatusState) => O.getOrElse(O.fromNullOr(state), () => Import.definition.initial)

/**
 * What `Import.predict` is given for a press: its time, version and command id, and the page's member as the actor the
 * server's session would give. None while the page has no member: then only the server can tell.
 */
const predictedAs = ({ member, ...at }: PredictAt) =>
  O.map(member, (who) => ({
    ...at,
    context: Context.make(
      CurrentActor,
      Actor.make({
        organizationId: who.organizationId,
        memberId: who.id,
        name: who.name,
        role: who.role,
        agent: O.none()
      })
    )
  }))

/**
 * What a model read of one import waits for: the receipts it owes, and the place the import's status watch has shown
 * on this page, when the page follows it. A read asked with it answers no older than what the page already shows.
 *
 * @category getters
 */
export const atLeastShown = (input: {
  readonly id: ImportId
  readonly get: Atom.AtomContext
  readonly atLeast: ReadonlyArray<Commit>
}): ReadonlyArray<Commit> => {
  const { id, get, atLeast } = input
  const shown = importMatching.shown(id)
  const position = get.registry.getNodes().has(shown)
    ? get.registry.get(shown).pipe(
        AsyncResult.value,
        O.flatMap((snapshot) => O.fromNullOr(snapshot.position))
      )
    : O.none()
  return O.match(position, {
    onNone: () => atLeast,
    onSome: ({ stream, seq }) => [...atLeast, Commit.make({ stream, version: seq })]
  })
}

/**
 * The requests for the review that have left: how many of its own, and the page's look at it the last one left in. A
 * save's own read is numbered with them in `asked`, and `landed` is the number of the one whose answer came last.
 */
interface ReviewsLeft {
  readonly count: number
  readonly look: unknown
  readonly asked: number
  readonly landed: number
}
const reviewsLeft = perKey((_id: ImportId) =>
  Atom.make(() => MutableRef.make<ReviewsLeft>({ count: 0, look: null, asked: 0, landed: 0 })).pipe(Atom.keepAlive)
)

/**
 * How many requests for the review have left so far. A read that is no request of its own, as a save's is, takes the
 * count before it leaves: a higher one when it lands says that a later request left meanwhile.
 *
 * @category getters
 */
export const countReviewsLeft = ({
  registry,
  id
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): number => MutableRef.get(registry.get(reviewsLeft(id))).count

/**
 * How many reads of the review have left so far, a save's own among them.
 *
 * @category getters
 */
export const countReviewsAsked = ({
  registry,
  id
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): number => MutableRef.get(registry.get(reviewsLeft(id))).asked

/**
 * Whether the review that landed last was asked for after `asked` of them had left: it then holds all that the server
 * had answered by that time.
 *
 * @category predicates
 */
export const reviewLandedSince = ({
  registry,
  id,
  asked
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly asked: number
}): boolean => MutableRef.get(registry.get(reviewsLeft(id))).landed > asked

/**
 * Numbers a read of the review as it leaves, and notes that number as its answer comes.
 *
 * @category combinators
 */
export const numberedReview =
  ({ registry, id }: { readonly registry: AtomRegistry.AtomRegistry; readonly id: ImportId }) =>
  <A, E, R>(read: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.suspend(() => {
      const left = registry.get(reviewsLeft(id))
      const { asked } = MutableRef.updateAndGet(left, (now) => ({ ...now, asked: now.asked + 1 }))
      return Effect.tap(read, () => Effect.sync(() => MutableRef.update(left, (now) => ({ ...now, landed: asked }))))
    })

/**
 * The page's look at the review now: the registry's node of its read, a new one each time the page takes the read up
 * again. What changes the import is heard (`catalogKeys.import`) only while it stands, though the answer is kept.
 * Compared by reference only.
 */
const reviewLook = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly id: ImportId }): unknown =>
  input.registry.getNodes().get(importReviewOf(input.id))

/**
 * The review projected from the model, with every stored item it compares, waiting for any match receipt from this page.
 *
 * @category constructors
 */
export const importReviewOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, get, atLeast) => {
      const { registry } = get
      return Effect.sync(() =>
        MutableRef.update(registry.get(reviewsLeft(id)), (left) => ({
          ...left,
          count: left.count + 1,
          look: reviewLook({ registry, id })
        }))
      ).pipe(
        Effect.andThen(
          Effect.suspend(() => wholeReview({ client, importId: id, atLeast: atLeastShown({ id, get, atLeast }) }))
        ),
        numberedReview({ registry, id })
      )
    },
    {
      reactivityKeys: catalogKeys.importRead(id),
      keep: "Page"
    }
  )
)

/** The count of matches a review was read at: the latest of the matchings it names. */
const matchingRead = (read: WholeReview): number =>
  A.reduce(read.columnsAt, 0, (latest, { matching }) => Num.max(latest, matching))

/** What a follower hears of an import, and how it tells that a review holds it. */
interface ReviewFollower {
  readonly get: Atom.AtomContext
  readonly id: ImportId
  /** The mark a review has reached, of the kind the follower hears. */
  readonly reached: (read: WholeReview) => number
  /** Whether this tab is sending acts whose saves bring a review of their own, which a mark heard meanwhile waits for. */
  readonly sending: Atom.Atom<boolean>
}

/** For a follower that hears nothing this tab's own acts bring a review for. */
const nothingSent = Atom.make(false)

/** The newest mark heard and not yet looked for in an answer, and how many requests had left when it was heard. */
interface MarkWaiting {
  readonly mark: number
  readonly left: number
}

/**
 * Takes each mark a mounted follower hears of an import, and asks for the review again where the page does not hold it.
 *
 * **Details**
 *
 * A request that is out is let finish: its answer is compared with the newest mark heard meanwhile, and the review is
 * asked for once more only where the answer is behind it. A request that left after a mark was heard is that mark's
 * one request, whoever asked for it and however it ends: a failure after it is left to the read's `back`. An answer the
 * page held before the follower was mounted is asked for again whatever it has reached, and so is one whose request
 * left in an earlier look: what changed in between was not heard.
 *
 * While this tab sends its own acts, each save brings the review read after it. A mark heard meanwhile, most often that
 * act's own, is compared once the sending has stopped.
 *
 * **Gotchas**
 *
 * Only for what carries a number the review names. An item changed elsewhere, the writing's progress and a suggestion
 * have none: they ask with `askImportAgain`.
 *
 * @category constructors
 */
export const followedReview = ({ get, id, reached, sending }: ReviewFollower): ((mark: number) => void) => {
  const { registry } = get
  const review = importReviewOf(id)
  const left = registry.get(reviewsLeft(id))
  let waiting = O.none<MarkWaiting>()
  let landsHere = false
  let mounted = true
  /** Whether the answer landed in this look at the review, and has reached the mark. */
  const holds = ({
    now,
    mark
  }: {
    readonly now: AsyncResult.AsyncResult<WholeReview, unknown>
    readonly mark: number
  }): boolean =>
    landsHere &&
    MutableRef.get(left).look === reviewLook({ registry, id }) &&
    AsyncResult.isSuccess(now) &&
    reached(now.value) >= mark
  /** Whether a mark heard may be compared now: the follower stands, and no act of this tab is on its way. */
  const mayCompare = (): boolean => mounted && !registry.get(sending)
  const settle = (): void => {
    if (O.isNone(waiting) || !mayCompare()) return
    const now = registry.get(review)
    if (now.waiting || AsyncResult.isInitial(now)) return
    const heard = waiting.value
    waiting = O.none()
    const askedSince = MutableRef.get(left).count > heard.left
    if (!askedSince && !holds({ now, mark: heard.mark })) registry.refresh(review)
  }
  get.subscribe(
    review,
    (now) => {
      if (now.waiting) landsHere = true
      // After the read has let go of an answer a screen gave it: what is compared is the answer that landed.
      else if (O.isSome(waiting)) later(registry, settle)
    },
    { immediate: true }
  )
  get.subscribe(sending, (now) => {
    if (!now && O.isSome(waiting)) later(registry, settle)
  })
  get.addFinalizer(() => {
    mounted = false
  })
  return (next) => {
    const mark = waiting.pipe(O.match({ onNone: () => next, onSome: (before) => Num.max(before.mark, next) }))
    waiting = O.some({ mark, left: MutableRef.get(left).count })
    later(registry, settle)
  }
}

/**
 * Asks again for an import, and for its review where the page holds one.
 *
 * @category programs
 */
export const askImportAgain = ({
  registry,
  id
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): void => {
  importViewOf(id).askAgain(registry, O.none())
  if (registry.getNodes().has(importReviewOf(id))) registry.refresh(importReviewOf(id))
}

/**
 * Refresh projected match details for a match confirmed in this or another tab, where the review read does not hold it.
 *
 * @category constructors
 */
export const followMatchReviewOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      let last = O.none<number>()
      const heard = followedReview({ get, id, reached: matchingRead, sending: nothingSent })
      get.subscribe(
        importMatching.shown(id),
        (reported) => {
          if (A.isReadonlyArrayNonEmpty(get.registry.get(matchPendingOf(id)))) return
          const matching = reported.pipe(
            AsyncResult.value,
            O.flatMap(({ state }) => O.map(O.liftPredicate(state, Open.is), (open) => open.matching))
          )
          O.map(matching, (next) => {
            if (O.exists(last, (previous) => previous === next)) return
            last = matching
            heard(next)
          })
        },
        { immediate: true }
      )
    }),
    0
  )
)

/**
 * Send the columns and matching captured when the person pressed, using one command id for every attempt.
 *
 * @category constructors
 */
export const sendColumnMatchOf = perKey((id: ImportId) =>
  catalogModel.command<MatchColumn.Command>()(
    (client, command, sent) => outlivesThePage(client.MatchColumn(command, sent)),
    {
      reactivityKeys: O.some([...catalogKeys.import(id), ...catalogKeys.activity]),
      shows: O.some(
        countedAsMatch(
          importMatching.predicted({
            key: (command: MatchColumn.Command) => command.importId,
            predict: dual(3, (state: StatusState, command: MatchColumn.Command, at: PredictAt): ImportPrediction =>
              O.match(predictedAs(at), {
                onNone: () => ImportPrediction.Unpredictable(),
                onSome: (options) => Import.predict(stateOrInitial(state), command, options)
              })
            )
          })
        )
      )
    }
  )
)

/**
 * Opens a confirmed import's review again (to fix what was not imported): its new view is put in place at once, and
 * the lists of open and past imports and the audit trail are asked again.
 *
 * @category programs
 */
export const reopenImport = apiRuntime.fn<ImportId>()(
  Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<ImportView, ImportEndpointError<"reopen">, AtomRegistry.AtomRegistry | CatalogClient> {
    const opened = yield* catalogApi.ask((api) => outlivesThePage(api.imports.reopen({ params: { id } })))
    const registry = yield* AtomRegistry.AtomRegistry
    registry.set(importViewOf(id), opened)
    invalidate(afterImportChange)
    return opened
  }),
  { concurrent: true }
)

/**
 * Takes a confirmed import back: its new view is put in place at once, and an open Items page asks once more
 * when the take-back's items have left (`itemsSettledFollowed`).
 *
 * @category programs
 */
export const takeBackImport = apiRuntime.fn<ImportView>()(
  Effect.fnUntraced(function* (
    view: ImportView
  ): Effect.fn.Return<ImportView, ImportEndpointError<"takeBack">, AtomRegistry.AtomRegistry | CatalogClient> {
    // The press's own id, made once and sent again with any retry, and the import's last change as the Result step
    // read it. It reaches the server even when the person leaves the page right after pressing.
    const payload = TakeBackRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(view.press).seen })
    const registry = yield* AtomRegistry.AtomRegistry
    const out = takeBacksOutOf(view.id)
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => registry.update(out, (count) => count + 1)),
      () =>
        outlivesThePage(catalogApi.ask((api) => api.imports.takeBack({ params: { id: view.id }, payload }))).pipe(
          Effect.tap((done) =>
            Effect.sync(() => {
              registry.set(importViewOf(view.id), done)
              invalidate([
                ...afterImportChange,
                ...catalogKeys.items,
                ...catalogKeys.itemFacets,
                ...catalogKeys.changes
              ])
              expectItemsSettled(registry)
            })
          )
        ),
      () => Effect.sync(() => registry.update(out, (count) => count - 1))
    )
  }),
  { concurrent: true }
)

/**
 * What the import's own `predict` says of an ask for suggestions on a state, with the rejection it would give;
 * unpredictable while the page has no member.
 */
const suggestionAskPrediction = (ask: {
  readonly state: StatusState
  readonly command: RecordSuggestion.Command
  readonly at: PredictAt
}) =>
  O.match(predictedAs(ask.at), {
    onNone: () => ImportPrediction.Unpredictable(),
    onSome: (options) => Import.predict(stateOrInitial(ask.state), ask.command, options)
  })

/**
 * Sends the press of Suggest fixes: the model records it and starts one pass for the import, or refuses it while a
 * pass on that import still runs. Nothing the pass makes changes a row: each suggestion waits for the person. The
 * press names no read: what a pass made arrives when the pass ends, which the import's status says. From the press
 * until the server settles it, the import's status shows the pass the model predicts, so the pass reads as running at
 * once.
 *
 * @category programs
 */
export const sendSuggestionAskOf = perKey((_id: ImportId) =>
  catalogModel.command<RecordSuggestion.Command>()(
    (client, command, sent) => outlivesThePage(client.RecordSuggestion(command, sent)),
    {
      reactivityKeys: O.none(),
      shows: O.some(
        importMatching.predicted({
          key: (command: RecordSuggestion.Command) => command.importId,
          predict: dual(3, (state: StatusState, command: RecordSuggestion.Command, at: PredictAt): ImportPrediction =>
            suggestionAskPrediction({ state, command, at })
          )
        })
      )
    }
  )
)

/**
 * Presses Suggest fixes as the model would take it, decided on the import's status the page shows. A press the
 * import's own `predict` refuses (a viewer's, one on an import that is not open, one while a pass still runs) ends at
 * once with that refusal and is never sent; `ended` reads it as it reads the server's. Any other press is sent, and its
 * pass shows as running from the press.
 *
 * **Details**
 *
 * Only a status the page holds is read, and a press on one it does not hold, or made while no member is known, is
 * sent for the server to decide.
 *
 * @category programs
 */
export const askSuggestions = (pressed: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly importId: ImportId
  readonly ended: (exit: Exit.Exit<unknown, unknown>) => void
}): void => {
  const { registry, importId, ended } = pressed
  const command = RecordSuggestion.Command.make({ importId })
  const shown = importMatching.shown(importId)
  const snapshot = registry.getNodes().has(shown) ? AsyncResult.value(registry.get(shown)) : O.none()
  const refusal = O.flatMap(snapshot, ({ state, cursor }) =>
    Match.valueTags(
      suggestionAskPrediction({
        state,
        command,
        at: PredictAt.make({
          now: apiNow(registry),
          version: cursor,
          commandId: newRequestId(),
          member: registry.get(memberAtom)
        })
      }),
      {
        Accepted: () => O.none(),
        Rejected: ({ rejection }) => O.some(rejection),
        Unpredictable: () => O.none()
      }
    )
  )
  O.match(refusal, {
    onNone: () => press({ registry, write: sendSuggestionAskOf(importId), value: command, ended }),
    onSome: (rejection) => ended(Exit.fail(rejection))
  })
}

/**
 * What the page's watch of one import shows of its suggestion passes: whether one runs now, how many were asked for,
 * and what the last one that ended did. None until the watch has shown an open import.
 *
 * @category constructors
 */
export const suggestionPassOf = perKey((id: ImportId) =>
  Atom.readable(
    (get): O.Option<{ readonly running: boolean; readonly asked: number; readonly last: O.Option<PassOutcome> }> =>
      get(importMatching.shown(id)).pipe(
        AsyncResult.value,
        O.flatMap(({ state }) => O.liftPredicate(state, Open.is)),
        O.map((open) => ({
          running: open.passAt !== 0,
          asked: open.suggestions,
          last: PassOutcomeText.decodeOption(open.lastPass)
        }))
      )
  )
)
