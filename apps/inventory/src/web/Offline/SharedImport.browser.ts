/**
 * Reads the shared import from the server for the offline page, which has none of the online application's reads.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { request } from "@inventory/client/Http.browser"
import type { MemberKey } from "@inventory/kernel/Member"

import { apiPrefix } from "../../api/v1/Version.data.ts"
import { rehearsalOrigin } from "./Permission.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

const offline = OfflineRefusal.because("Offline")

/**
 * The import as the server has it now. Any failure means that nothing is known of it.
 *
 * @category programs
 */
export const readSharedImport = Effect.fn("Offline.readSharedImport")(
  function* (input: {
    readonly member: MemberKey
    readonly importId: ImportId
  }): Effect.fn.Return<ImportView, OfflineRefusal> {
    const origin = yield* rehearsalOrigin
    const address = new URL(apiPrefix + "/imports/" + encodeURIComponent(input.importId), origin)
    const response = yield* request(address, {
      headers: { [pageMemberHeader]: input.member },
      mode: "same-origin",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error"
    }).pipe(Effect.mapError(offline))
    if (!response.ok) return yield* offline()
    const answer: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: offline })
    return yield* ImportView.decodeUnknownEffect(answer).pipe(Effect.mapError(offline))
  },
  Effect.timeoutOrElse({ duration: "12 seconds", orElse: () => Effect.fail(offline()) })
)
