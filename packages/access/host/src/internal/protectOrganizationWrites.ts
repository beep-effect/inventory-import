/**
 * A key can outlive a membership. Keep the organization's writer ticket through the whole Better Auth
 * request on either database, including the insert after its membership check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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

const requested = S.decodeUnknownOption(
  S.Struct({
    organizationId: S.OptionFromOptionalNullOr(OrganizationId),
    organizationSlug: S.OptionFromOptionalKey(S.String),
    data: S.OptionFromOptionalKey(S.Struct({ organizationId: S.OptionFromOptionalKey(OrganizationId) }))
  })
)

const organizationWrites = [
  "update",
  "create-team",
  "update-team",
  "remove-team",
  "add-team-member",
  "remove-team-member",
  "create-role",
  "update-role",
  "delete-role",
  "set-active",
  "set-active-team"
]
const grants = [
  "/api/auth/oauth2/authorize",
  "/api/auth/oauth2/consent",
  "/api/auth/oauth2/continue",
  "/api/auth/device/approve"
]
const selected = (request: Request) =>
  Effect.tryPromise({
    try: () => request.clone().json(),
    catch: BetterAuthError.fromOperationError("Handle")
  }).pipe(Effect.option, Effect.map(O.flatMap(requested)))

const createKey = "/api/auth/api-key/create"
const needsBody = ({ path, method }: { readonly path: string; readonly method: string }) =>
  method === "POST" &&
  (path === createKey || A.some(organizationWrites, (name) => path === `/api/auth/organization/${name}`))

const provisions = ({ path, method }: { readonly path: string; readonly method: string }) =>
  Str.startsWith(path, "/api/auth/scim/v2/") && method !== "GET" && method !== "HEAD"

type Selection = O.Option.Value<ReturnType<typeof requested>>
// Better Auth resolves a slug against a mutable directory. A ticket for the previous selection
// cannot cover that lookup. The picker sends a stable id when switching and null when clearing.
const selectsBySlug = ({ path, body }: { readonly path: string; readonly body: Selection }) =>
  path === "/api/auth/organization/set-active" && O.isNone(body.organizationId) && O.isSome(body.organizationSlug)

// Read only the field the matched plugin consumes. Active team selection uses the session.
const bodyOwner = ({ path, body }: { readonly path: string; readonly body: Selection }) => {
  if (path === "/api/auth/organization/update-team") return O.flatMap(body.data, (data) => data.organizationId)
  if (path === "/api/auth/organization/set-active-team") return O.none<OrganizationId>()
  return body.organizationId
}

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
  const guarded = Effect.fn("OrganizationRecords.guarded")(function* ({
    request,
    organizationId
  }: {
    readonly request: Request
    readonly organizationId: OrganizationId
  }): Effect.fn.Return<Response, BetterAuthError> {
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
  const fromSession = Effect.fn("OrganizationRecords.fromSession")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    const current = yield* session(request.headers)
    const owner = current.pipe(
      O.flatMap((who) => who.activeOrganizationId),
      O.flatMap(OrganizationId.decodeOption)
    )
    // The plugin still handles anonymous authorization and selecting no workspace.
    if (O.isNone(owner)) return yield* handle(request)
    return yield* guarded({ request, organizationId: owner.value })
  })
  const fromBody = Effect.fn("OrganizationRecords.fromBody")(function* ({
    path,
    request
  }: {
    readonly path: string
    readonly request: Request
  }): Effect.fn.Return<Response, BetterAuthError> {
    const body = yield* selected(request)
    if (O.isNone(body) || selectsBySlug({ path, body: body.value })) return new Response(null, { status: 400 })
    const owner = bodyOwner({ path, body: body.value })
    if (O.isSome(owner)) return yield* guarded({ request, organizationId: owner.value })
    if (path === createKey) return new Response(null, { status: 400 })
    return yield* fromSession(request)
  })
  return Effect.fn("OrganizationRecords.auth")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    const path = Str.replace(new URL(request.url).pathname, /\/+$/, "")
    const route = { path, method: request.method }
    // This directory has one provisioning domain. A caller cannot select a different gate.
    if (provisions(route)) return yield* guarded({ request, organizationId: OrganizationId.make("org_prairie") })
    if (A.contains(grants, path)) return yield* fromSession(request)
    if (needsBody(route)) return yield* fromBody({ path, request })
    return yield* handle(request)
  })
}
