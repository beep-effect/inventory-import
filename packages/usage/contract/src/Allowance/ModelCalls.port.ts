/**
 * The allowance shared by every feature that asks a model.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../internal/identity.ts"
import type { ModelCallPurpose } from "./values/ModelCallPurpose.value.ts"

/** The information the caller supplies from the authenticated actor and the feature making the call. */
export interface ModelCallRequest {
  readonly organizationId: string
  readonly memberId: string
  readonly purpose: ModelCallPurpose
}

/** Reserve a call before asking the model, so a call that fails still counts. */
export interface ModelCallsShape {
  /** True when the call was counted. False when the organization has no calls left. */
  readonly take: (request: ModelCallRequest) => Effect.Effect<boolean>
}

/** The organization's rolling allowance of model calls. */
export class ModelCalls extends Context.Service<ModelCalls, ModelCallsShape>()($I.id("ModelCalls")) {}
