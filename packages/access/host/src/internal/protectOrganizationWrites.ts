/**
 * Hold the organization's writer ticket through Better Auth's final write, including SSO discovery.
 * Pin implicit body selections before dispatch. Team selection, OAuth authorization and device
 * approval use only the session. Their before hook checks the cached session against the ticket.
 * Token exchanges use an existing grant and do not select an organization through these routes.
 * Sign-in can resume authorization without a ticket and leave a ten-minute code in verification,
 * but it creates no consent and the app checks consent and membership before granting access.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { D1Database } from "@cloudflare/workers-types"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1 } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { OrganizationId } from "@inventory/kernel/Ids"
import { OrganizationRecords } from "@inventory/kernel/OrganizationRecords"

import { OrganizationRecordsD1 } from "../OrganizationRecords.adapter.ts"
import { admittedSession } from "./admittedSession.ts"

const requested = S.decodeUnknownOption(
  S.Struct({
    organizationId: S.OptionFromOptionalKey(OrganizationId),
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
  "set-active"
]
const sessionOnly = [
  "/api/auth/organization/set-active-team",
  "/api/auth/oauth2/authorize",
  "/api/auth/oauth2/consent",
  "/api/auth/oauth2/continue",
  "/api/auth/device/approve"
]
const selected = (request: Request) =>
  Effect.tryPromise({
    try: () => request.clone().json(),
    catch: BetterAuthError.fromOperationError("Handle")
  }).pipe(Effect.option, Effect.map(O.filter(P.isObject)))

const createKey = "/api/auth/api-key/create"
const register = "/api/auth/sso/register"
const verification = "/api/auth/sso/request-domain-verification"
const updateTeam = "/api/auth/organization/update-team"
const needsBody = ({ path, method }: { readonly path: string; readonly method: string }) =>
  method === "POST" &&
  (path === createKey ||
    path === register ||
    A.some(organizationWrites, (name) => path === `/api/auth/organization/${name}`))

const provisions = ({ path, method }: { readonly path: string; readonly method: string }) =>
  Str.startsWith(path, "/api/auth/scim/v2/") && method !== "GET" && method !== "HEAD"

type Selection = O.Option.Value<ReturnType<typeof requested>>
// Better Auth resolves a slug against a mutable directory. A ticket for the previous selection
// cannot cover that lookup. The picker sends a stable id when switching and null when clearing.
const selectsBySlug = ({ path, body }: { readonly path: string; readonly body: Selection }) =>
  path === "/api/auth/organization/set-active" && O.isNone(body.organizationId) && O.isSome(body.organizationSlug)

interface Route {
  readonly path: string
  readonly request: Request
}

type Body = O.Option.Value<Effect.Success<ReturnType<typeof selected>>>
const clearsSelection = ({ path, body }: { readonly path: string; readonly body: Body }) =>
  path === "/api/auth/organization/set-active" && P.isNull(body["organizationId"])

const bodyOwner = ({ path, body }: { readonly path: string; readonly body: Selection }) =>
  path === updateTeam ? O.flatMap(body.data, (data) => data.organizationId) : body.organizationId

// Preserve every plugin field. update-team reads only data.organizationId, even when a
// conflicting top-level field is present. Never promote a malformed update to a valid one.
const pin = ({
  request,
  path,
  body,
  organizationId
}: Route & {
  readonly body: Body
  readonly organizationId: OrganizationId
}) => {
  const data = body["data"]
  const payload =
    path === updateTeam && P.isObject(data)
      ? { ...body, data: { ...data, organizationId } }
      : { ...body, organizationId }
  return UnknownValue.FromJson.encodeEffect(payload).pipe(
    Effect.mapBoth({
      onFailure: BetterAuthError.fromOperationError("Handle"),
      onSuccess: (encoded) => {
        const headers = new Headers(request.headers)
        headers.delete("content-length")
        return new Request(request, { headers, body: encoded })
      }
    })
  )
}

const invalid = () => new Response(null, { status: 400 })
const providerRequest = S.decodeUnknownOption(S.Struct({ providerId: S.String }))
const providerOwner = S.decodeUnknownOption(S.Struct({ organizationId: S.OptionFromNullOr(OrganizationId) }))

/**
 * Personal and organization keys both name their organization in the request. An organization update
 * can instead name it through the current session. Other routes keep their own authentication.
 *
 * @category constructors
 */
export const protectOrganizationWrites = ({
  handle,
  session,
  adapter,
  database
}: {
  readonly handle: BetterAuthShape["handle"]
  readonly session: BetterAuthShape["session"]
  readonly adapter?: Pick<BetterAuthShape["adapter"], "findOne">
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
  const active = Effect.fn("OrganizationRecords.active")(function* (
    request: Request
  ): Effect.fn.Return<O.Option<OrganizationId>, BetterAuthError> {
    const current = yield* session(request.headers)
    return current.pipe(
      O.flatMap((who) => who.activeOrganizationId),
      O.flatMap(OrganizationId.decodeOption)
    )
  })
  const fromSession = Effect.fn("OrganizationRecords.fromSession")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    const owner = yield* active(request)
    const checked = admittedSession({ request, owner })
    if (O.isNone(owner)) return yield* handle(checked)
    return yield* guarded({ request: checked, organizationId: owner.value })
  })
  // Only the trial store serves SSO. A domain challenge can be issued long after registration.
  // Resolve its owner from the provider because this endpoint only accepts a provider id.
  const fromProvider = Effect.fn("OrganizationRecords.fromProvider")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    if (P.isUndefined(adapter)) return yield* handle(request)
    const current = yield* session(request.headers)
    if (O.isNone(current)) return new Response(null, { status: 401 })
    const body = yield* selected(request).pipe(Effect.map(O.flatMap(providerRequest)))
    if (O.isNone(body)) return invalid()
    const found = yield* adapter.findOne({
      model: "ssoProvider",
      where: [{ field: "providerId", value: body.value.providerId }],
      select: ["organizationId"]
    })
    const provider = O.flatMap(found, providerOwner)
    if (O.isNone(provider)) return new Response(null, { status: 404 })
    const owner = provider.value.organizationId
    if (O.isNone(owner)) return yield* handle(request)
    return yield* guarded({ request, organizationId: owner.value })
  })
  const implicit = Effect.fn("OrganizationRecords.implicit")(function* (
    route: Route & { readonly body: Body }
  ): Effect.fn.Return<Response, BetterAuthError> {
    if (route.path === register) return yield* handle(route.request)
    if (route.path === createKey) return invalid()
    const owner = yield* active(route.request)
    if (O.isNone(owner)) return yield* handle(admittedSession({ request: route.request, owner }))
    const pinned = yield* pin({ ...route, organizationId: owner.value })
    return yield* guarded({ request: pinned, organizationId: owner.value })
  })
  const fromBody = Effect.fn("OrganizationRecords.fromBody")(function* ({
    path,
    request
  }: Route): Effect.fn.Return<Response, BetterAuthError> {
    const raw = yield* selected(request)
    if (O.isNone(raw)) return invalid()
    if (clearsSelection({ path, body: raw.value })) return yield* handle(request)
    const body = requested(raw.value)
    if (O.isNone(body) || selectsBySlug({ path, body: body.value })) return invalid()
    const owner = bodyOwner({ path, body: body.value })
    if (O.isSome(owner)) return yield* guarded({ request, organizationId: owner.value })
    return yield* implicit({ path, request, body: raw.value })
  })
  return Effect.fn("OrganizationRecords.auth")(function* (
    request: Request
  ): Effect.fn.Return<Response, BetterAuthError> {
    const path = Str.replace(new URL(request.url).pathname, /\/+$/, "")
    const route = { path, method: request.method }
    // This directory has one provisioning domain. A caller cannot select a different gate.
    if (provisions(route)) return yield* guarded({ request, organizationId: OrganizationId.make("org_prairie") })
    if (A.contains(sessionOnly, path)) return yield* fromSession(request)
    if (path === verification && request.method === "POST") return yield* fromProvider(request)
    if (needsBody(route)) return yield* fromBody({ path, request })
    return yield* handle(request)
  })
}
