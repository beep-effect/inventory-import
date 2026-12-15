/**
 * The saved progress as atoms: the progress kept under one key, as the browser's own record of it (`Atom.kvs` over
 * `localStorage`), the fix groups' unticked rows in it, and whether the chosen file was not kept. Each keyed atom is
 * made with `perKey`, so it is held for the life of the page.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { keptRuntime } from "../Kept/Kept.runtime.ts"
import type { NowIn, ProgressScope } from "./SavedProgress.rules.ts"
import { notKeeping, progressKey, progressWith } from "./SavedProgress.rules.ts"
import type { FileKeeping } from "./values/FileKeeping.value.ts"
import type { SavedProgress } from "./values/SavedProgress.value.ts"
import { StoredProgress } from "./values/StoredProgress.value.ts"
import type { UntickedRows } from "./values/UntickedRows.value.ts"

// None is kept as no entry at all, so Confirm leaves nothing behind. A version 1 record reads as version 2.
const Kept = S.OptionFromNullOr(StoredProgress)

/**
 * The progress kept under one key, as the browser's own record of it (`Atom.kvs`): read from storage when first
 * read, written there with every write, so an atom let go and read again finds the same. A version 1 record reads as
 * version 2 without its decisions; a stored text that does not decode at all reads as none and is replaced by the
 * next write.
 */
const progressAt = perKey((key: string) =>
  Atom.kvs({ runtime: keptRuntime, key, schema: Kept, defaultValue: () => O.none<SavedProgress>() })
)

/** No scope yet (the actor still loading): nothing is read or written. */
const noProgress: Atom.Writable<O.Option<SavedProgress>, O.Option<SavedProgress>> = Atom.writable(
  () => O.none(),
  () => undefined
)

/**
 * The progress kept for one scope, as the atom a screen's own atoms read and write (the Review step keeps the fix
 * groups the person unticked there). With no scope yet nothing is read or written.
 *
 * @category getters
 */
export const progressOf = (
  scope: O.Option<ProgressScope>
): Atom.Writable<O.Option<SavedProgress>, O.Option<SavedProgress>> =>
  O.match(scope, { onNone: () => noProgress, onSome: (scope) => progressAt(progressKey(scope)) })

/** The registry an atom is written in, for the time a write is saved at. */
const registryOf = Atom.readable((get) => get.registry)

/**
 * Reads and writes fix-group ticks in the same scoped progress as the rest of the review, each write saved at the
 * time `now` reads in the registry it is made in.
 *
 * @category constructors
 */
export const progressUnticked: {
  /**
   * Data-last. Discarding a selection made before there is a member.
   *
   * **Example** (Discarding a selection made before there is a member)
   *
   * ```ts
   * import { progressUnticked } from "@inventory/review/SavedProgress/SavedProgress.atoms"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
   *
   * const registry = AtomRegistry.make()
   * const loading = Atom.make(O.none<ProgressScope>())
   * const now = () => DateTime.makeUnsafe(0)
   *
   * const rows = progressUnticked(now)(loading)
   * registry.set(rows, { "fix-uom": ["row-3"] })
   * registry.get(rows) // => {}
   * registry.dispose()
   * ```
   */
  (now: NowIn): (scope: Atom.Atom<O.Option<ProgressScope>>) => Atom.Writable<UntickedRows>
  /**
   * Data-first. Reading an empty selection while the member is loading.
   *
   * **Example** (Reading an empty selection while the member is loading)
   *
   * ```ts
   * import { progressUnticked } from "@inventory/review/SavedProgress/SavedProgress.atoms"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
   *
   * const registry = AtomRegistry.make()
   * const loading = Atom.make(O.none<ProgressScope>())
   * const now = () => DateTime.makeUnsafe(0)
   *
   * const rows = progressUnticked(loading, now)
   * registry.get(rows) // => {}
   * registry.dispose()
   * ```
   */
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
 * The keeping of the file chosen under one key: the save that is current (a token each `keepFile` makes, none once the
 * file is let go) and whether the browser would not keep it. Only the current save's failure sets `notKept`: a save
 * replaced by another, or by Start again, fails without a word beside the file chosen since.
 *
 * @category getters
 */
export const fileKeepingOf = perKey((_key: string) => Atom.make<FileKeeping>(notKeeping))

/**
 * Whether the browser would not keep the file chosen under one key (`FileNotKept`): true from the current save's
 * failure until the file is let go or another is kept. Under the empty key for no scope, where nothing is kept or said.
 *
 * @category getters
 */
export const fileNotKeptOf = perKey((key: string) => Atom.map(fileKeepingOf(key), (keeping) => keeping.notKept))
