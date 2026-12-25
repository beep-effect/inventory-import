/**
 * Bind a session-only Better Auth operation to the organization admitted by the request gate.
 * A team selection changes the session. OAuth authorization and device approval can also write
 * codes and consents after checking membership, so a changed selection must stop the operation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"

import type { OrganizationId } from "@inventory/kernel/Ids"

const selection = "x-inventory-admitted-organization"
const selected = O.match({
  onNone: () => "unselected",
  onSome: (id: string) => `organization:${id}`
})

/**
 * Overwrite any browser value, including when admission found no active organization.
 * Only the session and the writer gate confer authority.
 *
 * @category constructors
 */
export const admittedSession = ({
  request,
  owner
}: {
  readonly request: Request
  readonly owner: O.Option<OrganizationId>
}) => {
  const headers = new Headers(request.headers)
  headers.set(selection, selected(owner))
  return new Request(request, { headers })
}

const changed = () => APIError.fromStatus("CONFLICT")

// getSessionFromCtx caches this same snapshot in the endpoint context for the organization
// middleware, consentReferenceId and both device approval hooks.
const checkSelection = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void, APIError> {
  const found = yield* Effect.tryPromise({ try: () => getSessionFromCtx(ctx), catch: changed })
  const session = found?.session
  const active = P.hasProperty(session, "activeOrganizationId") ? session.activeOrganizationId : undefined
  const owner = O.fromNullishOr(active).pipe(O.filter(P.isString))
  if (selected(owner) !== ctx.headers?.get(selection)) return yield* Effect.fail(changed())
})

/**
 * Compare the session Better Auth will actually use with the selection from {@link admittedSession}.
 *
 * @category constants
 */
export const admittedSessionGuard: BetterAuthPlugin = {
  id: "admitted-session",
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path !== "/get-session" && ctx.headers?.has(selection) === true,
        handler: createAuthMiddleware((ctx) => hook(checkSelection(ctx)))
      }
    ]
  }
}
