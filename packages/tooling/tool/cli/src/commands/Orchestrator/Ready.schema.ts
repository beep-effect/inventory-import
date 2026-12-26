/**
 * What `orchestrator ready` reads and reports, as schemas: an open pull request's facts as one GraphQL answer gives
 * them, each thing that can block it as one case of `ReadyBlocker`, the files frozen for a time, the list as a whole,
 * and what became of each pull request that `--queue` took up.
 *
 * **Details**
 *
 * Must not break: a pull request is ready only when it has no blocker, and a fact GitHub did not give is a blocker of
 * its own (`NotKnown`), never a pass. A new blocker is a new case of the union, and the words of every case are given in
 * one exhaustive match, so a case without words does not compile.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { Conclusion } from "../Ci/Census.schema.ts"
import { MainRun } from "../Pr/PrMerge.schema.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import { RouteFinding } from "./Route.schema.ts"
import { SweepMergeable, SweepRunState, SweepSource } from "./Sweep.schema.ts"

const texts = (description: string) => S.Array(S.String).pipe(S.annotateKey({ description }))
const checkNames = texts("The names of the checks")
const headKey = S.NonEmptyString.annotateKey({ description: "The head commit these facts are of" })
const placeKey = S.Int.pipe(S.annotateKey({ description: "Its place in the merge queue, from 1" }))
const goalKey = S.String.pipe(S.annotateKey({ description: "The goal the freeze serves, as goals/<slug>" }))
const reasonKey = S.String.pipe(S.annotateKey({ description: "Why the files must not change until then" }))
const untilKey = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the freeze ends" }))
const leftAtKey = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it left the merge queue" }))
const leftWhyKey = S.String.pipe(
  S.annotateKey({ description: "Why, in GitHub's word: manual when a person took it out, failed_checks and so on" })
)
const saidKey = S.String.pipe(S.annotateKey({ description: "What the merge gate said, in its own words" }))

/**
 * Where an entry of the merge queue stands
 *
 * @see {@link ReadyQueueState.Encoded} for the accepted ready queue state values
 * @category models
 */
// literal-case: GitHub's GraphQL `MergeQueueEntryState`, as its API writes it
export const ReadyQueueState = LiteralKit(["QUEUED", "AWAITING_CHECKS", "MERGEABLE", "UNMERGEABLE", "LOCKED"]).pipe(
  $I.annotate("ReadyQueueState", { description: "Where an entry of the merge queue stands" })
)

export type ReadyQueueState = typeof ReadyQueueState.Type

export declare namespace ReadyQueueState {
  /**
   * The encoded form accepted by the `ReadyQueueState` schema.
   *
   * @see {@link ReadyQueueState} for the schema that checks the accepted ready queue state values
   * @category models
   */
  export type Encoded = ReadyQueueState
}

const queueStateKey = ReadyQueueState.pipe(S.annotateKey({ description: "Where the entry stands" }))

/**
 * One check of a head by name, with where it stands
 *
 * @see {@link ReadyCheck.Encoded} for the `name` and `state` fields
 * @category models
 */
export class ReadyCheck extends S.Opaque<ReadyCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The check's name, as the checks list shows it" })),
    state: SweepRunState.pipe(S.annotateKey({ description: "Where it stands" }))
  }).pipe($I.annotate("ReadyCheck", { description: "One check of a head by name, with where it stands" }))
) {}

export declare namespace ReadyCheck {
  /**
   * `ReadyCheck` on the wire.
   *
   * @see {@link ReadyCheck} for the schema that checks the `name` and `state` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly state: SweepRunState.Encoded
  }
}

/**
 * The checks one app made on a head in one go, with the workflow run behind them
 *
 * **Details**
 *
 * A suite of GitHub Actions is one workflow run. Another app's suite has no run, and an app that checks nothing leaves
 * a queued suite with no check in it for good, so only its checks count.
 *
 * @see {@link ReadySuite.Encoded} for fields such as `run` and `status`
 * @category models
 */
export class ReadySuite extends S.Opaque<ReadySuite, { readonly brand: unique symbol }>()(
  S.Struct({
    run: S.Struct({
      id: S.Int.pipe(S.annotateKey({ description: "The run's id, which grows with each run made" })),
      name: S.String.pipe(S.annotateKey({ description: "The workflow's name" })),
      path: S.String.pipe(S.annotateKey({ description: "The workflow's file; empty when GitHub does not name it" }))
    }).pipe(S.annotateKey({ description: "Its workflow run; null for another app's suite" }), S.OptionFromNullOr),
    status: S.String.pipe(S.annotateKey({ description: "Where it is: queued, in_progress, completed" })),
    conclusion: Conclusion.pipe(
      S.annotateKey({ description: "How it ended; null while it has not" }),
      S.OptionFromNullOr
    ),
    checks: S.Array(ReadyCheck).pipe(S.annotateKey({ description: "Its checks, each at its latest attempt" }))
  }).pipe(
    $I.annotate("ReadySuite", {
      description: "The checks one app made on a head in one go, with the workflow run behind them"
    })
  )
) {}

export declare namespace ReadySuite {
  /**
   * `ReadySuite` on the wire.
   *
   * @see {@link ReadySuite} for the schema that checks fields such as `run` and `status`
   * @category models
   */
  export interface Encoded {
    readonly run: { readonly id: number; readonly name: string; readonly path: string } | null
    readonly status: string
    readonly conclusion: Conclusion.Encoded | null
    readonly checks: ReadonlyArray<ReadyCheck.Encoded>
  }
}

/**
 * The facts about one pull request that decide whether it is ready
 *
 * **Details**
 *
 * `unread` holds one sentence for each part GitHub did not give whole, such as the files of a pull request with more
 * of them than one page holds. One such sentence is enough to keep it from being ready.
 *
 * `leftQueue` is there only while the head that left the merge queue is still the head: no commit and no new entry in
 * the queue came after it.
 *
 * @see {@link ReadyPull.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class ReadyPull extends S.Opaque<ReadyPull, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    title: S.String.pipe(S.annotateKey({ description: "Its title" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body, which names its owner and what it mends" })),
    closed: S.Boolean.pipe(S.annotateKey({ description: "Whether it is closed or merged" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    fork: S.Boolean.pipe(S.annotateKey({ description: "Whether its branch is in another repository" })),
    base: S.String.pipe(S.annotateKey({ description: "The branch it merges into" })),
    head: headKey,
    labels: texts("Its labels"),
    mergeable: SweepMergeable.pipe(S.annotateKey({ description: "Whether GitHub can merge it" })),
    queue: S.Struct({ position: placeKey, state: queueStateKey }).pipe(
      S.annotateKey({ description: "Its entry in the merge queue; null when it has none" }),
      S.OptionFromNullOr
    ),
    leftQueue: S.Struct({ at: leftAtKey, reason: leftWhyKey }).pipe(
      S.annotateKey({ description: "How its head left the merge queue unmerged; null when it did not" }),
      S.OptionFromNullOr
    ),
    unresolved: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Its unresolved review threads" })
    ),
    suites: S.Array(ReadySuite).pipe(S.annotateKey({ description: "The check suites on its head" })),
    statuses: S.Array(ReadyCheck).pipe(S.annotateKey({ description: "The commit statuses on its head" })),
    files: texts("The files it changes, a renamed one under both its names"),
    unread: texts("One sentence for each part GitHub did not give whole")
  }).pipe($I.annotate("ReadyPull", { description: "The facts about one pull request that decide whether it is ready" }))
) {}

export declare namespace ReadyPull {
  /**
   * `ReadyPull` on the wire.
   *
   * @see {@link ReadyPull} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly body: string
    readonly closed: boolean
    readonly draft: boolean
    readonly fork: boolean
    readonly base: string
    readonly head: string
    readonly labels: ReadonlyArray<string>
    readonly mergeable: SweepMergeable.Encoded
    readonly queue: { readonly position: number; readonly state: ReadyQueueState.Encoded } | null
    readonly leftQueue: { readonly at: string; readonly reason: string } | null
    readonly unresolved: number
    readonly suites: ReadonlyArray<ReadySuite.Encoded>
    readonly statuses: ReadonlyArray<ReadyCheck.Encoded>
    readonly files: ReadonlyArray<string>
    readonly unread: ReadonlyArray<string>
  }
}

/**
 * Files no pull request may change until a named time
 *
 * @see {@link FrozenFiles.Encoded} for fields such as `paths` and `until`
 * @category models
 */
export class FrozenFiles extends S.Opaque<FrozenFiles, { readonly brand: unique symbol }>()(
  S.Struct({
    paths: texts("The frozen files, from the repository's root"),
    until: untilKey,
    reason: reasonKey,
    goal: goalKey
  }).pipe($I.annotate("FrozenFiles", { description: "Files no pull request may change until a named time" }))
) {}

export declare namespace FrozenFiles {
  /**
   * `FrozenFiles` on the wire.
   *
   * @see {@link FrozenFiles} for the schema that checks fields such as `paths` and `until`
   * @category models
   */
  export interface Encoded {
    readonly paths: ReadonlyArray<string>
    readonly until: string
    readonly reason: string
    readonly goal: string
  }
}

/**
 * One thing that keeps a pull request from being merged now
 *
 * **Details**
 *
 * `MainRed` when `main`'s last push run or last night is red and the body does not say that it mends it. `NoCiRun` when
 * other checks are there and `ci.yml` has not started on the head, which the gate refuses too. `NotKnown` when a read
 * failed or came back in part. `LeftQueue` when the merge queue dropped the head or someone took it out: sending the
 * same head again is for a person who has read why, so the case holds what that command needs.
 *
 * @see {@link ReadyBlocker.Encoded} for the cases tagged `Closed` and `Fork` among others
 * @category models
 */
export const ReadyBlocker = S.TaggedUnion({
  Closed: {},
  Fork: {},
  Draft: {},
  Held: {},
  OtherBase: { base: S.String.pipe(S.annotateKey({ description: "The branch it merges into instead of main" })) },
  Conflicting: {},
  MergeabilityUnknown: {},
  InQueue: { position: placeKey, state: queueStateKey },
  LeftQueue: { number: PrNumber, head: headKey, at: leftAtKey, reason: leftWhyKey },
  ThreadsOpen: {
    count: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "How many review threads are not resolved" })
    )
  },
  ChecksRed: { names: checkNames },
  ChecksCancelled: { names: checkNames },
  ChecksRunning: { names: checkNames },
  NoChecks: {},
  NoCiRun: {},
  Frozen: { files: texts("The frozen files it changes"), until: untilKey, reason: reasonKey, goal: goalKey },
  MainRed: {},
  NotKnown: { said: S.String.pipe(S.annotateKey({ description: "What could not be read, in words" })) }
}).pipe($I.annotate("ReadyBlocker", { description: "One thing that keeps a pull request from being merged now" }))

export type ReadyBlocker = typeof ReadyBlocker.Type

export declare namespace ReadyBlocker {
  /**
   * One blocker, written out
   *
   * @see {@link ReadyBlocker} for the schema that checks the cases tagged `Closed` and `Fork` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Closed" }
    | { readonly _tag: "Fork" }
    | { readonly _tag: "Draft" }
    | { readonly _tag: "Held" }
    | { readonly _tag: "OtherBase"; readonly base: string }
    | { readonly _tag: "Conflicting" }
    | { readonly _tag: "MergeabilityUnknown" }
    | { readonly _tag: "InQueue"; readonly position: number; readonly state: ReadyQueueState.Encoded }
    | {
        readonly _tag: "LeftQueue"
        readonly number: number
        readonly head: string
        readonly at: string
        readonly reason: string
      }
    | { readonly _tag: "ThreadsOpen"; readonly count: number }
    | { readonly _tag: "ChecksRed"; readonly names: ReadonlyArray<string> }
    | { readonly _tag: "ChecksCancelled"; readonly names: ReadonlyArray<string> }
    | { readonly _tag: "ChecksRunning"; readonly names: ReadonlyArray<string> }
    | { readonly _tag: "NoChecks" }
    | { readonly _tag: "NoCiRun" }
    | {
        readonly _tag: "Frozen"
        readonly files: ReadonlyArray<string>
        readonly until: string
        readonly reason: string
        readonly goal: string
      }
    | { readonly _tag: "MainRed" }
    | { readonly _tag: "NotKnown"; readonly said: string }
}

const blockersKey = S.Array(ReadyBlocker).pipe(
  S.annotateKey({ description: "Everything that blocks it; none when it is ready" })
)

/**
 * One open pull request with everything that blocks it and who owns it
 *
 * @see {@link ReadyRow.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class ReadyRow extends S.Opaque<ReadyRow, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    title: S.String.pipe(S.annotateKey({ description: "Its title" })),
    head: headKey,
    blockers: blockersKey,
    owner: S.Array(RouteFinding).pipe(S.annotateKey({ description: "Who owns it, as `orchestrator route` finds it" }))
  }).pipe(
    $I.annotate("ReadyRow", { description: "One open pull request with everything that blocks it and who owns it" })
  )
) {}

export declare namespace ReadyRow {
  /**
   * `ReadyRow` on the wire.
   *
   * @see {@link ReadyRow} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly head: string
    readonly blockers: ReadonlyArray<ReadyBlocker.Encoded>
    readonly owner: ReadonlyArray<RouteFinding.Encoded>
  }
}

/**
 * Every open pull request as ready or blocked, with how main stands
 *
 * **Details**
 *
 * `listSaid` holds what GitHub said when the open pull requests could not be read; there are then no rows, and nothing
 * is ready. `unavailable` names `main`'s runs that could not be read, and then no pull request is ready either.
 *
 * @see {@link OrchestratorReady.Encoded} for fields such as `at` and `rows`
 * @category models
 */
export class OrchestratorReady extends S.Opaque<OrchestratorReady, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When GitHub was read" })),
    rows: S.Array(ReadyRow).pipe(S.annotateKey({ description: "One row per open pull request" })),
    mainPush: MainRun,
    night: MainRun,
    unavailable: S.Array(SweepSource).pipe(S.annotateKey({ description: "The runs of main that could not be read" })),
    thawed: S.Array(FrozenFiles).pipe(
      S.annotateKey({ description: "The freezes whose time has ended, which can be removed" })
    ),
    listSaid: S.String.pipe(
      S.annotateKey({ description: "What GitHub said when the open pull requests could not be read" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("OrchestratorReady", {
      description: "Every open pull request as ready or blocked, with how main stands"
    })
  )
) {}

export declare namespace OrchestratorReady {
  /**
   * `OrchestratorReady` on the wire.
   *
   * @see {@link OrchestratorReady} for the schema that checks fields such as `at` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly at: string
    readonly rows: ReadonlyArray<ReadyRow.Encoded>
    readonly mainPush: MainRun.Encoded
    readonly night: MainRun.Encoded
    readonly unavailable: ReadonlyArray<SweepSource.Encoded>
    readonly thawed: ReadonlyArray<FrozenFiles.Encoded>
    readonly listSaid?: string
  }
}

/**
 * What became of one ready pull request that `--queue` took up
 *
 * **Details**
 *
 * `NowBlocked` when the read just before the submission found a blocker, so nothing was submitted. `Refused` when the
 * merge gate turned it down.
 *
 * @see {@link ReadySubmission.Encoded} for the cases tagged `Queued` and `Refused` among others
 * @category models
 */
export const ReadySubmission = S.TaggedUnion({
  Queued: { number: PrNumber, said: saidKey },
  Refused: { number: PrNumber, said: saidKey },
  NowBlocked: { number: PrNumber, blockers: blockersKey }
}).pipe($I.annotate("ReadySubmission", { description: "What became of one ready pull request that `--queue` took up" }))

export type ReadySubmission = typeof ReadySubmission.Type

export declare namespace ReadySubmission {
  /**
   * What became of one pull request, written out
   *
   * @see {@link ReadySubmission} for the schema that checks the cases tagged `Queued` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Queued"; readonly number: number; readonly said: string }
    | { readonly _tag: "Refused"; readonly number: number; readonly said: string }
    | {
        readonly _tag: "NowBlocked"
        readonly number: number
        readonly blockers: ReadonlyArray<ReadyBlocker.Encoded>
      }
}
