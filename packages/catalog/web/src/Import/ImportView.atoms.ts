/**
 * One import as this tab holds it: its view, its staged rows and the workbook it was read from. The rule this file
 * protects: a staged file's rows, which never change, are asked for once and kept for the page, and an import found
 * removed is let go and named whatever step the page draws.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogApi } from "../Catalog.runtime.ts"
import { removedHere } from "../Draft/Draft.runtime.ts"
import type { OpenWorkbook } from "./values/OpenWorkbook.value.ts"

/**
 * Take-back requests still writing this import in this tab. A GET can finish a cut-off write on the server,
 * so a status update or focus refresh must wait until the original request has finished.
 *
 * @category constructors
 */
export const takeBacksOutOf = perKey((_id: ImportId) => Atom.make(0).pipe(Atom.keepAlive))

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
      return api.imports.get({ query: { row: [] }, params: { id } })
    },
    {
      keep: "Unwatched",
      reactivityKeys: O.some(catalogKeys.import(id))
    }
  )
)

/**
 * `importViewOf`, asked again when the tab regains focus: what the import's screens read.
 *
 * @category constructors
 */
export const importViewShownOf = perKey((id: ImportId) => Atom.refreshOnWindowFocus(importViewOf(id)))

/**
 * Mounted by the import page, whatever it draws: an import opened by its address and found removed has no step to
 * follow its draft, and what the person's closed tabs kept for it is let go and named here all the same.
 *
 * @category constructors
 */
export const followRemovalOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      get.subscribe(
        importViewShownOf(id),
        (result) => {
          if (!AsyncResult.isFailure(result) || result.waiting) return
          const gone = result.cause.pipe(Cause.findErrorOption, O.filter(ImportNotFound.is))
          if (O.isSome(gone)) removedHere({ registry, id, error: gone.value })
        },
        { immediate: true }
      )
    }),
    0
  )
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
