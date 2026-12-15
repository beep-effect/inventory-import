/**
 * When a goal is complete: its SPEC says `status: done`, no box of its Acceptance section is left unchecked, every step
 * of its plan's step table is `done` or `dropped`, and no pull request of the goal is still open. Each rule here reads
 * text or a list it is handed and says what is left; `goalsDone` reads them from `main` and from GitHub.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { collapsedLine } from "../../Text.schema.ts"
import { bodyOf, frontmatterOf } from "../Docs/Corpus.rules.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { GoalStatus } from "../Docs/FrontmatterValue.schema.ts"
import { readBody, visibleLines } from "../Docs/Markdown.rules.ts"
import { planTables } from "../Docs/PlanStatus.check.ts"
import type { OpenPullRequest } from "../Pr/Sources.schema.ts"
import type { GoalSlug } from "./GoalDone.schema.ts"
import { GoalDoneFinding } from "./GoalDone.schema.ts"

/** An unchecked list item: `- [ ]`, `* [ ]`, `+ [ ]` or `1. [ ]`. */
const isUnchecked = S.is(S.String.check(S.isPattern(/^\s*(?:[-*+]|\d+[.)])\s+\[ \]/)))

/** The heading of a SPEC's Acceptance section, in any letter case. */
const isAcceptance = S.is(S.String.check(S.isPattern(/^acceptance\b/i)))

/** The first column of a plan's step table: `#` or `Step`. */
const isStepHeading = S.is(S.String.check(S.isPattern(/^(?:#|step)$/i)))

/** A step whose status cell's word says it is finished: `done` or `dropped`. */
const isSettled = S.is(S.String.check(S.isPattern(/^(?:done|dropped)(?:\s|$)/)))

const acceptanceOf = (text: string) => {
  const headings = readBody(bodyOf(text)).headings
  const lines = visibleLines(text)
  const sections = A.flatMap(headings, (heading, index) =>
    isAcceptance(heading.text)
      ? [
          {
            from: heading.line,
            to: O.match(
              A.findFirst(A.drop(headings, index + 1), (next) => next.level <= heading.level),
              { onNone: () => A.length(lines) + 1, onSome: (next) => next.line }
            )
          }
        ]
      : []
  )
  return { sections, lines }
}

/**
 * The checkbox text that identifies a criterion, independent of wrapping, position and check state.
 *
 * @category getters
 */
export const acceptanceItems = (text: string): ReadonlyArray<string> => {
  const { sections, lines } = acceptanceOf(text)
  return A.flatMap(sections, ({ from, to }) => {
    const body = A.join(A.take(A.drop(lines, from), to - from - 1), "\n")
    return A.map(A.drop(Str.split(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[[ xX]\][ \t]+/m)(body), 1), collapsedLine)
  })
}

/**
 * What a goal's SPEC leaves: a status other than `done` (`dropped` said as dropped), and each unchecked box of its
 * Acceptance section with its line.
 *
 * **Details**
 *
 * The Acceptance section runs from its heading to the next heading of the same level or higher. A box inside a code
 * fence, a quotation or an HTML comment is an example, and is not read.
 *
 * @category getters
 */
export const specLeft = (text: string): ReadonlyArray<GoalDoneFinding> => {
  const mapping = frontmatterOf(text)
  const status = Frontmatter.guards.Mapping(mapping) ? mapping.fields.status : undefined
  const said = GoalStatus.is(status) ? status : ""
  const standing =
    said === "done"
      ? []
      : said === "dropped"
        ? [GoalDoneFinding.cases.Dropped.make({})]
        : [GoalDoneFinding.cases.NotDone.make({ status: said })]
  const { sections, lines } = acceptanceOf(text)
  const unchecked = A.flatMap(sections, ({ from, to }) =>
    A.flatMap(A.take(A.drop(lines, from), to - from - 1), (written, index) =>
      isUnchecked(written)
        ? [GoalDoneFinding.cases.Unchecked.make({ line: from + index + 1, text: Str.trim(written) })]
        : []
    )
  )
  return [...standing, ...unchecked]
}

/**
 * What a goal's PLAN leaves: each row of its step table whose status is not `done` or `dropped`.
 *
 * **Details**
 *
 * The step table is the first table outside a code fence whose first column is `#` or `Step` and which has a
 * `Status` column, read by `planTables`, the same reader `docs check` holds the status cells with. A plan with no step
 * table leaves nothing.
 *
 * @category getters
 */
export const planLeft = (text: string): ReadonlyArray<GoalDoneFinding> => {
  for (const table of planTables({ text, first: 1 })) {
    if (O.isNone(table.status) || !isStepHeading(table.heading[0] ?? "")) continue
    const column = table.status.value
    return A.flatMap(table.rows, (row) => {
      const status = row.cells[column] ?? ""
      return isSettled(status)
        ? []
        : [GoalDoneFinding.cases.StepOpen.make({ line: row.line, step: row.cells[0] ?? "", status })]
    })
  }
  return []
}

/** Whether a text names the goal's folder followed by a character no slug holds, or by its end. */
const namesGoal = (slug: GoalSlug) => (text: string) => new RegExp(`goals/${slug}(?![a-z0-9-])`).test(text)

/** Whether a branch starts with the goal's folder, followed by a character no slug holds, or by its end. */
const branchOfGoal = (slug: GoalSlug) => (branch: string) => new RegExp(`^goals/${slug}(?![a-z0-9-])`).test(branch)

/**
 * Whether an open pull request is the goal's: its branch starts with the slug and a slash, or with the goal's folder,
 * or its title or body names the goal's folder.
 *
 * **Gotchas**
 *
 * The folder counts only when a character no slug holds, or the end, follows it: a goal whose slug is another's with
 * more after it (`forms` and `forms-two`) does not take the other's pull requests.
 *
 * @category predicates
 */
export const isGoalPullRequest =
  (slug: GoalSlug) =>
  (pull: { readonly headRefName: string; readonly title: string; readonly body: string }): boolean =>
    Str.startsWith(`${slug}/`)(pull.headRefName) ||
    branchOfGoal(slug)(pull.headRefName) ||
    namesGoal(slug)(pull.title) ||
    namesGoal(slug)(pull.body)

/**
 * The goal's own open pull requests, each as a thing left.
 *
 * @category getters
 */
export const pullRequestsLeft = (input: {
  readonly slug: GoalSlug
  readonly open: ReadonlyArray<OpenPullRequest>
}): ReadonlyArray<GoalDoneFinding> =>
  A.map(A.filter(input.open, isGoalPullRequest(input.slug)), (pull) =>
    GoalDoneFinding.cases.OpenPullRequest.make({ number: pull.number, title: pull.title, url: pull.url.href })
  )

/**
 * The things left, closed by the verdict: `Complete` alone when nothing is left, else each thing and `NotComplete`.
 *
 * @category combinators
 */
export const verdict = (left: ReadonlyArray<GoalDoneFinding>): ReadonlyArray<GoalDoneFinding> =>
  A.isReadonlyArrayEmpty(left)
    ? [GoalDoneFinding.cases.Complete.make({})]
    : [...left, GoalDoneFinding.cases.NotComplete.make({})]

/**
 * The line each finding prints: each thing left and the verdict `not complete` on standard error, so the command
 * exits non-zero; the verdict `complete` on standard output.
 *
 * @category formatting
 */
export const goalDoneSentence = (slug: GoalSlug): ((finding: GoalDoneFinding) => Line) => {
  const goal = `goals/${slug}`
  return GoalDoneFinding.match({
    FetchFailed: ({ said }) => err(`could not fetch origin main, so main cannot be read: ${said}`),
    NotOnMain: () => err(`${goal} is not on main: origin/main holds no ${goal}/SPEC.md`),
    NotDone: ({ status }) =>
      err(`${goal}/SPEC.md has ${Str.isEmpty(status) ? "no status" : `the status ${status}`} on main, not done`),
    Dropped: () => err(`${goal} was dropped (its SPEC's status is dropped), so it was never completed`),
    Unchecked: ({ line, text }) => err(`${goal}/SPEC.md:${line} is an unchecked acceptance box: ${text}`),
    NoPlan: () => err(`${goal}/PLAN.md is not on main`),
    StepOpen: ({ line, step, status }) =>
      err(
        `${goal}/PLAN.md:${line} step ${step} is ${Str.isEmpty(status) ? "without a status" : status}, not done or dropped`
      ),
    OpenPullRequest: ({ number, title, url }) => err(`pull request #${number} is still open: ${title} (${url})`),
    EvidenceInvalid: ({ said }) => err(`${goal} evidence: ${said}`),
    GitHubUnreachable: ({ said }) => err(`could not ask GitHub for the goal's open pull requests: ${said}`),
    Complete: () => out(`${goal}: complete`),
    NotComplete: () => err(`${goal}: not complete`)
  })
}
