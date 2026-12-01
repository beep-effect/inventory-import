/**
 * The chosen file, kept for one scope as a Blob in this browser's IndexedDB (database `saved-progress`, store
 * `files`, under the progress key): saved, read again, and forgotten, each as an Effect that fails with
 * `FileNotKept` where the browser would not.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { fileDatabase } from "@beep/browser/Storage.browser"

import type { ProgressScope } from "./SavedProgress.rules.ts"
import { progressKey } from "./SavedProgress.rules.ts"

// The chosen file, kept as a Blob in IndexedDB: a whole spreadsheet does not fit localStorage, and a Blob is stored
// without being copied through the page's thread.
const database = "saved-progress"
const files = "files"

/** The browser would not keep or read the chosen file: a private window, a full disk, or storage turned off. */
export class FileNotKept extends S.TaggedError<FileNotKept, { readonly brand: unique symbol }>()("FileNotKept", {}) {}
/** `FileNotKept` as it is encoded. */
export declare namespace FileNotKept {
  export interface Encoded {
    readonly _tag: "FileNotKept"
  }
}

const openFiles = Effect.callback<IDBDatabase, FileNotKept>((resume) => {
  const available = fileDatabase()
  if (O.isNone(available)) return resume(Effect.fail(FileNotKept.make()))
  const request = available.value.open(database, 1)
  request.onupgradeneeded = () => request.result.createObjectStore(files)
  request.onsuccess = () => resume(Effect.succeed(request.result))
  request.onerror = () => resume(Effect.fail(FileNotKept.make()))
})

/** One request in its own transaction, answered once the transaction is complete (written, not only queued). */
const inFiles: {
  <A>(use: (store: IDBObjectStore) => IDBRequest<A>): (mode: IDBTransactionMode) => Effect.Effect<A, FileNotKept>
  <A>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<A>): Effect.Effect<A, FileNotKept>
} = dual(
  2,
  <A>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<A>): Effect.Effect<A, FileNotKept> =>
    Effect.acquireUseRelease(
      openFiles,
      (db) =>
        Effect.callback<A, FileNotKept>((resume) => {
          const transaction = db.transaction(files, mode)
          const request = use(transaction.objectStore(files))
          transaction.oncomplete = () => resume(Effect.succeed(request.result))
          transaction.onerror = () => resume(Effect.fail(FileNotKept.make()))
          transaction.onabort = () => resume(Effect.fail(FileNotKept.make()))
        }),
      (db) => Effect.sync(() => db.close())
    )
)

/** Keeps the chosen file for one scope, replacing the one kept before. */
export const saveFile: {
  (file: File): (scope: ProgressScope) => Effect.Effect<void, FileNotKept>
  (scope: ProgressScope, file: File): Effect.Effect<void, FileNotKept>
} = dual(
  2,
  Effect.fn("savedProgress.saveFile")(function* (
    scope: ProgressScope,
    file: File
  ): Effect.fn.Return<void, FileNotKept> {
    yield* inFiles("readwrite", (store) => store.put(file, progressKey(scope)))
  })
)

/** The file kept for one scope, or none. */
export const loadFile = Effect.fn("savedProgress.loadFile")(function* (
  scope: ProgressScope
): Effect.fn.Return<O.Option<File>, FileNotKept> {
  const found = yield* inFiles<unknown>("readonly", (store) => store.get(progressKey(scope)))
  if (P.isUndefined(found)) return O.none()
  return yield* S.decodeUnknownEffect(S.File)(found).pipe(
    Effect.asSome,
    Effect.catchTag("SchemaError", () =>
      Effect.as(Effect.logWarning("The browser kept an invalid file"), O.none<File>())
    )
  )
})

/** Reads a saved upload for reselection, warning only when storage refused the read. */
export const loadFileForResume = Effect.fn("savedProgress.loadFileForResume")((scope: ProgressScope) =>
  loadFile(scope).pipe(
    Effect.catchTag("FileNotKept", () =>
      Effect.as(Effect.logWarning("The browser would not read the kept file"), O.none<File>())
    )
  )
)

/** Forgets the file kept for one scope. */
export const dropFile = Effect.fn("savedProgress.dropFile")(function* (
  scope: ProgressScope
): Effect.fn.Return<void, FileNotKept> {
  yield* inFiles("readwrite", (store) => store.delete(progressKey(scope)))
})
