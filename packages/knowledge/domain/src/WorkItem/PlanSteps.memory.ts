/**
 * Open numbered steps in the organization's current plans.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import type { PlanStepsShape } from "./PlanSteps.port.ts"
import { PlanSteps } from "./PlanSteps.port.ts"

/**
 * Supply PlanSteps from the host's fixtures.
 *
 * @category layers
 */
export const PlanStepsMemory = (
  fixtures: ReadonlyArray<{ readonly organizationId: OrganizationId; readonly item: WorkItemRef }>
) =>
  Layer.sync(PlanSteps, () => {
    const list: PlanStepsShape["list"] = Effect.fn("PlanSteps.list")((org) =>
      Effect.succeed(
        A.map(
          A.filter(fixtures, (x) => x.organizationId === org),
          (x) => x.item
        )
      )
    )
    return PlanSteps.of({ list })
  })
