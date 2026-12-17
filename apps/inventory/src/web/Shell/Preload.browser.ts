/**
 * What a signed-in member's first screen needs, started at once: the workspace's code, the current page's code and,
 * for an open import, its view and rows. Asked for on a hint (someone was signed in here last time, or the session's
 * answer says so before it is decoded); what is drawn still waits for the decoded session. A wrong hint only fetches
 * code nobody runs.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as UrlParams from "effect/http/UrlParams"

import { importInAddress, stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { ImportStep } from "@inventory/catalog-web/Import/values/ImportStep.value"
import type { ChunkLoad } from "@inventory/client/Chunk.browser"
import { prefetchChunk } from "@inventory/client/Chunk.browser"
import { early } from "@inventory/client/Early.browser"

import { apiPrefix } from "../../api/v1/Version.data.ts"
import { AppPath } from "./values/AppPath.value.ts"

/**
 * The workspace's chunk: the shell's sidebar, the API client and every page's way in.
 *
 * @category programs
 */
export const workspace: ChunkLoad<typeof import("./Workspace.component.tsx")> = () =>
  import("./Workspace.component.tsx")

const importPage: ChunkLoad<unknown> = () => import("@inventory/catalog-web/Import/ImportPage.screen")

/** The import page's code, and the code of the step the address names. */
const importCode = (step: O.Option<ImportStep>): ReadonlyArray<ChunkLoad<unknown>> =>
  O.match(step, {
    onNone: () => [importPage],
    onSome: (named) =>
      ImportStep.matchOrElse(
        named,
        {
          review: () => [importPage, () => import("@inventory/catalog-web/Review/ReviewStep.screen")],
          result: () => [importPage, () => import("@inventory/catalog-web/Result/ResultStep.screen")]
        },
        () => [importPage]
      )
  })

// The code of the page the address names, for the moment the workspace asks for it. Asked for with the workspace's
// chunk, so the two arrive together instead of one after the other. A path that names no page shows the import page.
// Both the preloader and the workspace read AppPath without loading the workspace component here.
const pageCode: {
  (step: O.Option<ImportStep>): (path: string) => ReadonlyArray<ChunkLoad<unknown>>
  (path: string, step: O.Option<ImportStep>): ReadonlyArray<ChunkLoad<unknown>>
} = dual(2, (path: string, step: O.Option<ImportStep>): ReadonlyArray<ChunkLoad<unknown>> =>
  AppPath.match(AppPath.is(path) ? path : "/", {
    "/": () => importCode(step),
    "/items": () => [() => import("@inventory/catalog-web/Items/ItemsPage.screen")],
    "/activity": () => [() => import("@/Activity/ActivityPage.screen")],
    "/organization": () => [() => import("@inventory/access-web/Organization/Organization.screen")],
    "/people": () => [() => import("@inventory/access-web/People/PeoplePage.screen")],
    "/model-calls": () => [() => import("@/Usage/ModelCallsPage.screen")],
    // The website advertises the exercise before the signed-in page requests its code.
    "/qualification": () => []
  })
)

let preloaded = false
/**
 * Starts the first screen's code and, for an open import, its data, once per page.
 *
 * @category programs
 */
export const preload = () => {
  if (preloaded) return
  preloaded = true
  prefetchChunk(workspace)
  const search = new URLSearchParams(window.location.search)
  const opened = UrlParams.getFirst(UrlParams.fromInput(search), "import")
  for (const load of pageCode(
    window.location.pathname,
    O.flatMap(opened, () => stepInAddress(search))
  ))
    prefetchChunk(load)
  // The import page's and the breadcrumb's atoms (`importViewShownOf`, `importTableOf`) take these answers on their first
  // request (`takeEarly`): asked for now, they are on their way before the page's code has loaded. Nothing else asks.
  // Only an id the page itself would ask for: anything else there names no import (`importInAddress`).
  const asked = importInAddress(search).id
  if (O.isSome(asked)) {
    early(`${apiPrefix}/imports/${encodeURIComponent(asked.value)}`)
    early(`${apiPrefix}/imports/${encodeURIComponent(asked.value)}/table`)
  }
}
