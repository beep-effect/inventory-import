/**
 * Plays random orderings of the review's acts from one tab, from two tabs of one person and from two people, against
 * one real catalog in memory: presses, sends, answers lost on the way back, reloads, screens that catch up late, held
 * acts tried again and a closed tab whose queue the other tab takes up. After every play each act a person pressed is
 * in exactly one place, and at the end the model holds the acts it accepted, each once, in the order it accepted them.
 *
 * Nothing here may stand in for the model: every answer is the real catalog's, and the queue is handled by the same
 * rules the Review step's atoms run.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { BrowserStorage } from "@beep/browser/Storage"

import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { retryAfterRematch, retryQueuedReviewAct } from "@inventory/catalog-web/Draft/RetryQueuedReviewAct.rules"
import { sayReviewActFailure } from "@inventory/catalog-web/Draft/ReviewActFailure.rules"
import {
  acknowledgeAct,
  applyReviewReceipt,
  changedNothing,
  isReadBack,
  resumeActs,
  waitingReviewPress
} from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
import {
  claimReviewAct,
  otherReviewQueues,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue
} from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { importActs } from "@inventory/catalog-web/Draft/ReviewHistoryAct.rules"
import type { ReviewRead } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
import { queuePressOnReview } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
import { QueuedActRefused, attemptQueuedReviewAct } from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"
import { Outcome } from "@inventory/catalog-web/Draft/values/Outcome.value"
import { QueuedCommand } from "@inventory/catalog-web/Draft/values/QueuedCommand.value"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { Retry } from "@inventory/catalog-web/Draft/values/Retry.value"
import {
  ActHeld,
  ActNotSaved,
  ActWaiting,
  ReviewActEntry
} from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { RequestId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import type { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

import { modelWorld } from "../support/modelWorld.ts"
import type { GroupPress } from "./ReviewActQueue.data.ts"
import {
  Plays,
  RUNS,
  SEED,
  ana,
  dana,
  decisions,
  groupPresses,
  importId,
  organizationId,
  rows,
  table
} from "./ReviewActQueue.data.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>
type Receipt = Effect.Success<ReturnType<typeof attemptQueuedReviewAct>>
type World = Effect.Success<ReturnType<typeof modelWorld>>
type Storage = Pick<BrowserStorage, "keys" | "read" | "write" | "remove">
type Queue = ReadonlyArray<ReviewActEntry>

/** One open page of the Review step: whose it is, the client it sends through, the read it presses on, its queue. */
interface Tab {
  readonly id: string
  readonly key: string
  readonly who: Member
  readonly client: Client
  readonly read: ReviewRead
  readonly queue: Queue
}

/** An act the model took, as the tab that sent it learned: the press it came from and the change that recorded it. */
interface Accepted {
  readonly origin: RequestId
  readonly act: QueuedReviewAct
  readonly change: number
  readonly by: string
}

/** What a run has played so far, and what it knows of each press. */
interface Played {
  readonly tabs: ReadonlyArray<Tab>
  /** Presses made, for the next press's id and step. */
  readonly made: number
  /** Tabs opened, for the next tab's id. */
  readonly opened: number
  /** Every press, by the command id it was made with, in the order pressed. */
  readonly pressed: ReadonlyArray<RequestId>
  /** The press each command id carries: its own, or the one a command sent in its place came from. */
  readonly origins: HashMap.HashMap<RequestId, RequestId>
  /** The first receipt the model gave each command id, learned or lost on the way back. */
  readonly answered: HashMap.HashMap<RequestId, Receipt>
  readonly accepted: ReadonlyArray<Accepted>
  /** The presses whose refusal the tab said in words. */
  readonly said: HashSet.HashSet<RequestId>
  /** The presses that left a queue after their refusal was said. */
  readonly dropped: HashSet.HashSet<RequestId>
  readonly refused: number
  readonly replayed: number
  readonly takenUp: number
}

/** What a run is played against: the model, the browser's storage, and whether both tabs are one person's. */
interface Stage {
  readonly world: World
  readonly storage: Storage
  readonly shared: boolean
}

type Play = Data.TaggedEnum<{
  readonly PressRow: { readonly at: number; readonly row: string; readonly decision: ReviewDecision }
  readonly PressGroup: { readonly at: number; readonly group: GroupPress }
  readonly Send: { readonly at: number; readonly lost: boolean }
  readonly Reload: { readonly at: number }
  readonly CatchUp: { readonly at: number }
  readonly RetryHeld: { readonly at: number }
  readonly Close: { readonly at: number }
}>
const Play = Data.taggedEnum<Play>()

const uuidEnding = (n: number): string => pipe(`${n}`, Str.padStart(12, "0"))
const commandIdOf = (n: number): RequestId => RequestId.make(`0190a5c2-7b1e-4c3a-9f10-${uuidEnding(n)}`)
const tabIdOf = (n: number): string => `0190a5c2-7b1e-4c3a-9f11-${uuidEnding(n)}`

const pickOf = <X>({ from, n }: { readonly from: A.NonEmptyReadonlyArray<X>; readonly n: number }): X =>
  A.headNonEmpty(A.rotate(from, -n))

/** What a number has chosen before its kind of play is known: which tab acts, a second number for what, and the shape. */
interface Chosen {
  readonly at: number
  readonly which: number
  readonly shared: boolean
}

const pressRow = ({ at, which }: Chosen): Play =>
  Play.PressRow({
    at,
    row: pickOf({ from: rows, n: which }),
    decision: pickOf({ from: decisions, n: Math.floor(which / 3) })
  })

/** The kinds of play, each as often as it appears: presses four times in twelve, sends three (one of them lost). */
const kinds: A.NonEmptyReadonlyArray<(chosen: Chosen) => Play> = [
  pressRow,
  pressRow,
  pressRow,
  pressRow,
  ({ at, which }) => Play.PressGroup({ at, group: pickOf({ from: groupPresses, n: which }) }),
  ({ at }) => Play.Send({ at, lost: false }),
  ({ at }) => Play.Send({ at, lost: false }),
  ({ at }) => Play.Send({ at, lost: true }),
  ({ at }) => Play.Reload({ at }),
  ({ at }) => Play.CatchUp({ at }),
  ({ at }) => Play.RetryHeld({ at }),
  ({ at, shared }) => (shared ? Play.Close({ at }) : Play.RetryHeld({ at }))
]

/** The play a number chooses: who acts, and what they do. */
const playOf = ({ pick, tabs, shared }: { readonly pick: number; readonly tabs: number; readonly shared: boolean }) =>
  pickOf({ from: kinds, n: Math.floor(pick / 2) })({ at: pick % tabs, which: Math.floor(pick / 24), shared })

/** One browser's storage, shared by its tabs as `localStorage` is. */
const browserStorage = (): Storage => {
  const saved = MutableHashMap.empty<string, string>()
  return {
    keys: () => saved.pipe(MutableHashMap.keys, A.fromIterable, O.some),
    read: (key) => MutableHashMap.get(saved, key),
    write: dual(2, (key: string, text: string): O.Option<void> => {
      MutableHashMap.set(saved, key, text)
      return O.some(undefined)
    }),
    remove: (key) => {
      MutableHashMap.remove(saved, key)
      return O.some(undefined)
    }
  }
}

const statesOf = (queue: Queue) => A.map(queue, (entry) => ({ commandId: entry.act.commandId, state: entry.state }))

const byChange = Order.mapInput(Order.Number, (entry: { readonly change: number }) => entry.change)

const openTab = Effect.fnUntraced(function* ({
  on,
  who,
  opened
}: {
  readonly on: Stage
  readonly who: Member
  readonly opened: number
}): Effect.fn.Return<Tab, never, Scope.Scope> {
  const id = tabIdOf(opened)
  const client = yield* on.world.memberAs(who)
  const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
  const key = reviewQueueKey({ organizationId, memberId: who.id, importId, tab: id })
  return { id, key, who, client, read, queue: [] }
})

const tabAt = ({ played, at }: { readonly played: Played; readonly at: number }): Effect.Effect<Tab> =>
  Effect.fromOption(A.get(played.tabs, at)).pipe(Effect.orDie)

const withTab = ({ played, at, tab }: { readonly played: Played; readonly at: number; readonly tab: Tab }): Played => ({
  ...played,
  tabs: A.map(played.tabs, (each, index) => (index === at ? tab : each))
})

const originOf = ({ played, commandId }: { readonly played: Played; readonly commandId: RequestId }) =>
  played.origins.pipe(HashMap.get(commandId), Effect.fromOption, Effect.orDie)

/** Store the tab's queue as the atoms do after every change to it. The browser in this test always keeps it. */
const keep = Effect.fnUntraced(function* ({
  on,
  tab,
  queue
}: {
  readonly on: Stage
  readonly tab: Tab
  readonly queue: Queue
}): Effect.fn.Return<Tab> {
  const kept = yield* saveReviewQueue({ key: tab.key, queue: O.some(queue), storage: on.storage }).pipe(Effect.orDie)
  assertTrue(kept)
  return { ...tab, queue }
})

/** The tab's review is read again, and the saved acts it holds leave the queue, as the atoms do with every review. */
const readAgain = Effect.fnUntraced(function* ({
  on,
  tab
}: {
  readonly on: Stage
  readonly tab: Tab
}): Effect.fn.Return<Tab> {
  const read = yield* tab.client.ImportReview({ importId }).pipe(Effect.orDie)
  // This read was asked for after every receipt the tab has, so it holds the acts that changed nothing as well.
  const isHeld = P.or(isReadBack(read.place.change), changedNothing)
  const kept = yield* keep({ on, tab, queue: A.filter(tab.queue, P.not(isHeld)) })
  return { ...kept, read }
})

/** Whether the review a save asks for fails, for every third change: the tab then goes on with the review it had. */
const reviewFailsAfter = (change: number): boolean => change % 3 === 0

/** A press on the tab's read, queued behind the tab's earlier acts and stored before anything is sent. */
const press = Effect.fnUntraced(function* ({
  on,
  played,
  at,
  make
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
  readonly make: (step: string) => Act
}): Effect.fn.Return<Played> {
  const tab = yield* tabAt({ played, at })
  const made = played.made + 1
  const commandId = commandIdOf(made)
  const act = yield* queuePressOnReview({ importId, commandId, read: tab.read, press: make(`press-${made}`) }).pipe(
    Effect.orDie
  )
  const next = yield* keep({ on, tab, queue: A.append(tab.queue, waitingReviewPress(tab.queue, act)) })
  return {
    ...withTab({ played, at, tab: next }),
    made,
    pressed: A.append(played.pressed, commandId),
    origins: HashMap.set(played.origins, commandId, commandId)
  }
})

/** Where a refused act goes, as the Review step's queue puts it: kept with its refusal, sent again changed, or let go. */
interface Disposed {
  readonly queue: Queue
  readonly gone: boolean
  readonly resent: O.Option<RequestId>
}

const dispose = ({
  queue,
  act,
  refused,
  rematch
}: {
  readonly queue: Queue
  readonly act: QueuedReviewAct
  readonly refused: QueuedActRefused
  readonly rematch: Retry
}): Disposed => {
  const refusal = O.some(refused)
  const replaced = (entry: ReviewActEntry) =>
    A.map(queue, (current) => (current.act.commandId === act.commandId ? entry : current))
  const kept = (entry: ReviewActEntry): Disposed => ({ queue: replaced(entry), gone: false, resent: O.none() })
  const dropped: Disposed = { queue: acknowledgeAct(queue, act.commandId), gone: true, resent: O.none() }
  return Outcome.matchOrElse(
    refused.outcome,
    {
      SentAgainWithout: () =>
        Retry.match(rematch, {
          Hold: () => kept(ActHeld.make({ act, refusal })),
          Drop: () => dropped,
          Send: ({ act: next }) => ({
            queue: replaced(ActWaiting.make({ act: next })),
            gone: false,
            resent: O.some(next.commandId)
          })
        }),
      NamedAndDropped: () => dropped,
      PressAgain: () => dropped,
      NotSaved: () => kept(ActNotSaved.make({ act, refusal }))
    },
    () => kept(ActHeld.make({ act, refusal }))
  )
}

/** A claimed act on its way: the tab that sent it, its queue with the act marked sent, and whether the answer is lost. */
interface Sending {
  readonly on: Stage
  readonly played: Played
  readonly at: number
  readonly tab: Tab
  readonly act: QueuedReviewAct
  readonly lost: boolean
}

/** The model took the act. A command id sent again is answered with its first receipt and records nothing more. */
const learned = Effect.fnUntraced(function* ({
  sending: { on, played, at, tab, act, lost },
  receipt
}: {
  readonly sending: Sending
  readonly receipt: Receipt
}): Effect.fn.Return<Played> {
  const again = HashMap.has(played.answered, act.commandId)
  expect(HashMap.get(played.answered, act.commandId)).toEqual(again ? O.some(receipt) : O.none())
  const answered = again ? played.answered : HashMap.set(played.answered, act.commandId, receipt)
  const replayed = again ? played.replayed + 1 : played.replayed
  if (lost) return { ...withTab({ played, at, tab }), answered, replayed }
  const origin = yield* originOf({ played, commandId: act.commandId })
  const kept = yield* keep({ on, tab, queue: applyReviewReceipt(tab.queue, act, receipt.reply.change) })
  // The screen reads the review again once the model has the act, as the atoms do after a receipt.
  yield* on.world.drain
  const { change } = receipt.reply
  const next = reviewFailsAfter(change) ? kept : yield* readAgain({ on, tab: kept })
  return {
    ...withTab({ played, at, tab: next }),
    answered,
    replayed,
    accepted: A.append(played.accepted, { origin, act, change, by: tab.who.id })
  }
})

/** The model refused the act: the tab says why in words and puts it where its outcome says. */
const refusedWith = Effect.fnUntraced(function* ({
  sending: { on, played, at, tab, act, lost },
  refused
}: {
  readonly sending: Sending
  readonly refused: QueuedActRefused
}): Effect.fn.Return<Played> {
  // A command id the model already took is answered with its receipt when sent again, never refused.
  expect(HashMap.has(played.answered, act.commandId)).toBe(false)
  if (lost) return withTab({ played, at, tab })
  const words = sayReviewActFailure({ command: act.command, rejection: refused.rejection })
  expect({ title: Str.isNonEmpty(words.title), sentence: Str.isNonEmpty(words.sentence) }).toEqual({
    title: true,
    sentence: true
  })
  const origin = yield* originOf({ played, commandId: act.commandId })
  const rematch = yield* retryAfterRematch({ client: tab.client, act, failure: O.some(refused) })
  const disposed = dispose({ queue: tab.queue, act, refused, rematch })
  const kept = yield* readAgain({ on, tab: { ...tab, queue: disposed.queue } })
  return {
    ...withTab({ played, at, tab: kept }),
    said: HashSet.add(played.said, origin),
    dropped: disposed.gone ? HashSet.add(played.dropped, origin) : played.dropped,
    origins: O.match(disposed.resent, {
      onNone: () => played.origins,
      onSome: (resent) => HashMap.set(played.origins, resent, origin)
    }),
    refused: played.refused + 1
  }
})

/** A claimed act goes to the model, after the claim has been stored as the one act out. */
const sendClaimed = Effect.fnUntraced(function* ({
  sending,
  waiting
}: {
  readonly sending: Sending
  readonly waiting: Queue
}): Effect.fn.Return<Played> {
  const { on, tab, act } = sending
  // One act out at a time, the oldest waiting one, and it is stored as sent before it leaves the browser.
  expect(O.map(A.findFirst(waiting, ReviewActEntry.guards.Waiting), (entry) => entry.act.commandId)).toEqual(
    O.some(act.commandId)
  )
  expect(A.filter(tab.queue, ReviewActEntry.guards.Sent)).toHaveLength(1)
  const stored = yield* restoreReviewQueue({ key: tab.key, storage: on.storage }).pipe(Effect.orDie)
  expect(O.map(stored, statesOf)).toEqual(O.some(statesOf(tab.queue)))
  const answer = yield* attemptQueuedReviewAct({ client: tab.client, act }).pipe(Effect.result)
  return yield* Result.match(answer, {
    onSuccess: (receipt): Effect.Effect<Played> => learned({ sending, receipt }),
    onFailure: (failure): Effect.Effect<Played> =>
      QueuedActRefused.is(failure) ? refusedWith({ sending, refused: failure }) : Effect.die(failure)
  })
})

/**
 * The tab claims its next act and sends it. Its answer is learned, or lost on the way back: the model has answered,
 * and the tab still holds the act as sent.
 */
const send = Effect.fnUntraced(function* ({
  on,
  played,
  at,
  lost
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
  readonly lost: boolean
}): Effect.fn.Return<Played> {
  const tab = yield* tabAt({ played, at })
  const claimed = yield* claimReviewAct({ key: tab.key, queue: tab.queue, storage: on.storage }).pipe(Effect.orDie)
  return yield* O.match(claimed, {
    onNone: (): Effect.Effect<Played> => Effect.succeed(played),
    onSome: ({ act, queue }): Effect.Effect<Played> =>
      sendClaimed({ sending: { on, played, at, tab: { ...tab, queue }, act, lost }, waiting: tab.queue })
  })
})

/** The page is reloaded: a new client, a fresh read, and the queue as the browser kept it, sends made waiting again. */
const reload = Effect.fnUntraced(function* ({
  on,
  played,
  at
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
}): Effect.fn.Return<Played, never, Scope.Scope> {
  const tab = yield* tabAt({ played, at })
  const stored = yield* restoreReviewQueue({ key: tab.key, storage: on.storage }).pipe(Effect.orDie)
  const queue = O.match(stored, { onNone: () => [], onSome: resumeActs })
  // What the reload restores is what the tab held: no act gained or lost on the way through the browser.
  expect(statesOf(queue)).toEqual(statesOf(resumeActs(tab.queue)))
  const client = yield* on.world.memberAs(tab.who)
  return withTab({ played, at, tab: yield* readAgain({ on, tab: { ...tab, client, queue } }) })
})

/** The model delivers what it recorded, and the tab's screen reads the review again. */
const catchUp = Effect.fnUntraced(function* ({
  on,
  played,
  at
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
}): Effect.fn.Return<Played> {
  const tab = yield* tabAt({ played, at })
  yield* on.world.drain
  return withTab({ played, at, tab: yield* readAgain({ on, tab }) })
})

/** Each held act is tried again on the tab's read, as the Review step does when it opens or the person asks. */
const retryHeld = Effect.fnUntraced(function* ({
  on,
  played,
  at
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
}): Effect.fn.Return<Played> {
  const tab = yield* tabAt({ played, at })
  const held = A.flatMap(tab.queue, (entry) =>
    ReviewActEntry.guards.Held(entry)
      ? entry.refusal.pipe(
          O.toArray,
          A.map((refusal) => ({ entry, refusal }))
        )
      : []
  )
  const retried = yield* Effect.forEach(
    held,
    ({ entry, refusal }) =>
      retryQueuedReviewAct({ client: tab.client, act: entry.act, refusal, read: tab.read }).pipe(
        Effect.orDie,
        Effect.map((retry) => ({ entry, retry }))
      ),
    { concurrency: 1 }
  )
  if (A.isReadonlyArrayEmpty(retried)) return played
  const answerFor = (current: ReviewActEntry) => A.findFirst(retried, ({ entry }) => entry === current)
  const queue = A.flatMap(tab.queue, (current) =>
    O.match(answerFor(current), {
      onNone: (): Queue => [current],
      onSome: ({ retry }): Queue =>
        Retry.match(retry, {
          Hold: () => [current],
          Drop: () => [],
          Send: ({ act }) => [ActWaiting.make({ act: QueuedReviewAct.make(Struct.assign(current.act, act)) })]
        })
    })
  )
  const kept = yield* keep({ on, tab, queue })
  const marks = yield* Effect.reduce(
    retried,
    () => ({ origins: played.origins, dropped: played.dropped }),
    (so, { entry, retry }) =>
      Effect.map(originOf({ played, commandId: entry.act.commandId }), (origin) =>
        Retry.match(retry, {
          Hold: () => so,
          Drop: () => ({ ...so, dropped: HashSet.add(so.dropped, origin) }),
          Send: ({ act }) => ({ ...so, origins: HashMap.set(so.origins, act.commandId, origin) })
        })
      )
  )
  return { ...withTab({ played, at, tab: kept }), ...marks }
})

/** A tab taking up the queue another tab of the same person stored, as the Review step does once that tab is gone. */
interface TakingUp {
  readonly tab: Tab
  readonly count: number
}

const takeUp = Effect.fnUntraced(function* ({
  on,
  so,
  other
}: {
  readonly on: Stage
  readonly so: TakingUp
  readonly other: { readonly tab: string; readonly key: string }
}): Effect.fn.Return<TakingUp> {
  const found = yield* restoreReviewQueue({ key: other.key, storage: on.storage }).pipe(Effect.orDie)
  const unseen = found.pipe(
    O.match({ onNone: (): Queue => [], onSome: resumeActs }),
    A.filter(({ act }) => !A.some(so.tab.queue, (entry) => entry.act.commandId === act.commandId))
  )
  const moved = A.map(unseen, (entry) => {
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
  // The ids are stored under this tab before the other tab's copy is let go: either copy sends the same ids.
  const tab = yield* keep({ on, tab: so.tab, queue: A.appendAll(so.tab.queue, moved) })
  on.storage.remove(other.key)
  return { tab, count: so.count + moved.length }
})

/** The tab is closed, and the person's other tab takes up its stored queue; the closed tab comes back as a new one. */
const close = Effect.fnUntraced(function* ({
  on,
  played,
  at
}: {
  readonly on: Stage
  readonly played: Played
  readonly at: number
}): Effect.fn.Return<Played, never, Scope.Scope> {
  const closing = yield* tabAt({ played, at })
  const takerAt = at === 0 ? 1 : 0
  const taker = yield* tabAt({ played, at: takerAt })
  const others = otherReviewQueues({ key: taker.key, tab: taker.id, storage: on.storage })
  const adopted = yield* Effect.reduce(
    others,
    (): TakingUp => ({ tab: taker, count: 0 }),
    (so, other) => takeUp({ on, so, other })
  )
  const reopened = yield* openTab({ on, who: closing.who, opened: played.opened + 1 })
  const both = withTab({ played: withTab({ played, at: takerAt, tab: adopted.tab }), at, tab: reopened })
  return { ...both, opened: played.opened + 1, takenUp: played.takenUp + adopted.count }
})

const step = ({
  on,
  played,
  play
}: {
  readonly on: Stage
  readonly played: Played
  readonly play: Play
}): Effect.Effect<Played, never, Scope.Scope> =>
  Play.$match(play, {
    PressRow: ({ at, row, decision }) =>
      press({
        on,
        played,
        at,
        make: (pressed) => Act.cases.Row.make({ type: "Row", step: pressed, row, label: "Decide one row", decision })
      }),
    PressGroup: ({ at, group }) =>
      press({
        on,
        played,
        at,
        make: (pressed) =>
          Act.group({
            step: pressed,
            label: "Decide some rows",
            parts: [ActPart.make({ patch: group.patch, rows: group.rows })]
          })
      }),
    Send: ({ at, lost }) => send({ on, played, at, lost }),
    Reload: ({ at }) => reload({ on, played, at }),
    CatchUp: ({ at }) => catchUp({ on, played, at }),
    RetryHeld: ({ at }) => retryHeld({ on, played, at }),
    Close: ({ at }) => close({ on, played, at })
  })

/**
 * After every play, each press is in exactly one place: some tab's queue as not saved yet (waiting, sent, held or
 * refused), the acts the model accepted, or let go after its refusal was said. A refused act still queued was said too.
 */
const everyActIsSomewhere = (played: Played): void => {
  const queued = A.filter(
    A.flatMap(played.tabs, (tab) => tab.queue),
    ReviewActEntry.isUnsaved
  )
  expect(A.filter(queued, (entry) => !HashMap.has(played.origins, entry.act.commandId))).toEqual([])
  const from = (origin: RequestId) => (commandId: RequestId) =>
    played.origins.pipe(HashMap.get(commandId), O.contains(origin))
  const places = A.map(played.pressed, (origin) => ({
    origin,
    queued: A.filter(queued, (entry) => from(origin)(entry.act.commandId)).length,
    accepted: A.filter(played.accepted, (accepted) => accepted.origin === origin).length,
    dropped: HashSet.has(played.dropped, origin) ? 1 : 0
  }))
  expect(A.filter(places, (place) => place.queued + place.accepted + place.dropped !== 1)).toEqual([])
  const refusedOrigins = A.flatMap(
    A.filter(queued, (entry) => ReviewActEntry.isRefused(entry)),
    (entry: ReviewActEntry) => played.origins.pipe(HashMap.get(entry.act.commandId), O.toArray)
  )
  const unsaid = A.filter(
    A.appendAll(refusedOrigins, A.fromIterable(played.dropped)),
    (origin) => !HashSet.has(played.said, origin)
  )
  expect(unsaid).toEqual([])
}

/** Each tab is reloaded in turn and sends everything it still has, every answer learned. */
const finish = Effect.fnUntraced(function* ({
  on,
  played
}: {
  readonly on: Stage
  readonly played: Played
}): Effect.fn.Return<Played, never, Scope.Scope> {
  const fuel = 3 * (played.pressed.length + 1)
  let current = played
  for (const at of A.range(0, played.tabs.length - 1)) {
    current = yield* reload({ on, played: current, at })
    for (const _ of A.range(1, fuel)) {
      const tab = yield* tabAt({ played: current, at })
      // After the reload no act is out, and these answers are all learned: an act waiting is the one claimed next.
      if (!A.some(tab.queue, ReviewActEntry.guards.Waiting)) break
      current = yield* send({ on, played: current, at, lost: false })
      everyActIsSomewhere(current)
    }
  }
  return current
})

/** Each row's own decision as the accepted acts leave it, the later change over the earlier. */
const ownAfter = (accepted: ReadonlyArray<Accepted>) =>
  Effect.reduce(
    A.sort(
      A.filter(accepted, (entry) => entry.change > 0),
      byChange
    ),
    () => R.empty<string, { readonly change: number; readonly by: string; readonly decision: RowDecision }>(),
    (own, entry) => {
      const { command } = entry.act
      if (!QueuedCommand.guards.DecideRow(command)) return Effect.succeed(own)
      return FlagsText.decodeEffect(command.flags).pipe(
        Effect.orDie,
        Effect.map((decision) => R.set(own, command.row, { change: entry.change, by: entry.by, decision }))
      )
    }
  )

const play = Effect.fnUntraced(function* ({
  people,
  shared,
  plays
}: {
  readonly people: A.NonEmptyReadonlyArray<Member>
  readonly shared: boolean
  readonly plays: Plays
}): Effect.fn.Return<Played, never, Scope.Scope> {
  const world = yield* modelWorld({ importId, table, owner: ana, members: [ana, dana] })
  const on: Stage = { world, storage: browserStorage(), shared }
  const tabs = yield* Effect.forEach(people, (who, opened) => openTab({ on, who, opened }), { concurrency: 1 })
  const start: Played = {
    tabs,
    made: 0,
    opened: tabs.length - 1,
    pressed: [],
    origins: HashMap.empty(),
    answered: HashMap.empty(),
    accepted: [],
    said: HashSet.empty(),
    dropped: HashSet.empty(),
    refused: 0,
    replayed: 0,
    takenUp: 0
  }
  const played = yield* Effect.reduce(
    plays,
    () => start,
    (played, pick) =>
      step({ on, played, play: playOf({ pick, tabs: tabs.length, shared }) }).pipe(
        Effect.tap((next) => Effect.sync(() => everyActIsSomewhere(next)))
      )
  )
  const done = yield* finish({ on, played })

  // Every act has had its answer: none waits and none is out.
  const left = A.flatMap(done.tabs, (tab) => tab.queue)
  expect(A.filter(left, (entry) => ReviewActEntry.isUnsaved(entry) && !ReviewActEntry.isRefused(entry))).toEqual([])
  const learned = A.map(done.accepted, (entry) => entry.act.commandId)
  expect(A.dedupe(learned)).toEqual(learned)

  yield* world.drain
  const reader = yield* world.memberAs(ana)
  const events = yield* importActs({ client: reader, importId, where: { change: { gte: 1 } } }).pipe(
    Stream.runCollect,
    Effect.orDie
  )
  // The model recorded the acts it accepted, each once, in the order it accepted them, and nothing else.
  const recorded = A.sort(
    A.flatMap(events, (event) =>
      ActCounted.Event.is(event) || GroupCounted.Event.is(event) ? [{ change: event.change, step: event.step }] : []
    ),
    byChange
  )
  const expected = A.sort(
    A.flatMap(done.accepted, (entry) =>
      entry.change > 0 ? [{ change: entry.change, step: entry.act.command.step }] : []
    ),
    byChange
  )
  expect(recorded).toEqual(expected)
  expect(A.map(recorded, (entry) => entry.change)).toEqual(A.map(recorded, (_, index) => index + 1))
  const steps = A.map(recorded, (entry) => entry.step)
  expect(A.dedupe(steps)).toEqual(steps)

  // Each row's own decision is the last accepted act on it, made by whom it says.
  const read = yield* reader.ImportReview({ importId }).pipe(Effect.orDie)
  const own = yield* ownAfter(done.accepted)
  expect(R.map(read.own, ({ change, by, decision }) => ({ change, by, decision }))).toEqual(own)
  return done
})

let runs = 0
let accepted = 0
let refused = 0
let replayed = 0
let takenUp = 0

const tallied = (played: Played): void => {
  runs += 1
  accepted += played.accepted.length
  refused += played.refused
  replayed += played.replayed
  takenUp += played.takenUp
}

const options = { arbitrary: { runs: RUNS, seed: SEED, maxShrinks: 10 }, timeout: 120_000 }

it.effect.prop(
  "one tab: every act pressed is accepted once, held, or let go with words, and the model holds the accepted in order",
  { plays: Plays },
  Effect.fnUntraced(function* ({ plays }): Effect.fn.Return<void, never, Scope.Scope> {
    const played = yield* play({ people: [ana], shared: false, plays }).pipe(Effect.scoped)
    tallied(played)
  }),
  options
)

it.effect.prop(
  "two tabs of one person, one of them closed and taken up: no act is lost or recorded twice",
  { plays: Plays },
  Effect.fnUntraced(function* ({ plays }): Effect.fn.Return<void, never, Scope.Scope> {
    const played = yield* play({ people: [ana, ana], shared: true, plays }).pipe(Effect.scoped)
    tallied(played)
  }),
  options
)

it.effect.prop(
  "two people on screens that are behind: each refusal is said, and the model holds the acts it accepted in order",
  { plays: Plays },
  Effect.fnUntraced(function* ({ plays }): Effect.fn.Return<void, never, Scope.Scope> {
    const played = yield* play({ people: [ana, dana], shared: false, plays }).pipe(Effect.scoped)
    tallied(played)
  }),
  options
)

it("the runs accepted acts, refused some, answered lost sends again and took up a closed tab's queue", () => {
  expect(runs).toBe(3 * RUNS)
  expect({
    accepted: accepted > 0,
    refused: refused > 0,
    replayed: replayed > 0,
    takenUp: takenUp > 0
  }).toEqual({ accepted: true, refused: true, replayed: true, takenUp: true })
})
