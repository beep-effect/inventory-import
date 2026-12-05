/**
 * Who may register an MCP client. An organization admin registers one through Better Auth's API. An editor, a viewer,
 * or a session with no active organization is refused with a sentence they can act on.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"

/**
 * What a person who is not an admin reads when registration is refused.
 *
 * @category constants
 */
export const registrationRefusal = "Ask an admin of this organization to register the client."

const registersClient = (path: string | undefined): boolean =>
  path === "/oauth2/create-client" || path === "/admin/oauth2/create-client"

const organizationOf = (session: { readonly activeOrganizationId?: unknown }): O.Option<string> => {
  const id = session.activeOrganizationId
  return typeof id === "string" && id.length > 0 ? O.some(id) : O.none()
}

const refused = () => HookRefused.make({ message: registrationRefusal })

const membership = (ctx: GenericEndpointContext, userId: string, organizationId: string) =>
  Effect.promise(() =>
    ctx.context.adapter.findOne<{ readonly role?: unknown }>({
      model: "member",
      where: [
        { field: "userId", value: userId },
        { field: "organizationId", value: organizationId }
      ]
    })
  )

const guardRegistration = (ctx: GenericEndpointContext) =>
  Effect.gen(function* () {
    const session = yield* Effect.promise(() => getSessionFromCtx(ctx))
    if (!session) return yield* Effect.fail(refused())
    const organizationId = organizationOf(session.session)
    if (O.isNone(organizationId)) return yield* Effect.fail(refused())
    const row = yield* membership(ctx, session.user.id, organizationId.value)
    if (row?.role !== "admin") return yield* Effect.fail(refused())
  })

const requireOrganizationAdmin = createAuthMiddleware((ctx) => guardRegistration(ctx).pipe(hook))

/**
 * Closes both client-registration routes unless the signed-in member is an admin of the active organization.
 *
 * @category constants
 */
export const mcpRegistration: BetterAuthPlugin = {
  id: "mcp-client-registration",
  hooks: {
    before: [{ matcher: (context) => registersClient(context.path), handler: requireOrganizationAdmin }]
  }
}
