/**
 * The jobs, line decisions and undo history shared by both gallery views.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { restored, saved } from "@inventory/review/Draft/DraftStart.rules"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { lineColumns, lineKinds, questionRows, recheckLine, reviewJobs } from "@inventory/review/fixtures/jobs"

import { jobs, pageWords } from "./JobsReview.data.ts"
import type { JobFilter } from "./values/JobFilter.value.ts"
import { JobQuestion } from "./values/JobQuestion.value.ts"
import type { JobView } from "./values/JobView.value.ts"

/**
 * Which view is open, which jobs it lists, the region's decisions and the jobs left out.
 *
 * @category properties
 */
export const jobsView = Atom.make<JobView>("Jobs")
/**
 * The status filter selected in the jobs view.
 *
 * @category properties
 */
export const jobsFilter = Atom.make<JobFilter>("Waiting")
// The region's decisions with their undo: the region hands them here after every press, and they outlive the region, so switching
// views and coming back finds every answer and "Undo last step" where they were.
/**
 * Line decisions and their undo history, retained when changing views.
 *
 * @category properties
 */
export const jobState = Atom.make(restored({}))
const jobDecisions = Atom.map(jobState, saved)
/**
 * The columns of the gallery’s job lines.
 *
 * @category properties
 */
export const jobLineColumns = Atom.make(lineColumns)
/**
 * Checks a line again after an edit.
 *
 * @category properties
 */
export const lineRecheck = Atom.make(O.some(recheckLine))
/**
 * Job codes the person has chosen to leave out.
 *
 * @category properties
 */
export const jobsLeftOut = Atom.make<ReadonlyArray<string>>([])

/**
 * Every job as it stands after the decisions and the jobs left out.
 *
 * @category properties
 */
export const jobReviews = Atom.readable((get) =>
  reviewJobs({ jobs, decisions: get(jobDecisions), leftOut: get(jobsLeftOut) })
)

/**
 * The questions on the lines of the jobs still in.
 *
 * @category properties
 */
export const jobQuestionRows = Atom.map(jobsLeftOut, (leftOut) => questionRows(jobs, leftOut))

const readJobQuestion = S.decodeUnknownOption(S.toType(JobQuestion))

/**
 * "Leave job … out" on every question's row, as the atom the region takes its rows' own answer from.
 *
 * @category properties
 */
export const leaveJobAction = Atom.readable((get) =>
  O.some((row: ReviewRow) =>
    O.map(readJobQuestion(row), (question) => ({
      label: `Leave job ${question.cells.job} out`,
      onSelect: () =>
        get.registry.update(jobsLeftOut, (before) =>
          A.append(
            A.filter(before, (at) => at !== question.cells.job),
            question.cells.job
          )
        )
    }))
  )
)
/**
 * Kinds of question that can hold a job line.
 *
 * @category properties
 */
export const jobLineKinds = Atom.make(lineKinds)
// A line's own "Ready" is an answered question: the job it belongs to is what is Ready.
/**
 * Labels for waiting, answered and omitted job lines.
 *
 * @category properties
 */
export const questionLabels = Atom.make({ needs: pageWords.needs, ready: "Answered", out: pageWords.out })
