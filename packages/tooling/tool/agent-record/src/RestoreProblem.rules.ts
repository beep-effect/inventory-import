/**
 * What a restore could not read of the store, and whether that leaves open that the session has more to it.
 *
 * **Details**
 *
 * The line is whether anything says what was not read. A run without a readable manifest, and a sub-agent's file of which
 * nothing opens, can each hold a part of any session. So a restore beside one is never called whole. Everything else is
 * said and does no harm: a run's manifest names all that its capture stored, and what is wrong with a range that it names is
 * counted at the range's file.
 *
 * What the capture of another harness reported is not said at all, because it cannot concern a Claude Code session. Were it
 * a fault, no restore would succeed again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { WitnessRow } from "@beep/agent-record-model/Witness"

/**
 * One thing that a restore could not read, in words for a person
 *
 * @category models
 */
export interface RestoreProblem {
  readonly words: string
  /** Whether it can hold a part of the session, so that nobody can tell whether all of it came back. */
  readonly mayHoldMore: boolean
}

/** What was read of the store's runs, without the ranges themselves. */
interface RunsRead {
  /** The runs of which nothing says what they hold. */
  readonly unlisted: ReadonlyArray<string>
  readonly notices: ReadonlyArray<{ readonly rows: ReadonlyArray<WitnessRow> }>
}

/**
 * What of the store's runs a restore of a Claude Code session has to say.
 *
 * @category getters
 */
export const problemsOfRuns = ({ unlisted, notices }: RunsRead): ReadonlyArray<RestoreProblem> => {
  const rows = A.filter(
    A.filter(
      A.flatMap(notices, (notice) => notice.rows),
      WitnessRow.guards.unread
    ),
    ({ harness, file }) =>
      harness === "ClaudeCode" && !A.some(unlisted, (run: string) => Str.startsWith(`${run}/`)(file))
  )
  return [
    ...A.map(unlisted, (run) => ({
      words:
        `Run ${run} has no manifest that can be read, so it may hold more of this session. ` +
        "A run that is being sent now looks the same.",
      mayHoldMore: true
    })),
    ...A.map(R.toEntries(A.groupBy(rows, ({ reason }) => reason)), ([reason, same]) => ({
      words: `Also in the store, and nothing of this session as far as its runs say: ${reason}: ${same.length}, the first at ${A.headNonEmpty(same).file}.`,
      mayHoldMore: false
    }))
  ]
}

/**
 * A sub-agent's file beside the session of which nothing can be opened: its lines alone would say whose it is.
 *
 * @category constructors
 */
export const problemOfFile = (file: string): RestoreProblem => ({
  words: `Nothing of ${file} can be opened, so it may be a sub-agent's file of this session.`,
  mayHoldMore: true
})

/**
 * What stops a restore that found no file, which is not to say that there is none where a run could not be read.
 *
 * @category formatting
 */
export const nothingFound = (problems: ReadonlyArray<RestoreProblem>): string =>
  A.match(
    A.filter(problems, ({ mayHoldMore }) => mayHoldMore),
    {
      onEmpty: () => "No file of that session is in the store. Nothing was written.",
      onNonEmpty: (open) =>
        `No file of that session was found, and not all of the store could be read. Nothing was written. ${A.join(
          A.map(open, ({ words }) => words),
          " "
        )}`
    }
  )
