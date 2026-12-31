/**
 * One import as this tab holds it: its view, its staged rows and the workbook it was read from. The rule this file
 * protects: the page reads a staged file's rows just once because they never change.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { member } from "@inventory/client/Member.atoms"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogApi } from "../Catalog.runtime.ts"
import type { OpenWorkbook } from "./values/OpenWorkbook.value.ts"

/**
 * Take-back requests still out for this import in this tab. The items leave one by one while a request is out, so a
 * status update or focus refresh waits until it has finished and reads the import with its numbers.
 *
 * @category constructors
 */
export const takeBacksOutOf = perKey((_id: ImportId) => Atom.make(0).pipe(Atom.keepAlive))

/**
 * How many requests for an import's view this tab has sent, and the number of the last one that ended: which answer the
 * view held is of. One ended to be asked again is no answer.
 *
 * @category models
 */
export type ViewRequests = { readonly sent: number; readonly landed: number }

/**
 * The requests for one import's view, counted for the page's life. The counter is written from inside the read, so it is
 * looked at once an answer is heard, and never followed.
 *
 * @category constructors
 */
export const viewRequestsOf = perKey((_id: ImportId) =>
  Atom.make(() => MutableRef.make<ViewRequests>({ sent: 0, landed: 0 })).pipe(Atom.keepAlive)
)

/**
 * One import as the server has it now: status, decisions, what is already stored, the result once confirmed. Asked
 * again whenever the person comes back to the tab, however fresh, so decisions made on another screen show up.
 *
 * @category constructors
 */
export const importViewOf = perKey((id: ImportId) =>
  catalogApi.query(
    (api, get) => {
      const out = takeBacksOutOf(id)
      // Subscribe only a read that needs to wait. Starting a write must not itself start a read.
      if (get.registry.get(out) > 0 && get(out) > 0) return Effect.never
      const requests = get.registry.get(viewRequestsOf(id))
      return Effect.suspend(() => {
        const { sent } = MutableRef.updateAndGet(requests, (now) => ({ ...now, sent: now.sent + 1 }))
        return api.imports.get({ query: { row: [] }, params: { id } }).pipe(
          Effect.onExit((exit) =>
            Effect.sync(() => {
              if (Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)) return
              MutableRef.update(requests, (now) => ({ ...now, landed: Num.max(now.landed, sent) }))
            })
          )
        )
      })
    },
    {
      keep: "Unwatched",
      reactivityKeys: O.some(catalogKeys.importRead(id))
    }
  )
)

/**
 * `importViewOf`, asked again when the tab regains focus: what the import's screens read. A first read that is still
 * out is left alone, since asking again ends it: on a large file a person who looks away and back would otherwise wait
 * from the start each time.
 *
 * @category constructors
 */
export const importViewShownOf = perKey((id: ImportId) => {
  const read = importViewOf(id)
  return Atom.transform(
    read,
    (get) => {
      get.once(Atom.windowFocusSignal)
      get.subscribe(Atom.windowFocusSignal, () => {
        const now = get.once(read)
        if (now.waiting && !AsyncResult.isSuccess(now)) return
        get.refresh(read)
      })
      get.subscribe(read, (value) => get.setSelf(value))
      return get.once(read)
    },
    { initialValueTarget: read }
  )
})

/**
 * The removal the open page received for this import. Only the page opens the model watch, so the workspace can
 * show the same result without loading the import commands.
 *
 * @category constructors
 */
export const removalOf = perKey((_id: ImportId) => Atom.make(O.none<ImportNotFound>()))

/**
 * The page and its breadcrumb share one view. A removal in this organization supersedes the last HTTP response.
 *
 * @category constructors
 */
export const importPageViewOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const gone = get(removalOf(id))
    if (O.isSome(gone) && O.exists(get(member), (who) => who.organizationId === gone.value.organizationId))
      return AsyncResult.fail(gone.value)
    return get(importViewShownOf(id))
  })
)

/**
 * One staged file's rows. They never change once staged: asked for once and kept for the page.
 *
 * @category constructors
 */
export const importTableOf = perKey((id: ImportId) =>
  catalogApi.query((api) => api.imports.table({ params: { id } }), { keep: "Page", reactivityKeys: O.none() })
)

/**
 * The workbook behind an import, when it was chosen in this tab: kept for the page so the person can read another of
 * its sheets without choosing it again. Gone after a reload: a browser cannot keep the file.
 *
 * @category constructors
 */
export const openWorkbookOf = perKey((_importId: string) =>
  Atom.make<O.Option<OpenWorkbook>>(O.none()).pipe(Atom.keepAlive)
)
