/**
 * A single driver connection to an owned recording browser.
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { BrowserContext } from "playwright-core"

import type { DriverEndpoint } from "./DriverEndpoint.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Publish a filtered loopback endpoint only for the duration of a verified recording.
 *
 * @category services
 */
export interface DriverRelayShape {
  /** The recording must race the sticky refusal so a denied command interrupts even an idle driver. */
  readonly open: (context: BrowserContext) => Effect.Effect<
    {
      readonly endpoint: DriverEndpoint
      readonly refused: Effect.Effect<never, string>
    },
    string,
    Scope.Scope
  >
}

/**
 * The mapping driver's public address and the refusal that stops recording.
 *
 * @category services
 */
export class DriverRelay extends Context.Service<DriverRelay, DriverRelayShape>()($I.id("DriverRelay")) {}
