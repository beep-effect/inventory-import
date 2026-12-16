/**
 * Open the signed-in exercise from the confirmation on this Result. The browser sends identifiers only.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { browserLocks } from "@beep/browser/Window"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { cancelBody, request } from "@inventory/client/Http.browser"
import { holdLock } from "@inventory/client/Locks.browser"

import { purchasingProblem } from "./ResultWords.rules.ts"

// The desk takes this same lock before it opens a guest exercise. A confirmed launch must wait
// for an earlier guest response to finish setting its cookie, even in another tab.
const claimSelection = Effect.gen(function* () {
  const available = browserLocks()
  if (O.isNone(available)) return
  const claimed = yield* holdLock({
    locks: available.value,
    name: "inventory:purchasing:selection",
    options: { mode: "exclusive" }
  }).pipe(
    Effect.timeoutOrElse({ duration: "30 seconds", orElse: () => Effect.succeed(false) }),
    Effect.catchTag("LockRefused", () =>
      Effect.logDebug("The browser refused the Purchasing lock").pipe(Effect.as(false))
    )
  )
  if (!claimed) return yield* Effect.fail("Purchasing is busy in another tab. Wait a moment and try again.")
})

// Keep the action pending until navigation actually begins. A cancelled navigation can recover.
const waitForNavigation = Effect.callback<void>((resume) => {
  const hidden = () => resume(Effect.void)
  window.addEventListener("pagehide", hidden, { once: true })
  return Effect.sync(() => window.removeEventListener("pagehide", hidden))
})

const leaving = Effect.try({
  try: () => window.location.assign("/qualification#lineage/RQ-1042"),
  catch: () => "NavigationRefused"
}).pipe(
  Effect.andThen(waitForNavigation),
  Effect.timeoutOrElse({ duration: "30 seconds", orElse: () => Effect.fail("NavigationTimeout") }),
  Effect.tapError((reason) =>
    Effect.logDebug("Navigation to Purchasing was interrupted").pipe(Effect.annotateLogs("error.type", reason))
  ),
  Effect.mapError(() => "Purchasing did not open. Try again.")
)

/**
 * A successful response has installed the exercise cookie. A failed handoff leaves the import open.
 *
 * @category programs
 */
export const openPurchasing = Atom.fn(
  ({ importId, batchId }: { readonly importId: ImportId; readonly batchId: ConfirmId }) =>
    request(`/api/purchasing/confirmed/${encodeURIComponent(importId)}/${encodeURIComponent(batchId)}`, {
      method: "POST",
      body: "{}",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      redirect: "error"
    }).pipe(
      Effect.tapError((error) =>
        Effect.logDebug("Could not reach Purchasing to open the confirmed sample").pipe(
          Effect.annotateLogs("error.type", error.reason.name)
        )
      ),
      Effect.mapError(() => "Could not reach Purchasing. Check your connection and try again."),
      Effect.tap((response) =>
        O.match(O.fromNullishOr(response.body), {
          onNone: () => Effect.void,
          onSome: cancelBody("Purchasing handoff closed")
        })
      ),
      Effect.flatMap((response) =>
        response.status === 200 ? leaving : Effect.fail(purchasingProblem(response.status))
      ),
      (launch) => Effect.andThen(claimSelection, launch),
      Effect.scoped
    )
)
