/**
 * Storage for model-call reservations. The count and the write happen together so concurrent callers cannot spend
 * the same last call.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../internal/identity.ts"
import type { CallReservation } from "./values/CallReservation.value.ts"

/** The operation the allowance needs from storage. */
export interface ModelCallStoreShape {
  /** Reserve the call under the cap in one write and report whether it was counted. */
  readonly reserve: (reservation: CallReservation) => Effect.Effect<boolean>
}

/** The reservation store supplied by the host. */
export class ModelCallStore extends Context.Service<ModelCallStore, ModelCallStoreShape>()($I.id("ModelCallStore")) {}
