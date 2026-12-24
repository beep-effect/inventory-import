/**
 * View selection for the jobs gallery.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * The two views of the jobs page: the jobs, or the questions they wait on
 *
 * @see {@link JobView.Encoded} for the input alternatives `"Jobs"` and `"Questions"`
 * @category models
 */
export const JobView = LiteralKit(["Jobs", "Questions"]).pipe(
  $I.annotate("JobView", {
    description: "The two views of the jobs page: the jobs, or the questions they wait on"
  }),
  withStatics((schema) => ({ initial: schema.Enum.Jobs }))
)
export type JobView = typeof JobView.Type

export declare namespace JobView {
  /**
   * The selected jobs or questions view.
   *
   * @see {@link JobView} for the schema that distinguishes the cases `"Jobs"` and `"Questions"`
   * @category models
   */
  export type Encoded = "Jobs" | "Questions"
}
