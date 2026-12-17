/**
 * The website sends the grant to the model over its private service binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { demoFoundingPath } from "@inventory/access-domain/AccessServer.api"
import type { DemoFoundingShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ModelBinding } from "./Models.service.ts"

const encodeGrant = S.encodeEffect(S.fromJsonString(DemoGrant))

/**
 * The visitor cannot choose an account, member, or workspace. Only the persisted grant crosses the binding.
 *
 * @category constructors
 */
export const demoFounding = (binding: ModelBinding): DemoFoundingShape => {
  const found: DemoFoundingShape["found"] = Effect.fn("DemoFounding.found")(function* (grant): Effect.fn.Return<
    void,
    DemoEntryRefused | StorageUnavailable
  > {
    const unavailable = StorageUnavailable.make({ during: "Read" })
    const body = yield* encodeGrant(grant).pipe(Effect.mapError(() => DemoEntryRefused.make({})))
    const request = new Request("http://model" + demoFoundingPath, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body
    })
    const response = yield* Effect.tryPromise({ try: () => binding.fetch(request), catch: () => unavailable })
    if (response.status === 204) return
    if (response.status === 403) return yield* DemoEntryRefused.make({})
    return yield* unavailable
  })
  return { found }
}
