/**
 * Cells for the jobs gallery table.
 *
 * @packageDocumentation
 */

import type { JobReview } from "@inventory/review/fixtures/jobs"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"

import { JobStatus, statusLabel, statusTone } from "./JobsReview.rules.ts"

/**
 * The three row actions offered by the jobs table.
 *
 * @category models
 */
export type JobsTableCellActions = {
  readonly onAnswer: () => void
  readonly onLeaveOut: (code: string) => void
  readonly onBringBack: (code: string) => void
}

/**
 * The reviewed job displayed by this cell.
 *
 * @category models
 */
export type JobsTableCellCodeProps = JobReview
/**
 * The job code in the table’s identifier column.
 *
 * @category programs
 */
export function JobsTableCellCode(review: JobsTableCellCodeProps) {
  return <span className="font-mono">{review.job.code}</span>
}

/**
 * The reviewed job displayed by this cell.
 *
 * @category models
 */
export type JobsTableCellDueProps = JobReview
/**
 * The job’s due date in tabular numerals.
 *
 * @category programs
 */
export function JobsTableCellDue(review: JobsTableCellDueProps) {
  return <span className="tabular-nums">{review.job.due}</span>
}

/**
 * The reviewed job displayed by this cell.
 *
 * @category models
 */
export type JobsTableCellStatusProps = JobReview
/**
 * The status pill for a reviewed job.
 *
 * @category programs
 */
export function JobsTableCellStatus(review: JobsTableCellStatusProps) {
  return <StatusPill tone={statusTone(review.status)}>{statusLabel(review.status)}</StatusPill>
}

/**
 * The reviewed job displayed by this cell.
 *
 * @category models
 */
export type JobsTableCellReasonProps = JobReview
/**
 * The explanation for the job’s current status.
 *
 * @category programs
 */
export function JobsTableCellReason(review: JobsTableCellReasonProps) {
  return <span className="text-muted-foreground">{review.reason}</span>
}

/**
 * A reviewed job and the actions available on its row.
 *
 * @category models
 */
export type JobsTableCellAnswerProps = { readonly review: JobReview; readonly actions: JobsTableCellActions }
/**
 * The available action for a waiting, ready or omitted job.
 *
 * @category programs
 */
export function JobsTableCellAnswer({ review, actions }: JobsTableCellAnswerProps) {
  return JobStatus.match(review.status, {
    Waiting: () => (
      <Button variant="outline" size="xs" onClick={actions.onAnswer}>
        Answer {review.waiting}
        <span className="sr-only"> for {review.job.code}</span>
      </Button>
    ),
    Out: () => (
      <Button variant="ghost" size="xs" onClick={() => actions.onBringBack(review.job.code)}>
        Bring back<span className="sr-only"> {review.job.code}</span>
      </Button>
    ),
    Ready: () => (
      <Button variant="quiet" size="xs" onClick={() => actions.onLeaveOut(review.job.code)}>
        Leave out<span className="sr-only"> {review.job.code}</span>
      </Button>
    )
  })
}
