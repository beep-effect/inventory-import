/**
 * What this browser keeps for the review between visits (the row height, each import's saved progress), as the
 * store `Atom.kvs` reads and writes: the read and the write are the atom's own, and no handler touches storage.
 * The one thing a reader must not break: a browser that keeps nothing (a private window, storage turned off, a full
 * disk) is not an error on the screen. The value is then held for the visit, and nothing is said. How a kept text is
 * read, and the failure a refused read or write is, are in `Kept.browser.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as Atom from "effect/reactivity/Atom"

import { localStore } from "@beep/browser/Storage"

import { canWriteProgress } from "../SavedProgress/ProgressWrites.browser.ts"
import { refusal, storedJson } from "./Kept.browser.ts"

/**
 * The browser's storage, or none where reading `localStorage` is itself refused (some private windows), looked up
 * once (`@beep/browser`'s `localStore`): every call after this one is an `Effect.try` below.
 */
const lookup = localStore

// What `Atom.kvs` writes for a value that is none. Nothing kept is no entry: the key is removed instead.
const nothing = "null"

/** The browser's `localStorage` as a `KeyValueStore`; one that keeps nothing where the browser gives none. */
const browserStore = Layer.sync(KeyValueStore.KeyValueStore)(() => {
  const storage = lookup()
  // With no storage: nothing is read, and a write is refused.
  const reading: {
    <A>(
      key: string,
      read: (kept: Storage) => A,
      absent: A
    ): (method: string) => Effect.Effect<A, KeyValueStore.KeyValueStoreError>
    <A>(
      method: string,
      key: string,
      read: (kept: Storage) => A,
      absent: A
    ): Effect.Effect<A, KeyValueStore.KeyValueStoreError>
  } = dual(
    4,
    <A>(
      method: string,
      key: string,
      read: (kept: Storage) => A,
      absent: A
    ): Effect.Effect<A, KeyValueStore.KeyValueStoreError> =>
      O.match(storage, {
        onNone: () => Effect.succeed(absent),
        onSome: (storage) => Effect.try({ try: () => read(storage), catch: (cause) => refusal({ method, key, cause }) })
      })
  )
  const writing: {
    (
      key: string,
      write: (kept: Storage) => void
    ): (method: string) => Effect.Effect<void, KeyValueStore.KeyValueStoreError>
    (method: string, key: string, write: (kept: Storage) => void): Effect.Effect<void, KeyValueStore.KeyValueStoreError>
  } = dual(
    3,
    (
      method: string,
      key: string,
      write: (kept: Storage) => void
    ): Effect.Effect<void, KeyValueStore.KeyValueStoreError> =>
      O.match(storage, {
        onNone: () => Effect.fail(refusal({ method, key, cause: "the browser gives no storage" })),
        onSome: (storage) =>
          Effect.try({
            try: () => {
              if (!Str.startsWith("progress:v1:")(key) || canWriteProgress()) write(storage)
            },
            catch: (cause) => refusal({ method, key, cause })
          })
      }).pipe(Effect.tapError(() => Effect.logWarning("The browser would not save review progress")))
  )
  return KeyValueStore.makeStringOnly({
    get: (key) =>
      O.match(storage, {
        onNone: () => Effect.undefined,
        onSome: (kept) =>
          storedJson(key)(kept).pipe(
            Effect.tapError(() => Effect.logWarning("The browser would not read review progress"))
          )
      }),
    set: (key, value) =>
      writing("set", key, (kept) => (value === nothing ? kept.removeItem(key) : kept.setItem(key, value))),
    remove: (key) => writing("remove", key, (kept) => kept.removeItem(key)),
    clear: writing("clear", "", (kept) => kept.clear()),
    size: reading("size", "", (kept) => kept.length, 0),
    keys: reading(
      "keys",
      "",
      (kept) => A.getSomes(A.makeBy(kept.length, (n) => O.fromNullOr(kept.key(n)))),
      A.empty<string>()
    )
  })
})

/**
 * The runtime the kept atoms read and write on.
 *
 * @category constants
 */
export const keptRuntime = Atom.runtime(browserStore)
