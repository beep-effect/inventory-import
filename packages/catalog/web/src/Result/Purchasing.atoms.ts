/**
 * Open the signed-in exercise from the confirmation on this Result. The browser sends identifiers only.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { cancelBody, request } from "@inventory/client/Http.browser"

/**
 * Explain the refusal without exposing server details or blaming a saved item for a network problem.
 *
 * @category formatting
 */
export const purchasingProblem = (status: number): string => {
  if (status === 401) return "Sign in again, then open Purchasing from this import."
  if (status === 403) return "Open the sample in a workspace where you can edit items."
  if (status === 409) return "Refresh the result and check that the three sample items are unchanged."
  if (status === 429) return "Too many attempts. Wait a minute before opening Purchasing again."
  return "Purchasing could not open. Try again in a minute."
}

// Keep the action pending until navigation actually begins. A cancelled navigation can recover.
const waitForNavigation = Effect.callback<void>((resume) => {
  const hidden = () => resume(Effect.void)
  window.addEventListener("pagehide", hidden, { once: true })
  return Effect.sync(() => window.removeEventListener("pagehide", hidden))
})

const leaving = Effect.try({
  try: () => window.location.assign("/purchasing/#lineage/RQ-1042"),
  catch: () => "Navigation refused"
}).pipe(
  Effect.andThen(waitForNavigation),
  Effect.timeout("30 seconds"),
  Effect.tapError(() => Effect.logDebug("Navigation to Purchasing was interrupted")),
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
      Effect.tapError(() => Effect.logDebug("Could not reach Purchasing to open the confirmed sample")),
      Effect.mapError(() => "Could not reach Purchasing. Check your connection and try again."),
      Effect.tap((response) =>
        O.match(O.fromNullishOr(response.body), {
          onNone: () => Effect.void,
          onSome: cancelBody("Purchasing handoff closed")
        })
      ),
      Effect.flatMap((response) =>
        response.status === 200 ? leaving : Effect.fail(purchasingProblem(response.status))
      )
    )
)
