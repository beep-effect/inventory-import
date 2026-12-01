/**
 * The browser half of saved progress: the chosen file in IndexedDB, the progress as an atom per key that is the
 * browser's own record of it (`Atom.kvs` over `localStorage`), and the hook a screen reads it with. The stored shape
 * and its keys are in `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { fileDatabase } from "@beep/browser/Storage.browser"

import { keptRuntime } from "./Kept/Kept.runtime.ts"
import type { ProgressScope, UntickedRows } from "./SavedProgress.schema.ts"
import { SavedProgress, progressKey } from "./SavedProgress.schema.ts"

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

// None is kept as no entry at all (`Kept/Kept.runtime.ts`), so Confirm leaves nothing behind.
const Kept = S.OptionFromNullOr(SavedProgress)

/**
 * The progress kept under one key, as the browser's own record of it (`Atom.kvs`): read from storage when first
 * read, written there with every write, so an atom let go and read again finds the same. A stored text that no
 * longer decodes (an older version) reads as none and is replaced by the next write.
 */
const progressAt = Atom.family((key: string) =>
  Atom.kvs({ runtime: keptRuntime, key, schema: Kept, defaultValue: () => O.none<SavedProgress>() })
)

/** No scope yet (the actor still loading): nothing is read or written. */
const noProgress: Atom.Writable<O.Option<SavedProgress>, O.Option<SavedProgress>> = Atom.writable(
  () => O.none(),
  () => undefined
)

/**
 * The progress kept for one scope, as the atom a screen's own atoms read and write (the Review step keeps the undo
 * history there with every decision). With no scope yet nothing is read or written.
 */
export const progressOf = (
  scope: O.Option<ProgressScope>
): Atom.Writable<O.Option<SavedProgress>, O.Option<SavedProgress>> =>
  O.match(scope, { onNone: () => noProgress, onSome: (scope) => progressAt(progressKey(scope)) })

/**
 * The progress to keep after a change: what was kept (or a first record), the change over it, and `now`, the time it
 * is saved at, read by the caller from its runtime's clock (the wall clock on the page).
 */
export const progressWith = (input: {
  readonly before: O.Option<SavedProgress>
  readonly change: Partial<Omit<SavedProgress, "version" | "savedAt">>
  readonly now: DateTime.Utc
}): O.Option<SavedProgress> => {
  const { now } = input
  return O.match(input.before, {
    onNone: () => O.some(SavedProgress.make({ ...input.change, savedAt: now })),
    onSome: (before) => O.some(SavedProgress.make({ ...before, ...input.change, savedAt: now }))
  })
}

/**
 * The time now, as a screen's registry keeps it: the caller's runtime's clock (the catalog's `apiNow`). This package
 * has no runtime of its own that a clock is given to, so the time a write is saved at comes from the caller.
 */
export type NowIn = (registry: AtomRegistry.AtomRegistry) => DateTime.Utc

/** The registry an atom is written in, for the time a write is saved at. */
const registryOf = Atom.readable((get) => get.registry)

/**
 * Reads and writes fix-group ticks in the same scoped progress as the rest of the review, each write saved at the
 * time `now` reads in the registry it is made in.
 */
export const progressUnticked: {
  (now: NowIn): (scope: Atom.Atom<O.Option<ProgressScope>>) => Atom.Writable<UntickedRows>
  (scope: Atom.Atom<O.Option<ProgressScope>>, now: NowIn): Atom.Writable<UntickedRows>
} = dual(2, (scope: Atom.Atom<O.Option<ProgressScope>>, now: NowIn): Atom.Writable<UntickedRows> =>
  Atom.writable(
    (get) => O.match(get(progressOf(get(scope))), { onNone: () => ({}), onSome: (progress) => progress.unticked }),
    (ctx, unticked) => {
      const at = progressOf(ctx.get(scope))
      ctx.set(
        at,
        progressWith({ before: ctx.get(at), change: { step: "review", unticked }, now: now(ctx.get(registryOf)) })
      )
    }
  )
)

/**
 * Whether the browser would not keep the file chosen under one key (`FileNotKept`): true from the save that failed
 * until the file is let go or another is kept. Under the empty key for no scope, where nothing is kept or said.
 */
const fileNotKeptAt = Atom.family((_key: string) => Atom.make(false))

function useProgress(scope: O.Option<ProgressScope>, browserRuntime: ManagedRuntime.ManagedRuntime<never, never>) {
  const at = progressOf(scope)
  const [notKept, setNotKept] = useAtom(fileNotKeptAt(O.match(scope, { onNone: () => "", onSome: progressKey })))
  const kept = useAtomValue(at)
  const saved = kept
  // Given a function, the setter works the change out from the progress as it stands when written, so two changes in
  // one tick both land.
  const update = useAtomSet(at)

  const save = (change: Partial<Omit<SavedProgress, "version" | "savedAt">>) => {
    if (O.isNone(scope)) return
    // Saved at the time on the page's runtime, which keeps the wall clock (a test's clock, when a test gives it one).
    update((before) => progressWith({ before, change, now: browserRuntime.runSync(DateTime.now) }))
  }

  const keepFile = (file: File) => {
    if (O.isNone(scope)) return
    setNotKept(false)
    // Said where the person is (the Upload step, beside the file's name) and logged: a refresh would lose the file.
    browserRuntime.runFork(
      saveFile(scope.value, file).pipe(
        Effect.tapError((refused) => Effect.logWarning("The browser would not keep the chosen file", refused)),
        Effect.catch(() => Effect.sync(() => setNotKept(true)))
      )
    )
  }

  // Read on the page's runtime and handed to `use`: none where nothing is kept, there is no scope, or storage refused.
  const file = (use: (file: O.Option<File>) => void): void => {
    browserRuntime.runFork(
      O.match(scope, { onNone: () => Effect.succeed(O.none<File>()), onSome: loadFileForResume }).pipe(Effect.map(use))
    )
  }

  const clear = () => {
    if (O.isNone(scope)) return
    update(() => O.none())
    setNotKept(false)
    browserRuntime.runFork(
      dropFile(scope.value).pipe(Effect.ignore({ log: "Debug", message: "The kept file could not be removed" }))
    )
  }

  return { saved, save, keepFile, file, clear, notKept }
}

/**
 * One screen's saved progress for the person signed in. `saved` is what is kept now; `save` merges a change and
 * writes it at once; `keepFile` stores the chosen file; `file` reads it back and hands it on; `clear` removes all of it (on Confirm,
 * or "Start again"). Where the browser keeps nothing (a private window, a full disk) the progress lasts for the
 * visit and the file is not kept: `notKept` is true for as long as that holds, for the screen to say, a Warn line is
 * logged, and the upload goes on. With no
 * scope yet (the actor still loading) nothing is read or written; another person or organization reads their own,
 * never the last one's. `browserRuntime` is the page's one runtime: the file is read and written on it, so a Cancel
 * anywhere interrupts it.
 */
export const useSavedProgress = dual<
  (
    browserRuntime: ManagedRuntime.ManagedRuntime<never, never>
  ) => (scope: O.Option<ProgressScope>) => ReturnType<typeof useProgress>,
  typeof useProgress
>(2, useProgress)
