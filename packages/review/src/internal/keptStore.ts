/**
 * What this browser keeps for the review between visits (the row height, each import's saved progress), as the
 * store `Atom.kvs` reads and writes: the read and the write are the atom's own, and no handler touches storage.
 * The one thing a reader must not break: a browser that keeps nothing (a private window, storage turned off, a full
 * disk) is not an error on the screen. The value is then held for the visit, and nothing is said.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as Atom from "effect/reactivity/Atom"

import { localStore, storageText } from "@beep/browser/Storage.browser"

import { $ReviewId } from "./identity.ts"

// The identity this reading had in `internal/browser.ts`, kept byte for byte: its schema's identifier is
// `@beep/inventory/review/browser/StorageText`.
const $I = $ReviewId.create("browser")
const encodeJsonString = S.encodeResult(S.fromJsonString(S.String))
const LegacyWord = S.String.check(S.isPattern(/^(?!null$|true$|false$)[a-z]+$/))
const StorageText = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((text) =>
      S.is(LegacyWord)(text)
        ? Result.match(encodeJsonString(text), { onFailure: () => text, onSuccess: identity })
        : text
    ),
    encode: SchemaGetter.passthrough()
  }),
  $I.annoteSchema("StorageText", {
    description: "Browser storage text with legacy bare words normalized to JSON strings"
  })
)
const normalizeStorageText = S.decodeResult(StorageText)

/** Storage failure retains the method, key, cause and existing words for the KVS consumer. */
const refusal = (input: { readonly method: string; readonly key: string; readonly cause: unknown }) =>
  new KeyValueStore.KeyValueStoreError({
    key: input.key,
    method: input.method,
    message: `The browser would not ${input.method} ${input.key}`,
    cause: input.cause
  })

/**
 * The text kept under `key` as `Atom.kvs` reads it: undefined for a missing key, as a KVS requires, and a legacy bare
 * word (`compact`) read as the JSON string it stands for (`"compact"`); anything else as it was kept.
 */
export const storedJson = (key: string) => (storage: Storage) =>
  Effect.try({
    try: () =>
      O.match(storageText(key)(storage), {
        onNone: () => undefined,
        onSome: (text) => Result.match(normalizeStorageText(text), { onFailure: () => text, onSuccess: identity })
      }),
    catch: (cause) => refusal({ method: "get", key, cause })
  })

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
          Effect.try({ try: () => write(storage), catch: (cause) => refusal({ method, key, cause }) })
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

/** The runtime the kept atoms read and write on. */
export const keptRuntime = Atom.runtime(browserStore)
