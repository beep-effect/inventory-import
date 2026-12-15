/**
 * The displayed and sortable columns of the jobs table.
 *
 * @packageDocumentation
 */

import type { JobReview } from "@inventory/review/fixtures/jobs"
import type { RecordColumn } from "@inventory/ui/components/data-table/data-table-records"

import { JobStatus, statusLabel } from "./JobsReview.rules.ts"
import type { JobsTableCellActions } from "./JobsTableCell.component.tsx"
import {
  JobsTableCellAnswer,
  JobsTableCellCode,
  JobsTableCellDue,
  JobsTableCellReason,
  JobsTableCellStatus
} from "./JobsTableCell.component.tsx"

/**
 * The jobs' columns: what each becomes and why on one line, and the one answer that fits it.
 *
 * @category constructors
 */
export function jobColumns(actions: JobsTableCellActions): ReadonlyArray<RecordColumn<JobReview>> {
  return [
    {
      id: "job",
      label: "Job",
      width: 120,
      cell: JobsTableCellCode,
      title: (review) => review.job.code,
      sort: (review) => review.job.code
    },
    {
      id: "making",
      label: "Making",
      width: 208,
      cell: (review) => review.job.making,
      sort: (review) => review.job.making
    },
    {
      id: "due",
      label: "Due",
      width: 112,
      cell: JobsTableCellDue,
      title: (review) => review.job.due,
      sort: (review) => review.job.due
    },
    {
      id: "lines",
      label: "Lines",
      width: 96,
      align: "right",
      cell: (review) => `${JobStatus.is.Out(review.status) ? 0 : review.importing} of ${review.job.lines.length}`,
      sort: (review) => review.job.lines.length
    },
    {
      id: "status",
      label: "Status",
      width: 150,
      cell: JobsTableCellStatus,
      title: (review) => statusLabel(review.status),
      sort: (review) => statusLabel(review.status)
    },
    // One line in a 36 px row; the whole sentence on hover.
    {
      id: "why",
      label: "Why",
      cell: JobsTableCellReason,
      title: (review) => review.reason
    },
    {
      id: "answer",
      label: "Answer",
      width: 136,
      cell: (review) => JobsTableCellAnswer({ review, actions }),
      title: () => ""
    }
  ]
}
