/**
 * The queue that counts the rows left to decide of each open import on the first screen, one import at a time. A count
 * is a whole review of the file on the server, so the queue asks for one and waits for it before the next. The rules
 * this file protects: a change only marks a count old, and the request that is out lands before the next one leaves; a
 * count that fails lets the queue go on; a card that goes does too, though the server may still be at its count; and no
 * count starts while this tab uploads a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { later, whenChanged } from "@inventory/client/Api.runtime"
import { memberKey } from "@inventory/client/Member.atoms"

import { catalogKeys } from "../Catalog.data.ts"
import { importViewOf, viewRequestsOf } from "../Import/ImportView.atoms.ts"
import { openImportList, openImports } from "../Import/Imports.atoms.ts"
import { settledCount } from "../Items/ItemsSettled.atoms.ts"
import type { OpenCounts } from "./OpenCounts.rules.ts"
import {
  CardCount,
  answered,
  beingCounted,
  changeOf,
  countSentence,
  nextOwed,
  noCounts,
  owedAgain,
  refused
} from "./OpenCounts.rules.ts"
import { uploadInProgress } from "./UploadProgress.atoms.ts"

/** The count that is out: whose it is, the last request that had ended before it, and how to stop looking at it. */
type Running = { readonly id: ImportId; readonly before: number; readonly stop: () => void }

type CountRead = Atom.Type<ReturnType<typeof importViewOf>["quiet"]>

const listed = (list: Atom.Type<typeof openImports>): ReadonlyArray<OpenImportLine> =>
  AsyncResult.value(list).pipe(O.match({ onNone: A.empty, onSome: ({ imports }) => imports }))

const nothing = (): void => undefined

/** The queue of one visit to the first screen: what it holds, and what it does as its atom hears something. */
const queueOf = (get: Atom.AtomContext) => {
  const { registry } = get
  const counts = MutableRef.make(noCounts)
  const lines = MutableRef.make<ReadonlyArray<OpenImportLine>>([])
  const running = MutableRef.make(O.none<Running>())
  // The answers the list was read again for, each once: a list that still names a removed import is not asked for ever.
  const heeded = MutableRef.make(HashSet.empty<string>())
  const hearing = MutableRef.make<() => void>(nothing)
  const open = MutableRef.make(true)

  const requests = (id: ImportId) => MutableRef.get(registry.get(viewRequestsOf(id)))
  const tell = (next: OpenCounts): void => {
    MutableRef.set(counts, next)
    get.setSelf(next)
  }
  const change = ({ id, to }: { readonly id: ImportId; readonly to: (card: CardCount) => CardCount }): void => {
    const now = MutableRef.get(counts)
    tell({ ...now, cards: HashMap.modify(now.cards, id, to) })
  }
  const lineOf = (id: ImportId): O.Option<OpenImportLine> =>
    lines.pipe(
      MutableRef.get,
      A.findFirst((line) => line.id === id)
    )
  const readListAgain = (why: string): void => {
    if (HashSet.has(MutableRef.get(heeded), why)) return
    MutableRef.update(heeded, HashSet.add(why))
    openImportList.askAgain(registry, O.none())
  }
  const stopCounting = (): void => {
    running.pipe(
      MutableRef.get,
      O.map(({ stop }) => stop())
    )
    MutableRef.set(running, O.none())
  }

  /** An import that is gone or closed, or changed since the list was read: the list is read again, once for it. */
  const compareWithList = (view: ImportView): void => {
    const { id } = view
    const seen = changeOf(view)
    const older = O.exists(lineOf(id), (line) => line.change < seen)
    if (older || !ImportStatus.is.Open(view.status)) readListAgain(`${id} ${seen}`)
  }
  const sayLanded = (id: ImportId): void => {
    const now = MutableRef.get(counts)
    O.map(
      O.all({
        line: lineOf(id),
        card: now.cards.pipe(
          HashMap.get(id),
          O.filter((card) => !CardCount.$is("Waiting")(card))
        )
      }),
      ({ line, card }) =>
        tell({ ...now, landed: `${line.fileName}: ${countSentence({ card: O.some(card), uploading: false })}` })
    )
  }
  const land = ({ count, read }: { readonly count: Running; readonly read: CountRead }): void => {
    const { landed } = requests(count.id)
    stopCounting()
    AsyncResult.match(read, {
      onInitial: nothing,
      onSuccess: ({ value }) => {
        change({ id: count.id, to: answered({ sent: landed, view: value }) })
        compareWithList(value)
      },
      onFailure: () => {
        change({ id: count.id, to: refused({ before: count.before, landed }) })
        if (O.exists(AsyncResult.error(read), ImportNotFound.is)) readListAgain(`${count.id} gone`)
      }
    })
    sayLanded(count.id)
    goOn()
  }

  const count = (id: ImportId): void => {
    const { quiet } = importViewOf(id)
    const before = requests(id).landed
    change({ id, to: beingCounted })
    const stop = registry.subscribe(quiet, (read) => {
      if (read.waiting) return
      running.pipe(
        MutableRef.get,
        O.filter((now) => now.id === id),
        O.map((now) => land({ count: now, read }))
      )
    })
    // Nothing was held, so looking asked; or a request of this import is out, and is joined. Else it is asked here.
    MutableRef.set(running, O.some({ id, before, stop }))
    if (!registry.get(quiet).waiting) registry.refresh(quiet)
  }
  const isCounting = (): boolean => running.pipe(MutableRef.get, O.isSome)
  const step = (): void => {
    if (!MutableRef.get(open) || isCounting() || registry.get(uploadInProgress)) return
    const { cards } = MutableRef.get(counts)
    const ids = lines.pipe(
      MutableRef.get,
      A.map(({ id }) => id)
    )
    cards.pipe(nextOwed(ids), O.map(count))
  }
  /** After what is running now: an answer is heard from inside another atom's update, where none may be started. */
  function goOn(): void {
    later(registry, step)
  }

  const cardOf = (line: OpenImportLine): CardCount => {
    const since = requests(line.id).sent
    return HashMap.get(MutableRef.get(counts).cards, line.id).pipe(
      O.match({
        onNone: () =>
          CardCount.Waiting({ since, old: O.map(importViewOf(line.id).peek(registry), ({ progress }) => progress) }),
        onSome: (card) => (CardCount.$is("Counted")(card) && card.change < line.change ? owedAgain(since)(card) : card)
      })
    )
  }
  const owe = (id: ImportId): void => {
    change({ id, to: owedAgain(requests(id).sent) })
    goOn()
  }
  const hearChanges = (list: ReadonlyArray<OpenImportLine>): void => {
    MutableRef.get(hearing)()
    const stops = A.map(list, ({ id }) => whenChanged({ keys: catalogKeys.importRead(id), act: () => owe(id) }))
    MutableRef.set(hearing, () => A.forEach(stops, (stop) => stop()))
  }

  return {
    /** Takes the list as it is now: a new card is owed a count, and one that went ends its own. */
    take: (list: ReadonlyArray<OpenImportLine>): OpenCounts => {
      MutableRef.set(lines, list)
      hearChanges(list)
      const gone = running.pipe(
        MutableRef.get,
        O.exists(({ id }) => O.isNone(lineOf(id)))
      )
      if (gone) stopCounting()
      const cards = HashMap.fromIterable(A.map(list, (line) => [line.id, cardOf(line)] as const))
      MutableRef.update(counts, (now) => ({ ...now, cards }))
      goOn()
      return MutableRef.get(counts)
    },
    tell,
    goOn,
    /** An import or a take-back finished with the organization's items: every count may be another now, and the list. */
    settled: (finished: number): void => {
      readListAgain(`settled ${finished}`)
      lines.pipe(
        MutableRef.get,
        A.forEach(({ id }) => owe(id))
      )
    },
    close: (): void => {
      MutableRef.set(open, false)
      MutableRef.get(hearing)()
      stopCounting()
    }
  }
}

/**
 * Every open import's count, for as long as the first screen shows them. Looking at it runs the queue: each import in
 * the list is counted anew at every visit, in the list's order.
 *
 * **Details**
 *
 * An import's count is the view its own screens read (`importViewOf`), so Continue finds the answer, or joins the
 * request that is out for it.
 *
 * @category constants
 */
export const openCounts: Atom.Atom<OpenCounts> = Atom.readable((get) => {
  // Another member's imports are counted from the start.
  get(memberKey)
  const queue = queueOf(get)
  get.addFinalizer(queue.close)
  get.subscribe(openImports, (list) => queue.tell(queue.take(listed(list))))
  // An upload that ended, however it ended, lets the queue go on.
  get.subscribe(uploadInProgress, queue.goOn)
  const seen = MutableRef.make(O.none<number>())
  get.subscribe(
    settledCount,
    O.map((finished) => {
      const before = MutableRef.get(seen)
      MutableRef.set(seen, O.some(finished))
      if (O.exists(before, (told) => told !== finished)) queue.settled(finished)
    }),
    { immediate: true }
  )
  return queue.take(listed(get.once(openImports)))
}).pipe(Atom.setIdleTTL(Duration.zero))

/**
 * One card's count: none while the queue does not have the card yet.
 *
 * @category constructors
 */
export const openCountOf = perKey((id: ImportId) =>
  Atom.map(openCounts, ({ cards }) => HashMap.get(cards, id)).pipe(Atom.setIdleTTL(Duration.zero))
)

/**
 * What one card says is left to decide.
 *
 * @category constructors
 */
export const openCountSaidOf = perKey((id: ImportId) =>
  Atom.readable((get) => countSentence({ card: get(openCountOf(id)), uploading: get(uploadInProgress) })).pipe(
    Atom.setIdleTTL(Duration.zero)
  )
)

/**
 * What Continue does before it opens the import: a count that failed is let go, so the review asks at once and shows
 * that it is reading. A count that is out, or landed, is left for the review to join or show.
 *
 * @category programs
 */
export const leaveFailedCount = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): void => {
  const failed = O.exists(input.registry.get(openCountOf(input.id)), CardCount.$is("Failed"))
  if (failed) importViewOf(input.id).letGo(input.registry)
}

/**
 * The last count that landed, with its file's name: said once to a reader who does not see the cards.
 *
 * @category constants
 */
export const countLanded = Atom.map(openCounts, ({ landed }) => landed).pipe(Atom.setIdleTTL(Duration.zero))
