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
import type * as Scope from "effect/Scope"

import { fileDatabase } from "@beep/browser/Storage"

import { $I } from "../internal/identity.ts"
import { canWriteProgress } from "./ProgressWrites.browser.ts"
import type { ProgressScope } from "./SavedProgress.rules.ts"
import { progressKey } from "./SavedProgress.rules.ts"

// The chosen file, kept as a Blob in IndexedDB: a whole spreadsheet does not fit localStorage, and a Blob is stored
// without being copied through the page's thread.
const database = "saved-progress"
const files = "files"

/**
 * The browser would not keep or read the chosen file: a private window, a full disk, or storage turned off.
 *
 * @see {@link FileNotKept.Encoded} for the `_tag` field
 * @category errors
 */
export class FileNotKept extends S.TaggedError<FileNotKept, { readonly brand: unique symbol }>($I.id("FileNotKept"))(
  "FileNotKept",
  {},
  {
    description:
      "The browser would not keep or read the chosen file: a private window, a full disk, or storage turned off."
  }
) {}
export declare namespace FileNotKept {
  /**
   * `FileNotKept` as it is encoded.
   *
   * @see {@link FileNotKept} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileNotKept"
  }
}

/**
 * The files database, open for as long as the scope that opened it. Every call the browser may throw from is made
 * where its events are listened to, in the same turn (a later turn could miss them), and a throw is `FileNotKept`:
 * an open the browser refuses at once (a private window), an upgrade whose store cannot be made (that upgrade is
 * aborted), and an open blocked by another tab that holds an older version. The open can be interrupted while it
 * waits; a database the browser hands over after that, or after a refusal, is closed at once.
 */
const openFiles: Effect.Effect<IDBDatabase, FileNotKept, Scope.Scope> = Effect.acquireRelease(
  Effect.callback<IDBDatabase, FileNotKept>((resume) => {
    let waiting = true
    const answer = (effect: Effect.Effect<IDBDatabase, FileNotKept>): void => {
      if (!waiting) return
      waiting = false
      resume(effect)
    }
    const refuse = (): void => answer(FileNotKept.make().pipe(Effect.fail))
    const request = O.flatMap(fileDatabase(), (factory) => O.liftThrowable(() => factory.open(database, 1))())
    if (O.isNone(request)) return refuse()
    const opening = request.value
    opening.onupgradeneeded = () => {
      if (O.isSome(O.liftThrowable(() => opening.result.createObjectStore(files))())) return
      O.map(O.fromNullOr(opening.transaction), (upgrade) => O.liftThrowable(() => upgrade.abort())())
      refuse()
    }
    opening.onblocked = refuse
    opening.onerror = refuse
    opening.onsuccess = () => {
      if (waiting) answer(Effect.succeed(opening.result))
      else opening.result.close()
    }
    // Interrupted while it waits: nothing more is answered, and a database handed over later is closed.
    return Effect.sync(() => {
      waiting = false
    })
  }),
  (db) => Effect.sync(() => db.close()),
  { interruptible: true }
)

/**
 * One request in its own transaction, answered once the transaction is complete (written, not only queued). A
 * transaction or request the browser will not start is `FileNotKept`. Interrupted before it completes (a Cancel), the
 * transaction is aborted, so a write given up is never committed; one already complete has been written.
 */
const inFiles: {
  <A>(use: (store: IDBObjectStore) => IDBRequest<A>): (mode: IDBTransactionMode) => Effect.Effect<A, FileNotKept>
  <A>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<A>): Effect.Effect<A, FileNotKept>
} = dual(
  2,
  <A>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<A>): Effect.Effect<A, FileNotKept> =>
    openFiles.pipe(
      Effect.flatMap((db) =>
        Effect.callback<A, FileNotKept>((resume) => {
          const started = O.liftThrowable(() => {
            const transaction = db.transaction(files, mode)
            return { transaction, request: use(transaction.objectStore(files)) }
          })()
          if (O.isNone(started)) return resume(Effect.fail(FileNotKept.make()))
          const { request, transaction } = started.value
          let finished = false
          transaction.oncomplete = () => {
            finished = true
            resume(Effect.succeed(request.result))
          }
          transaction.onerror = () => {
            finished = true
            resume(Effect.fail(FileNotKept.make()))
          }
          transaction.onabort = () => {
            finished = true
            resume(Effect.fail(FileNotKept.make()))
          }
          return Effect.sync(() => {
            transaction.oncomplete = null
            transaction.onerror = null
            transaction.onabort = null
            if (!finished) O.liftThrowable(() => transaction.abort())()
          })
        })
      ),
      Effect.scoped
    )
)

/**
 * Keeps the chosen file for one scope, replacing the one kept before.
 *
 * @category programs
 */
export const saveFile: {
  /**
   * Data-last. Keeping the file available when saving it for a scope fails.
   *
   * **Example** (Keeping the file available when saving it for a scope fails)
   *
   * ```ts
   * import { saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"
   * import * as Effect from "effect/Effect"
   * import { onTestFinished, vi } from "vitest"
   *
   * const scope = { organizationId: "prairie", memberId: "dana", screen: "import" }
   * const file = new File(["SKU,Quantity"], "items.csv")
   *
   * vi.stubGlobal("indexedDB", undefined)
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * const refusal = await saveFile(file)(scope).pipe(Effect.flip, Effect.runPromise)
   * refusal._tag // => "FileNotKept"
   * await file.text() // => "SKU,Quantity"
   * ```
   */
  (file: File): (scope: ProgressScope) => Effect.Effect<void, FileNotKept>
  /**
   * Data-first. Reporting a storage refusal for the selected file.
   *
   * **Example** (Reporting a storage refusal for the selected file)
   *
   * ```ts
   * import { saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"
   * import * as Effect from "effect/Effect"
   * import { onTestFinished, vi } from "vitest"
   *
   * const scope = { organizationId: "prairie", memberId: "dana", screen: "import" }
   * const file = new File(["SKU,Quantity"], "items.csv")
   *
   * vi.stubGlobal("indexedDB", undefined)
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * const refusal = await saveFile(scope, file).pipe(Effect.flip, Effect.runPromise)
   * refusal._tag // => "FileNotKept"
   * ```
   */
  (scope: ProgressScope, file: File): Effect.Effect<void, FileNotKept>
} = dual(
  2,
  Effect.fn("savedProgress.saveFile")(function* (
    scope: ProgressScope,
    file: File
  ): Effect.fn.Return<void, FileNotKept> {
    if (!canWriteProgress()) return yield* FileNotKept.make()
    const key = progressKey(scope)
    yield* inFiles("readwrite", (store) => (canWriteProgress() ? store.put(file, key) : store.get(key)))
  })
)

/**
 * The file kept for one scope, or none.
 *
 * @category programs
 */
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

/**
 * Reads a saved upload for reselection, warning only when storage refused the read.
 *
 * @category programs
 */
export const loadFileForResume = Effect.fn("savedProgress.loadFileForResume")((scope: ProgressScope) =>
  loadFile(scope).pipe(
    Effect.catchTag("FileNotKept", () =>
      Effect.as(Effect.logWarning("The browser would not read the kept file"), O.none<File>())
    )
  )
)

/**
 * Forgets the file kept for one scope.
 *
 * @category programs
 */
export const dropFile = Effect.fn("savedProgress.dropFile")(function* (
  scope: ProgressScope
): Effect.fn.Return<void, FileNotKept> {
  if (!canWriteProgress()) return
  const key = progressKey(scope)
  yield* inFiles("readwrite", (store) => (canWriteProgress() ? store.delete(key) : store.get(key)))
})

/**
 * The saved file keys, read without loading any file contents.
 *
 * @category programs
 */
export const savedFileKeys = inFiles("readonly", (store) => store.getAllKeys())

/**
 * Erases a departing account's file after the page has retired its normal progress writes.
 * @category programs
 */
export const eraseSignedOutFile = (scope: ProgressScope): Effect.Effect<void, FileNotKept> =>
  inFiles("readwrite", (store) => store.delete(progressKey(scope)))
