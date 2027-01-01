/**
 * The live Review step reads the catalog and sends the tab's durably queued acts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Equivalence from "effect/Equivalence"
import * as Exit from "effect/Exit"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"
import { sharedStorage } from "@beep/browser/Storage"
import { browserLocks } from "@beep/browser/Window"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import type { WholeReview, wholeReview } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { wholeReviewBy } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as Fold from "@inventory/catalog-domain/Review/ReviewFold.rules"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiRuntime, press as submit } from "@inventory/client/Api.runtime"
import { heldLocks, holdLock } from "@inventory/client/Locks.browser"
import { member, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { waitUntil } from "@inventory/client/Member.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { lockOf, takingOf } from "@inventory/client/Tab.rules"
import { toastCause } from "@inventory/client/Toast.browser"
import { RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { restored } from "@inventory/review/Draft/DraftStart.rules"
import type { Act as ReviewAct } from "@inventory/review/Draft/values/Act.value"
import { Act } from "@inventory/review/Draft/values/Act.value"
import type { HistoryPress } from "@inventory/review/Draft/values/HistoryStep.value"
import { HistoryStep } from "@inventory/review/Draft/values/HistoryStep.value"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { progressStorage } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { tabQueueOf } from "../Draft/Draft.atoms.ts"
import { rememberReviewWaiting } from "../Draft/Draft.runtime.ts"
import type { LineShown } from "../Draft/DraftHolds.rules.ts"
import { groupMovedSince, sinceDecidedOf } from "../Draft/GroupResend.rules.ts"
import {
  isRow,
  madeOver,
  refusedRowsShown,
  refusedSaidAgain,
  refusedWithin,
  sentAgainAs,
  settlingIds,
  stepsHeldBy
} from "../Draft/RefusedRows.rules.ts"
import { leftOnMatching, retryAfterRematch, retryQueuedReviewAct } from "../Draft/RetryQueuedReviewAct.rules.ts"
import { readerActFailure, readerActHeldNow, readerMatchedAgain } from "../Draft/ReviewActFailure.rules.ts"
import {
  acknowledgeAct,
  applyReviewReceipt,
  changedNothing,
  isDecidedSince,
  isReadBack,
  resumeActs,
  takenBackIn,
  waitingReviewPress
} from "../Draft/ReviewActQueue.rules.ts"
import {
  ReviewQueueNotKept,
  claimReviewAct,
  otherReviewQueues,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue
} from "../Draft/ReviewActStorage.rules.ts"
import { queueHistoryPress, reviewNoticeFromText } from "../Draft/ReviewHistoryAct.rules.ts"
import { queuePressOnReview } from "../Draft/ReviewPressAct.rules.ts"
import { QueuedActRefused, attemptQueuedReviewAct } from "../Draft/SendQueuedReviewAct.rules.ts"
import { staysAfterUndoFor } from "../Draft/UndoStays.rules.ts"
import { Keep } from "../Draft/values/Keep.value.ts"
import { LinePick } from "../Draft/values/LinePick.value.ts"
import { Outcome } from "../Draft/values/Outcome.value.ts"
import { QueuedCommand } from "../Draft/values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "../Draft/values/QueuedReviewAct.value.ts"
import { Retry } from "../Draft/values/Retry.value.ts"
import { ActHeld, ActNotSaved, ActWaiting, ReviewActEntry } from "../Draft/values/ReviewActEntry.value.ts"
import { Side } from "../Draft/values/Side.value.ts"
import { SinceDecided } from "../Draft/values/SinceDecided.value.ts"
import {
  countReviewsAsked,
  countReviewsLeft,
  followedReview,
  importReviewOf,
  numberedReview,
  reviewLandedSince
} from "../Import/Imports.atoms.ts"
import { askedOnce, askedWhenRefused } from "../Import/ReaderRefused.runtime.ts"
import { $I } from "../internal/identity.ts"
import { toRegionDecisions } from "./ImportReview.rules.ts"
import {
  askBeside,
  askHistory,
  askReviewAgain,
  askedEvery,
  asksAgainAfter,
  followHistoryOf,
  heardBeside,
  keptBeside,
  offeredHistoryOf,
  savedBeside,
  waitsAtMost
} from "./ReviewBeside.atoms.ts"

type ReviewRead = WholeReview
type Registry = AtomRegistry.AtomRegistry
type Receipt = Effect.Success<ReturnType<typeof attemptQueuedReviewAct>>
type ModelClient = Context.Service.Identifier<typeof CatalogMemberApi.Client>
type QueueFailure =
  | ReviewQueueNotKept
  | S.SchemaError
  | Effect.Error<ReturnType<typeof queueHistoryPress>>
  | Effect.Error<ReturnType<typeof retryQueuedReviewAct>>

const reads = (id: ImportId) => ({ keep: "Page" as const, reactivityKeys: catalogKeys.importRead(id) })

const changes = catalogModel.watched((client, id: ImportId) => client.ImportActs.watch(id).pipe(askedWhenRefused))

type Queue = ReadonlyArray<ReviewActEntry>
const queueStorage = progressStorage(sharedStorage)
const activeRunsOf = perKey((_key: string) => Atom.make(0).pipe(Atom.keepAlive))
const queueLock = perKey((_key: string) => Atom.make(Semaphore.makeUnsafe(1)).pipe(Atom.keepAlive))

/** Whether the review a saved act asks for is out. The next act waits for it, so one page asks for one at a time. */
const readingBackOf = perKey((_key: string) => Atom.make(false).pipe(Atom.keepAlive))

/**
 * The longest a save waits for one answer of its own read of the review. Reviewing 3,000 rows took at most 6.2 seconds
 * with six at once on one processor, and the page's other long reads give an answer 30 seconds: twice that ends only
 * one that hangs. It is for each answer, as a large import's review comes in several.
 */
const longestOwnAnswer = Duration.seconds(60)
const reviewWithLimit = wholeReviewBy<Effect.Error<ReturnType<typeof wholeReview>> | Cause.TimeoutError>(
  Effect.timeout(longestOwnAnswer)
)

/**
 * Whether a save's own read was ended because its answer took too long. The server can still be working on it, so for
 * `waitsAtMost` after it this tab asks for no review; the acts it saves meanwhile wait for the one asked for then.
 */
const restingOf = perKey((_key: string) => Atom.make(false).pipe(Atom.keepAlive))

/**
 * The review as it was when each undo of a group was sent, by the undo's command id, until a review holds the undo:
 * the undone group is gone from that one, and what stays after it is told from both.
 */
const beforeUndoOf = perKey((_key: string) =>
  Atom.make(() => MutableHashMap.empty<RequestId, ReviewRead>()).pipe(Atom.keepAlive)
)

/**
 * How many reads of the review had left when the server answered an act that it changed nothing, by the act's command id:
 * only one asked for after that is known to hold what it answered from. An act answered before this page was opened has
 * no number, as every read of this page was asked for after its answer.
 */
const answeredAtOf = perKey((_key: string) =>
  Atom.make(() => MutableHashMap.empty<RequestId, number>()).pipe(Atom.keepAlive)
)

const queueKey = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(O.all({ actor: get(member), tab: get(thisTab) }), ({ actor, tab }) =>
      reviewQueueKey({ organizationId: actor.organizationId, memberId: actor.id, importId: id, tab })
    )
  )
)

const keptQueue = perKey((id: ImportId) =>
  Atom.readable((get) =>
    get(queueKey(id)).pipe(
      O.flatMap((key) => get(tabQueueOf(key))),
      O.match({ onNone: () => ReviewActEntry.Collection.empty, onSome: (queue) => queue })
    )
  )
)

/**
 * The queue must be loaded under this member's tab before it can accept a press.
 *
 * @category constructors
 */
export const liveReviewReadyOf = perKey((id: ImportId) =>
  Atom.readable((get) => O.exists(get(queueKey(id)), (key) => O.isSome(get(tabQueueOf(key)))))
)

/**
 * A pending or refused act must be settled, and a saved one read back, before the displayed review can be confirmed.
 *
 * @category constructors
 */
export const liveReviewWaitingOf = perKey((id: ImportId) => Atom.map(keptQueue(id), (queue) => queue.length))

/**
 * Whether this tab holds a decision the server is not known to have. One that is saved and not read back is not one.
 *
 * @category predicates
 */
export const liveReviewUnsavedOf = perKey((id: ImportId) => Atom.map(keptQueue(id), A.some(ReviewActEntry.isUnsaved)))

/** A decision the server refused for good. Its row or its notice says why, and sending it again cannot save it. */
const isRefusedForGood = (entry: ReviewActEntry) => ReviewActEntry.guards.NotSaved(entry) && O.isSome(entry.refusal)

/**
 * Whether an act was refused for a role the member holds now. The refusal no longer holds, so it is not said any more;
 * the act stays unsaved until the person sends it or lets it go. While who is signed in is being asked, the role the
 * page holds is not known to be theirs.
 */
const roleHeldNow = Atom.readable((get) => {
  const known = get(whoIsSignedInAsked) ? O.none() : get(member)
  return (entry: ReviewActEntry): boolean =>
    ReviewActEntry.guards.NotSaved(entry) &&
    O.exists(
      entry.refusal,
      ({ rejection }) => NotPermitted.is(rejection) && O.exists(known, Member.allows(rejection.required))
    )
})

const sendingOf = perKey((id: ImportId) =>
  Atom.readable((get) => O.exists(get(queueKey(id)), (key) => get(activeRunsOf(key)) > 0))
)

/** Whether this tab asks for no review now but the one its save asks for: it sends acts, or rests after one that hung. */
const holdsReviewsOf = perKey((id: ImportId) =>
  Atom.readable((get) => get(sendingOf(id)) || O.exists(get(queueKey(id)), (key) => get(restingOf(key))))
)

/**
 * Whether a decision the rows show is still on its way to the server, so the review this tab read is behind them.
 *
 * @category predicates
 */
export const actOnItsWayOf = perKey((id: ImportId) =>
  Atom.readable((get) => get(sendingOf(id)) && !A.every(get(keptQueue(id)), ReviewActEntry.isRefused))
)

/**
 * Done once no decision of this tab is on its way to the server: at once when none is, and when the sending stops with
 * some unsaved. The review the tab holds then includes every decision that was saved, unless reading it again failed.
 *
 * @category programs
 */
export const onceActsAnswered = ({ registry, id }: { readonly registry: Registry; readonly id: ImportId }) =>
  waitUntil({ registry, atom: actOnItsWayOf(id), ready: (onItsWay) => !onItsWay })

/**
 * The decisions "Save again" can still save. Count held ones immediately, others once their sender has stopped.
 *
 * @category getters
 */
export const liveReviewNotSavedOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const queue = A.filter(get(keptQueue(id)), (entry) => ReviewActEntry.isUnsaved(entry) && !isRefusedForGood(entry))
    return get(sendingOf(id)) ? A.countBy(queue, ReviewActEntry.isRefused) : queue.length
  })
)

/** Which saved acts the review on screen holds: by its change, or for an act that changed nothing by when it was asked for. */
const heldByReview = ({
  registry,
  id,
  read
}: {
  readonly registry: Registry
  readonly id: ImportId
  readonly read: ReviewRead
}): ((entry: ReviewActEntry) => boolean) => {
  const hasReached = isReadBack(read.place.change)
  const answeredAt = O.map(registry.get(queueKey(id)), (key) => registry.get(answeredAtOf(key)))
  const wasAskedAfter = ({ commandId }: QueuedReviewAct): boolean =>
    answeredAt.pipe(
      O.flatMap(MutableHashMap.get(commandId)),
      O.match({ onNone: () => true, onSome: (asked) => reviewLandedSince({ registry, id, asked }) })
    )
  return (entry) => (changedNothing(entry) ? wasAskedAfter(entry.act) : hasReached(entry))
}

/** Whether the rows show an entry over the review: not a refused act, nor a saved one the review holds or an undo took. */
const isDrawnOver = ({ held, queue }: { readonly held: (entry: ReviewActEntry) => boolean; readonly queue: Queue }) => {
  const takenBack = takenBackIn(queue)
  return (entry: ReviewActEntry): boolean =>
    !ReviewActEntry.isRefused(entry) &&
    !held(entry) &&
    !(ReviewActEntry.guards.Saved(entry) && HashSet.has(takenBack, entry.change))
}

const shownWith = ({
  held,
  read,
  queue
}: {
  readonly held: (entry: ReviewActEntry) => boolean
  readonly read: ReviewRead
  readonly queue: Queue
}): SavedDecisions =>
  A.reduce(
    A.filter(queue, isDrawnOver({ held, queue })),
    R.fromIterableWith(read.decisions, (row): readonly [string, RowDecision] => [row.row, row.decision]),
    (decisions, entry) =>
      QueuedCommand.match(entry.act.command, {
        DecideRow: ({ row, flags }) =>
          O.match(FlagsText.decodeOption(flags), {
            onNone: () => decisions,
            onSome: (decision) => R.set(decisions, row, decision)
          }),
        DecideGroup: ({ patch, rows }) =>
          O.match(
            O.all({
              patches: GroupPatches.decodeOption(patch),
              rows: GroupRows.decodeOption(rows)
            }),
            {
              onNone: () => decisions,
              onSome: ({ patches, rows }) =>
                A.reduce(patches, decisions, (next, patch, index) =>
                  A.get(rows, index).pipe(
                    O.toArray,
                    A.flatten,
                    A.reduce(next, (all, row) => R.set(all, row, Fold.applyPatch(R.get(all, row), patch)))
                  )
                )
            }
          ),
        UndoRowStep: () => decisions,
        UndoGroup: () => decisions
      })
  )

/**
 * The decisions drawn in the active Review, including the presses still on this tab.
 *
 * **Details**
 *
 * Kept as the same object while they hold the same values. A press on its way changes its place in the queue several
 * times, and is then in the read as well: each builds these decisions anew, and every row is worked out from them.
 *
 * @category constructors
 */
export const liveReviewDecisionsOf = perKey((id: ImportId) =>
  Atom.withEquality(
    Atom.readable((get) =>
      get(importReviewOf(id)).pipe(
        AsyncResult.value,
        O.map((read) =>
          shownWith({ read, held: heldByReview({ registry: get.registry, id, read }), queue: get(keptQueue(id)) })
        )
      )
    ),
    Eq.asEquivalence()
  )
)

const isGroupDecision = QueuedCommand.guards.DecideGroup

/**
 * What a refused decision's line shows of it: the decision, why it cannot be sent, and what to say of a column matched
 * again. Only one that can be sent is read on the columns as they are now: what is left of it, or why none is.
 */
const shownOnMatching = ({
  command,
  matchedAgain,
  read,
  unsaved
}: {
  readonly command: DecideRow.Command
  readonly matchedAgain: string
  readonly read: ReviewRead
  readonly unsaved: O.Option<string>
}): Pick<Side, "decision" | "refused"> & Pick<LineShown, "moved"> => {
  const decision = FlagsText.decodeOption(command.flags)
  if (O.isSome(unsaved)) return { decision, refused: unsaved, moved: O.none() }
  const left = O.flatMap(decision, (decision) => leftOnMatching({ command, decision, read }))
  const moved = Eq.equals(left, decision) ? O.none() : O.some(matchedAgain)
  return O.isSome(left) ? { decision: left, refused: O.none(), moved } : { decision, refused: moved, moved: O.none() }
}

/**
 * A refused row stays visible with the saved decision and the tab's own side. A tab's older decision that its newest one
 * does not hold waits behind it, and has the line once that one is settled.
 *
 * @category constructors
 */
export const liveReviewLinesOf = perKey((id: ImportId) =>
  Atom.readable((get): R.ReadonlyRecord<string, LineShown> => {
    const read = AsyncResult.value(get(importReviewOf(id)))
    if (O.isNone(read)) return R.empty<string, LineShown>()
    const queue = get(keptQueue(id))
    const tab = get(thisTab)
    const lifted = get(roleHeldNow)
    const reader = get(readerWording)
    const matchedAgain = readerMatchedAgain(reader)
    const sentenceOf = readerActFailure({ reader, member: get(member) })
    const me = O.map(get(member), ({ id }) => id)
    const shown = A.filterMap(
      refusedRowsShown({ queue, tab }),
      Filter.fromPredicateOption((entry) => {
        const { command } = entry.act
        if (!isRow(command)) return O.none()
        const held = A.findFirst(read.value.decisions, (row) => row.row === command.row)
        const unsaved =
          ReviewActEntry.guards.NotSaved(entry) && !lifted(entry)
            ? O.map(entry.refusal, ({ rejection }) => sentenceOf({ command, rejection }).sentence)
            : O.none()
        const { decision, moved, refused } = shownOnMatching({ command, matchedAgain, read: read.value, unsaved })
        const overtaken =
          ReviewActEntry.guards.Held(entry) &&
          !O.exists(entry.refusal, ({ outcome }) => Outcome.is.SentAgainWithout(outcome)) &&
          !O.exists(held, ({ by }) => O.contains(me, by))
        const side = Side.make({
          decision,
          madeOn: command.madeOn,
          here: O.match(entry.act.originTab, { onNone: () => true, onSome: (origin) => O.contains(tab, origin) }),
          overtaken,
          refused
        })
        return O.some({
          row: command.row,
          side,
          saved: O.map(held, (row) => row.decision),
          moved,
          overtaken
        })
      })
    )
    return R.map(
      A.groupBy(shown, ({ row }) => row),
      (entries) => {
        const latest = A.lastNonEmpty(entries)
        return {
          sides: A.map(entries, ({ side }) => side),
          theirs: O.some(latest.saved),
          going: O.none(),
          moved: O.firstSomeOf(A.map(entries, ({ moved }) => moved)),
          since: latest.overtaken
        }
      }
    )
  })
)

/** The refused group decisions that wait for the person to save them again, their role being held now. */
const groupsToSaveOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const queue = get(keptQueue(id))
    const lifted = get(roleHeldNow)
    const settling = settlingIds(queue)
    return A.filterMap(
      queue,
      Filter.fromPredicateOption((entry) => {
        const { command, commandId } = entry.act
        return isGroupDecision(command) && lifted(entry) && !HashSet.has(settling, commandId)
          ? O.some({ command, commandId })
          : O.none()
      })
    )
  }).pipe(Atom.withEquality(Eq.equals))
)

/** Whether two answers of the review are the one object. Reading a large one through costs too much for every act. */
const sameRead = O.makeEquivalence(Equivalence.strictEqual())

/**
 * The review the check below compares with, or why there is none. Asking for it again changes neither: an answer that
 * says the same is kept as the object it was, so the review is compared by reference and never read through.
 */
const reviewComparedOf = perKey((id: ImportId) =>
  Atom.withEquality(
    Atom.map(importReviewOf(id), (review) => ({
      read: AsyncResult.value(review),
      failed: AsyncResult.cause(review)
    })),
    (held, next) => sameRead(held.read, next.read) && Eq.equals(held.failed, next.failed)
  )
)

/**
 * What keeps each of those from being saved as it was made (`groupMovedSince`), by command id: none where the check
 * found nothing, and no entry where it was not made.
 */
const groupsMoved = perKey((id: ImportId) =>
  catalogModel.queried(
    Effect.fnUntraced(function* (client, get): Effect.fn.Return<
      HashMap.HashMap<RequestId, O.Option<ReadonlyArray<string>>>,
      Effect.Error<ReturnType<typeof groupMovedSince>> | Atom.Failure<ReturnType<typeof importReviewOf>>
    > {
      const { read: compared, failed } = get(reviewComparedOf(id))
      const known = O.all({ me: get(member), read: compared })
      const groups = get(groupsToSaveOf(id))
      if (O.isNone(known) && O.isSome(failed)) return yield* Effect.failCause(failed.value)
      if (O.isNone(known)) return HashMap.empty()
      const { me, read } = known.value
      const checked = yield* Effect.forEach(
        groups,
        ({ command, commandId }) =>
          groupMovedSince({ client, command, me: me.id, read }).pipe(
            Effect.map((moved) => [commandId, moved] as const)
          ),
        { concurrency: 1 }
      )
      return HashMap.fromIterable(checked)
    }),
    reads(id)
  )
)

/**
 * Refusals that do not have a row to settle stay visible above the review. One refused for a role the member holds now
 * says that instead, and can be saved again. A group decision can only once a finished check found that nothing moved
 * under it, and says what to look at, or that the check runs or could not be read, until then.
 *
 * @category constructors
 */
export const liveReviewRefusalsOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const reader = get(readerWording)
    const lifted = get(roleHeldNow)
    const queue = get(keptQueue(id))
    const settling = settlingIds(queue)
    const check = get(groupsMoved(id))
    const sending = get(actOnItsWayOf(id))
    return A.filterMap(
      queue,
      Filter.fromPredicateOption((entry) => {
        const { command, commandId } = entry.act
        if (!ReviewActEntry.isRefused(entry) || isRow(command) || HashSet.has(settling, commandId)) return O.none()
        const since = isGroupDecision(command)
          ? sinceDecidedOf({ check, commandId })
          : SinceDecided.cases.Unmoved.make({})
        const held = lifted(entry)
        return O.map(entry.refusal, ({ rejection }) => ({
          commandId,
          sentence: held
            ? readerActHeldNow(reader)({ command, since, sending })
            : readerActFailure({ reader, member: get(member) })({ command, rejection }).sentence,
          canSave: held && SinceDecided.guards.Unmoved(since) && !sending
        }))
      })
    )
  })
)

/**
 * The model's review state is read-only. The region sends acts through its separate press atoms.
 *
 * @category constructors
 */
export const liveReviewStateOf = perKey((id: ImportId) =>
  Atom.writable(
    (get): ReviewState =>
      O.match(get(liveReviewDecisionsOf(id)), {
        onNone: () => restored({}),
        onSome: (decisions) => restored(toRegionDecisions(decisions))
      }),
    (_ctx, _next: ReviewState) => undefined
  )
)

/** One import's queue on this page. */
interface QueueOf {
  readonly registry: Registry
  readonly id: ImportId
  readonly key: string
}

/** What a run of the tab's queue was asked to do. */
const RunKind = LiteralKit(["Open", "Press", "History", "Retry", "Settle", "Dismiss", "Resend"]).pipe(
  $I.annotate("RunKind", {
    description:
      "Open the queue, queue a press or a history press, retry, settle held rows, dismiss a refusal, or send a refused act again"
  })
)
declare namespace RunKind {
  export type Encoded = "Open" | "Press" | "History" | "Retry" | "Settle" | "Dismiss" | "Resend"
}

class RunOpen extends S.Opaque<RunOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RunKind.Enum.Open) }).pipe(
    $I.annotate("RunOpen", { description: "Open the tab's queue and send what waits" })
  )
) {}
declare namespace RunOpen {
  export interface Encoded {
    readonly kind: "Open"
  }
}

class RunPress extends S.Opaque<RunPress, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RunKind.Enum.Press),
    press: Act.annotateKey({ description: "The row or group press the region made" })
  }).pipe($I.annotate("RunPress", { description: "Queue a press of the region" }))
) {}
declare namespace RunPress {
  export interface Encoded {
    readonly kind: "Press"
    readonly press: ReviewAct.Encoded
  }
}

class RunHistory extends S.Opaque<RunHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RunKind.Enum.History),
    direction: LiteralKit(["Undo", "Redo"]).annotateKey({ description: "Whether the step is undone or redone" }),
    step: HistoryStep
  }).pipe($I.annotate("RunHistory", { description: "Queue an Undo or a Redo of the history" }))
) {}
declare namespace RunHistory {
  export interface Encoded {
    readonly kind: "History"
    readonly direction: "Undo" | "Redo"
    readonly step: HistoryStep.Encoded
  }
}

class RunRetry extends S.Opaque<RunRetry, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RunKind.Enum.Retry) }).pipe(
    $I.annotate("RunRetry", { description: "Try the tab's held acts again" })
  )
) {}
declare namespace RunRetry {
  export interface Encoded {
    readonly kind: "Retry"
  }
}

class RunSettle extends S.Opaque<RunSettle, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RunKind.Enum.Settle),
    picks: S.Array(LinePick).annotateKey({ description: "The side the person kept for each held row" })
  }).pipe($I.annotate("RunSettle", { description: "Settle held rows by the person's picks" }))
) {}
declare namespace RunSettle {
  export interface Encoded {
    readonly kind: "Settle"
    readonly picks: ReadonlyArray<LinePick.Encoded>
  }
}

class RunDismiss extends S.Opaque<RunDismiss, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RunKind.Enum.Dismiss),
    dismissed: RequestId.annotateKey({ description: "The refused act whose message the person dismissed" })
  }).pipe($I.annotate("RunDismiss", { description: "Forget a refused act the person dismissed" }))
) {}
declare namespace RunDismiss {
  export interface Encoded {
    readonly kind: "Dismiss"
    readonly dismissed: RequestId.Encoded
  }
}

class RunResend extends S.Opaque<RunResend, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RunKind.Enum.Resend),
    resent: RequestId.annotateKey({ description: "The refused act the person asked to save again" })
  }).pipe($I.annotate("RunResend", { description: "Send a refused act again, now that the person's role allows it" }))
) {}
declare namespace RunResend {
  export interface Encoded {
    readonly kind: "Resend"
    readonly resent: RequestId.Encoded
  }
}

/** One request to the tab's queue, each carrying only what it needs. */
const RunRequest = RunKind.mapMembers(() =>
  Tuple.make(RunOpen, RunPress, RunHistory, RunRetry, RunSettle, RunDismiss, RunResend)
).pipe($I.annotate("RunRequest", { description: "One request to the tab's review queue" }), S.toTaggedUnion("kind"))
type RunRequest = typeof RunRequest.Type
declare namespace RunRequest {
  export type Encoded =
    | RunOpen.Encoded
    | RunPress.Encoded
    | RunHistory.Encoded
    | RunRetry.Encoded
    | RunSettle.Encoded
    | RunDismiss.Encoded
    | RunResend.Encoded
}

type Input = {
  readonly request: RunRequest
  readonly id: ImportId
  readonly key: string
  readonly tab: string
  readonly read: O.Option<ReviewRead>
  /** The queue the review was drawn from when the request was made: what the person saw as they pressed. */
  readonly drawn: Queue
}

const remember = ({
  registry,
  key,
  queue
}: {
  readonly registry: Registry
  readonly key: string
  readonly queue: Queue
}): void => {
  registry.set(tabQueueOf(key), O.some(queue))
  rememberReviewWaiting({ registry, key, waiting: A.some(queue, ReviewActEntry.isUnsaved) })
}

const keep = Effect.fnUntraced(function* ({
  key,
  queue,
  registry
}: {
  readonly key: string
  readonly queue: Queue
  readonly registry: Registry
}): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError> {
  if (!(yield* saveReviewQueue({ key, queue: O.some(queue), storage: queueStorage }))) {
    return yield* ReviewQueueNotKept.make({})
  }
  remember({ registry, key, queue })
})

/**
 * Keep what the server's answers leave of the queue. A browser that stores nothing more still shows it on this page;
 * its older entry has the act as sent, and sending that again under the same id changes nothing.
 */
const keepAnswered = (input: { readonly key: string; readonly queue: Queue; readonly registry: Registry }) =>
  keep(input).pipe(Effect.catch(() => Effect.sync(() => remember(input))))

/** The queue with one of its acts in a new state, or sent on under a new id. */
const setEntry = ({
  queue,
  act,
  entry
}: {
  readonly queue: Queue
  readonly act: QueuedReviewAct
  readonly entry: ReviewActEntry
}): Queue => A.map(queue, (current) => (current.act.commandId === act.commandId ? entry : current))

/** What the queue holds once the server has stored an act: it, as saved, without the refused ones it stands for. */
const queueOnReceipt = ({
  act,
  change,
  queue
}: {
  readonly act: QueuedReviewAct
  readonly change: number
  readonly queue: Queue
}): Queue => {
  const settled = act.settles.pipe(O.toArray, A.flatten, HashSet.fromIterable)
  const saidAgain = refusedSaidAgain({ act, queue })
  return A.filter(
    applyReviewReceipt(queue, act, change),
    (entry) =>
      !HashSet.has(settled, entry.act.commandId) &&
      !A.some(saidAgain, (other) => other.act.commandId === entry.act.commandId)
  )
}

/** What the queue holds once an act was refused, or could not be sent. */
const queueAfter = ({
  act,
  queue,
  rematch,
  failure
}: {
  readonly act: QueuedReviewAct
  readonly queue: Queue
  /** What becomes of an act refused for a column matched again, read afresh. */
  readonly rematch: Retry
  readonly failure: unknown
}): Queue => {
  const set = (entry: ReviewActEntry) => setEntry({ queue, act, entry })
  if (!QueuedActRefused.is(failure)) return set(ActWaiting.make({ act }))
  const dropped = () => acknowledgeAct(queue, act.commandId)
  // The decision it was made from is still in the queue, and says why it is not saved.
  if (O.isSome(act.settles)) return dropped()
  const refusal = O.some(failure)
  const held = () => set(ActHeld.make({ act, refusal }))
  return Outcome.matchOrElse(
    failure.outcome,
    {
      SentAgainWithout: () =>
        Retry.match(rematch, {
          Hold: held,
          Drop: dropped,
          Send: ({ act: again }) => set(ActWaiting.make({ act: sentAgainAs({ act, again }) }))
        }),
      NamedAndDropped: dropped,
      PressAgain: dropped,
      NotSaved: () => set(ActNotSaved.make({ act, refusal }))
    },
    held
  )
}

const queueIn = ({ registry, key }: { readonly registry: Registry; readonly key: string }): Queue =>
  O.match(registry.get(tabQueueOf(key)), { onNone: () => ReviewActEntry.Collection.empty, onSome: (queue) => queue })

/** Asks for the review again, unless this tab rests after one that hung: one is asked for at the end of that. */
const askUnlessResting = ({ registry, id, key }: QueueOf): void => {
  if (!registry.get(restingOf(key))) askReviewAgain({ registry, id })
}

/** Whether a request for the review is out. Looking at a review the page does not hold would ask for it. */
const isReviewOut = ({ registry, id }: Pick<QueueOf, "registry" | "id">): boolean =>
  registry.getNodes().has(importReviewOf(id)) && registry.get(importReviewOf(id)).waiting

/** Asks for the review once, `waitsAtMost` after a save's own read of it was ended. */
const askAfterRest = apiRuntime.fn<QueueOf>()(
  ({ registry, id, key }) =>
    Effect.sleep(waitsAtMost).pipe(
      Effect.andThen(
        Effect.sync(() => {
          // Asked for before the rest ends: whoever waits for that end finds the request out, and adds none.
          if (O.contains(registry.get(queueKey(id)), key) && !isReviewOut({ registry, id }))
            askReviewAgain({ registry, id })
        })
      ),
      Effect.ensuring(Effect.sync(() => registry.set(restingOf(key), false)))
    ),
  { concurrent: true }
)

/** After a save's own read failed: the review is asked for again at once, or after a rest where that read hung. */
const askAfterFailedRead = ({ cause, ...of }: QueueOf & { readonly cause: Cause.Cause<unknown> }): void => {
  if (cause.pipe(Cause.findErrorOption, O.exists(Cause.isTimeoutError))) {
    of.registry.set(restingOf(of.key), true)
    submit({ registry: of.registry, write: askAfterRest, value: of, ended: () => undefined })
  }
  askUnlessResting(of)
}

/** How long a saved act waits before the review is asked for again, or none where no act waits or asking is no use. */
const asksAgainAfterOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<Duration.Duration> => {
    const isUnread = A.some(get(keptQueue(id)), ReviewActEntry.guards.Saved) && !get(holdsReviewsOf(id))
    if (!isUnread) return O.none()
    return asksAgainAfter(get(importReviewOf(id)))
  })
)

/**
 * While a saved act waits for a review, asks for one again, however the last one went. The read's own `back` gives up on
 * an answer it cannot read and on a fault the server does not name, and Import would then wait for good. Where `back`
 * waits too, the first to ask ends the other's wait: the review is then out.
 */
const askedUntilReadBack = perKey((id: ImportId) =>
  apiRuntime.atom((get) =>
    askedEvery({
      wait: get(asksAgainAfterOf(id)),
      ask: () => askReviewAgain({ registry: get.registry, id })
    })
  )
)

/**
 * Asks for the review once more after the one that is out, for acts taken up from another tab that changed nothing: that
 * tab's server answers came before now, but not surely before the request that is out had left.
 */
const askAfterTakingUp = apiRuntime.fn<QueueOf>()(
  ({ registry, id, key }) =>
    waitUntil({ registry, atom: importReviewOf(id), ready: ({ waiting }) => !waiting }).pipe(
      Effect.timeoutOption(waitsAtMost),
      Effect.andThen(
        Effect.sync(() => {
          const isLeft = A.some(queueIn({ registry, key }), changedNothing)
          if (isLeft && O.contains(registry.get(queueKey(id)), key)) askUnlessResting({ registry, id, key })
        })
      )
    ),
  { concurrent: true }
)

const takeUp = Effect.fnUntraced(function* ({
  id,
  key,
  tab,
  registry,
  stillHere
}: {
  readonly id: ImportId
  readonly key: string
  readonly tab: string
  readonly registry: Registry
  readonly stillHere: () => boolean
}): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError> {
  const available = browserLocks()
  if (O.isNone(available)) return
  const locks = available.value
  for (const other of otherReviewQueues({ key, tab, storage: queueStorage })) {
    yield* Effect.gen(function* () {
      // A tab reloading under the old id waits for this lock before it opens its own queue.
      if (!(yield* holdLock({ locks, name: takingOf(other.tab), options: { ifAvailable: true } }))) return
      const held = yield* heldLocks(locks)
      if (A.contains(held, lockOf(other.tab)) || !stillHere()) return
      const found = yield* restoreReviewQueue({ key: other.key, storage: queueStorage })
      if (O.isNone(found)) return
      const own = queueIn({ registry, key })
      const unseen = A.filter(
        resumeActs(found.value),
        ({ act }) => !A.some(own, (entry) => entry.act.commandId === act.commandId)
      )
      const adopted = A.map(unseen, (entry) => {
        const act = QueuedReviewAct.make(
          Struct.assign(entry.act, { originTab: O.orElse(entry.act.originTab, () => O.some(other.tab)) })
        )
        return ReviewActEntry.match(entry, {
          Waiting: (waiting) => Struct.assign(waiting, { act }),
          Sent: (sent) => Struct.assign(sent, { act }),
          Saved: (saved) => Struct.assign(saved, { act }),
          Held: (held) => Struct.assign(held, { act }),
          NotSaved: (notSaved) => Struct.assign(notSaved, { act })
        })
      })
      // Save the command ids here first. If erasing the old entry fails, replaying either copy uses the same ids.
      const unchanged = A.filter(adopted, changedNothing)
      const asked = countReviewsAsked({ registry, id })
      A.forEach(unchanged, ({ act }) => MutableHashMap.set(registry.get(answeredAtOf(key)), act.commandId, asked))
      yield* keep({ key, registry, queue: A.appendAll(own, adopted) })
      queueStorage.remove(other.key)
      if (A.isReadonlyArrayNonEmpty(unchanged))
        submit({ registry, write: askAfterTakingUp, value: { registry, id, key }, ended: () => undefined })
    }).pipe(
      Effect.scoped,
      Effect.catchTag("LockRefused", () => Effect.void)
    )
  }
})

/** Shows the review a save brought, unless one that landed meanwhile holds a later act: that act would be taken back. */
const showUnlessOlder = ({
  registry,
  id,
  read
}: Pick<QueueOf, "registry" | "id"> & { readonly read: ReviewRead }): void => {
  const isOlder = registry.get(importReviewOf(id)).pipe(
    AsyncResult.value,
    O.exists(({ place }) => place.change > read.place.change)
  )
  if (!isOlder) registry.set(importReviewOf(id), read)
}

/**
 * Asks again for what a saved act changed besides the review, which its save brought. The review is asked for as well
 * where a request for it is still out, whose answer can be from before the act and would take the act's row back, and
 * where one left after the save's own read (`left` counts those before it), whose newer answer that read has replaced,
 * and where that read is behind the act.
 */
const askAfterSave = ({
  registry,
  id,
  left,
  isBehind
}: {
  readonly registry: Registry
  readonly id: ImportId
  readonly left: number
  readonly isBehind: boolean
}): void => {
  if (isBehind || registry.get(importReviewOf(id)).waiting || countReviewsLeft({ registry, id }) > left)
    return askReviewAgain({ registry, id })
  askBeside({ registry, id })
}

const isGroupUndo = QueuedCommand.guards.UndoGroup

/**
 * Once a group's undo has landed, the rows of it another person changed since, which stay as they are, said once:
 * "Row 14 was changed by Dana Whitfield and stays" after the undo completes.
 */
const sayWhatStays = ({
  registry,
  act,
  before,
  after
}: {
  readonly registry: Registry
  readonly act: QueuedReviewAct
  readonly before: O.Option<ReviewRead>
  readonly after: ReviewRead
}): void => {
  const { command } = act
  if (!isGroupUndo(command)) return
  const staysAfterUndo = staysAfterUndoFor(registry.get(readerWording))
  const said = O.match(O.all({ before, me: registry.get(member) }), {
    onNone: () => [],
    onSome: ({ before, me }) => staysAfterUndo({ before, after, undone: command.undo, me: me.id })
  })
  if (A.isReadonlyArrayNonEmpty(said)) toast(A.join(said, ". "))
}

/** Let go of the saved acts the review on screen holds, and say what stays of each group undone among them. */
const letGoReadBack = ({ registry, id, key }: QueueOf): Effect.Effect<void> =>
  registry.get(queueLock(key)).withPermit(
    Effect.suspend(() => {
      const read = AsyncResult.value(registry.get(importReviewOf(id)))
      if (O.isNone(read)) return Effect.void
      const isHeld = heldByReview({ registry, id, read: read.value })
      const [held, left] = A.partition(queueIn({ registry, key }), (entry) =>
        isHeld(entry) ? Result.succeed(entry) : Result.fail(entry)
      )
      if (A.isReadonlyArrayEmpty(held)) return Effect.void
      const befores = registry.get(beforeUndoOf(key))
      const answeredAt = registry.get(answeredAtOf(key))
      A.forEach(held, (entry) => {
        const { act } = entry
        if (!changedNothing(entry))
          sayWhatStays({ registry, act, before: MutableHashMap.get(befores, act.commandId), after: read.value })
        MutableHashMap.remove(befores, act.commandId)
        MutableHashMap.remove(answeredAt, act.commandId)
      })
      return keepAnswered({ registry, key, queue: left })
    })
  )

/** A review landed that no save asked for: it can hold acts whose own read failed. Nothing is sent, so no run starts. */
const reviewLanded = apiRuntime.fn<QueueOf>()((queue) => letGoReadBack(queue), { concurrent: true })

const runQueue = apiRuntime.fn<Input>()(
  Effect.fn("LiveReview.runQueue")(function* (input): Effect.fn.Return<
    void,
    never,
    ModelClient | AtomRegistry.AtomRegistry
  > {
    const { id, key } = input
    const registry = yield* AtomRegistry.AtomRegistry
    const client = yield* CatalogMemberApi.Client
    const lock = registry.get(queueLock(key))
    const stillHere = () => O.contains(registry.get(queueKey(id)), key)
    const showFailure = (cause: Cause.Cause<unknown>) => {
      if (stillHere()) {
        const reader = registry.get(readerWording)
        toastCause(cause, { lead: O.none(), reader })
      }
    }
    /** Take up this tab's queue as stored, unless this tab already holds it. */
    const restore = () =>
      lock.withPermit(
        Effect.gen(function* () {
          if (O.isSome(registry.get(tabQueueOf(key)))) return
          const stored = yield* restoreReviewQueue({ key, storage: queueStorage })
          remember({
            registry,
            key,
            queue: O.match(stored, { onNone: () => ReviewActEntry.Collection.empty, onSome: resumeActs })
          })
          yield* takeUp({ id, key, tab: input.tab, registry, stillHere })
        })
      )

    /** Queue the press or history step a request carries, on the read it was pressed on. */
    const queueRequest = Effect.fnUntraced(function* ({
      request,
      read
    }: {
      readonly request: RunRequest
      readonly read: ReviewRead
    }): Effect.fn.Return<
      void,
      ReviewQueueNotKept | S.SchemaError | Effect.Error<ReturnType<typeof queueHistoryPress>>,
      never
    > {
      const commandId = RequestId.make(SecureRandom.uuidV4Unsafe())
      const act = yield* RunRequest.match(request, {
        Press: ({ press }) =>
          queuePressOnReview({ importId: id, read, commandId, press }).pipe(
            Effect.map((act) => O.some(madeOver({ act, queue: input.drawn })))
          ),
        History: ({ step: selected, direction }) =>
          queueHistoryPress({ client, importId: id, read, commandId, selected, direction }),
        Open: () => Effect.succeedNone,
        Retry: () => Effect.succeedNone,
        Settle: () => Effect.succeedNone,
        Dismiss: () => Effect.succeedNone,
        Resend: () => Effect.succeedNone
      })
      if (O.isSome(act)) {
        yield* lock.withPermit(
          Effect.suspend(() => {
            const current = queueIn({ registry, key })
            const queue = A.append(current, waitingReviewPress(current, act.value))
            return keep({ key, registry, queue }).pipe(
              Effect.tapError(() => Effect.sync(() => remember({ registry, key, queue })))
            )
          })
        )
      }
    })

    /** Let go of an act that was not saved, as the person asked. */
    const dismiss = (dismissed: RequestId) =>
      lock.withPermit(
        Effect.suspend(() =>
          keep({
            registry,
            key,
            queue: A.filter(
              queueIn({ registry, key }),
              (entry) => entry.act.commandId !== dismissed || !ReviewActEntry.isRefused(entry)
            )
          })
        )
      )

    /**
     * Send an act that was not saved again, under a new id: the old one was answered with the refusal. A group
     * decision goes on the review as it is now, and only where nothing moved under it. The refused one stays in the
     * queue until this one is saved, so the decision outlasts another refusal.
     */
    const resend = Effect.fnUntraced(function* ({
      resent,
      read
    }: {
      readonly resent: RequestId
      readonly read: ReviewRead
    }): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError | Effect.Error<ReturnType<typeof groupMovedSince>>> {
      const isResent = (entry: ReviewActEntry) =>
        entry.act.commandId === resent && ReviewActEntry.guards.NotSaved(entry)
      const known = O.all({ entry: A.findFirst(queueIn({ registry, key }), isResent), me: registry.get(member) })
      if (O.isNone(known)) return
      const { act } = known.value.entry
      const { command } = act
      const commandId = RequestId.make(SecureRandom.uuidV4Unsafe())
      const isGroup = isGroupDecision(command)
      if (isGroup) {
        const moved = yield* groupMovedSince({ client, command, me: known.value.me.id, read })
        if (O.isSome(moved)) return
      }
      const again = QueuedReviewAct.make(
        isGroup
          ? Struct.assign(act, {
              commandId,
              command: DecideGroup.Command.make(Struct.assign(command, { seen: read.place.change })),
              settles: O.some([resent])
            })
          : Struct.assign(act, { commandId })
      )
      yield* lock.withPermit(
        Effect.suspend(() => {
          const queue = queueIn({ registry, key })
          if (!A.some(queue, isResent) || HashSet.has(settlingIds(queue), resent)) return Effect.void
          if (isGroup) {
            // The person's own saved act on one of its rows is newer than this one: the server is left to refuse it.
            const isOvertaken = isDecidedSince({ queue, group: command })
            const entry = isOvertaken ? ActWaiting.make({ act: again }) : waitingReviewPress(queue, again)
            return keep({ registry, key, queue: A.append(queue, entry) })
          }
          const others = A.filter(A.dropWhile(queue, P.not(isResent)), ReviewActEntry.guards.Saved)
          const over = A.appendAll(A.takeWhile(queue, P.not(isResent)), others)
          return keep({ registry, key, queue: setEntry({ queue, act, entry: waitingReviewPress(over, again) }) })
        })
      )
    })

    /**
     * Settle each picked row: drop ours for theirs, or send ours again with the decision kept. Only the decisions the
     * row's line showed at the press go with it, and those they hold.
     */
    const settle = Effect.fnUntraced(function* ({
      picks,
      read
    }: {
      readonly picks: RunSettle["picks"]
      readonly read: ReviewRead
    }): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError, never> {
      const shownThen = refusedRowsShown({ queue: input.drawn, tab: O.some(input.tab) })
      for (const pick of picks) {
        yield* lock.withPermit(
          Effect.gen(function* () {
            const queue = queueIn({ registry, key })
            const picked = refusedWithin({ queue, row: pick.rowId, steps: stepsHeldBy(shownThen) })
            const settling = settlingIds(queue)
            if (A.some(picked, ({ act }) => HashSet.has(settling, act.commandId))) return
            if (Keep.guards.Theirs(pick.keep)) {
              yield* keep({ key, registry, queue: A.filter(queue, (entry) => !A.contains(picked, entry)) })
              return
            }
            const chosen = pick.keep.decision
            // What a line showed is sent only where it is still what is left of the decision on this read's columns.
            const ours = A.findLast(
              picked,
              ({ act: { command } }) =>
                isRow(command) &&
                Eq.equals(
                  FlagsText.decodeOption(command.flags).pipe(
                    O.flatMap((decision) => leftOnMatching({ command, decision, read }))
                  ),
                  chosen
                )
            )
            if (O.isNone(ours) || !isRow(ours.value.act.command) || O.isNone(chosen)) return
            const command = ours.value.act.command
            const commandId = RequestId.make(SecureRandom.uuidV4Unsafe())
            const shown = R.get(toRegionDecisions(R.singleton(command.row, chosen.value)), command.row)
            if (O.isNone(shown)) return
            const resent = yield* queuePressOnReview({
              importId: id,
              commandId,
              read,
              press: Act.cases.Row.make({
                type: "Row",
                row: command.row,
                step: commandId,
                label: command.label,
                notice: reviewNoticeFromText(command.notice),
                decision: shown.value
              })
            })
            yield* keep({
              key,
              registry,
              queue: A.append(
                queue,
                waitingReviewPress(
                  queue,
                  QueuedReviewAct.make(
                    Struct.assign(resent, {
                      settles: O.some(A.map(picked, ({ act }) => act.commandId)),
                      over: O.some(stepsHeldBy(picked))
                    })
                  )
                )
              )
            })
          })
        )
      }
    })

    /** Try each held act again on a fresh read, now that the review is open or the person asked. */
    const retryHeld = Effect.fnUntraced(function* (
      read: ReviewRead
    ): Effect.fn.Return<
      void,
      ReviewQueueNotKept | S.SchemaError | Effect.Error<ReturnType<typeof retryQueuedReviewAct>>,
      never
    > {
      for (const entry of queueIn({ registry, key })) {
        if (!ReviewActEntry.guards.Held(entry)) continue
        const { refusal } = entry
        if (O.isNone(refusal)) continue
        const retried = yield* retryQueuedReviewAct({ client, act: entry.act, refusal: refusal.value, read })
        if (Retry.guards.Hold(retried)) continue
        yield* lock.withPermit(
          Effect.gen(function* () {
            const queue = queueIn({ registry, key })
            if (!A.contains(queue, entry) || HashSet.has(settlingIds(queue), entry.act.commandId)) return
            yield* keep({
              key,
              registry,
              queue: A.flatMap(queue, (current) =>
                current !== entry
                  ? [current]
                  : Retry.match(retried, {
                      Hold: () => [current],
                      Drop: () => [],
                      Send: ({ act }) => [ActWaiting.make({ act: sentAgainAs({ act: entry.act, again: act }) })]
                    })
              )
            })
          })
        )
      }
    })

    /** What a request asks of the queue, in order: its press, a dismissal or a resend, then settling or retrying on its read. */
    const handle = Effect.fnUntraced(function* ({
      request,
      read
    }: {
      readonly request: RunRequest
      readonly read: O.Option<ReviewRead>
    }): Effect.fn.Return<void, QueueFailure, never> {
      if (O.isSome(read)) yield* queueRequest({ request, read: read.value })
      if (RunRequest.guards.Dismiss(request)) yield* dismiss(request.dismissed)
      if (O.isNone(read)) return
      if (RunRequest.guards.Resend(request)) yield* resend({ resent: request.resent, read: read.value })
      if (RunRequest.guards.Settle(request)) yield* settle({ picks: request.picks, read: read.value })
      if (RunRequest.isAnyOf([RunKind.Enum.Open, RunKind.Enum.Retry])(request)) yield* retryHeld(read.value)
    })

    /** Say why an act was not saved. */
    const showRefusal = Effect.fnUntraced(function* ({
      act,
      failure
    }: {
      readonly act: QueuedReviewAct
      readonly failure: unknown
    }): Effect.fn.Return<void> {
      if (!stillHere()) return
      if (!QueuedActRefused.is(failure)) return showFailure(Cause.fail(failure))
      const { rejection } = failure
      const said = readerActFailure({ reader: registry.get(readerWording), member: registry.get(member) })({
        command: act.command,
        rejection
      })
      toast.error(said.title, { description: said.sentence })
      // The role this page holds may be an old one, so who is signed in is asked again.
      if (NotPermitted.is(rejection)) yield* askedOnce
    })

    /** The next act of the queue, marked as sent: none while another one, or the review after it, is out. */
    const claimNext = lock.withPermit(
      Effect.gen(function* () {
        if (registry.get(readingBackOf(key))) return O.none()
        const next = yield* claimReviewAct({ key, queue: queueIn({ registry, key }), storage: queueStorage })
        O.map(next, ({ queue }) => registry.set(tabQueueOf(key), O.some(queue)))
        return O.map(next, ({ act }) => act)
      })
    )

    /**
     * Let a review that is out land first: a file at the import's limits is reviewed whole for each request, and the
     * server's memory does not hold two of those at once. A page opened with an act still waiting asks for the review
     * and sends the act in the same moment. True when the review then on screen holds the act. One that hangs is
     * waited for no longer than `waitsAtMost`.
     */
    const landsWithAct = Effect.fnUntraced(function* (change: number): Effect.fn.Return<boolean> {
      const review = importReviewOf(id)
      yield* waitUntil({ registry, atom: review, ready: ({ waiting }) => !waiting }).pipe(
        Effect.timeoutOption(waitsAtMost)
      )
      // An act that changed nothing has no number to look for.
      return (
        change > 0 &&
        registry.get(review).pipe(
          AsyncResult.value,
          O.exists(({ place }) => place.change >= change)
        )
      )
    })

    /**
     * Ask for the review that holds a saved act. Whatever comes of it the act is saved: where it fails, the act stays
     * drawn, nothing is said of saving, and the review is asked for again by itself.
     */
    const readBack = Effect.fnUntraced(function* ({
      change,
      commits
    }: {
      readonly change: number
      readonly commits: Receipt["commits"]
    }): Effect.fn.Return<void, never, ModelClient> {
      if (!stillHere()) return
      if (registry.get(restingOf(key))) return askUnlessResting({ registry, id, key })
      const hasLanded = yield* landsWithAct(change)
      if (!stillHere()) return
      if (hasLanded) {
        yield* letGoReadBack({ registry, id, key })
        return askBeside({ registry, id })
      }
      const left = countReviewsLeft({ registry, id })
      const read = yield* catalogModel
        .ask((client) => reviewWithLimit({ client, importId: id, atLeast: commits }))
        .pipe(numberedReview({ registry, id }), Effect.exit)
      if (!stillHere()) return
      if (Exit.isFailure(read)) return askAfterFailedRead({ registry, id, key, cause: read.cause })
      showUnlessOlder({ registry, id, read: read.value })
      yield* letGoReadBack({ registry, id, key })
      askAfterSave({ registry, id, left, isBehind: read.value.place.change < change })
    })

    /** The server has the act: that is kept before anything else is asked, then the review is read. */
    const onReceipt = ({
      act,
      before,
      receipt
    }: {
      readonly act: QueuedReviewAct
      readonly before: O.Option<ReviewRead>
      readonly receipt: Receipt
    }) => {
      const { change } = receipt.reply
      const readings = readingBackOf(key)
      return lock
        .withPermit(
          Effect.suspend(() => {
            registry.set(readings, true)
            if (stillHere()) savedBeside({ registry, id, change, commits: receipt.commits })
            if (change === 0)
              MutableHashMap.set(registry.get(answeredAtOf(key)), act.commandId, countReviewsAsked({ registry, id }))
            if (isGroupUndo(act.command) && O.isSome(before))
              MutableHashMap.set(registry.get(beforeUndoOf(key)), act.commandId, before.value)
            return keepAnswered({
              key,
              registry,
              queue: queueOnReceipt({ act, change, queue: queueIn({ registry, key }) })
            })
          })
        )
        .pipe(
          Effect.andThen(readBack({ change, commits: receipt.commits })),
          Effect.ensuring(Effect.sync(() => registry.set(readings, false)))
        )
    }

    /** The act was refused, or its answer never came: the queue says which, and the review is asked for again. */
    const onFailure = Effect.fnUntraced(function* ({
      act,
      failure
    }: {
      readonly act: QueuedReviewAct
      readonly failure: Effect.Error<ReturnType<typeof attemptQueuedReviewAct>> | NotSentElsewhere
    }): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError, ModelClient> {
      yield* showRefusal({ act, failure })
      const rematch = yield* retryAfterRematch({ client, act, failure: O.some(failure) })
      yield* lock.withPermit(
        Effect.suspend(() =>
          keep({ key, registry, queue: queueAfter({ act, queue: queueIn({ registry, key }), rematch, failure }) })
        ).pipe(
          Effect.tapError(() =>
            Effect.sync(() => {
              const queue = setEntry({ queue: queueIn({ registry, key }), act, entry: ActWaiting.make({ act }) })
              remember({ registry, key, queue })
            })
          )
        )
      )
      if (!stillHere()) return
      // The server refused what the page offered: what can be undone may have changed with it.
      askHistory({ registry, id })
      askUnlessResting({ registry, id, key })
    })

    /** Claim and send the next act of the queue: true to go on, false when the queue is done or this tab must stop. */
    const sendNext = Effect.fnUntraced(function* (): Effect.fn.Return<
      boolean,
      ReviewQueueNotKept | S.SchemaError,
      ModelClient
    > {
      const next = yield* claimNext
      if (O.isNone(next)) return false
      const act = next.value
      if (!stillHere()) {
        yield* lock.withPermit(
          Effect.suspend(() =>
            keep({
              key,
              registry,
              queue: setEntry({ queue: queueIn({ registry, key }), act, entry: ActWaiting.make({ act }) })
            })
          )
        )
        return false
      }
      // The groups as this screen held them when the act was sent: an undone group is gone from the read after it.
      const before = AsyncResult.value(registry.get(importReviewOf(id)))
      const sent = yield* catalogModel.ask((client) => attemptQueuedReviewAct({ client, act })).pipe(Effect.result)
      if (Result.isSuccess(sent)) {
        yield* onReceipt({ act, before, receipt: sent.success })
        return true
      }
      yield* onFailure({ act, failure: sent.failure })
      return QueuedActRefused.is(sent.failure)
    })

    const run = Effect.fnUntraced(function* (): Effect.fn.Return<void, QueueFailure, ModelClient> {
      if (!stillHere()) return
      yield* restore()
      yield* letGoReadBack({ registry, id, key })
      yield* handle(input)
      while (stillHere()) {
        if (!(yield* sendNext())) return
      }
    })
    const runs = activeRunsOf(key)
    yield* Effect.acquireUseRelease(
      Effect.sync(() => registry.update(runs, (count) => count + 1)),
      run,
      () => Effect.sync(() => registry.update(runs, (count) => count - 1))
    ).pipe(Effect.catchCause((cause) => Effect.sync(() => showFailure(cause))))
  }),
  { concurrent: true }
)

const dispatch = ({
  id,
  request,
  registry
}: {
  readonly id: ImportId
  readonly request: RunRequest
  readonly registry: Registry
}): void => {
  O.map(O.all({ key: registry.get(queueKey(id)), tab: registry.get(thisTab) }), ({ key, tab }) =>
    submit({
      registry,
      write: runQueue,
      value: {
        request,
        id,
        key,
        tab,
        read: AsyncResult.value(registry.get(importReviewOf(id))),
        drawn: registry.get(keptQueue(id))
      },
      ended: () => undefined
    })
  )
}

const isBeingSaved = ReviewActEntry.isAnyOf(["Waiting", "Sent"])

/** The change of the newest saved act a queue holds, or 0 where it holds none that changed something. */
const newestSavedIn = (queue: Queue): number =>
  A.reduce(A.filter(queue, ReviewActEntry.guards.Saved), 0, (newest, { change }) => Math.max(newest, change))

/**
 * Whether an act of this tab is not yet answered, as its follower sees the queue. Read from here and not from the queue,
 * so that looking at the history alone keeps nothing in the browser.
 */
const isSavingOf = perKey((_id: ImportId) => Atom.make(false).pipe(Atom.keepAlive))

/**
 * Follow the import's model changes and resume the current tab's persisted queue.
 *
 * @category constructors
 */
export const followLiveReviewOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const open = () => dispatch({ id, request: RunOpen.make({}), registry: get.registry })
      get.subscribe(queueKey(id), open, { immediate: true })
      const heard = followedReview({ get, id, reached: ({ place }) => place.change, sending: holdsReviewsOf(id) })
      // An answer held from before is asked for again once, also where the watch has no act to say.
      heard(0)
      // At once too: an act heard while the step was left is held by the watch, and is not said again.
      get.subscribe(
        changes(id),
        (change) => {
          if (!AsyncResult.isSuccess(change)) return
          const entry = O.fromNullOr(change.value.state)
          // No act yet: the review that is out, or shown, is the import as it was staged.
          if (O.isNone(entry)) return
          heard(entry.value.event.change)
          heardBeside({ registry: get.registry, id, change: entry.value.event.change, sending: holdsReviewsOf(id) })
        },
        { immediate: true }
      )
      get.subscribe(importReviewOf(id), (read) => {
        if (!AsyncResult.isSuccess(read) || read.waiting) return
        const queue = get.registry.get(keptQueue(id))
        if (A.some(queue, ReviewActEntry.guards.Held)) return open()
        const key = get.registry.get(queueKey(id))
        const { registry } = get
        if (O.isNone(key) || !A.some(queue, heldByReview({ registry, id, read: read.value }))) return
        submit({ registry, write: reviewLanded, value: { registry, id, key: key.value }, ended: () => undefined })
      })
      get.mount(importReviewOf(id).back)
      get.mount(askedUntilReadBack(id))
      get.mount(followHistoryOf(id))
      get.subscribe(
        keptQueue(id),
        (queue) => {
          keptBeside({ registry: get.registry, id, change: newestSavedIn(queue) })
          get.registry.set(isSavingOf(id), A.some(queue, isBeingSaved))
        },
        { immediate: true }
      )
      get.mount(groupsMoved(id).back)
    }),
    0
  )
)

/**
 * Send the region's row and group presses through the model queue.
 *
 * @category constructors
 */
export const liveReviewPressOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, press: ReviewAct) => dispatch({ id, request: RunPress.make({ press }), registry: ctx.get(registryOf) })
  )
)

const nothingToUndo = ReviewHistory.make({ undo: [], redo: [] })

/**
 * The Review region reads and invokes history against the model. It offers none while an act of this tab is still being
 * saved, or is saved and not in the history read: the step on top would be an earlier one than the person just made.
 *
 * @category constructors
 */
export const liveReviewHistoryOf = perKey((id: ImportId) => ({
  stacks: Atom.readable((get) => (get(isSavingOf(id)) ? nothingToUndo : get(offeredHistoryOf(id)))),
  onPress: Atom.writable(
    () => undefined,
    (ctx, history: HistoryPress) => dispatch({ id, request: RunHistory.make(history), registry: ctx.get(registryOf) })
  )
}))

/**
 * Try the tab's waiting acts again under their saved ids.
 *
 * @category constructors
 */
export const retryLiveReviewOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, _request: void) => dispatch({ id, request: RunRetry.make({}), registry: ctx.get(registryOf) })
  )
)

/**
 * Apply one of the explicit choices a person makes for a held row.
 *
 * @category constructors
 */
export const settleLiveReviewOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, picks: ReadonlyArray<LinePick>) =>
      dispatch({ id, request: RunSettle.make({ picks }), registry: ctx.get(registryOf) })
  )
)

/**
 * Forget a refused non-row act when the person dismisses its message.
 *
 * @category constructors
 */
export const dismissLiveReviewRefusalOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, dismissed: RequestId) =>
      dispatch({ id, request: RunDismiss.make({ dismissed }), registry: ctx.get(registryOf) })
  )
)

/**
 * Send a refused non-row act again when the person asks, once their role allows it.
 *
 * @category constructors
 */
export const resendLiveReviewRefusalOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, resent: RequestId) => dispatch({ id, request: RunResend.make({ resent }), registry: ctx.get(registryOf) })
  )
)
