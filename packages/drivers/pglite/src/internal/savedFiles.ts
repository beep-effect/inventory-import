/**
 * PGlite runs a statement in memory and then copies the files it changed to IndexedDB. A copy the browser refused does
 * not undo the statement, and the next copy that succeeds would store it after all. From the first refusal on, these
 * files copy nothing more, so the last saved state stays the last.
 *
 * **Details**
 *
 * Inside a transaction nothing is copied until it ends. PGlite waits so with its own transactions, but it does not know
 * of one that a client begins with a statement, and would then copy after every statement.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import type { PGlite } from "@electric-sql/pglite"
import { IdbFs } from "@electric-sql/pglite"

/**
 * Whether the browser refused to store something because no room was left.
 *
 * @category predicates
 */
export const isFull = (cause: unknown) => cause instanceof DOMException && cause.name === "QuotaExceededError"

interface Refusal {
  /** Whether the browser named its storage limit as the reason. */
  readonly isFull: boolean
  readonly cause: unknown
}

/** Hears why a copy was refused, or null when it was stored. */
type Done = (cause: unknown) => void

/** The engine's file system, as its own package types it. */
type Files = PGlite["Module"]["FS"]

/** What the engine calls for each file of a copy. Its package has both and types neither. */
interface Remote {
  readonly storeRemoteEntry: (
    ...given: readonly [store: IDBObjectStore, path: string, entry: unknown, done: Done]
  ) => void
  readonly removeRemoteEntry: (...given: readonly [store: IDBObjectStore, path: string, done: Done]) => void
}

const isRemote = (engine: object): engine is Remote =>
  P.hasProperty(engine, "storeRemoteEntry") && P.hasProperty(engine, "removeRemoteEntry")

/** Takes back everything the copy has written, once one of its files was refused. */
const wholeOrNot =
  (input: { readonly store: IDBObjectStore; readonly done: Done }): Done =>
  (cause) => {
    // The browser may have ended the transaction itself, and says so with a throw.
    if (P.isNotNullish(cause)) O.liftThrowable(() => input.store.transaction.abort())()
    input.done(cause)
  }

/**
 * The engine tells of a file it could not store and lets the transaction go on, which would then keep the other files
 * of that copy: parts of two saves, and no whole one.
 */
const keepWhole = (engine: object): void => {
  if (!isRemote(engine)) return
  const { removeRemoteEntry, storeRemoteEntry } = engine
  const stores: Remote["storeRemoteEntry"] = (...[store, path, entry, done]) =>
    storeRemoteEntry(store, path, entry, wholeOrNot({ store, done }))
  // The engine hears a throw of the browser for a file it stores, and not for one it removes.
  const removes: Remote["removeRemoteEntry"] = (...[store, path, done]) => {
    const heard = wholeOrNot({ store, done })
    Result.try({ try: () => removeRemoteEntry(store, path, heard), catch: identity }).pipe(
      Result.match({ onFailure: heard, onSuccess: identity })
    )
  }
  Object.defineProperty(engine, "storeRemoteEntry", { configurable: true, value: stores })
  Object.defineProperty(engine, "removeRemoteEntry", { configurable: true, value: removes })
}

/**
 * The files of one open database in IndexedDB.
 *
 * @category models
 */
export class SavedFiles extends IdbFs {
  readonly #refusal = MutableRef.make(O.none<Refusal>())
  readonly #copies: boolean

  constructor(input: { readonly name: string; readonly copies: boolean }) {
    super(input.name)
    this.#copies = input.copies
  }

  /** Whether a full disk was the reason of the first refused copy, or none while every copy was stored. */
  get refusedAsFull(): O.Option<boolean> {
    return this.#refusal.pipe(
      MutableRef.get,
      O.map((refusal) => refusal.isFull)
    )
  }

  // PGlite asks for each copy through this one call of its file system, also while it opens the database.
  override readonly init: IdbFs["init"] = (engine, options) => {
    const watch = ({ FS, IDBFS }: Pick<PGlite["Module"], "FS" | "IDBFS">) => {
      keepWhole(IDBFS)
      const syncfs: Files["syncfs"] = FS.syncfs.bind(FS)
      // Populating reads from IndexedDB. Only the other direction stores anything.
      const watched: Files["syncfs"] = (populate: boolean, done: Done) =>
        populate ? syncfs(populate, done) : this.#copy({ done, store: (stored) => syncfs(false, stored) })
      Object.defineProperty(FS, "syncfs", { configurable: true, value: watched })
    }
    const preRun = O.match(O.fromUndefinedOr(options.preRun), { onNone: () => [watch], onSome: A.append(watch) })
    return super.init(engine, { ...options, preRun })
  }

  #copy(input: { readonly done: Done; readonly store: (stored: Done) => void }): void {
    const { done, store } = input
    const refusal = MutableRef.get(this.#refusal)
    // A statement whose files were not copied must not report success.
    if (O.isSome(refusal)) return done(refusal.value.cause)
    if (!this.#copies || this.pg?.isInTransaction() === true) return done(null)
    store((cause) => {
      if (P.isNotNullish(cause)) MutableRef.set(this.#refusal, O.some({ cause, isFull: isFull(cause) }))
      done(cause)
    })
  }
}
