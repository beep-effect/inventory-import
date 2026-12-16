/**
 * {@link handlersOf} limits handlers to {@link AccessHandlerContext}. A handler may use {@link AccessPorts}, the
 * kernel's actor and agent and Effect's random source; anything else (a driver, SQL, another context's service)
 * does not type-check where the handler is registered.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import type { CurrentActor } from "@inventory/kernel/Actor"
import type { CurrentAgent } from "@inventory/kernel/Agent"

import type { AuditTrailStore } from "./Activity/AuditTrailStore.port.ts"
import type { GroupStore } from "./People/GroupStore.port.ts"
import type { PeopleStore } from "./People/PeopleStore.port.ts"
import type { MemberDirectory } from "./Session/MemberDirectory.port.ts"

/**
 * The session directory ({@link MemberDirectory}), membership and group stores ({@link PeopleStore} and
 * {@link GroupStore}), and activity reader ({@link AuditTrailStore}).
 *
 * @category models
 */
export type AccessPorts = MemberDirectory | PeopleStore | GroupStore | AuditTrailStore

/**
 * The dependencies {@link handlersOf} permits alongside {@link AccessPorts}, including {@link CurrentActor} and
 * {@link CurrentAgent}.
 *
 * @category models
 */
export type AccessHandlerContext = AccessPorts | CurrentActor | CurrentAgent | SecureRandom.SecureRandom

/** A handler: any function whose Effect requires nothing beyond {@link AccessHandlerContext}. */
type PureHandler = (...args: ReadonlyArray<never>) => Effect.Effect<unknown, unknown, AccessHandlerContext>

/**
 * Registers the access handlers. Returns them as they are; its parameter type is the check: a handler that yields a
 * service outside {@link AccessHandlerContext} is a type error here.
 *
 * @category constructors
 */
export const handlersOf = <const Handlers extends R.ReadonlyRecord<string, PureHandler>>(
  handlers: Handlers
): Handlers => handlers
