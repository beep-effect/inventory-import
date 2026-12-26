/**
 * What `orchestrator tell` reads and says, as schemas: a failed job on an open pull request's head as one GraphQL
 * answer gives it, the line kept for each job told, what became of one message to an owner, and the pass as a whole.
 *
 * **Details**
 *
 * Must not break: a recorded job is never repeated to a thread that read it. The kept line is what makes it so, and it
 * holds the job's id, its pull request, its name, two instants and at most a thread, never a log line or a path. A message goes only to a thread that `orchestrator route`
 * finds for the pull request; nothing here names a thread of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { PrNumber, SessionKey } from "../Pr/Provenance.schema.ts"
import { MachineName } from "./Role.schema.ts"

/**
 * The tell timer's systemd user service.
 *
 * @category constants
 */
export const tellService = "beep-orchestrator-tell.service"

/**
 * The tell timer's systemd user timer, which starts its service every minute.
 *
 * @category constants
 */
export const tellUnit = "beep-orchestrator-tell.timer"

const jobIdKey = S.Int.pipe(S.annotateKey({ description: "The job's id, which is its check run's id" }))
const pullKey = PrNumber.pipe(S.annotateKey({ description: "The pull request whose head the job ran on" }))
const jobKey = S.String.pipe(S.annotateKey({ description: "The job's name, as the checks list shows it" }))
const endedKey = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the job ended red" }))
const threadKey = SessionKey.pipe(S.annotateKey({ description: "The owner's T3 thread the message went to" }))
const jobsKey = S.Array(S.Int).pipe(S.annotateKey({ description: "The ids of the jobs the message names" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What the T3 CLI or GitHub said, on one line" }))

const ownerKey = S.String.pipe(S.annotateKey({ description: "Who owns it, as the route found it, in words" }))

/**
 * A job that ended red on the head of an open pull request
 *
 * @see {@link FailedJob.Encoded} for fields such as `pull` and `workflow`
 * @category models
 */
export class FailedJob extends S.Opaque<FailedJob, { readonly brand: unique symbol }>()(
  S.Struct({
    pull: pullKey,
    head: S.NonEmptyString.annotateKey({ description: "The commit checked by the failed run" }),
    workflow: S.String.pipe(S.annotateKey({ description: "The workflow the job is a job of" })),
    file: S.String.pipe(S.annotateKey({ description: "The workflow's file; empty when GitHub does not name it" })),
    runId: S.Int.pipe(S.annotateKey({ description: "The workflow run the job is in" })),
    jobId: jobIdKey,
    job: jobKey,
    endedAt: endedKey
  }).pipe($I.annotate("FailedJob", { description: "A job that ended red on the head of an open pull request" }))
) {}

export declare namespace FailedJob {
  /**
   * `FailedJob` on the wire.
   *
   * @see {@link FailedJob} for the schema that checks fields such as `pull` and `workflow`
   * @category models
   */
  export interface Encoded {
    readonly pull: number
    readonly head: string
    readonly workflow: string
    readonly file: string
    readonly runId: number
    readonly jobId: number
    readonly job: string
    readonly endedAt: string
  }
}

/**
 * How loud a check run's annotation is
 *
 * @see {@link AnnotationLevel.Encoded} for the input alternatives including `"notice"` and `"warning"`
 * @category models
 */
// literal-case: GitHub's annotation levels, as its REST API writes them
export const AnnotationLevel = LiteralKit(["notice", "warning", "failure"]).pipe(
  $I.annotate("AnnotationLevel", { description: "How loud a check run's annotation is" })
)

export type AnnotationLevel = typeof AnnotationLevel.Type

export declare namespace AnnotationLevel {
  /**
   * `AnnotationLevel` on the wire.
   *
   * @see {@link AnnotationLevel} for the schema that distinguishes the cases including `"notice"` and `"warning"`
   * @category models
   */
  export type Encoded = "notice" | "warning" | "failure"
}

/**
 * One annotation of a job's check run: the file and line it points at, and what it says
 *
 * **Details**
 *
 * A job's log holds an annotation's words but not its file: the runner writes the file only to the check run. The
 * path `.github` is the runner's own annotation of the workflow, such as the exit code, which names no file.
 *
 * @see {@link JobAnnotation.Encoded} for fields such as `path` and `start_line`
 * @category models
 */
export class JobAnnotation extends S.Opaque<JobAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The file the annotation points at" })),
    start_line: S.Int.pipe(S.annotateKey({ description: "The line it starts on" })),
    annotation_level: AnnotationLevel.pipe(S.annotateKey({ description: "How loud it is" })),
    message: S.String.pipe(S.annotateKey({ description: "What it says, maybe over several lines" }))
  }).pipe(
    $I.annotate("JobAnnotation", {
      description: "One annotation of a job's check run: the file and line it points at, and what it says"
    })
  )
) {
  static readonly ListFromJson = JobAnnotation.pipe(
    S.Array,
    S.fromJsonString,
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

export declare namespace JobAnnotation {
  /**
   * `JobAnnotation` on the wire.
   *
   * @see {@link JobAnnotation} for the schema that checks fields such as `path` and `start_line`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly start_line: number
    readonly annotation_level: AnnotationLevel.Encoded
    readonly message: string
  }
}

/**
 * An open pull request with its body, the jobs that ended red on its head and how many checks still run there
 *
 * @see {@link TellPull.Encoded} for fields such as `number` and `body`
 * @category models
 */
export class TellPull extends S.Opaque<TellPull, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    body: S.String.pipe(S.annotateKey({ description: "Its body, where its provenance footer is" })),
    failed: S.Array(FailedJob).pipe(S.annotateKey({ description: "The jobs that ended red on its head" })),
    running: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many of its head's checks had not ended when GitHub was asked" })
    )
  }).pipe(
    $I.annotate("TellPull", {
      description:
        "An open pull request with its body, the jobs that ended red on its head and how many checks still run there"
    })
  )
) {}

export declare namespace TellPull {
  /**
   * `TellPull` on the wire.
   *
   * @see {@link TellPull} for the schema that checks fields such as `number` and `body`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly body: string
    readonly failed: ReadonlyArray<FailedJob.Encoded>
    readonly running: number
  }
}

/**
 * A failed job with the lines that refused, cut from its log
 *
 * **Details**
 *
 * `lines` are the first lines of the failing step's output that say what refused, with their time stamps and colours
 * taken off, and `more` counts the rest.
 *
 * @see {@link ToldJob.Encoded} for fields such as `job` and `lines`
 * @category models
 */
export class ToldJob extends S.Opaque<ToldJob, { readonly brand: unique symbol }>()(
  S.Struct({
    job: FailedJob,
    lines: S.Array(S.String).pipe(S.annotateKey({ description: "The first lines that refused, in the log's order" })),
    more: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many more lines that refused the log holds" })
    )
  }).pipe($I.annotate("ToldJob", { description: "A failed job with the lines that refused, cut from its log" }))
) {}

export declare namespace ToldJob {
  /**
   * `ToldJob` on the wire.
   *
   * @see {@link ToldJob} for the schema that checks fields such as `job` and `lines`
   * @category models
   */
  export interface Encoded {
    readonly job: FailedJob.Encoded
    readonly lines: ReadonlyArray<string>
    readonly more: number
  }
}

/**
 * What became of one message about a pull request's red jobs
 *
 * **Details**
 *
 * `Skipped` when the pull request closed or changed head. `Sent` when the T3 CLI took the message and `Drafted`
 * when a dry run wrote it. `SendFailed` names a thread that deferred the pull request or a failed lookup or send.
 * Those jobs can be retried until they age out. `Unreachable` means the route names no T3 thread, and `Lost` that every
 * thread it names is gone.
 *
 * @see {@link TellDelivery.Encoded} for the cases tagged `Sent` and `Drafted` among others
 * @category models
 */
export const TellDelivery = S.TaggedUnion({
  Skipped: { pull: pullKey, threadId: threadKey, jobs: jobsKey, said: saidKey },
  Sent: { pull: pullKey, threadId: threadKey, jobs: jobsKey },
  Drafted: {
    pull: pullKey,
    threadId: threadKey,
    jobs: jobsKey,
    message: S.String.pipe(S.annotateKey({ description: "The message a dry run would have sent" }))
  },
  SendFailed: { pull: pullKey, threadId: threadKey, jobs: jobsKey, said: saidKey },
  Unreachable: {
    pull: pullKey,
    jobs: jobsKey,
    owner: ownerKey
  },
  Lost: { pull: pullKey, jobs: jobsKey, owner: ownerKey, said: saidKey }
}).pipe($I.annotate("TellDelivery", { description: "What became of one message about a pull request's red jobs" }))

export type TellDelivery = typeof TellDelivery.Type

export declare namespace TellDelivery {
  /**
   * What became of one message, written out
   *
   * @see {@link TellDelivery} for the schema that checks the cases tagged `Sent` and `Drafted` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Skipped"
        readonly pull: number
        readonly threadId: string
        readonly jobs: ReadonlyArray<number>
        readonly said: string
      }
    | { readonly _tag: "Sent"; readonly pull: number; readonly threadId: string; readonly jobs: ReadonlyArray<number> }
    | {
        readonly _tag: "Drafted"
        readonly pull: number
        readonly threadId: string
        readonly jobs: ReadonlyArray<number>
        readonly message: string
      }
    | {
        readonly _tag: "SendFailed"
        readonly pull: number
        readonly threadId: string
        readonly jobs: ReadonlyArray<number>
        readonly said: string
      }
    | {
        readonly _tag: "Unreachable"
        readonly pull: number
        readonly jobs: ReadonlyArray<number>
        readonly owner: string
      }
    | {
        readonly _tag: "Lost"
        readonly pull: number
        readonly jobs: ReadonlyArray<number>
        readonly owner: string
        readonly said: string
      }
}

/**
 * How a told job's message ended, as its kept line says it
 *
 * @see {@link ToldOutcome.Encoded} for the accepted told outcome values
 * @category models
 */
export const ToldOutcome = LiteralKit(["Sent", "Unreachable"]).pipe(
  $I.annotate("ToldOutcome", { description: "How a told job's message ended, as its kept line says it" })
)

export type ToldOutcome = typeof ToldOutcome.Type

export declare namespace ToldOutcome {
  /**
   * The encoded form accepted by the `ToldOutcome` schema.
   *
   * @see {@link ToldOutcome} for the schema that checks the accepted told outcome values
   * @category models
   */
  export type Encoded = ToldOutcome
}

/**
 * One line of the tell's record: a job told
 *
 * **Details**
 *
 * Kept in `<git common dir>/beep/told.ndjson`. `endedAt` is when the check refused and `toldAt` when its lines
 * reached the owner's thread: the refusal's read, for a job the record says was sent. A line with a `threadId` settles
 * the job for that thread only, because the message to another owner of the pull request failed; a line without one
 * settles it for the pull request.
 *
 * @see {@link ToldEntry.Encoded} for fields such as `jobId` and `pull`
 * @category models
 */
export class ToldEntry extends S.Opaque<ToldEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    jobId: jobIdKey,
    pull: pullKey,
    job: jobKey,
    endedAt: endedKey,
    toldAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the message about it was sent" })),
    outcome: ToldOutcome.pipe(S.annotateKey({ description: "Whether it reached a thread or had none to reach" })),
    threadId: threadKey.pipe(
      S.annotateKey({ description: "The one thread it reached, while another owner still waits for it" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("ToldEntry", { description: "One line of the tell's record: a job told" }))
) {
  static readonly FromJson = S.fromJsonString(ToldEntry).pipe(
    withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace ToldEntry {
  /**
   * `ToldEntry` on the wire.
   *
   * @see {@link ToldEntry} for the schema that checks fields such as `jobId` and `pull`
   * @category models
   */
  export interface Encoded {
    readonly jobId: number
    readonly pull: number
    readonly job: string
    readonly endedAt: string
    readonly toldAt: string
    readonly outcome: ToldOutcome.Encoded
    readonly threadId?: string
  }
}

/**
 * What one pass of orchestrator tell did
 *
 * **Details**
 *
 * `Elsewhere` when this machine is not the one the role's holder runs on, so another machine's timer tells;
 * `NoHolder` when the record names nobody; `RecordUnread` when it could not be read; `Ran` otherwise, with each
 * delivery outcome and a count of new jobs whose logs were deferred, over budget or unreadable.
 *
 * @see {@link OrchestratorTell.Encoded} for the cases tagged `Elsewhere` and `NoHolder` among others
 * @category models
 */
export const OrchestratorTell = S.TaggedUnion({
  Elsewhere: {
    machine: MachineName.pipe(S.annotateKey({ description: "The machine this pass ran on" })),
    holder: MachineName.pipe(S.annotateKey({ description: "The machine the role's holder runs on" }))
  },
  NoHolder: {},
  RecordUnread: { said: saidKey },
  Ran: {
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the pass read GitHub" })),
    deliveries: S.Array(TellDelivery).pipe(
      S.annotateKey({ description: "Delivery outcomes and the threads that deferred a pull request" })
    ),
    waiting: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "New red jobs whose logs were deferred, over budget or unreadable" })
    )
  }
}).pipe($I.annotate("OrchestratorTell", { description: "What one pass of orchestrator tell did" }))

export type OrchestratorTell = typeof OrchestratorTell.Type

export declare namespace OrchestratorTell {
  /**
   * What one pass did, written out
   *
   * @see {@link OrchestratorTell} for the schema that checks the cases tagged `Elsewhere` and `NoHolder` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Elsewhere"; readonly machine: string; readonly holder: string }
    | { readonly _tag: "NoHolder" }
    | { readonly _tag: "RecordUnread"; readonly said: string }
    | {
        readonly _tag: "Ran"
        readonly at: string
        readonly deliveries: ReadonlyArray<TellDelivery.Encoded>
        readonly waiting: number
      }
}
