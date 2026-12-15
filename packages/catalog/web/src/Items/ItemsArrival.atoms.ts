/**
 * The Items page after a confirm or a take-back made in this tab: the import's items are written, or removed, one by
 * one after the import records it, so the page is asked once more when the import's status says the last one is in
 * (`ItemsWritten`) or out (`ItemsTakenBack`).
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { invalidate } from "@inventory/client/Api.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { askedWhenRefused } from "../Import/ReaderRefused.runtime.ts"
import { itemsArrived, itemsLeft } from "./ItemsArrival.rules.ts"

/** The import's status, followed until it first says `settled`, then closed. */
const settledBy = (settled: (state: ImportState.State) => boolean) =>
  catalogModel.watched((client, id: ImportId) =>
    client.ImportStatus.watch(id).pipe(
      askedWhenRefused,
      Stream.filter((snapshot) => P.isNotNull(snapshot.state) && settled(snapshot.state)),
      Stream.take(1)
    )
  )
const arrived = settledBy(itemsArrived)
const left = settledBy(itemsLeft)

/** Asks the Items page and its filters' values once more when `watch` says the import's items are settled. */
const reReadWhen = (watch: typeof arrived) =>
  perKey((id: ImportId) =>
    Atom.readable((get) => {
      get.subscribe(
        watch(id),
        (read) => {
          // The followed status ends after its one settled frame: asked once, when that frame is final.
          if (AsyncResult.isSuccess(read) && !read.waiting)
            invalidate([...catalogKeys.items, ...catalogKeys.itemFacets])
        },
        { immediate: true }
      )
    })
  )
const reReadOnArrival = reReadWhen(arrived)
const reReadOnLeaving = reReadWhen(left)

/** What each followed import's follow is stopped with, so a second confirm of it follows from the start again. */
const following = Atom.make(HashMap.empty<ImportId, () => void>()).pipe(Atom.keepAlive)

/** A follow of one kind of settling: the program a confirm or a take-back calls with the view the server answered. */
const followOf =
  (kind: { readonly watch: typeof arrived; readonly follower: typeof reReadOnArrival }) =>
  (input: { readonly registry: AtomRegistry.AtomRegistry; readonly view: ImportView }): void => {
    const { registry, view } = input
    // An import staged before the model has no status to follow: D1 wrote its items in one batch, already read.
    if (view.legacyReview) return
    registry.get(following).pipe(
      HashMap.get(view.id),
      O.map((stop) => stop())
    )
    registry.refresh(kind.watch(view.id))
    const stop = registry.mount(kind.follower(view.id))
    registry.update(following, HashMap.set(view.id, stop))
  }

/**
 * After a confirm made in this tab: the Items page is asked once more when the import's last item is written.
 *
 * **Details**
 *
 * The confirm's answer already asks the page again, and shows what is written by then; the rest arrive over the
 * following moments. `ItemsWritten` moves the import's `writtenAt` to its confirm, and the status the import's view
 * pushes then is what this waits for. A confirm of an import staged before the model is not followed: D1 wrote its
 * items with the confirm.
 *
 * **Gotchas**
 *
 * Only this tab's confirm is followed: another person's import, or one confirmed in another tab, is seen when the
 * page is next asked.
 *
 * @category programs
 */
export const followItemsArriving = followOf({ watch: arrived, follower: reReadOnArrival })

/**
 * After a take-back made in this tab: the Items page is asked once more when the take-back's walk of the items is
 * recorded (`ItemsTakenBack`), so the items it removed leave the page.
 *
 * @category programs
 */
export const followItemsLeaving = followOf({ watch: left, follower: reReadOnLeaving })
