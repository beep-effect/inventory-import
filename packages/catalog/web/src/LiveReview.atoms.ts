/**
 * The live Review step reads the catalog and sends the tab's durably queued acts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { toast } from "sonner"

import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as Fold from "@inventory/catalog-domain/Review/ReviewFold.rules"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { apiRuntime, perKey, registryOf, press as submit } from "@inventory/client/Api"
import { heldLocks, holdLock } from "@inventory/client/Locks"
import { member } from "@inventory/client/MemberAtoms"
import { sayError, toastCause } from "@inventory/client/SayError"
import { sharedStorage } from "@inventory/client/Storage"
import { browserLocks, lockOf, takingOf, thisTab } from "@inventory/client/TabAtoms"
import { RequestId } from "@inventory/kernel/Ids"
import { restored } from "@inventory/review/ReviewDraft"
import type { HistoryPress, Act as ReviewAct, ReviewState } from "@inventory/review/ReviewTypes"
import { Act, ReviewHistory } from "@inventory/review/ReviewTypes"

import { catalogKeys } from "./Catalog.data.ts"
import { catalogModel } from "./Catalog.runtime.ts"
import { rememberReviewWaiting } from "./Draft.atoms.ts"
import type { LinePick } from "./Draft.state.ts"
import { Keep, Side } from "./Draft.state.ts"
import { toRegionDecisions } from "./ImportReview.rules.ts"
import { importView } from "./Imports.atoms.ts"
import { staysAfterUndo } from "./UndoStays.rules.ts"
import type { QueuedReviewAct } from "./internal/QueuedReviewAct.schema.ts"
import { ReviewActEntry } from "./internal/QueuedReviewAct.schema.ts"
import type { LineShown } from "./internal/draftHolds.ts"
import { retryQueuedReviewAct } from "./internal/retryQueuedReviewAct.ts"
import { acknowledgeAct, resumeActs } from "./internal/reviewActQueue.ts"
import {
  ReviewQueueNotKept,
  claimReviewAct,
  otherReviewQueues,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue
} from "./internal/reviewActStorage.ts"
import { queueHistoryPress, readReviewHistory } from "./internal/reviewHistoryAct.ts"
import { queuePressOnReview } from "./internal/reviewPressAct.ts"
import { QueuedActRefused, attemptQueuedReviewAct } from "./internal/sendQueuedReviewAct.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ReviewRead = Effect.Success<ReturnType<Client["ImportReview"]>>
type Registry = AtomRegistry.AtomRegistry
type ModelClient = Context.Service.Identifier<typeof CatalogMemberApi.Client>
type QueueFailure =
  | ReviewQueueNotKept
  | S.SchemaError
  | Effect.Error<ReturnType<typeof queueHistoryPress>>
  | Effect.Error<ReturnType<typeof retryQueuedReviewAct>>

const reads = (id: ImportId) => ({ keep: "page" as const, reactivityKeys: [catalogKeys.import(id)] })

/** The review at the last place its projection wrote. */
export const liveReview = perKey((id: ImportId) =>
  catalogModel.queried((client, _get, atLeast) => client.ImportReview({ importId: id }, { atLeast }), reads(id))
)

const history = perKey((id: ImportId) =>
  catalogModel.queried((client) => readReviewHistory({ client, importId: id }), reads(id))
)
const changes = catalogModel.watched((client, id: ImportId) => client.ImportActs.watch(id))

type Queue = ReadonlyArray<ReviewActEntry>
const empty: Queue = []
const tabQueue = perKey((_key: string) => Atom.make<O.Option<Queue>>(O.none()).pipe(Atom.keepAlive))
const queueLock = perKey((_key: string) => Atom.make(Semaphore.makeUnsafe(1)).pipe(Atom.keepAlive))

const queueKey = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(O.all({ actor: get(member), tab: get(thisTab) }), ({ actor, tab }) =>
      reviewQueueKey({ organizationId: actor.organizationId, memberId: actor.id, importId: id, tab })
    )
  )
)

const keptQueue = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.match(
      O.flatMap(get(queueKey(id)), (key) => get(tabQueue(key))),
      { onNone: () => empty, onSome: (queue) => queue }
    )
  )
)

/** The queue must be loaded under this member's tab before it can accept a press. */
export const liveReviewReady = perKey((id: ImportId) =>
  Atom.readable((get) => O.exists(get(queueKey(id)), (key) => O.isSome(get(tabQueue(key)))))
)

/** A pending or refused act must be settled before the displayed review can be confirmed. */
export const liveReviewWaiting = perKey((id: ImportId) => Atom.map(keptQueue(id), (queue) => queue.length))

const shownWith = ({ read, queue }: { readonly read: ReviewRead; readonly queue: Queue }): SavedDecisions =>
  A.reduce(
    queue,
    R.fromEntries(A.map(read.decisions, (row): readonly [string, RowDecision] => [row.row, row.decision])),
    (decisions, { act, state }) => {
      if (state === "held" || state === "notSaved") return decisions
      return Match.value(act.command).pipe(
        Match.tagsExhaustive({
          DecideRow: ({ row, flags }) =>
            O.match(S.decodeOption(FlagsText)(flags), {
              onNone: () => decisions,
              onSome: (decision) => ({ ...decisions, [row]: decision })
            }),
          DecideGroup: ({ patch, rows }) =>
            O.match(
              O.all({
                patches: S.decodeOption(GroupPatches)(patch),
                rows: S.decodeOption(GroupRows)(rows)
              }),
              {
                onNone: () => decisions,
                onSome: ({ patches, rows }) =>
                  A.reduce(patches, decisions, (next, patch, index) =>
                    A.reduce(
                      O.match(A.get(rows, index), { onNone: () => [], onSome: (part) => part }),
                      next,
                      (all, row) => ({ ...all, [row]: Fold.applyPatch(R.get(all, row), patch) })
                    )
                  )
              }
            ),
          UndoRowStep: () => decisions,
          UndoGroup: () => decisions
        })
      )
    }
  )

/** The decisions drawn in the active Review, including the presses still on this tab. */
export const liveReviewDecisions = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(AsyncResult.value(get(liveReview(id))), (read) => shownWith({ read, queue: get(keptQueue(id)) }))
  )
)

const isRow = S.is(DecideRow.Command)

/** A refused row stays visible with the saved decision and the tab's own side. */
export const liveReviewLines = perKey((id: ImportId) =>
  Atom.readable((get): Readonly<Record<string, LineShown>> => {
    const read = AsyncResult.value(get(liveReview(id)))
    if (O.isNone(read)) return {}
    return A.reduce(get(keptQueue(id)), R.empty<string, LineShown>(), (lines, entry) => {
      const { command } = entry.act
      if ((entry.state !== "held" && entry.state !== "notSaved") || !isRow(command)) return lines
      const decision = S.decodeOption(FlagsText)(command.flags)
      const saved = O.map(
        A.findFirst(read.value.decisions, (row) => row.row === command.row),
        (row) => row.decision
      )
      const refused =
        entry.state === "notSaved"
          ? O.map(entry.refusal, ({ rejection }) => sayError(rejection, { fields: {} }).sentence)
          : O.none()
      const side = Side.make({
        decision,
        madeOn: command.madeOn,
        here: true,
        overtaken: entry.state === "held",
        refused
      })
      const earlier = O.match(R.get(lines, command.row), { onNone: () => [], onSome: (line) => line.sides })
      return {
        ...lines,
        [command.row]: {
          sides: A.append(earlier, side),
          theirs: O.some(saved),
          going: O.none(),
          since: entry.state === "held"
        }
      }
    })
  })
)

/** Refusals that do not have a row to settle stay visible above the review. */
export const liveReviewRefusals = perKey((id: ImportId) =>
  Atom.map(keptQueue(id), (queue) =>
    A.getSomes(
      A.map(queue, ({ state, act, refusal }) => {
        if ((state !== "held" && state !== "notSaved") || isRow(act.command)) return O.none()
        return O.map(refusal, ({ rejection }) => ({
          commandId: act.commandId,
          sentence: sayError(rejection, { fields: {} }).sentence,
          dismiss: state === "notSaved"
        }))
      })
    )
  )
)

const stateOnModel = perKey((id: ImportId) =>
  Atom.writable(
    (get): ReviewState =>
      O.match(get(liveReviewDecisions(id)), {
        onNone: () => restored({}),
        onSome: (decisions) => restored(toRegionDecisions(decisions))
      }),
    (_ctx, _next: ReviewState) => undefined
  )
)

/** The model's review state is read-only. The region sends acts through its separate press atoms. */
export const liveReviewState = stateOnModel

type Input = {
  readonly kind: "open" | "press" | "history" | "retry" | "settle" | "dismiss"
  readonly id: ImportId
  readonly key: string
  readonly tab: string
  readonly read: O.Option<ReviewRead>
  readonly press: O.Option<ReviewAct>
  readonly history: O.Option<HistoryPress>
  readonly picks?: ReadonlyArray<LinePick>
  readonly dismissed?: RequestId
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
  registry.set(tabQueue(key), O.some(queue))
  rememberReviewWaiting({ registry, key, waiting: A.isReadonlyArrayNonEmpty(queue) })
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
  if (!(yield* saveReviewQueue({ key, queue: O.some(queue), storage: sharedStorage }))) {
    return yield* ReviewQueueNotKept.make({})
  }
  remember({ registry, key, queue })
})

const setEntry = ({
  queue,
  act,
  state,
  refusal
}: {
  readonly queue: Queue
  readonly act: QueuedReviewAct
  readonly state: ReviewActEntry["state"]
  readonly refusal?: QueuedActRefused
}): Queue =>
  A.map(queue, (entry) =>
    entry.act.commandId === act.commandId
      ? ReviewActEntry.make({ act, state, refusal: O.fromUndefinedOr(refusal) })
      : entry
  )

const queueIn = ({ registry, key }: { readonly registry: Registry; readonly key: string }): Queue =>
  O.match(registry.get(tabQueue(key)), { onNone: () => empty, onSome: (queue) => queue })

const takeUp = Effect.fnUntraced(function* ({
  key,
  tab,
  registry,
  stillHere
}: {
  readonly key: string
  readonly tab: string
  readonly registry: Registry
  readonly stillHere: () => boolean
}): Effect.fn.Return<void, ReviewQueueNotKept | S.SchemaError> {
  const available = browserLocks()
  if (O.isNone(available)) return
  const locks = available.value
  for (const other of otherReviewQueues({ key, tab, storage: sharedStorage })) {
    yield* Effect.gen(function* () {
      // A tab reloading under the old id waits for this lock before it opens its own queue.
      if (!(yield* holdLock({ locks, name: takingOf(other.tab), options: { ifAvailable: true } }))) return
      const held = yield* heldLocks(locks)
      if (A.contains(held, lockOf(other.tab)) || !stillHere()) return
      const found = yield* restoreReviewQueue({ key: other.key, storage: sharedStorage })
      if (O.isNone(found)) return
      const own = queueIn({ registry, key })
      const adopted = A.filter(
        resumeActs(found.value),
        ({ act }) => !A.some(own, (entry) => entry.act.commandId === act.commandId)
      )
      // Save the command ids here first. If erasing the old entry fails, replaying either copy uses the same ids.
      yield* keep({ key, registry, queue: A.appendAll(own, adopted) })
      sharedStorage.remove(other.key)
    }).pipe(
      Effect.scoped,
      Effect.catchTag("LockRefused", () => Effect.void)
    )
  }
})

const askAgain = ({ registry, id }: { readonly registry: Registry; readonly id: ImportId }): void => {
  registry.refresh(liveReview(id))
  registry.refresh(history(id))
  importView(id).askAgain(registry, O.none())
}

const isGroupUndo = S.is(UndoGroup.Command)

/**
 * Once a group's undo has landed, the rows of it another person changed since, which stay as they are, said once:
 * "Row 14 was changed by Dana Whitfield and stays" (Benjamin: said after the undo only, never warned before).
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
  const said = O.match(O.all({ before, me: registry.get(member) }), {
    onNone: () => [],
    onSome: ({ before, me }) => staysAfterUndo({ before, after, undone: command.undo, me: me.id })
  })
  if (A.isReadonlyArrayNonEmpty(said)) toast(A.join(said, ". "))
}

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
    const run = Effect.fnUntraced(function* (): Effect.fn.Return<void, QueueFailure, ModelClient> {
      if (!stillHere()) return
      yield* lock.withPermit(
        Effect.gen(function* () {
          if (O.isSome(registry.get(tabQueue(key)))) return
          const stored = yield* restoreReviewQueue({ key, storage: sharedStorage })
          remember({ registry, key, queue: O.match(stored, { onNone: () => empty, onSome: resumeActs }) })
          yield* takeUp({ key, tab: input.tab, registry, stillHere })
        })
      )
      if (O.isSome(input.read)) {
        const commandId = RequestId.make(SecureRandom.uuidV4Unsafe())
        const read = input.read.value
        const act = yield* O.match(input.press, {
          onSome: (press) => queuePressOnReview({ importId: id, read, commandId, press }).pipe(Effect.asSome),
          onNone: () =>
            O.match(input.history, {
              onNone: () => Effect.succeedNone,
              onSome: ({ step: selected, direction }) =>
                queueHistoryPress({ client, importId: id, read, commandId, selected, direction })
            })
        })
        if (O.isSome(act)) {
          yield* lock.withPermit(
            Effect.suspend(() => {
              const queue = A.append(
                queueIn({ registry, key }),
                ReviewActEntry.make({ act: act.value, state: "waiting" })
              )
              return keep({ key, registry, queue }).pipe(
                Effect.tapError(() => Effect.sync(() => remember({ registry, key, queue })))
              )
            })
          )
        }
      }
      if (input.kind === "dismiss") {
        yield* lock.withPermit(
          Effect.suspend(() =>
            keep({
              registry,
              key,
              queue: A.filter(
                queueIn({ registry, key }),
                (entry) => entry.act.commandId !== input.dismissed || entry.state !== "notSaved"
              )
            })
          )
        )
      }
      if (input.kind === "settle" && O.isSome(input.read)) {
        const read = input.read.value
        for (const pick of O.match(O.fromUndefinedOr(input.picks), { onNone: () => [], onSome: (picks) => picks })) {
          yield* lock.withPermit(
            Effect.gen(function* () {
              const queue = queueIn({ registry, key })
              const picked = A.filter(
                queue,
                ({ state, act }) =>
                  (state === "held" || state === "notSaved") && isRow(act.command) && act.command.row === pick.rowId
              )
              const remaining = A.filter(queue, (entry) => !A.contains(picked, entry))
              if (Keep.$is("Theirs")(pick.keep)) {
                yield* keep({ key, registry, queue: remaining })
                return
              }
              const chosen = pick.keep.decision
              const ours = A.findFirst(
                picked,
                ({ act }) => isRow(act.command) && Eq.equals(S.decodeOption(FlagsText)(act.command.flags), chosen)
              )
              if (O.isNone(ours) || !isRow(ours.value.act.command) || O.isNone(chosen)) return
              const command = ours.value.act.command
              const commandId = RequestId.make(SecureRandom.uuidV4Unsafe())
              const shown = R.get(toRegionDecisions({ [command.row]: chosen.value }), command.row)
              if (O.isNone(shown)) return
              const resent = yield* queuePressOnReview({
                importId: id,
                commandId,
                read,
                press: Act.cases.row.make({
                  type: "row",
                  row: command.row,
                  step: commandId,
                  label: command.label,
                  decision: shown.value
                })
              })
              yield* keep({
                key,
                registry,
                queue: A.append(remaining, ReviewActEntry.make({ act: resent, state: "waiting" }))
              })
            })
          )
        }
      }
      if (O.isSome(input.read) && (input.kind === "open" || input.kind === "retry")) {
        const read = input.read.value
        for (const entry of queueIn({ registry, key })) {
          if (entry.state !== "held" || O.isNone(entry.refusal)) continue
          const retried = yield* retryQueuedReviewAct({ client, act: entry.act, refusal: entry.refusal.value, read })
          if (retried.kind === "hold") continue
          yield* lock.withPermit(
            Effect.gen(function* () {
              const queue = queueIn({ registry, key })
              if (!A.contains(queue, entry)) return
              yield* keep({
                key,
                registry,
                queue: A.flatMap(queue, (current) =>
                  current !== entry
                    ? [current]
                    : retried.kind === "send"
                      ? [ReviewActEntry.make({ act: retried.act, state: "waiting" })]
                      : []
                )
              })
            })
          )
        }
      }
      while (stillHere()) {
        const next = yield* lock.withPermit(
          Effect.gen(function* () {
            const next = yield* claimReviewAct({ key, queue: queueIn({ registry, key }), storage: sharedStorage })
            O.map(next, ({ queue }) => registry.set(tabQueue(key), O.some(queue)))
            return next
          })
        )
        if (O.isNone(next)) return
        const { act } = next.value
        if (!stillHere()) {
          yield* lock.withPermit(
            Effect.suspend(() =>
              keep({
                key,
                registry,
                queue: setEntry({ queue: queueIn({ registry, key }), act, state: "waiting" })
              })
            )
          )
          return
        }
        // The groups as this screen held them when the act was sent: an undone group is gone from the read after it.
        const before = AsyncResult.value(registry.get(liveReview(id)))
        const sent = yield* catalogModel
          .ask((client) =>
            attemptQueuedReviewAct({ client, act }).pipe(
              Effect.flatMap((receipt) => client.ImportReview({ importId: id }, { atLeast: receipt.commits }))
            )
          )
          .pipe(Effect.result)
        if (stillHere() && Result.isSuccess(sent)) {
          registry.set(liveReview(id), sent.success)
          sayWhatStays({ registry, act, before, after: sent.success })
        }
        yield* lock.withPermit(
          Effect.suspend(() => {
            const queue = queueIn({ registry, key })
            if (Result.isSuccess(sent)) return keep({ key, registry, queue: acknowledgeAct(queue, act.commandId) })
            if (!S.is(QueuedActRefused)(sent.failure))
              return keep({ key, registry, queue: setEntry({ queue, act, state: "waiting" }) })
            const refused = sent.failure
            const said = sayError(refused.rejection, { fields: {} })
            if (stillHere()) void toast.error(said.title, { description: said.sentence })
            if (refused.outcome === "NamedAndDropped" || refused.outcome === "PressAgain") {
              return keep({ key, registry, queue: acknowledgeAct(queue, act.commandId) })
            }
            return keep({
              key,
              registry,
              queue: setEntry({
                queue,
                act,
                refusal: refused,
                state: refused.outcome === "NotSaved" ? "notSaved" : "held"
              })
            })
          }).pipe(
            Effect.tapError(() =>
              Effect.sync(() => {
                const queue = setEntry({ queue: queueIn({ registry, key }), act, state: "waiting" })
                remember({ registry, key, queue })
              })
            )
          )
        )
        if (stillHere()) askAgain({ registry, id })
        if (Result.isFailure(sent) && !S.is(QueuedActRefused)(sent.failure)) {
          if (stillHere()) toastCause(Cause.fail(sent.failure), { lead: O.none() })
          return
        }
      }
    })
    yield* run().pipe(
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          if (stillHere()) toastCause(cause, { lead: O.none() })
        })
      )
    )
  }),
  { concurrent: true }
)

const dispatch = ({
  id,
  kind,
  press,
  history,
  picks,
  dismissed,
  registry
}: {
  readonly id: ImportId
  readonly kind: Input["kind"]
  readonly press: O.Option<ReviewAct>
  readonly history: O.Option<HistoryPress>
  readonly picks?: ReadonlyArray<LinePick>
  readonly dismissed?: RequestId
  readonly registry: Registry
}): void => {
  O.map(O.all({ key: registry.get(queueKey(id)), tab: registry.get(thisTab) }), ({ key, tab }) =>
    submit({
      registry,
      write: runQueue,
      value: {
        kind,
        id,
        key,
        tab,
        press,
        history,
        ...O.match(O.fromUndefinedOr(picks), { onNone: () => ({}), onSome: (picks) => ({ picks }) }),
        ...O.match(O.fromUndefinedOr(dismissed), { onNone: () => ({}), onSome: (dismissed) => ({ dismissed }) }),
        read: AsyncResult.value(registry.get(liveReview(id)))
      },
      ended: () => undefined
    })
  )
}

/** Follow the import's model changes and resume the current tab's persisted queue. */
export const followLiveReview = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const open = () => dispatch({ id, kind: "open", press: O.none(), history: O.none(), registry: get.registry })
      get.subscribe(queueKey(id), open, { immediate: true })
      get.subscribe(changes(id), (change) => {
        if (AsyncResult.isSuccess(change)) askAgain({ registry: get.registry, id })
      })
      get.subscribe(liveReview(id), (read) => {
        if (
          AsyncResult.isSuccess(read) &&
          !read.waiting &&
          A.some(get.registry.get(keptQueue(id)), (entry) => entry.state === "held")
        )
          open()
      })
      get.mount(liveReview(id).back)
      get.mount(history(id).back)
    }),
    0
  )
)

/** Send the region's row and group presses through the model queue. */
export const liveReviewPress = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, press: ReviewAct) =>
      dispatch({ id, kind: "press", press: O.some(press), history: O.none(), registry: ctx.get(registryOf) })
  )
)

/** The Review region reads and invokes history against the model. */
export const liveReviewHistory = perKey((id: ImportId) => ({
  stacks: Atom.map(history(id), (answer) =>
    O.match(AsyncResult.value(answer), {
      onNone: () => ReviewHistory.make({ undo: [], redo: [] }),
      onSome: (read) => read
    })
  ),
  onPress: Atom.writable(
    () => undefined,
    (ctx, history: HistoryPress) =>
      dispatch({ id, kind: "history", press: O.none(), history: O.some(history), registry: ctx.get(registryOf) })
  )
}))

/** Try the tab's waiting acts again under their saved ids. */
export const retryLiveReview = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, _request: void) =>
      dispatch({ id, kind: "retry", press: O.none(), history: O.none(), registry: ctx.get(registryOf) })
  )
)

/** Apply one of the explicit choices a person makes for a held row. */
export const settleLiveReview = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, picks: ReadonlyArray<LinePick>) =>
      dispatch({ id, kind: "settle", press: O.none(), history: O.none(), picks, registry: ctx.get(registryOf) })
  )
)

/** Forget a refused non-row act when the person dismisses its message. */
export const dismissLiveReviewRefusal = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, dismissed: RequestId) =>
      dispatch({ id, kind: "dismiss", press: O.none(), history: O.none(), dismissed, registry: ctx.get(registryOf) })
  )
)
