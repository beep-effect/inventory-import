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
      Effect.tap((response) =>
        O.match(O.fromNullishOr(response.body), {
          onNone: () => Effect.void,
          onSome: cancelBody("Purchasing handoff closed")
        })
      ),
      Effect.flatMap((response) =>
        response.status === 200
          ? Effect.sync(() => window.location.assign("/purchasing/#lineage/RQ-1042"))
          : Effect.fail("Open the confirmed food supplier sample again.")
      ),
      Effect.mapError(
        () => "Purchasing could not open this batch. Refresh the result and check that the sample items are unchanged."
      )
    )
)
