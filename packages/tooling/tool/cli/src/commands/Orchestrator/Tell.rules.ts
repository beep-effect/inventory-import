/**
 * The rules of `orchestrator tell`, pure over what GitHub, the role's record and the tell's record gave: which red
 * jobs are new, how many logs a pass may read, the lines that refused cut from a job's log, the message an owner
 * reads, the record kept after a pass, and the lines the pass prints.
 *
 * **Details**
 *
 * Must not break: a recorded job is never repeated to a thread that read it, and only jobs within the window qualify, so a new holder's machine, whose
 * record is empty, does not tell old red jobs again. A pass reads at most `TELL_LOG_READS` logs and never more than
 * half of the core quota left, as the census's guard allows; the jobs over that wait for the next pass, untold.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { CoreQuota } from "../Ci/CensusQuota.schema.ts"
import { SessionKey } from "../Pr/Provenance.schema.ts"
import { helperLostWords, rootUnknownWords, threadLostWords } from "./Route.rules.ts"
import { RouteFinding } from "./Route.schema.ts"
import type { FailedJob, JobAnnotation, TellPull } from "./Tell.schema.ts"
import { AnnotationLevel, OrchestratorTell, TellDelivery, ToldEntry, ToldJob, ToldOutcome } from "./Tell.schema.ts"

/**
 * The most logs one pass reads.
 *
 * @category constants
 */
export const TELL_LOG_READS = 10

/**
 * How long after it ended a red job is still told, in minutes: a job older than that is left, so a machine whose
 * record is empty does not tell old red jobs again.
 *
 * @category constants
 */
export const TELL_WINDOW_MINUTES = 60

/**
 * The most lines of a log a message carries.
 *
 * @category constants
 */
export const TELL_LINES = 60

/**
 * The most characters of one log line a message carries: wide enough for a similar-code candidate's line, which ends
 * with both functions' `file:line` names.
 *
 * @category constants
 */
export const TELL_LINE_WIDTH = 600

/**
 * How long a line of the tell's record is kept, in hours: eight days, so `check pressure` finds the read of every
 * job told in a week's window. Past the tell's own window a job is never told again anyway.
 *
 * @category constants
 */
export const TELL_KEEP_HOURS = 192

/**
 * The workflow whose red job is a hold, not a refusal: `Not held` fails while a pull request carries the `hold` label,
 * on purpose, so it is never told.
 *
 * @category constants
 */
export const HOLD_WORKFLOW = ".github/workflows/hold.yml"

/** The time stamp GitHub writes before each line of a job's log. */
const stamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?/u

/** A terminal's colour codes. */
const colours = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, "gu")

/**
 * A line that says something passed, a law's note on a vendored file (which never refuses), or a runner's or turbo's
 * own chatter: none says anything of a refusal.
 */
const passing =
  /(?: OK |\(vendored\)$|\bpassed in\b|\bcache (?:hit|bypass|miss)\b|^\$ |^\s*\u2713|^\s*\u2022|^(?:Memory|Check width|Cache|turbo): |^\s*(?:Tasks|Cached|Time): |^@[\w/.-]+:[\w:-]+$)/u

/** A log line without its time stamp and colours. */
const cleanLine = (line: string): string => pipe(line, Str.replace(stamp, ""), Str.replaceAll(colours, ""), Str.trimEnd)

/** Whether a log line is a runner's mark of a group's start or end. */
const isGroupMark = (line: string): boolean => Str.startsWith("##[group]")(line) || Str.startsWith("##[endgroup]")(line)

/** Whether a log line is the runner's error annotation. */
const isError = Str.startsWith("##[error]")

/** Whether a log line starts a step: the runner's echo of the step's command. */
const isStepStart = Str.startsWith("##[group]Run ")

/**
 * A line that names a refusal: the runner's error, a type error, a `FAIL`, an assertion, a similar-code candidate, the
 * tasks turbo says failed, a received or expected value, or a `file:line` place.
 */
const pointing =
  /##\[error\]|\berror TS\d+|\bFAIL\b|AssertionError|similar-code:candidate:|^\s*Failed:|^\s*[-+] (?:Expected|Received)\b|[\w./@-]+\.(?:[cm]?[jt]sx?|json|ya?ml|md)(?::\d+|\(\d+,\d+\))/u

/** A `file:line` place: a source, JSON, YAML or Markdown file with a line. */
const place = /[\w./@-]+\.(?:[cm]?[jt]sx?|json|ya?ml|md)(?::\d+|\(\d+,\d+\))/u

/**
 * Whether told lines name no `file:line` place, so the job's annotations are read for the files: a Fallow audit, for
 * one, writes its findings only as annotations, whose files never reach the log.
 *
 * @category predicates
 */
export const namesNoPlace = (lines: ReadonlyArray<string>): boolean => !A.some(lines, (line) => place.test(line))

/** The path of the runner's own annotations of the workflow, such as the exit code: no file of the change. */
const workflowPath = ".github"

/** A message's first line, trimmed. */
const firstLine = (message: string): string =>
  pipe(
    message,
    Str.split("\n"),
    A.head,
    O.getOrElse(() => ""),
    Str.trim
  )

/**
 * The lines a job's failure annotations add, each `path:line: message`, its message's first line: the runner's own
 * annotations of the workflow are left out, as the log already says them.
 *
 * @category getters
 */
export const annotationLines = (annotations: ReadonlyArray<JobAnnotation>): ReadonlyArray<string> =>
  A.map(
    A.filter(
      annotations,
      (one) => AnnotationLevel.is.failure(one.annotation_level) && !Str.Equivalence(one.path, workflowPath)
    ),
    (one) => `${one.path}:${one.start_line}: ${firstLine(one.message)}`
  )

/** A line's words without the runner's error mark, to compare a summary line with the error it repeats. */
const unmarked = (line: string): string => Str.trim(Str.replace("##[error]", "")(line))

/** The lines kept in order, less each that holds a line kept before it, as a summary repeats its errors. */
const unrepeated = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.reduce(lines, A.empty<string>(), (kept, line) =>
    A.some(kept, (before) => Str.isNonEmpty(unmarked(before)) && Str.includes(unmarked(before))(line))
      ? kept
      : A.append(kept, line)
  )

/**
 * The lines of a job's log that say what refused: in the failing step's output, from after the runner's echo of its
 * command (and its environment) to the step's last error, the lines that name a refusal (an error, a `FAIL`, an
 * assertion, a similar-code candidate, a `file:line`), less a summary's repeat of one, so a long step's warnings and
 * summary do not crowd out its errors; a step with no such line gives all its output. Time stamps, colours, group
 * marks, blank lines and the lines that say something passed are left out. The failing step is the one holding the
 * log's first error; a log with no error gives its last step's output.
 *
 * @category getters
 */
export const refusalLines = (log: string): ReadonlyArray<string> => {
  const lines = A.map(Str.split("\n")(log), cleanLine)
  const first = O.getOrElse(A.findFirstIndex(lines, isError), () => A.length(lines) - 1)
  const group = A.findLastIndex(A.take(lines, first + 1), isStepStart)
  const start = O.match(group, {
    onNone: () => 0,
    onSome: (at) =>
      O.match(A.findFirstIndex(A.drop(A.take(lines, first), at), Str.startsWith("##[endgroup]")), {
        onNone: () => at + 1,
        onSome: (closed) => at + closed + 1
      })
  })
  const stepEnd = O.match(A.findFirstIndex(A.drop(lines, first + 1), isStepStart), {
    onNone: () => A.length(lines),
    onSome: (next) => first + 1 + next
  })
  const last = O.match(A.findLastIndex(A.take(lines, stepEnd), isError), {
    onNone: () => stepEnd - 1,
    onSome: (at) => Num.max(at, first)
  })
  const output = A.filter(
    A.drop(A.take(lines, last + 1), start),
    (line) => Str.isNonEmpty(Str.trim(line)) && !isGroupMark(line) && !passing.test(line)
  )
  const pointed = A.filter(output, (line) => pointing.test(line))
  return A.isReadonlyArrayEmpty(pointed) ? output : unrepeated(pointed)
}

/**
 * A red job with what its log said: the first `TELL_LINES` lines that refused, then the places its failure
 * annotations name, each at most `TELL_LINE_WIDTH` characters, and how many more there are.
 *
 * @category constructors
 */
export const toldJobOf = (ask: {
  readonly job: FailedJob
  readonly log: string
  readonly annotations: ReadonlyArray<JobAnnotation>
}): ToldJob => {
  const lines = A.appendAll(refusalLines(ask.log), annotationLines(ask.annotations))
  return ToldJob.make({
    job: ask.job,
    lines: A.map(A.take(lines, TELL_LINES), (line) =>
      Str.length(line) > TELL_LINE_WIDTH ? `${Str.slice(0, TELL_LINE_WIDTH)(line)}...` : line
    ),
    more: Num.max(0, A.length(lines) - TELL_LINES)
  })
}

/** Oldest first: a job that ended earlier is told first. */
const endedFirst = Order.mapInput(DateTime.Order, (job: FailedJob) => job.endedAt)

/** A job as told to one pull request's owner: a job on the head of two pull requests is told to each. */
const toldKey = (job: { readonly pull: number; readonly jobId: number }): string => `${job.pull}:${job.jobId}`

/** The keys of the jobs some lines of the record settle. */
const settledKeys = (entries: ReadonlyArray<ToldEntry>): HashSet.HashSet<string> =>
  HashSet.fromIterable(A.map(entries, toldKey))

/**
 * The red jobs to tell: those the tell's record does not settle for their pull request that ended within the window,
 * oldest first, a hold's left out. A line that settles a job for one thread only does not count here.
 *
 * @category getters
 */
export const newJobs = (ask: {
  readonly pulls: ReadonlyArray<TellPull>
  readonly told: ReadonlyArray<ToldEntry>
  readonly now: DateTime.Utc
}): ReadonlyArray<FailedJob> => {
  const known = settledKeys(A.filter(ask.told, (entry) => O.isNone(entry.threadId)))
  const since = DateTime.subtract(ask.now, { minutes: TELL_WINDOW_MINUTES })
  return A.sort(
    A.filter(
      A.flatMap(ask.pulls, (pull) => pull.failed),
      (job) =>
        !HashSet.has(known, toldKey(job)) &&
        !Str.Equivalence(job.file, HOLD_WORKFLOW) &&
        DateTime.isGreaterThanOrEqualTo(job.endedAt, since)
    ),
    endedFirst
  )
}

/**
 * The core REST calls that must be left before a pass reads any log: the core quota is shared by every gate on the
 * account, so the per-minute tell reads no log below it, and its one GraphQL query costs none of it.
 *
 * @category constants
 */
export const TELL_CORE_FLOOR = 3000

/**
 * How many logs a pass may read: none while the core quota left is under `TELL_CORE_FLOOR`; otherwise the new jobs, at
 * most `TELL_LOG_READS`, and never more than half of the core quota left, as the census's guard allows.
 *
 * @category getters
 */
export const readsAllowed = (ask: { readonly wanted: number; readonly quota: CoreQuota }): number =>
  ask.quota.remaining < TELL_CORE_FLOOR
    ? 0
    : Num.max(0, Num.min(Num.min(ask.wanted, TELL_LOG_READS), Math.floor(ask.quota.remaining / 2)))

/**
 * A thread, and the red jobs of one pull request it has not been told.
 *
 * @category models
 */
export interface OwedThread {
  readonly threadId: SessionKey
  readonly jobs: ReadonlyArray<FailedJob>
}

/**
 * The T3 threads a route found, each once, in the order found.
 *
 * @category getters
 */
export const reachedThreads = (findings: ReadonlyArray<RouteFinding>): ReadonlyArray<SessionKey> =>
  A.dedupe(
    A.getSomes(
      A.map(findings, (finding) =>
        RouteFinding.guards.Reach(finding) ? SessionKey.decodeOption(finding.threadId) : O.none()
      )
    )
  )

/**
 * What each thread a route found still has to be told of a pull request's jobs: a thread that read a job already, in a
 * pass whose message to another owner failed, is not told it again, and one that read them all is left out.
 *
 * @category getters
 */
export const owedThreads = (ask: {
  readonly findings: ReadonlyArray<RouteFinding>
  readonly jobs: ReadonlyArray<FailedJob>
  readonly told: ReadonlyArray<ToldEntry>
}): ReadonlyArray<OwedThread> =>
  A.filter(
    A.map(reachedThreads(ask.findings), (threadId) => {
      const read = settledKeys(A.filter(ask.told, (entry) => O.contains(entry.threadId, threadId)))
      return { threadId, jobs: A.filter(ask.jobs, (job) => !HashSet.has(read, toldKey(job))) }
    }),
    (owed) => A.isReadonlyArrayNonEmpty(owed.jobs)
  )

/** One job's part of a message: what ended red, where, and the lines that refused. */
const jobPart = (told: ToldJob): string => {
  const job = told.job
  const head = `"${job.job}" of ${job.workflow} ended red at ${DateTime.formatIso(job.endedAt)} (run ${job.runId}, job ${job.jobId}).`
  return A.isReadonlyArrayNonEmpty(told.lines)
    ? `${head} What it said:\n~~~\n${A.join(told.lines, "\n")}\n~~~${
        told.more > 0 ? `\n(${told.more} more lines in the log.)` : ""
      }`
    : `${head} Its log held no line to quote.`
}

/** How many red jobs a message leaves out, as words that end the request for one push; empty when it names them all. */
const leftOutWords = (left: number): string => {
  if (left === 0) return ""
  const jobs = left === 1 ? "1 more red job that is" : `${left} more red jobs that are`
  return ` That includes ${jobs} not in this message, because a pass reads at most ${TELL_LOG_READS} logs or a log could not be read. Look for them on the pull request's checks if no later message brings them.`
}

/** How far the run is, and what that asks of the owner: one push that fixes everything, once every check has ended. */
const runningWords = (running: number): string => {
  if (running === 0) return "None of its checks is still running: fix everything that is red in one push."
  const count = running === 1 ? "1 of its checks is" : `${running} of its checks are`
  return `${count} still running. This is a head start on reading, not a reason to push now: once the run has ended, fix everything that is red in one push.`
}

/**
 * The message an owner reads: the pull request, how many of its checks still run, how many red jobs the message leaves
 * out, what became of the other threads its route names, then each red job with the lines that refused.
 *
 * @category formatting
 */
export const tellMessage = (ask: {
  readonly pull: Pick<TellPull, "number" | "running">
  readonly jobs: ReadonlyArray<ToldJob>
  readonly findings: ReadonlyArray<RouteFinding>
  readonly left: number
}): string =>
  A.join(
    A.flatten([
      [
        `Red on #${ask.pull.number}, told by \`bun run beep orchestrator tell\` with the lines from the job's log, so there is no need to ask GitHub for them.`,
        `${runningWords(ask.pull.running)}${leftOutWords(ask.left)}`
      ],
      A.map(A.filter(ask.findings, RouteFinding.guards.HelperLost), helperLostWords),
      A.map(A.filter(ask.findings, RouteFinding.guards.RootUnknown), rootUnknownWords),
      A.map(A.filter(ask.findings, RouteFinding.guards.ThreadLost), threadLostWords),
      A.map(ask.jobs, jobPart)
    ]),
    "\n\n"
  )

/** Whether a delivery leaves its pull request's jobs for the next pass: a failure, nobody there, a stale target or a dry run. */
const unfinished = (delivery: TellDelivery): boolean =>
  TellDelivery.guards.SendFailed(delivery) ||
  TellDelivery.guards.Lost(delivery) ||
  TellDelivery.guards.Drafted(delivery) ||
  TellDelivery.guards.Skipped(delivery)

/** The keys of the jobs some deliveries name, each told to the delivery's pull request. */
const keysOf = (deliveries: ReadonlyArray<TellDelivery>): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatMap(deliveries, (delivery) => A.map(delivery.jobs, (jobId) => toldKey({ pull: delivery.pull, jobId })))
  )

/**
 * The tell's record after a pass: the lines kept younger than `TELL_KEEP_HOURS`, and one line for each job of a pull
 * request whose every message reached its thread, or that names no thread. Where a send of a pull request failed, each
 * thread that did get the message has its own line for each job, so a later pass retries only the others.
 *
 * @category constructors
 */
export const recordAfter = (ask: {
  readonly kept: ReadonlyArray<ToldEntry>
  readonly jobs: ReadonlyArray<FailedJob>
  readonly deliveries: ReadonlyArray<TellDelivery>
  readonly now: DateTime.Utc
}): ReadonlyArray<ToldEntry> => {
  const since = DateTime.subtract(ask.now, { hours: TELL_KEEP_HOURS })
  const open = HashSet.fromIterable(A.map(A.filter(ask.deliveries, unfinished), (delivery) => delivery.pull))
  const finals = A.filter(ask.deliveries, (delivery) => !HashSet.has(open, delivery.pull))
  const sent = keysOf(A.filter(finals, TellDelivery.guards.Sent))
  const done = keysOf(finals)
  const lineOf = (line: {
    readonly job: FailedJob
    readonly outcome: ToldOutcome
    readonly threadId?: O.Option<SessionKey>
  }) =>
    ToldEntry.make({
      jobId: line.job.jobId,
      pull: line.job.pull,
      job: line.job.job,
      endedAt: line.job.endedAt,
      toldAt: ask.now,
      outcome: line.outcome,
      threadId: line.threadId ?? O.none()
    })
  const fresh = A.map(
    A.filter(ask.jobs, (job) => HashSet.has(done, toldKey(job))),
    (job) =>
      lineOf({ job, outcome: HashSet.has(sent, toldKey(job)) ? ToldOutcome.Enum.Sent : ToldOutcome.Enum.Unreachable })
  )
  const partial = A.flatMap(ask.deliveries, (delivery) =>
    TellDelivery.guards.Sent(delivery) && HashSet.has(open, delivery.pull)
      ? A.map(
          A.filter(ask.jobs, (job) => job.pull === delivery.pull && A.contains(delivery.jobs, job.jobId)),
          (job) => lineOf({ job, outcome: ToldOutcome.Enum.Sent, threadId: O.some(delivery.threadId) })
        )
      : A.empty<ToldEntry>()
  )
  return A.flatten([
    A.filter(ask.kept, (entry) => DateTime.isGreaterThanOrEqualTo(entry.toldAt, since)),
    fresh,
    partial
  ])
}

/** Job ids as a list in words. */
const jobWords = (jobs: ReadonlyArray<number>): string => A.join(A.map(jobs, String), ", ")

/** What became of one message, in one line. */
const deliveryLine = (delivery: TellDelivery): Line =>
  TellDelivery.match(delivery, {
    Skipped: (skip) =>
      out(`#${skip.pull}: skipped jobs ${jobWords(skip.jobs)} for thread ${skip.threadId}, ${skip.said}.`),
    Sent: (sent) => out(`#${sent.pull}: told thread ${sent.threadId} of jobs ${jobWords(sent.jobs)}.`),
    Drafted: (drafted) =>
      out(
        `#${drafted.pull}: would tell thread ${drafted.threadId} of jobs ${jobWords(drafted.jobs)}:\n${drafted.message}`
      ),
    SendFailed: (failed) =>
      out(
        `#${failed.pull}: skipped, could not send the message for thread ${failed.threadId} of jobs ${jobWords(failed.jobs)}. ${failed.said}`
      ),
    Unreachable: (none) =>
      out(
        `#${none.pull}: no T3 thread to tell of jobs ${jobWords(none.jobs)} (owner: ${none.owner}); recorded, and not tried again.`
      ),
    Lost: (lost) =>
      out(
        `#${lost.pull}: nobody can be reached to tell of jobs ${jobWords(lost.jobs)} (owner: ${lost.owner}). ${lost.said} Nothing is recorded, so the next pass looks again.`
      )
  })

/**
 * The lines a pass prints: why it read nothing, or when it read, one line per message, and the jobs left for the next
 * pass. A send the T3 CLI refused is a skip on standard output, so a failed lookup or send fails
 * neither the pass nor the other pull requests' messages.
 *
 * @category formatting
 */
export const tellLines = (pass: OrchestratorTell): ReadonlyArray<Line> =>
  OrchestratorTell.match(pass, {
    Elsewhere: (away) =>
      A.of(
        out(
          `Tell: this machine is ${away.machine}, and the role's holder runs on ${away.holder}, whose timer tells. Nothing read.`
        )
      ),
    NoHolder: () => A.of(out("Tell: the role's record names no holder, so no machine tells. Nothing read.")),
    RecordUnread: (failed) => A.of(err(`Tell: the role's record could not be read: ${failed.said}`)),
    Ran: (ran) =>
      A.flatten([
        A.of(
          out(
            `Tell at ${DateTime.formatIso(ran.at)}: ${A.length(A.dedupe(A.map(ran.deliveries, (delivery) => delivery.pull)))} pull requests with red jobs not told before.`
          )
        ),
        A.map(ran.deliveries, deliveryLine),
        ran.waiting > 0
          ? A.of(
              out(
                `${ran.waiting} red jobs wait because of pending or unreadable thread requests, owners that are gone, log read limits or unreadable logs. Jobs older than ${TELL_WINDOW_MINUTES} minutes expire untold.`
              )
            )
          : A.empty()
      ])
  })
