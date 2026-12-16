/**
 * The ports of the catalog context, and the type that keeps its handlers on them. A handler may use the seven ports,
 * how a row becomes items, the kernel's actor and agent and Effect's random source; anything else (a driver, SQL,
 * another context's service) does not type-check where the handler is registered.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import type { CurrentActor } from "@inventory/kernel/Actor"
import type { CurrentAgent } from "@inventory/kernel/Agent"

import type { Answerer } from "./Answer/Answerer.port.ts"
import type { ModelAllowance } from "./Answer/ModelAllowance.port.ts"
import type { AssistantLog } from "./Assistant/AssistantLog.port.ts"
import type { ViewReader } from "./Assistant/ViewReader.port.ts"
import type { ImportStore } from "./Import/ImportStore.port.ts"
import type { ItemStore } from "./Item/ItemStore.port.ts"
import type { SuggestionStore } from "./Suggestion/SuggestionStore.port.ts"

/**
 * The seven ports of the catalog context.
 *
 * @category services
 */
export type CatalogPorts =
  | ImportStore
  | ItemStore
  | SuggestionStore
  | AssistantLog
  | ModelAllowance
  | Answerer
  | ViewReader

/**
 * Everything a handler of the catalog context may require.
 *
 * @category services
 */
export type CatalogHandlerContext = CatalogPorts | CurrentActor | CurrentAgent | SecureRandom.SecureRandom

/** A handler: an Effect, or a function answering one, that requires nothing beyond `CatalogHandlerContext`. */
type PureHandler =
  | Effect.Effect<unknown, unknown, CatalogHandlerContext>
  | ((...args: ReadonlyArray<never>) => Effect.Effect<unknown, unknown, CatalogHandlerContext>)

/**
 * Registers the catalog's handlers. Returns them as they are; its parameter type is the check: a handler that yields
 * a service outside `CatalogHandlerContext` is a type error here.
 *
 * @category constructors
 */
export const handlersOf = <const Handlers extends R.ReadonlyRecord<string, PureHandler>>(
  handlers: Handlers
): Handlers => handlers
