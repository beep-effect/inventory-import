/**
 * What `orchestrator sweep` reads and reports, as schemas: an open pull request and its head's workflow runs as
 * GitHub's REST API lists them, its review threads and mergeability as one GraphQL answer gives them, and the report:
 * one row per pull request with where it stands and who owns it, the register's units past their lease, the open pull
 * requests per goal, and `main`'s last push and night runs.
 *
 * **Details**
 *
 * Must not break: a row's standing is one word for the reader, and the facts under it stay in the row (the red jobs,
 * the cancelled runs, the threads, the mergeability), so a pull request that is both conflicting and red still shows
 * both. GitHub's own keys (`head_sha`, `run_attempt`) are kept on the wire schemas.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { Conclusion } from "../Ci/Census.schema.ts"
import { MainRun } from "../Pr/PrMerge.schema.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import { RegisterUnit } from "./Role.schema.ts"
import { RouteFinding } from "./Route.schema.ts"

/**
 * Where an open pull request stands at a sweep, the most pressing first
 *
 * **Details**
 *
 * `Incomplete` when its head's runs or the review threads could not be read; `Conflicting` when GitHub says its head
 * conflicts with its base; `RedIntroduced` when a latest run on its head is
 * red on a job that is not red on `main`'s last push run (or whose jobs were not read); `RedInherited` when every red
 * job is also red on `main`; `Running` while a latest run has not finished; `Cancelled` when a latest run was
 * cancelled (a "Not held" job of a cancelled hold run among them) and nothing is red; `NoRuns` when no run was made
 * on its head; `WaitingOnThreads` when every run passed and review threads are unresolved; `Green` otherwise.
 *
 * @see {@link SweepStanding.Encoded} for the accepted sweep standing values
 * @category models
 */
export const SweepStanding = LiteralKit([
  "Incomplete",
  "Conflicting",
  "RedIntroduced",
  "RedInherited",
  "Running",
  "Cancelled",
  "NoRuns",
  "WaitingOnThreads",
  "Green"
]).pipe(
  $I.annotate("SweepStanding", { description: "Where an open pull request stands at a sweep, the most pressing first" })
)

export type SweepStanding = typeof SweepStanding.Type

export declare namespace SweepStanding {
  /**
   * The encoded form accepted by the `SweepStanding` schema.
   *
   * @see {@link SweepStanding} for the schema that checks the accepted sweep standing values
   * @category models
   */
  export type Encoded = SweepStanding
}

/**
 * Where one workflow run stands: passed, red, cancelled or still running
 *
 * **Details**
 *
 * Passed on a success, a skip or a neutral end; cancelled on a cancel or a stale end; red on every other end.
 *
 * @see {@link SweepRunState.Encoded} for the accepted sweep run state values
 * @category models
 */
export const SweepRunState = LiteralKit(["Passed", "Red", "Cancelled", "Running"]).pipe(
  $I.annotate("SweepRunState", {
    description: "Where one workflow run stands: passed, red, cancelled or still running"
  })
)

export type SweepRunState = typeof SweepRunState.Type

export declare namespace SweepRunState {
  /**
   * The encoded form accepted by the `SweepRunState` schema.
   *
   * @see {@link SweepRunState} for the schema that checks the accepted sweep run state values
   * @category models
   */
  export type Encoded = SweepRunState
}

/**
 * Whether GitHub can merge a pull request's head into its base
 *
 * @see {@link SweepMergeable.Encoded} for the accepted sweep mergeable values
 * @category models
 */
// literal-case: GitHub's GraphQL `MergeableState`, as its API writes it
export const SweepMergeable = LiteralKit(["MERGEABLE", "CONFLICTING", "UNKNOWN"]).pipe(
  $I.annotate("SweepMergeable", { description: "Whether GitHub can merge a pull request's head into its base" })
)

export type SweepMergeable = typeof SweepMergeable.Type

export declare namespace SweepMergeable {
  /**
   * The encoded form accepted by the `SweepMergeable` schema.
   *
   * @see {@link SweepMergeable} for the schema that checks the accepted sweep mergeable values
   * @category models
   */
  export type Encoded = SweepMergeable
}

/**
 * The commit a pull request merges from
 *
 * @see {@link SweepHeadRef.Encoded} for the `sha` and `ref` fields
 * @category models
 */
export class SweepHeadRef extends S.Opaque<SweepHeadRef, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String.pipe(S.annotateKey({ description: "The head commit" })),
    ref: S.String.pipe(S.annotateKey({ description: "The branch it is on" }))
  }).pipe($I.annotate("SweepHeadRef", { description: "The commit a pull request merges from" }))
) {}

export declare namespace SweepHeadRef {
  /**
   * `SweepHeadRef` on the wire.
   *
   * @see {@link SweepHeadRef} for the schema that checks the `sha` and `ref` fields
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly ref: string
  }
}

/**
 * A label on a pull request
 *
 * @see {@link SweepLabel.Encoded} for the `name` field
 * @category models
 */
export class SweepLabel extends S.Opaque<SweepLabel, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The label's name" })) }).pipe(
    $I.annotate("SweepLabel", { description: "A label on a pull request" })
  )
) {}

export declare namespace SweepLabel {
  /**
   * `SweepLabel` on the wire.
   *
   * @see {@link SweepLabel} for the schema that checks the `name` field
   * @category models
   */
  export interface Encoded {
    readonly name: string
  }
}

/**
 * An open pull request as GitHub's REST list gives it
 *
 * @see {@link SweepPull.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class SweepPull extends S.Opaque<SweepPull, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    title: S.String.pipe(S.annotateKey({ description: "The pull request's title" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body; null when it has none" }), S.OptionFromNullOr),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    head: SweepHeadRef,
    labels: S.Array(SweepLabel).pipe(S.annotateKey({ description: "Its labels" }))
  }).pipe($I.annotate("SweepPull", { description: "An open pull request as GitHub's REST list gives it" }))
) {}

export declare namespace SweepPull {
  /**
   * `SweepPull` on the wire.
   *
   * @see {@link SweepPull} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly body: string | null
    readonly draft: boolean
    readonly head: SweepHeadRef.Encoded
    readonly labels: ReadonlyArray<SweepLabel.Encoded>
  }
}

/**
 * A workflow run on a pull request's head, at its latest attempt
 *
 * **Details**
 *
 * As `actions/runs?head_sha=<sha>` lists it: `name` is the workflow's, `path` its file, and the run's `status` and
 * `conclusion` are those of its latest attempt.
 *
 * @see {@link SweepRun.Encoded} for fields such as `id` and `name`
 * @category models
 */
export class SweepRun extends S.Opaque<SweepRun, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The run's id, which grows with each run made" })),
    name: S.String.pipe(S.annotateKey({ description: "The workflow's name" })),
    path: S.String.pipe(S.annotateKey({ description: "The workflow's file" })),
    status: S.String.pipe(
      S.annotateKey({ description: "Where its latest attempt is: queued, in_progress, completed" })
    ),
    conclusion: Conclusion.pipe(
      S.annotateKey({ description: "How it ended; null while it has not" }),
      S.OptionFromNullOr
    ),
    run_attempt: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Which attempt of the run this is, from 1" })
    )
  }).pipe($I.annotate("SweepRun", { description: "A workflow run on a pull request's head, at its latest attempt" }))
) {}

export declare namespace SweepRun {
  /**
   * `SweepRun` on the wire.
   *
   * @see {@link SweepRun} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly path: string
    readonly status: string
    readonly conclusion: Conclusion.Encoded | null
    readonly run_attempt: number
  }
}

/**
 * A page of the workflow runs on a head
 *
 * @see {@link SweepRunsPage.Encoded} for the `workflow_runs` field
 * @category models
 */
export class SweepRunsPage extends S.Opaque<SweepRunsPage, { readonly brand: unique symbol }>()(
  S.Struct({
    workflow_runs: S.Array(SweepRun).pipe(S.annotateKey({ description: "The runs on this page, newest first" }))
  }).pipe($I.annotate("SweepRunsPage", { description: "A page of the workflow runs on a head" }))
) {}

export declare namespace SweepRunsPage {
  /**
   * `SweepRunsPage` on the wire.
   *
   * @see {@link SweepRunsPage} for the schema that checks the `workflow_runs` field
   * @category models
   */
  export interface Encoded {
    readonly workflow_runs: ReadonlyArray<SweepRun.Encoded>
  }
}

/**
 * An open pull request's mergeability and its unresolved review threads
 *
 * @see {@link SweepThreads.Encoded} for fields such as `number` and `mergeable`
 * @category models
 */
export class SweepThreads extends S.Opaque<SweepThreads, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    mergeable: SweepMergeable.pipe(S.annotateKey({ description: "Whether GitHub can merge it" })),
    unresolved: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many of its review threads are not resolved" })
    )
  }).pipe(
    $I.annotate("SweepThreads", {
      description: "An open pull request's mergeability and its unresolved review threads"
    })
  )
) {}

export declare namespace SweepThreads {
  /**
   * `SweepThreads` on the wire.
   *
   * @see {@link SweepThreads} for the schema that checks fields such as `number` and `mergeable`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly mergeable: SweepMergeable.Encoded
    readonly unresolved: number
  }
}

/**
 * An open pull request with the workflow runs on its head
 *
 * @see {@link SweepHead.Encoded} for the `pull` and `runs` fields
 * @category models
 */
export class SweepHead extends S.Opaque<SweepHead, { readonly brand: unique symbol }>()(
  S.Struct({
    pull: SweepPull,
    runs: S.Array(SweepRun).pipe(S.annotateKey({ description: "Every run on its head, as listed" }))
  }).pipe($I.annotate("SweepHead", { description: "An open pull request with the workflow runs on its head" }))
) {}

export declare namespace SweepHead {
  /**
   * `SweepHead` on the wire.
   *
   * @see {@link SweepHead} for the schema that checks the `pull` and `runs` fields
   * @category models
   */
  export interface Encoded {
    readonly pull: SweepPull.Encoded
    readonly runs: ReadonlyArray<SweepRun.Encoded>
  }
}

const names = (description: string) => S.Array(S.String).pipe(S.annotateKey({ description }))

/**
 * One open pull request at a sweep: where it stands, who owns it, and the facts under its standing
 *
 * @see {@link SweepRow.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class SweepRow extends S.Opaque<SweepRow, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    title: S.String.pipe(S.annotateKey({ description: "The pull request's title" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    labels: names("Its labels"),
    standing: SweepStanding.pipe(S.annotateKey({ description: "Where it stands, the most pressing fact" })),
    owner: S.Array(RouteFinding).pipe(S.annotateKey({ description: "Who owns it, as `orchestrator route` finds it" })),
    introduced: names("The red jobs not red on main, or a red run whose jobs were not read"),
    inherited: names("The red jobs also red on main's last push run"),
    cancelled: names("The workflows whose latest run on the head was cancelled"),
    superseded: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Cancelled runs a later run of the same workflow on the head replaced" })
    ),
    running: names("The workflows whose latest run on the head has not finished"),
    unresolved: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Its unresolved review threads" })
    ),
    mergeable: SweepMergeable.pipe(S.annotateKey({ description: "Whether GitHub can merge it" })),
    goals: names("The goals its title or body names, as goals/<slug>")
  }).pipe(
    $I.annotate("SweepRow", {
      description: "One open pull request at a sweep: where it stands, who owns it, and the facts under its standing"
    })
  )
) {}

export declare namespace SweepRow {
  /**
   * `SweepRow` on the wire.
   *
   * @see {@link SweepRow} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly draft: boolean
    readonly labels: ReadonlyArray<string>
    readonly standing: SweepStanding.Encoded
    readonly owner: ReadonlyArray<RouteFinding.Encoded>
    readonly introduced: ReadonlyArray<string>
    readonly inherited: ReadonlyArray<string>
    readonly cancelled: ReadonlyArray<string>
    readonly superseded: number
    readonly running: ReadonlyArray<string>
    readonly unresolved: number
    readonly mergeable: SweepMergeable.Encoded
    readonly goals: ReadonlyArray<string>
  }
}

/**
 * A register unit not heard from for longer than its lease
 *
 * @see {@link SweepStaleUnit.Encoded} for the `unit` and `lapsedAt` fields
 * @category models
 */
export class SweepStaleUnit extends S.Opaque<SweepStaleUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    unit: RegisterUnit,
    lapsedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "Its last contact plus the role's lease, twice the sweep's interval" })
    )
  }).pipe($I.annotate("SweepStaleUnit", { description: "A register unit not heard from for longer than its lease" }))
) {}

export declare namespace SweepStaleUnit {
  /**
   * `SweepStaleUnit` on the wire.
   *
   * @see {@link SweepStaleUnit} for the schema that checks the `unit` and `lapsedAt` fields
   * @category models
   */
  export interface Encoded {
    readonly unit: RegisterUnit.Encoded
    readonly lapsedAt: string
  }
}

/**
 * The open pull requests that name one goal
 *
 * @see {@link SweepGoal.Encoded} for the `goal` and `pulls` fields
 * @category models
 */
export class SweepGoal extends S.Opaque<SweepGoal, { readonly brand: unique symbol }>()(
  S.Struct({
    goal: S.String.pipe(S.annotateKey({ description: "The goal's slug, as goals/<slug> names it" })),
    pulls: S.Array(PrNumber).pipe(S.annotateKey({ description: "The open pull requests that name it" }))
  }).pipe($I.annotate("SweepGoal", { description: "The open pull requests that name one goal" }))
) {}

export declare namespace SweepGoal {
  /**
   * `SweepGoal` on the wire.
   *
   * @see {@link SweepGoal} for the schema that checks the `goal` and `pulls` fields
   * @category models
   */
  export interface Encoded {
    readonly goal: string
    readonly pulls: ReadonlyArray<number>
  }
}

/**
 * A shared GitHub read in the sweep
 *
 * @see {@link SweepSource.Encoded} for the accepted sweep source values
 * @category models
 */
export const SweepSource = LiteralKit(["Pulls", "Threads", "Push", "Night"]).pipe(
  $I.annotate("SweepSource", { description: "A shared GitHub read in the sweep" })
)

export type SweepSource = typeof SweepSource.Type

export declare namespace SweepSource {
  /**
   * The encoded form accepted by the `SweepSource` schema.
   *
   * @see {@link SweepSource} for the schema that checks the accepted sweep source values
   * @category models
   */
  export type Encoded = SweepSource
}

/**
 * What one sweep of the open pull requests, the register and main found
 *
 * **Details**
 *
 * `registerSaid` holds what the role's store said when its record could not be read; the stale units are then none,
 * and each row's owner comes from its footer alone. `unreadRuns` counts the red runs whose jobs were not read, since
 * a read can fail and a sweep reads at most a few runs' jobs.
 *
 * @see {@link OrchestratorSweep.Encoded} for fields such as `at` and `rows`
 * @category models
 */
export class OrchestratorSweep extends S.Opaque<OrchestratorSweep, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the sweep read GitHub" })),
    rows: S.Array(SweepRow).pipe(S.annotateKey({ description: "One row per open pull request" })),
    stale: S.Array(SweepStaleUnit).pipe(S.annotateKey({ description: "The register's units past their lease" })),
    goals: S.Array(SweepGoal).pipe(S.annotateKey({ description: "The open pull requests per goal" })),
    mainPush: MainRun,
    night: MainRun,
    registerSaid: S.String.pipe(
      S.annotateKey({ description: "What the role's store said when its record could not be read" }),
      S.OptionFromOptionalKey
    ),
    unavailable: S.Array(SweepSource).pipe(S.annotateKey({ description: "Shared GitHub reads that failed" })),
    failedHeads: S.Array(PrNumber).pipe(S.annotateKey({ description: "Pull requests whose runs could not be read" })),
    failedJobs: S.Array(S.Int).pipe(S.annotateKey({ description: "Run ids whose jobs GitHub could not return" })),
    unreadRuns: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Red runs whose jobs were not read, because the read failed or exceeded the cap" })
    )
  }).pipe(
    $I.annotate("OrchestratorSweep", {
      description: "What one sweep of the open pull requests, the register and main found"
    })
  )
) {}

export declare namespace OrchestratorSweep {
  /**
   * `OrchestratorSweep` on the wire.
   *
   * @see {@link OrchestratorSweep} for the schema that checks fields such as `at` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly at: string
    readonly rows: ReadonlyArray<SweepRow.Encoded>
    readonly stale: ReadonlyArray<SweepStaleUnit.Encoded>
    readonly goals: ReadonlyArray<SweepGoal.Encoded>
    readonly mainPush: MainRun.Encoded
    readonly night: MainRun.Encoded
    readonly registerSaid?: string
    readonly unavailable: ReadonlyArray<SweepSource.Encoded>
    readonly failedHeads: ReadonlyArray<number>
    readonly failedJobs: ReadonlyArray<number>
    readonly unreadRuns: number
  }
}
