/**
 * An IndexedDB in memory with a storage limit a test can lower. It answers what Emscripten's file system and the
 * reserve ask of the browser's, and like the browser's it stores a transaction whole or not at all.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"

interface Row {
  readonly value: unknown
  readonly bytes: number
}
type Rows = HashMap.HashMap<string, Row>

const none: Rows = HashMap.empty()

const bytesOf = (value: unknown): number => {
  if (value instanceof Uint8Array) return value.byteLength
  return P.hasProperty(value, "contents") ? bytesOf(value.contents) : 0
}

const total = HashMap.reduce(0, (sum: number, row: Row) => sum + row.bytes)

/** What a test changes and reads while the database under test uses the browser's own calls. */
interface Disk {
  readonly databases: MutableHashMap.MutableHashMap<string, Rows>
  readonly limit: MutableRef.MutableRef<number>
  /** The name of the error a full disk is refused with. */
  readonly refusesWith: MutableRef.MutableRef<string>
  /** Takes each write before it is stored. Unless one is held, it is stored at once. */
  readonly holder: MutableRef.MutableRef<(store: () => void) => void>
  /** How the next file is refused by itself, while its transaction goes on. */
  readonly spoils: MutableRef.MutableRef<O.Option<Spoiled>>
}

/** One file is refused by a throw of the call, or else by its request. */
interface Spoiled {
  readonly throws: boolean
}

/** Throws as the platform does, with a `DOMException` of its own: nothing can copy a function. */
const refusedAtOnce = () => structuredClone(() => undefined)

const spoiled = () => new DOMException("The file was not stored", "UnknownError")

const atOnce = (store: () => void) => store()

const used = ({ databases }: Disk): number => {
  let sum = 0
  for (const [, rows] of databases) sum += total(rows)
  return sum
}

type Heard = ((event: { readonly target: unknown; readonly preventDefault: () => void }) => void) | null

/** A request or a transaction: the caller sets what it listens with, as on the browser's own. */
class Told {
  readonly #heard = MutableHashMap.empty<string, Heard>()

  set onsuccess(heard: Heard) {
    MutableHashMap.set(this.#heard, "success", heard)
  }
  set onerror(heard: Heard) {
    MutableHashMap.set(this.#heard, "error", heard)
  }
  set onupgradeneeded(heard: Heard) {
    MutableHashMap.set(this.#heard, "upgradeneeded", heard)
  }
  set oncomplete(heard: Heard) {
    MutableHashMap.set(this.#heard, "complete", heard)
  }
  set onabort(heard: Heard) {
    MutableHashMap.set(this.#heard, "abort", heard)
  }

  tell(what: string): void {
    const event = { target: this, preventDefault: () => undefined }
    this.#heard.pipe(
      MutableHashMap.get(what),
      O.map((heard) => heard?.(event))
    )
  }
}

class Answer extends Told {
  readonly #result = MutableRef.make<unknown>(undefined)
  readonly transaction: unknown

  constructor(transaction: unknown) {
    super()
    this.transaction = transaction
  }

  get result(): unknown {
    return MutableRef.get(this.#result)
  }

  get error(): DOMException {
    return spoiled()
  }

  succeed(result: unknown): void {
    MutableRef.set(this.#result, result)
    this.tell("success")
  }

  upgrade(result: unknown): void {
    MutableRef.set(this.#result, result)
    this.tell("upgradeneeded")
  }
}

class TransactionTwin extends Told {
  readonly #error = MutableRef.make<DOMException | null>(null)
  readonly #rows: MutableRef.MutableRef<Rows>
  readonly #written = MutableRef.make(0)
  readonly #open = MutableRef.make(0)
  readonly #ended = MutableRef.make(false)
  readonly #disk: Disk
  readonly #name: string

  constructor(input: { readonly disk: Disk; readonly name: string }) {
    super()
    this.#disk = input.disk
    this.#name = input.name
    this.#rows = input.disk.databases.pipe(MutableHashMap.get(input.name), O.getOrThrow, MutableRef.make)
  }

  get error(): DOMException | null {
    return MutableRef.get(this.#error)
  }

  /** Throws once it has ended, as the browser's does. */
  abort(): void {
    if (MutableRef.getAndSet(this.#ended, true)) refusedAtOnce()
    setImmediate(() => this.tell("abort"))
  }

  objectStore() {
    return {
      transaction: this,
      indexNames: { contains: () => true },
      get: (key: string) =>
        this.#ask(() => {
          const { value } = this.#rows.pipe(MutableRef.get, HashMap.get(key), O.getOrThrow)
          return structuredClone(value)
        }),
      getKey: (key: string) => this.#ask(() => (this.#rows.pipe(MutableRef.get, HashMap.has(key)) ? key : undefined)),
      put: (value: unknown, ...[key]: ReadonlyArray<string>) => {
        this.#mustBeOpen()
        const row = { value: structuredClone(value), bytes: bytesOf(value) }
        const store = () =>
          this.#ask(() => {
            MutableRef.update(this.#written, Num.sum(row.bytes))
            MutableRef.update(this.#rows, HashMap.set(String(key), row))
          })
        return this.#disk.spoils.pipe(
          MutableRef.getAndSet(O.none()),
          O.match({
            onNone: store,
            onSome: ({ throws }) => (throws ? refusedAtOnce() : this.#refuse())
          })
        )
      },
      delete: (key: string) => {
        this.#mustBeOpen()
        return this.#ask(() => {
          MutableRef.update(this.#rows, HashMap.remove(key))
        })
      },
      index: () => ({ openKeyCursor: () => this.#walk() })
    }
  }

  /** A transaction that has ended takes no more, and says so with a throw. */
  #mustBeOpen(): void {
    if (MutableRef.get(this.#ended)) refusedAtOnce()
  }

  #walk(): Answer {
    const rows = this.#rows.pipe(MutableRef.get, A.fromIterable)
    const answer = new Answer(this)
    const step = (at: number) =>
      this.#later(() =>
        answer.succeed(
          O.match(A.get(rows, at), {
            onNone: () => null,
            onSome: ([primaryKey, { value }]) => ({
              primaryKey,
              key: P.hasProperty(value, "timestamp") ? value.timestamp : undefined,
              continue: () => step(at + 1)
            })
          })
        )
      )
    step(0)
    return answer
  }

  #refuse(): Answer {
    const answer = new Answer(this)
    this.#later(() => answer.tell("error"))
    return answer
  }

  #ask(run: () => unknown): Answer {
    const answer = new Answer(this)
    this.#later(() => answer.succeed(run()))
    return answer
  }

  #later(run: () => void): void {
    MutableRef.update(this.#open, Num.increment)
    setImmediate(() => {
      run()
      MutableRef.update(this.#open, Num.decrement)
      if (MutableRef.get(this.#open) === 0) this.#finish()
    })
  }

  #finish(): void {
    if (MutableRef.get(this.#written) === 0) return this.#store()
    const take = MutableRef.get(this.#disk.holder)
    take(() => this.#store())
  }

  // The browser appends what is written before it drops the older version, so the whole write needs room.
  #store(): void {
    if (MutableRef.getAndSet(this.#ended, true)) return
    const { databases, limit, refusesWith } = this.#disk
    const written = MutableRef.get(this.#written)
    if (written > 0 && used(this.#disk) + written > MutableRef.get(limit)) {
      MutableRef.set(this.#error, new DOMException("The storage limit was reached", MutableRef.get(refusesWith)))
      this.tell("abort")
      return
    }
    MutableHashMap.set(databases, this.#name, MutableRef.get(this.#rows))
    this.tell("complete")
  }
}

const factoryOver = (disk: Disk) => ({
  open: (name: string) => {
    const isNew = !MutableHashMap.has(disk.databases, name)
    if (isNew) MutableHashMap.set(disk.databases, name, none)
    const answer = new Answer(new TransactionTwin({ disk, name }))
    const connection = {
      createObjectStore: () => undefined,
      objectStoreNames: { contains: () => true },
      transaction: () => new TransactionTwin({ disk, name }),
      close: () => undefined
    }
    setImmediate(() => {
      if (isNew) answer.upgrade(connection)
      answer.succeed(connection)
    })
    return answer
  },
  deleteDatabase: (name: string) => {
    const answer = new Answer(null)
    setImmediate(() => {
      MutableHashMap.remove(disk.databases, name)
      answer.succeed(undefined)
    })
    return answer
  }
})

/** The browser's storage as a test sees it. */
export interface IndexedDbTwin {
  /** The bytes stored in every database together. */
  readonly used: () => number
  /** The bytes stored in one database, or none when it does not exist. */
  readonly stored: (name: string) => O.Option<number>
  /** Lowers the limit so that only this many more bytes can be written. */
  readonly leave: (bytes: number) => void
  /** Lifts the limit. */
  readonly free: () => void
  /** Refuses the next writes with this error instead of the one for a full disk. */
  readonly refuseWith: (name: string) => void
  /** Refuses one file of the next copy, and lets the rest of it go on. */
  readonly spoilNext: (how: Spoiled) => void
  /** Keeps the next write from being stored. What it gives waits for that write, and then gives what stores it. */
  readonly hold: Effect.Effect<Effect.Effect<Effect.Effect<void>>>
}

/** Puts the twin where the browser keeps its own IndexedDB until the scope closes. */
export const indexedDbTwin: Effect.Effect<IndexedDbTwin, never, Scope.Scope> = Effect.acquireRelease(
  Effect.sync(() => {
    const disk: Disk = {
      databases: MutableHashMap.empty(),
      limit: MutableRef.make(Number.POSITIVE_INFINITY),
      refusesWith: MutableRef.make("QuotaExceededError"),
      holder: MutableRef.make(atOnce),
      spoils: MutableRef.make(O.none<Spoiled>())
    }
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: factoryOver(disk) })
    return {
      used: () => used(disk),
      stored: (name: string) => disk.databases.pipe(MutableHashMap.get(name), O.map(total)),
      leave: (bytes: number) => {
        MutableRef.set(disk.limit, used(disk) + bytes)
      },
      free: () => {
        MutableRef.set(disk.limit, Number.POSITIVE_INFINITY)
      },
      refuseWith: (name: string) => {
        MutableRef.set(disk.refusesWith, name)
      },
      spoilNext: (how: Spoiled) => {
        MutableRef.set(disk.spoils, O.some(how))
      },
      hold: Effect.sync(() => {
        const arrived = Deferred.makeUnsafe<Effect.Effect<void>>()
        MutableRef.set(disk.holder, (store) => {
          MutableRef.set(disk.holder, atOnce)
          Deferred.doneUnsafe(arrived, Effect.succeed(Effect.sync(store)))
        })
        return Deferred.await(arrived)
      })
    }
  }),
  () => Effect.sync(() => Reflect.deleteProperty(globalThis, "indexedDB"))
)
