/**
 * The private service-binding operation for founding a claimed demo workspace.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { DemoFoundingShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"

/**
 * Handles the private HTTP transport. Invalid grants and domain refusals share an empty response.
 *
 * @category programs
 */
export const serveDemoFounding = Effect.fnUntraced(function* (
  found: DemoFoundingShape["found"]
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.method !== "POST") return HttpServerResponse.empty({ status: 405 })
  return yield* request.json.pipe(
    Effect.flatMap(DemoGrant.decodeUnknownEffect),
    Effect.mapError(() => DemoEntryRefused.make({})),
    Effect.flatMap(found),
    Effect.as(HttpServerResponse.empty({ status: 204 })),
    Effect.catchTags({
      DemoEntryRefused: () => Effect.succeed(HttpServerResponse.empty({ status: 403 })),
      StorageUnavailable: () => Effect.succeed(HttpServerResponse.empty({ status: 503 }))
    })
  )
})
