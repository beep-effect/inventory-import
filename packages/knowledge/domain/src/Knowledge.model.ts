/**
 * The publication histories of numbered goal steps.
 *
 * @packageDocumentation
 */
import * as Domain from "@alchemy.run/domain"

import { WorkItem } from "./WorkItem/WorkItem.aggregate.ts"
import { $I } from "./internal/identity.ts"

/**
 * Host the work item aggregate for each organization and goal step.
 *
 * @category models
 */
export class Knowledge extends Domain.Model(
  "Knowledge",
  { aggregates: [WorkItem] },
  $I.named("Knowledge", { description: "Publication histories for numbered goal steps." })
) {}
