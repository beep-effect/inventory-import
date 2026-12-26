/**
 * What an erase says: why it did not start, what it removed, and which copies it could not reach.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { Sha256 } from "@beep/agent-record-model/Common"
import type { ErasedSession } from "@beep/agent-record-model/Evidence"
import { Erased } from "@beep/agent-record-model/Evidence"

import { SessionPlan, senderName } from "./Erase.rules.ts"
import type { Fingerprint } from "./Fingerprint.schema.ts"
import { namesSession } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"

/**
 * What is erased, and the secret's fingerprint when a secret is.
 *
 * @category models
 */
export interface EraseTarget {
  readonly erased: Erased
  readonly fingerprint: Fingerprint | undefined
}

/**
 * One session or secret of a command, with the request that finds its journal again.
 *
 * **Details**
 *
 * `named` is the session's id when the command names several, so that a message can say which one it is about.
 *
 * @category models
 */
export interface EraseJob {
  readonly target: EraseTarget
  readonly request: Sha256
  readonly named: O.Option<string>
}

/**
 * The session a job erases, or nothing when it erases a secret.
 *
 * @category getters
 */
export const sessionOfJob = ({ target }: Pick<EraseJob, "target">): O.Option<ErasedSession> =>
  Erased.guards.Session(target.erased) ? O.some(target.erased) : O.none()

/**
 * What a job erases, as a message names it.
 *
 * @category formatting
 */
export const nameOfJob = (job: Pick<EraseJob, "target">): string =>
  O.match(sessionOfJob(job), { onNone: () => "the secret", onSome: ({ sessionId }) => `session ${sessionId}` })

/**
 * The jobs whose sessions a command put on the list and has not begun to erase.
 *
 * **Details**
 *
 * `sure` were read back with the list. `unsure` were being written when the command stopped.
 *
 * @category models
 */
export interface ListedJobs {
  readonly sure: ReadonlyArray<EraseJob>
  readonly unsure: ReadonlyArray<EraseJob>
}

/**
 * The jobs that are none of these others, by their requests.
 *
 * **Details**
 *
 * One request can turn up under two senders, when the evidence changes between two plans. Both count as the same job here.
 *
 * @see {@link jobsUnlisted} for the jobs whose own sender is not listed
 * @category getters
 */
export const jobsWithout = ({
  jobs,
  others
}: {
  readonly jobs: ReadonlyArray<EraseJob>
  readonly others: ReadonlyArray<Pick<EraseJob, "request">>
}): ReadonlyArray<EraseJob> => A.filter(jobs, ({ request }) => !A.some(others, (other) => other.request === request))

/**
 * The jobs that the list does not hold by these others, each under its own sender.
 *
 * **Details**
 *
 * The list has an entry for each sender of a session, so a second sender's entry says nothing of the first one's.
 *
 * @see {@link jobsWithout} for the jobs of other requests, whoever sent them
 * @category getters
 */
export const jobsUnlisted = ({ jobs, listed }: Record<"jobs" | "listed", ReadonlyArray<EraseJob>>) =>
  A.filter(
    jobs,
    (job) =>
      !A.some(listed, (other) => other.request === job.request && Eq.equals(sessionOfJob(other), sessionOfJob(job)))
  )

/** Name the sessions of some jobs, each with the sender that the list has it from. Nothing when they erase a secret. */
const listedWords = ({ jobs, are }: { readonly jobs: ReadonlyArray<EraseJob>; readonly are: string }) =>
  A.match(A.filterMap(jobs, Filter.fromPredicateOption(sessionOfJob)), {
    onEmpty: () => O.none(),
    onNonEmpty: (sessions) => {
      const names = A.join(
        A.map(sessions, ({ sessionId, sender }) =>
          sender === undefined ? sessionId : `${sessionId} (${senderName(sender)})`
        ),
        ", "
      )
      return O.some(
        `Each session named here ${are}, but this command did not remove it and it may still be stored: ${names}. ` +
          "Run the command again to remove it. If it asks for --person and --machine, the list has the sender shown here."
      )
    }
  })

/**
 * What a stop leaves of the sessions that the command has put on the list, or nothing when it leaves none.
 *
 * **Details**
 *
 * They stay on the list, so a session that is still stored is hidden from every table until its erase runs. Another
 * command can have removed one since the evidence was read, so none of them is said to be stored for certain.
 *
 * @category formatting
 */
export const stillListed = ({ sure, unsure }: ListedJobs): O.Option<string> =>
  O.map(
    O.liftPredicate(
      A.getSomes([
        listedWords({
          jobs: sure,
          are: "is on the list of erased sessions by now, so its next lines are left out"
        }),
        listedWords({
          jobs: jobsUnlisted({ jobs: unsure, listed: sure }),
          are: "may be on the list of erased sessions by now, and its next lines are then left out"
        })
      ]),
      A.isArrayNonEmpty
    ),
    A.join(" ")
  )

/** What to say of the holes a search passed, or nothing when there were none. */
const holesPassed = (gaps: ReadonlyArray<string>): string =>
  A.match(gaps, {
    onEmpty: () => "",
    onNonEmpty: (files) =>
      ` Passed ${files.length} ${files.length === 1 ? "hole" : "holes"} in captured files, where no earlier range is ` +
      "stored for that machine and file. A part of the value at the edge of a hole cannot be found. The files: " +
      `${A.join(A.dedupe(files), ", ")}.`
  })

/** What to say of evidence that a search for a secret could not see. */
const notYetSent =
  " This covers only what is stored now. A run captured but not yet sent can still bring the value back: run " +
  "`bun run beep agents send` on each capturing machine, then run this erase again."

/** What to say of the copies that hold an erased secret still. The list of erased sessions clears sessions alone. */
const secretInCopies =
  " Each capturing machine still keeps what it sent under `sent/` in its data folder, and nothing removes a secret " +
  "from that copy: a rebuild with `--data` over that folder reads it again."

/** What to say of the copy that no erase reaches, on the machine that builds the briefings. */
const stillBuilding =
  " The machine that builds the briefings keeps a copy of the evidence under `tables` in its data folder until " +
  "`bun run beep agents build-briefings` runs again."

/** What to say of the folders that other runs left, or nothing when there are none. */
const othersLeft = ({ kept, others }: { readonly kept: string; readonly others: ReadonlyArray<string> }): string =>
  A.match(others, {
    onEmpty: () => "",
    onNonEmpty: (names) =>
      ` Other runs' folders are still in ${kept} and may hold copies of what was erased: ${A.join(names, ", ")}. ` +
      "Delete each one by hand once no run is working in it."
  })

/** What to say of runs that were still arriving, or nothing when there were none. */
const stillArriving = (senders: ReadonlyArray<string>): string =>
  A.match(senders, {
    onEmpty: () => "",
    onNonEmpty: (names) =>
      ` A run from ${A.join(names, ", ")} is only partly stored, so this erase did not cover it. Run ` +
      "`bun run beep agents send` on that machine, then run this erase again."
  })

/** What becomes of the words gathered on this machine when an erase finds that the store holds nothing of it. */
const tableRemoved =
  " Any table of messages on this machine may be older than that and is removed too: " +
  "`bun run beep agents build-briefings` gathers one again."

/**
 * What to say when no evidence matched a secret. A wrong fingerprint looks the same as a value that is not stored.
 *
 * @category formatting
 */
export const nothingFound = (gaps: ReadonlyArray<string>): string =>
  "No matching evidence objects. No erase started. A mistyped hash, length or checksum also finds nothing." +
  `${holesPassed(gaps)}${tableRemoved}${notYetSent}`

/**
 * Why a session cannot be erased, or nothing when its plan stops nothing.
 *
 * **Details**
 *
 * `begun` tells that the command has another session to erase or has erased one. A session on the list then stops
 * nothing while a run that may hold it is only partly stored: the last words name that run's machine.
 *
 * @category formatting
 */
export const planRefusal = ({
  plan,
  named,
  begun
}: {
  readonly plan: SessionPlan
  readonly named: O.Option<string>
  readonly begun: boolean
}): O.Option<string> => {
  const alone = O.isNone(named)
  const about = O.match(named, { onNone: () => "", onSome: (id) => `${id}: ` })
  return SessionPlan.$match(plan, {
    Ready: () => O.none(),
    Gone: () => O.none(),
    Several: ({ senders }) =>
      O.some(
        `${about}Choose --person and --machine from ${A.join(senders, ", ")}. No objects changed.` +
          (alone ? "" : " Erase that session in its own command.")
      ),
    Partly: ({ senders, listed }) =>
      listed && begun
        ? O.none()
        : O.some(
            `${about}A run from ${A.join(senders, ", ")} is only partly stored, and no stored manifest names this ` +
              "session. Run `bun run beep agents send` on that machine, then run this again. No erase started."
          ),
    Absent: () => O.some(`${about}No matching session in the captured manifests.${alone ? "" : " No erase started."}`),
    Unscanned: () => O.some(`${about}A selected object was not scanned. No erase started.`)
  })
}

/**
 * What the store's list showed when the erase ended: the list, or how long machines may still wait when that is not
 * known.
 *
 * @category models
 */
export type LastReading = Result.Result<O.Option<Pick<RefusedSessions, "entries">>, O.Option<DateTime.Utc>>

/** What to say when the list could not be read at the end. The copies of what was sent then go by no known list. */
const uncheckedList = ({
  sessions,
  held
}: {
  readonly sessions: ReadonlyArray<ErasedSession>
  readonly held: O.Option<DateTime.Utc>
}): string => {
  const waiting = O.match(held, {
    onNone: () => "",
    onSome: (until) => `, and machines with it may send nothing until ${DateTime.formatIso(until)}`
  })
  const copies = A.isReadonlyArrayEmpty(sessions)
    ? ""
    : " Each capturing machine keeps its copy of these sessions under `sent/` in its data folder until it runs " +
      "`bun run beep agents send` with them on its list, and a rebuild with `--data` over that folder reads them again."
  return (
    ` The list of erased sessions could not be checked at the end${waiting}. Run the same command again to ` +
    `check it.${copies}`
  )
}

/** What to say of sessions that are on the list, which `lines` names. */
const keptOut = (lines: string): string =>
  ` ${lines} are left out on each machine where \`bun run beep agents refused\` was run for this store. At its ` +
  "next `bun run beep agents send`, such a machine also removes them from its copies of what it sent, under " +
  "`sent/` in its data folder. Any other machine keeps its copies, and a rebuild with `--data` over that folder " +
  "reads them again."

/** What to say of the list, for the sessions of the command. */
const onTheList = ({
  sessions,
  last
}: {
  readonly sessions: ReadonlyArray<ErasedSession>
  readonly last: LastReading
}): string => {
  if (Result.isFailure(last)) return uncheckedList({ sessions, held: last.failure })
  const isListed = namesSession(O.getOrElse(last.success, () => ({ entries: [] })))
  const listed = A.filter(sessions, isListed)
  const missing = A.map(
    A.filter(sessions, (session) => !isListed(session)),
    ({ sessionId }) =>
      ` Session ${sessionId} is not on the list of erased sessions, so its next lines can come back and ` +
      "each capturing machine keeps its copy of it under `sent/`. Add it as the README of `@beep/agent-record` shows."
  )
  if (A.isReadonlyArrayEmpty(listed)) return A.join(missing, "")
  if (A.isReadonlyArrayEmpty(missing)) return keptOut("Their next lines")
  const ids = A.join(
    A.map(listed, ({ sessionId }) => sessionId),
    ", "
  )
  return `${A.join(missing, "")}${keptOut(`The next lines of ${ids}`)}`
}

/**
 * One finished erase, with what its rebuild and the folders beside it showed.
 *
 * @category models
 */
export interface FinishedErase {
  readonly job: EraseJob
  readonly operation: Sha256
  readonly gaps: ReadonlyArray<string>
  readonly summary: string
  readonly partly: ReadonlyArray<string>
  readonly others: ReadonlyArray<string>
}

/** The tombstones of the finished erases, and the ids that were gone before. */
const tombstones = ({
  done,
  gone
}: {
  readonly done: A.NonEmptyReadonlyArray<FinishedErase>
  readonly gone: ReadonlyArray<ErasedSession>
}): string => {
  const operations = A.join(
    A.map(done, ({ operation }) => operation),
    ", "
  )
  const before = A.match(gone, {
    onEmpty: () => "",
    onNonEmpty: (sessions) =>
      ` Already gone: ${A.join(
        A.map(sessions, ({ sessionId }) => sessionId),
        ", "
      )}.`
  })
  return `Erase complete. ${done.length === 1 ? "Tombstone" : "Tombstones"} ${operations}. ${A.lastNonEmpty(done).summary}${before}`
}

/**
 * Everything a finished command says: its tombstones, and what may still hold a copy of what it erased.
 *
 * @category formatting
 */
export const lastWords = ({
  kept,
  done,
  gone,
  last
}: {
  readonly kept: string
  readonly done: ReadonlyArray<FinishedErase>
  readonly gone: ReadonlyArray<EraseJob>
  readonly last: LastReading
}): string => {
  const before = A.filterMap(gone, Filter.fromPredicateOption(sessionOfJob))
  const erased = A.filterMap(
    done,
    Filter.fromPredicateOption(({ job }) => sessionOfJob(job))
  )
  const list = onTheList({ sessions: [...erased, ...before], last })
  if (!A.isReadonlyArrayNonEmpty(done))
    return `Nothing to erase. Each session named is on the list of erased sessions and is not stored.${tableRemoved}${list}`
  const { partly, others } = A.lastNonEmpty(done)
  return A.join(
    [
      tombstones({ done, gone: before }),
      holesPassed(A.flatMap(done, ({ gaps }) => gaps)),
      A.isReadonlyArrayEmpty(erased) ? `${notYetSent}${secretInCopies}` : "",
      list,
      stillArriving(partly),
      stillBuilding,
      othersLeft({ kept, others })
    ],
    ""
  )
}
