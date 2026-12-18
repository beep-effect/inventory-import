/**
 * Request headers carried through the Effect context from an authenticated request to session-scoped Better Auth calls.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "./identity.ts"

/**
 * The acting person's HTTP headers on the current request, provided by {@link ActingHeaders} for session-scoped
 * Better Auth endpoints.
 *
 * @category services
 */
export interface ActingHeadersShape {
  readonly headers: Headers
}

/**
 * The acting person's HTTP headers on the current request, passed to session-scoped Better Auth endpoints.
 *
 * @category services
 */
export class ActingHeaders extends Context.Service<ActingHeaders, ActingHeadersShape>()($I.id("ActingHeaders")) {}
