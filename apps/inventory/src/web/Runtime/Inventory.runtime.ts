/**
 * The registry of the running inventory page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { changedAccountHere } from "@inventory/access-web/Session/Session.atoms"
import { forgetReads } from "@inventory/client/Api.runtime"
import { forgetEarly } from "@inventory/client/Early.browser"

import { appLayer, appRuntime } from "./Api.runtime.ts"
import { rootRegistry } from "./Page.runtime.ts"

/**
 * The atoms' registry: everything a screen holds or reads is an atom in it. One for the account, made
 * as the page's code loads, before anything is drawn.
 *
 * @category constants
 */
export let pageRegistry = rootRegistry({ api: appLayer })

/**
 * After a deliberate change of account, unmount the old tree and release all its atoms before the next
 * session starts. Let the successful sign-in finish publishing its result before disposing its registry.
 *
 * @category programs
 */
export const redrawOnAccountChange = (page: { readonly unmount: () => void; readonly draw: () => void }): void => {
  const previous = pageRegistry
  previous.subscribe(changedAccountHere, (changed) => {
    if (!changed) return
    appRuntime.runFork(
      Effect.yieldNow.pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            if (previous !== pageRegistry) return
            page.unmount()
            previous.dispose()
            forgetEarly()
            forgetReads()
            pageRegistry = rootRegistry({ api: appLayer })
            page.draw()
          })
        )
      )
    )
  })
}
