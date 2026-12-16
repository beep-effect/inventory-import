/**
 * The private username model client a sign-in request acquires for the duration of a lookup or change.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { ClientOf } from "@alchemy.run/domain/Api"

import { $I } from "../internal/identity.ts"
import type { UsernameServerApi } from "./UsernameServer.api.ts"

/**
 * The binding or in-process client, scoped to one authentication request.
 *
 * @category models
 */
export type UsernameClient = Effect.Effect<ClientOf<typeof UsernameServerApi>, never, Scope.Scope>

/**
 * The private client available to a browser authentication request.
 *
 * @category services
 */
export interface UsernameDirectoryShape {
  readonly client: UsernameClient
}

/**
 * How Better Auth reaches the authoritative sign-in name registry.
 *
 * @category services
 */
export class UsernameDirectory extends Context.Service<UsernameDirectory, UsernameDirectoryShape>()(
  $I.id("UsernameDirectory")
) {}
