/**
 * The hook a screen reads its saved progress with: what is kept now, a change saved at once, the chosen file kept,
 * read back and let go. The atoms are `SavedProgress.atoms.ts`, the file in IndexedDB `SavedFile.browser.ts`, the
 * stored shape `values/SavedProgress.value.ts`.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"

import { dropFile, loadFileForResume, saveFile } from "./SavedFile.browser.ts"
import { fileKeepingOf, progressOf } from "./SavedProgress.atoms.ts"
import type { ProgressScope } from "./SavedProgress.rules.ts"
import { keepFailed, keeping, notKeeping, progressKey, progressWith } from "./SavedProgress.rules.ts"
import type { SavedProgress } from "./values/SavedProgress.value.ts"

function useProgress(scope: O.Option<ProgressScope>, browserRuntime: ManagedRuntime.ManagedRuntime<never, never>) {
  const at = progressOf(scope)
  const [fileKeeping, setKeeping] = useAtom(
    scope.pipe(O.match({ onNone: () => "", onSome: progressKey }), fileKeepingOf)
  )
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
    // This save is the current one until another file is kept or this one is let go.
    const ticket = Symbol("save")
    setKeeping(keeping(ticket))
    // Said where the person is (the Upload step, beside the file's name) and logged: a refresh would lose the file. A
    // save replaced since says nothing beside the file chosen after it.
    browserRuntime.runFork(
      saveFile(scope.value, file).pipe(
        Effect.tapError(() => Effect.logWarning("The browser would not keep the chosen file")),
        Effect.catch(() => Effect.sync(() => setKeeping(keepFailed(ticket))))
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
    setKeeping(notKeeping)
    browserRuntime.runFork(
      dropFile(scope.value).pipe(Effect.ignore({ log: "Debug", message: "The kept file could not be removed" }))
    )
  }

  return { saved, save, keepFile, file, clear, notKept: fileKeeping.notKept }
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
 *
 * @category programs
 */
export const useSavedProgress: {
  /**
   * Data-last. Showing no saved progress before the member is known.
   *
   * **Example** (Showing no saved progress before the member is known)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as ManagedRuntime from "effect/ManagedRuntime"
   * import * as O from "effect/Option"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
   * import { readHook } from "../../test/support/RenderHook.ts"
   *
   * const registry = AtomRegistry.make()
   * const runtime = ManagedRuntime.make(Layer.empty)
   * const usePendingProgress = () => useSavedProgress(runtime)(O.none())
   * const progress = readHook(registry)(usePendingProgress)
   * O.isNone(progress.saved) // => true
   * registry.dispose()
   * await runtime.dispose()
   * ```
   */
  (
    browserRuntime: ManagedRuntime.ManagedRuntime<never, never>
  ): (scope: O.Option<ProgressScope>) => ReturnType<typeof useProgress>
  /**
   * Data-first. Reporting no file to resume before sign-in.
   *
   * **Example** (Reporting no file to resume before sign-in)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as ManagedRuntime from "effect/ManagedRuntime"
   * import * as O from "effect/Option"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
   * import { readHook } from "../../test/support/RenderHook.ts"
   *
   * const registry = AtomRegistry.make()
   * const runtime = ManagedRuntime.make(Layer.empty)
   * const usePendingProgress = () => useSavedProgress(O.none(), runtime)
   * const progress = readHook(registry)(usePendingProgress)
   * const readFile = Effect.callback<O.Option<File>>((resume) => progress.file((value) => resume(Effect.succeed(value))))
   * const file = await runtime.runPromise(readFile)
   * O.isNone(file) // => true
   * registry.dispose()
   * await runtime.dispose()
   * ```
   */
  (
    scope: O.Option<ProgressScope>,
    browserRuntime: ManagedRuntime.ManagedRuntime<never, never>
  ): ReturnType<typeof useProgress>
} = dual(2, useProgress)
