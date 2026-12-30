/**
 * The ports of the catalog context, and the type that keeps its handlers on them. A handler may use the six ports,
 * the ports of the catalog's model, how a row becomes items, the kernel's actor and agent and Effect's random source
 * and digests; anything else (a driver, SQL, another context's service) does not type-check where the handler is registered.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import type * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import type { CurrentActor } from "@inventory/kernel/Actor"
import type { CurrentAgent } from "@inventory/kernel/Agent"

import type { ModelAllowance } from "./Answer/ModelAllowance.port.ts"
import type { AssistantLog } from "./Assistant/AssistantLog.port.ts"
import type { ViewReader } from "./Assistant/ViewReader.port.ts"
import type { UploadAttempts } from "./Delivery/UploadAttempts.port.ts"
import type { ImportResultStore } from "./Draft/ImportResultStore.port.ts"
import type { ImportCommands } from "./Import/ImportCommands.port.ts"
import type { ImportStore } from "./Import/ImportStore.port.ts"
import type { StageUpload } from "./Import/StageUpload.port.ts"
import type { TakeBackPreviewStore } from "./Import/TakeBackPreviewStore.port.ts"
import type { SuggestionStore } from "./Suggestion/SuggestionStore.port.ts"
import type { UploadCommands } from "./Upload/UploadCommands.port.ts"

/**
 * The six ports of the catalog context.
 *
 * @category services
 */
export type CatalogPorts = ImportStore | UploadAttempts | SuggestionStore | AssistantLog | ModelAllowance | ViewReader

/**
 * The ports the catalog's model is asked and read through: what the endpoints of an import send it, and the tables its
 * projections write. No import is staged, confirmed, taken back, reopened or removed without them.
 *
 * @category services
 */
export type CatalogModelPorts = ImportCommands | ImportResultStore | StageUpload | TakeBackPreviewStore | UploadCommands

/**
 * Everything a handler of the catalog context may require.
 *
 * @category services
 */
export type CatalogHandlerContext =
  | CatalogPorts
  | CatalogModelPorts
  | CurrentActor
  | CurrentAgent
  | SecureRandom.SecureRandom
  | Digest.Digest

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
