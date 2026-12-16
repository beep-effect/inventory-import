/**
 * Status filters for the jobs list.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * Which jobs the list shows: one status, or all of them
 *
 * @category models
 */
export const JobFilter = LiteralKit(["Waiting", "Ready", "Out", "All"]).pipe(
  $I.annotate("JobFilter", {
    description: "Which jobs the list shows: one status, or all of them"
  }),
  withStatics((schema) => ({ initial: schema.Enum.Waiting }))
)
export type JobFilter = typeof JobFilter.Type

export declare namespace JobFilter {
  /**
   * The selected job status filter.
   *
   * @category models
   */
  export type Encoded = "Waiting" | "Ready" | "Out" | "All"
}
