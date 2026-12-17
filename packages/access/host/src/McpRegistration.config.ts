/**
 * {@link mcpRegistration} lets organization admins register MCP clients through Better Auth's API. Editors,
 * viewers and sessions without an active organization receive {@link registrationRefusal}.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"

/**
 * The message {@link mcpRegistration} returns in a {@link HookRefused} when the caller lacks admin access.
 *
 * @category constants
 */
export const registrationRefusal = "Ask an admin of this organization to register the client."

const registersClient = (path: string | undefined): boolean =>
  path === "/oauth2/create-client" || path === "/admin/oauth2/create-client"

const organizationOf = (session: object): O.Option<string> => {
  if (!("activeOrganizationId" in session)) return O.none()
  const id = session.activeOrganizationId
  return typeof id === "string" && Str.isNonEmpty(id) ? O.some(id) : O.none()
}

const refused = () => HookRefused.make({ message: registrationRefusal })

/** One person in one organization, whose membership row is read. */
interface MembershipOf {
  readonly userId: string
  readonly organizationId: string
}

const membership: {
  (of: MembershipOf): (ctx: GenericEndpointContext) => Effect.Effect<{ readonly role?: unknown } | null>
  (ctx: GenericEndpointContext, of: MembershipOf): Effect.Effect<{ readonly role?: unknown } | null>
} = dual(2, (ctx: GenericEndpointContext, of: MembershipOf): Effect.Effect<{ readonly role?: unknown } | null> =>
  Effect.promise(() =>
    ctx.context.adapter.findOne<{ readonly role?: unknown }>({
      model: "member",
      where: [
        { field: "userId", value: of.userId },
        { field: "organizationId", value: of.organizationId }
      ]
    })
  )
)

const guardRegistration = Effect.fn("guardRegistration")(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, HookRefused> {
  const found = yield* Effect.promise(() => getSessionFromCtx(ctx))
  const session = O.fromNullishOr(found)
  if (O.isNone(session)) return yield* refused()
  const organizationId = organizationOf(session.value.session)
  if (O.isNone(organizationId)) return yield* refused()
  const row = yield* membership(ctx, { userId: session.value.user.id, organizationId: organizationId.value })
  if (row?.role !== "admin") return yield* refused()
})

const requireOrganizationAdmin = createAuthMiddleware((ctx) => guardRegistration(ctx).pipe(hook))

/**
 * Guards both client-registration routes. Unless the signed-in member is an admin of the active organization,
 * the hook fails with a {@link HookRefused} carrying {@link registrationRefusal}.
 *
 * @category constants
 */
export const mcpRegistration: BetterAuthPlugin = {
  id: "mcp-client-registration",
  hooks: {
    before: [{ matcher: (context) => registersClient(context.path), handler: requireOrganizationAdmin }]
  }
}
