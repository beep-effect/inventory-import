/**
 * The label and tone of each fixture job status.
 *
 * @packageDocumentation
 */

import { JobReview } from "@inventory/review/fixtures/jobs"

import { pageWords } from "./JobsReview.data.ts"

/**
 * Where a job stands after its lines are reviewed: the fixture's own kit.
 *
 * @category models
 */
export const JobStatus = JobReview.fields.status
/**
 * The status label used by the table and phone cards.
 *
 * @category formatting
 */
export const statusLabel = JobStatus.match({
  Ready: () => pageWords.ready,
  Waiting: () => pageWords.needs,
  Out: () => pageWords.out
})
/**
 * The pill tone for each job status.
 *
 * @category getters
 */
export const statusTone = JobStatus.match({
  Ready: () => "Info" as const,
  Waiting: () => "Warning" as const,
  Out: () => "Neutral" as const
})
