/**
 * Open numbered steps in the organization's current plans.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../internal/identity.ts"

/**
 * Open numbered steps in the organization's current plans.
 *
 * @category services
 */
export interface PlanStepsShape {
  readonly list: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<WorkItemRef>>
}

/**
 * Open numbered steps in the organization's current plans.
 *
 * @category services
 */
export class PlanSteps extends Context.Service<PlanSteps, PlanStepsShape>()($I.id("PlanSteps")) {}
