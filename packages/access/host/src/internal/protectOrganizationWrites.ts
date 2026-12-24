/**
 * A key can outlive a membership. Keep the organization's writer ticket through the whole Better Auth
 * request on either database, including the insert after its membership check.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { D1Database } from "@cloudflare/workers-types"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1 } from "@beep/d1/D1"

import { OrganizationId } from "@inventory/kernel/Ids"
import { OrganizationRecords } from "@inventory/kernel/OrganizationRecords"

import { OrganizationRecordsD1 } from "../OrganizationRecords.adapter.ts"

const requested = S.decodeUnknownOption(S.Struct({ organizationId: S.optional(OrganizationId) }))
const selected = (request: Request) =>
  Effect.tryPromise({
    try: () => request.clone().json(),
    catch: BetterAuthError.fromOperationError("Handle")
  }).pipe(Effect.option, Effect.map(O.flatMap(requested)))

/**
 * Personal and organization keys both name their organization in the request. An organization update
 * can instead name it through the current session. Other routes keep their own authentication.
 *
 * @category constructors
 */
export const protectOrganizationWrites = ({
  handle,
  session,
  database
}: {
  readonly handle: BetterAuthShape["handle"]
  readonly session: BetterAuthShape["session"]
  readonly database: D1Database
}): BetterAuthShape["handle"] => {
  const gate = OrganizationRecordsD1.pipe(Layer.provide(D1.layer({ db: database })))
  return Effect.fn("OrganizationRecords.auth")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    const path = Str.replace(new URL(request.url).pathname, /\/+$/, "")
    const creating = path === "/api/auth/api-key/create"
    const updating = path === "/api/auth/organization/update"
    if (request.method !== "POST" || !(creating || updating)) return yield* handle(request)
    const body = yield* selected(request)
    if (O.isNone(body)) return new Response(null, { status: 400 })
    let owner = O.fromUndefinedOr(body.value.organizationId)
    if (O.isNone(owner) && updating) {
      const current = yield* session(request.headers)
      owner = current.pipe(
        O.flatMap((who) => who.activeOrganizationId),
        O.flatMap(OrganizationId.decodeOption)
      )
    }
    if (O.isNone(owner)) return new Response(null, { status: 400 })
    const organizationId = owner.value
    const answer = yield* Layer.build(gate).pipe(
      Effect.flatMap((context) =>
        Context.get(context, OrganizationRecords).write({ organizationId, run: handle(request) })
      ),
      Effect.scoped,
      Effect.catchTag("StorageUnavailable", () => Effect.succeedSome(new Response(null, { status: 503 })))
    )
    if (O.isNone(answer)) return new Response(null, { status: 409 })
    return answer.value
  })
}
