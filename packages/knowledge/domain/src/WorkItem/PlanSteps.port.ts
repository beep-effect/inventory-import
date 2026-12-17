/**
 * Open numbered steps in the organization's current plans.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../internal/identity.ts"

/**
 * Open numbered steps in the organization's current plans.
 *
 * **Details**
 *
 * `list` fails `StorageUnavailable` when the plans could not be reached, so `GetPulse` never counts an unread plan as
 * one with no open step.
 *
 * @category services
 */
export interface PlanStepsShape {
  readonly list: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<WorkItemRef>, StorageUnavailable>
}

/**
 * Open numbered steps in the organization's current plans.
 *
 * @category services
 */
export class PlanSteps extends Context.Service<PlanSteps, PlanStepsShape>()($I.id("PlanSteps")) {}
