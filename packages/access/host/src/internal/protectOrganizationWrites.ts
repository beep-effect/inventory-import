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
    const grant = A.contains(grants, path)
    const directory =
      Str.startsWith(path, "/api/auth/scim/v2/") && request.method !== "GET" && request.method !== "HEAD"
    const updating = A.some(organizationWrites, (name) => path === `/api/auth/organization/${name}`)
    if (!directory && !grant && !(request.method === "POST" && (creating || updating))) return yield* handle(request)
    // This directory has exactly one provisioning domain. Never let a caller select a different gate.
    const scoped = directory ? O.some(OrganizationId.make("org_prairie")) : O.none<OrganizationId>()
    let owner: O.Option<OrganizationId> = scoped
    if (creating || updating) {
      const body = yield* selected(request)
      if (O.isNone(body)) return new Response(null, { status: 400 })
      // Better Auth resolves a slug against a mutable directory. A ticket for the previous selection
      // cannot cover that lookup. The picker sends a stable id when switching and null when clearing.
      if (
        path === "/api/auth/organization/set-active" &&
        O.isNone(body.value.organizationId) &&
        O.isSome(body.value.organizationSlug)
      )
        return new Response(null, { status: 400 })
      // Read only the field the matched plugin endpoint consumes. An extra top-level id must never
      // override the team update's nested id, or the active team selection's session.
      if (path === "/api/auth/organization/update-team")
        owner = O.flatMap(body.value.data, (data) => data.organizationId)
      else if (path !== "/api/auth/organization/set-active-team") owner = body.value.organizationId
    }
    if (O.isNone(owner) && !creating) {
      const current = yield* session(request.headers)
      owner = current.pipe(
        O.flatMap((who) => who.activeOrganizationId),
        O.flatMap(OrganizationId.decodeOption)
      )
    }
    // The plugin still handles anonymous authorization and selecting no workspace.
    if (O.isNone(owner)) return creating ? new Response(null, { status: 400 }) : yield* handle(request)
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
