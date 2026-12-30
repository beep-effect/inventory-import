/**
 * What `pr merge` reads and decides, as schemas: a job of a CI run and its state, the pull request's own run on its
 * head and the `main` it tested, `main`'s last finished run, how `main` takes a merge, everything the gate weighs, its
 * answer, what the check of the head merged with the current `main` found, why the checks the base requires hold it
 * back, where the pull request stands in the merge queue, what GitHub said to the merge request, and an attempt of a
 * run of `main`.
 *
 * **Details**
 *
 * The one thing not to break: the gate submits only on `Merge` or `Queue`, and every other answer says in words what
 * to do.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { PrNumber } from "./Provenance.schema.ts"

const sentence = S.String.pipe(S.annotateKey({ description: "What the gate says, in words a person acts on" }))
const commit = (description: string) => S.String.pipe(S.annotateKey({ description }))
const runId = S.Int.pipe(S.annotateKey({ description: "The run's id on GitHub" }))

/**
 * Where a job of a CI run stands
 *
 * **Details**
 *
 * Where a job of a run stands: passed (a success, a skip or a neutral end), red (any other end) or still running.
 *
 * @see {@link JobState.Encoded} for the input alternatives including `"Passed"` and `"Red"`
 * @category models
 */
export const JobState = LiteralKit(["Passed", "Red", "Running"]).pipe(
  $I.annotate("JobState", { description: "Where a job of a CI run stands" })
)

export type JobState = typeof JobState.Type
export declare namespace JobState {
  /**
   * `JobState` on the wire.
   *
   * @see {@link JobState} for the schema that distinguishes the cases including `"Passed"` and `"Red"`
   * @category models
   */
  export type Encoded = "Passed" | "Red" | "Running"
}

/**
 * A job of a CI run
 *
 * **Details**
 *
 * A job of a CI run, by the name GitHub shows.
 *
 * @see {@link CiJob.Encoded} for the `name` and `state` fields
 * @category models
 */
export class CiJob extends S.Opaque<CiJob, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The job's name, as the run shows it" })),
    state: JobState.pipe(S.annotateKey({ description: "Where it stands" }))
  }).pipe($I.annotate("CiJob", { description: "A job of a CI run" }))
) {}

export declare namespace CiJob {
  /**
   * `CiJob` on the wire.
   *
   * @see {@link CiJob} for the schema that checks the `name` and `state` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly state: JobState.Encoded
  }
}

const jobs = S.Array(CiJob).pipe(S.annotateKey({ description: "Every job of the run" }))

const RunKind = LiteralKit(["None", "Found"])

/** No run of CI on the pull request's head. */
class NoRun extends S.Opaque<NoRun, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("None") }).pipe($I.annotate("NoRun", { description: "No CI run on the head" }))
) {}

/** The pull request's latest run of CI on its head. */
class FoundRun extends S.Opaque<FoundRun, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Found"),
    runId,
    jobs,
    testedMain: S.String.pipe(
      S.annotateKey({ description: "The `main` the run merged the head with, when the run names it" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("FoundRun", { description: "The pull request's latest CI run on its head" }))
) {}

/**
 * The pull request's own CI run on its head, or none
 *
 * **Details**
 *
 * The pull request's own run of CI on its head, or none.
 *
 * @see {@link PrRun.Encoded} for the input alternatives `None.Encoded` and `Found.Encoded`
 * @category models
 */
export const PrRun = RunKind.mapMembers(() => Tuple.make(NoRun, FoundRun)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("PrRun", { description: "The pull request's own CI run on its head, or none" })
)

export type PrRun = typeof PrRun.Type
export declare namespace PrRun {
  /**
   * Narrows `PrRun` to records whose `kind` is `"None"`.
   *
   * @category models
   */
  export type None = Extract<PrRun, { readonly kind: "None" }>
  /**
   * The wire representation of the `None` case of `PrRun` is available as `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `PrRun` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "None"
    }
  }
  /**
   * Narrows `PrRun` to records whose `kind` is `"Found"`.
   *
   * @category models
   */
  export type Found = Extract<PrRun, { readonly kind: "Found" }>
  /**
   * The wire representation of the `Found` case of `PrRun` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Found {
    /**
     * The `Found` case of `PrRun` in its serialized form, with `runId`, `jobs`, `testedMain`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Found"
      readonly runId: number
      readonly jobs: ReadonlyArray<CiJob.Encoded>
      readonly testedMain?: string
    }
  }
  /**
   * The encoded form accepted by the `PrRun` schema.
   *
   * @see {@link PrRun} for the schema that distinguishes the cases `None.Encoded` and `Found.Encoded`
   * @category models
   */
  export type Encoded = None.Encoded | Found.Encoded
}

/** No finished push run of CI on `main`. */
class NoMainRun extends S.Opaque<NoMainRun, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("None") }).pipe($I.annotate("NoMainRun", { description: "No finished run of main" }))
) {}

/** `main`'s last finished push run of CI. */
class FoundMainRun extends S.Opaque<FoundMainRun, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Found"),
    runId,
    head: commit("The commit of `main` the run checked"),
    jobs,
    unread: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Its red jobs nobody can tell mended or not, stopped or with turbo times that could not be read, by the names GitHub shows"
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    older: S.Boolean.pipe(
      S.annotateKey({
        description: "True when main's newest run is green and this earlier one holds red jobs nothing since has mended"
      }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("FoundMainRun", { description: "main's last finished push run of CI" }))
) {}

/**
 * main's last finished push run of CI, or none
 *
 * **Details**
 *
 * `main`'s last finished push run of CI (a cancelled one passed over), or none.
 *
 * @see {@link MainRun.Encoded} for the input alternatives `None.Encoded` and `Found.Encoded`
 * @category models
 */
export const MainRun = RunKind.mapMembers(() => Tuple.make(NoMainRun, FoundMainRun)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MainRun", { description: "main's last finished push run of CI, or none" })
)

export type MainRun = typeof MainRun.Type
export declare namespace MainRun {
  /**
   * Narrows `MainRun` to records whose `kind` is `"None"`.
   *
   * @category models
   */
  export type None = Extract<MainRun, { readonly kind: "None" }>
  /**
   * The wire representation of the `None` case of `MainRun` is available as `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `MainRun` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "None"
    }
  }
  /**
   * Narrows `MainRun` to records whose `kind` is `"Found"`.
   *
   * @category models
   */
  export type Found = Extract<MainRun, { readonly kind: "Found" }>
  /**
   * The wire representation of the `Found` case of `MainRun` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Found {
    /**
     * The `Found` case of `MainRun` in its serialized form, with `runId`, `head`, `jobs`, `unread`, `older`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Found"
      readonly runId: number
      readonly head: string
      readonly jobs: ReadonlyArray<CiJob.Encoded>
      readonly unread: ReadonlyArray<string>
      readonly older: boolean
    }
  }
  /**
   * The encoded form accepted by the `MainRun` schema.
   *
   * @see {@link MainRun} for the schema that distinguishes the cases `None.Encoded` and `Found.Encoded`
   * @category models
   */
  export type Encoded = None.Encoded | Found.Encoded
}

/**
 * How main takes a pull request's merge: through its merge queue, which runs CI on the merge first, or directly.
 *
 * @see {@link MainLanding.Encoded} for the input alternatives `"Queue"` and `"Direct"`
 * @category models
 */
export const MainLanding = LiteralKit(["Queue", "Direct"]).pipe(
  $I.annotate("MainLanding", {
    description:
      "How main takes a pull request's merge: through its merge queue, which runs CI on the merge first, or directly."
  })
)

export type MainLanding = typeof MainLanding.Type

export declare namespace MainLanding {
  /**
   * `MainLanding` on the wire.
   *
   * @see {@link MainLanding} for the schema that distinguishes the cases `"Queue"` and `"Direct"`
   * @category models
   */
  export type Encoded = "Queue" | "Direct"
}

/**
 * A pull request, as the merge gate reads it
 *
 * **Details**
 *
 * `id` is the GitHub node id that the merge queue's enqueue names. `open`, `draft` and `base` are what admission checks.
 *
 * @see {@link MergeTarget.Encoded} for fields such as `number` and `id`
 * @category models
 */
export class MergeTarget extends S.Opaque<MergeTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Its number" })),
    id: S.String.pipe(S.annotateKey({ description: "Its node id on GitHub, which the merge queue's enqueue names" })),
    head: commit("Its head commit"),
    body: S.String.pipe(S.annotateKey({ description: "Its body as it stands" })),
    open: S.Boolean.pipe(S.annotateKey({ description: "Whether it is open" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    base: S.String.pipe(S.annotateKey({ description: "The branch it merges into" }))
  }).pipe($I.annotate("MergeTarget", { description: "A pull request, as the merge gate reads it" }))
) {}

export declare namespace MergeTarget {
  /**
   * `MergeTarget` on the wire.
   *
   * @see {@link MergeTarget} for the schema that checks fields such as `number` and `id`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly id: string
    readonly head: string
    readonly body: string
    readonly open: boolean
    readonly draft: boolean
    readonly base: string
  }
}

/**
 * What the gate weighs for one pull request
 *
 * **Details**
 *
 * Everything the gate weighs for one pull request at one moment.
 *
 * @see {@link MergeInput.Encoded} for fields such as `number` and `head`
 * @see {@link MergeVerdict} for the decisions the gate can return
 * @category models
 */
export class MergeInput extends S.Opaque<MergeInput, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "The pull request's number" })),
    head: commit("The pull request's head commit"),
    mends: S.Array(S.String).pipe(
      S.annotateKey({ description: "The jobs of `main` its body says it mends (`Mends main: <job>` lines)" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    run: PrRun.pipe(S.annotateKey({ description: "Its own run of CI on its head" })),
    main: MainRun.pipe(S.annotateKey({ description: "main's last finished push run" })),
    night: MainRun.pipe(
      S.annotateKey({ description: "main's last finished nightly run of everything, forced" }),
      S.withConstructorDefault(Effect.sync((): MainRun => MainRun.cases.None.make({})))
    ),
    mainNow: commit("The commit `origin/main` names now"),
    landing: MainLanding.pipe(
      S.annotateKey({ description: "How main takes a merge: through its merge queue or directly" })
    )
  }).pipe($I.annotate("MergeInput", { description: "What the gate weighs for one pull request" }))
) {}

export declare namespace MergeInput {
  /**
   * `MergeInput` on the wire.
   *
   * @see {@link MergeInput} for the schema that checks fields such as `number` and `head`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly head: string
    readonly mends: ReadonlyArray<string>
    readonly run: PrRun.Encoded
    readonly main: MainRun.Encoded
    readonly night: MainRun.Encoded
    readonly mainNow: string
    readonly landing: MainLanding.Encoded
  }
}

const VerdictKind = LiteralKit(["Merge", "Wait", "Recheck", "Queue", "Refuse"])

/** Merge now: the run tested the current `main`, and every job passed. */
class Merge extends S.Opaque<Merge, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Merge"), sentence }).pipe($I.annotate("Merge", { description: "Merge now" }))
) {}

/** The run has not finished: wait for it, then ask again. */
class Wait extends S.Opaque<Wait, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Wait"), runId, sentence }).pipe(
    $I.annotate("Wait", { description: "The pull request's run is still running" })
  )
) {}

/**
 * The run passed on an older `main`, or names none, and `main` takes merges directly: check the head merged with the
 * current one first.
 */
class Recheck extends S.Opaque<Recheck, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Recheck"),
    from: S.String.pipe(
      S.annotateKey({ description: "The `main` the run tested, when it names one" }),
      S.OptionFromOptionalKey
    ),
    to: commit("The current `main`, which the head is merged with"),
    sentence
  }).pipe($I.annotate("Recheck", { description: "Check the head merged with the current main" }))
) {}

/**
 * The run passed on an older `main`, or names none, and `main` has a merge queue: submit it, and the queue checks the
 * head merged with the current `main` before it lands.
 */
class Queue extends S.Opaque<Queue, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Queue"),
    from: S.String.pipe(
      S.annotateKey({ description: "The `main` the run tested, when it names one" }),
      S.OptionFromOptionalKey
    ),
    to: commit("The current `main`, which the merge queue merges the head with"),
    sentence
  }).pipe(
    $I.annotate("Queue", {
      description: "Submit to the merge queue, which checks the merge with the current main"
    })
  )
) {}

/** Not now, and why, in words a person acts on. */
class Refuse extends S.Opaque<Refuse, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Refuse"), sentence }).pipe($I.annotate("Refuse", { description: "Not now, and why" }))
) {}

/**
 * The gate's answer for one pull request
 *
 * **Details**
 *
 * The gate's answer for one pull request at one moment.
 *
 * @see {@link MergeVerdict.Encoded} for the input alternatives including `Merge.Encoded` and `Wait.Encoded`
 * @see {@link MergeInput} for the pull request facts the gate considers
 * @category models
 */
export const MergeVerdict = VerdictKind.mapMembers(() => Tuple.make(Merge, Wait, Recheck, Queue, Refuse)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MergeVerdict", { description: "The gate's answer for one pull request" })
)

export type MergeVerdict = typeof MergeVerdict.Type
export declare namespace MergeVerdict {
  /**
   * Narrows `MergeVerdict` to records whose `kind` is `"Merge"`. Read the decoded payload from `sentence`.
   *
   * @category models
   */
  export type Merge = Extract<MergeVerdict, { readonly kind: "Merge" }>
  /**
   * The wire representation of the `Merge` case of `MergeVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Merge {
    /**
     * The `Merge` case of `MergeVerdict` in its serialized form, with `sentence`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Merge"
      readonly sentence: string
    }
  }
  /**
   * Narrows `MergeVerdict` to records whose `kind` is `"Wait"`.
   *
   * @category models
   */
  export type Wait = Extract<MergeVerdict, { readonly kind: "Wait" }>
  /**
   * The wire representation of the `Wait` case of `MergeVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wait {
    /**
     * The `Wait` case of `MergeVerdict` in its serialized form, with `runId`, `sentence`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Wait"
      readonly runId: number
      readonly sentence: string
    }
  }
  /**
   * Narrows `MergeVerdict` to records whose `kind` is `"Recheck"`.
   *
   * @category models
   */
  export type Recheck = Extract<MergeVerdict, { readonly kind: "Recheck" }>
  /**
   * The wire representation of the `Recheck` case of `MergeVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Recheck {
    /**
     * The `Recheck` case of `MergeVerdict` in its serialized form, with `from`, `to`, `sentence`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Recheck"
      readonly from?: string
      readonly to: string
      readonly sentence: string
    }
  }
  /**
   * The `Queue` answer: submit it, and main's merge queue checks the merge with the current main.
   *
   * @category models
   */
  export type Queue = Extract<MergeVerdict, { readonly kind: "Queue" }>
  /**
   * The `Queue` answer's wire form.
   *
   * @category models
   */
  export namespace Queue {
    /**
     * The `Queue` answer on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Queue"
      readonly from?: string
      readonly to: string
      readonly sentence: string
    }
  }
  /**
   * Narrows `MergeVerdict` to records whose `kind` is `"Refuse"`. Read the decoded payload from `sentence`.
   *
   * @category models
   */
  export type Refuse = Extract<MergeVerdict, { readonly kind: "Refuse" }>
  /**
   * The wire representation of the `Refuse` case of `MergeVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refuse {
    /**
     * The `Refuse` case of `MergeVerdict` in its serialized form, with `sentence`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Refuse"
      readonly sentence: string
    }
  }
  /**
   * The encoded form accepted by the `MergeVerdict` schema.
   *
   * @see {@link MergeVerdict} for the schema that distinguishes the cases including `Merge.Encoded` and `Wait.Encoded`
   * @category models
   */
  export type Encoded = Merge.Encoded | Wait.Encoded | Recheck.Encoded | Queue.Encoded | Refuse.Encoded
}

const RecheckKind = LiteralKit(["Passed", "Conflict", "Red"])

/** The head merged with the current `main`, and every task the difference reaches passed. */
class RecheckPassed extends S.Opaque<RecheckPassed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Passed") }).pipe($I.annotate("RecheckPassed", { description: "The merged tree passed" }))
) {}

/** The head does not merge with the current `main`: the files git could not merge. */
class RecheckConflict extends S.Opaque<RecheckConflict, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Conflict"),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files git left in conflict" }))
  }).pipe($I.annotate("RecheckConflict", { description: "The head conflicts with the current main" }))
) {}

/** A task the difference reaches failed on the merged tree. */
class RecheckRed extends S.Opaque<RecheckRed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Red"),
    code: S.Int.pipe(S.annotateKey({ description: "The check's exit code" }))
  }).pipe($I.annotate("RecheckRed", { description: "A task failed on the merged tree" }))
) {}

/**
 * What the check of the merged tree found
 *
 * **Details**
 *
 * What the check of the head merged with the current `main` found.
 *
 * @see {@link RecheckOutcome.Encoded} for the input alternatives including `Passed.Encoded` and `Conflict.Encoded`
 * @category models
 */
export const RecheckOutcome = RecheckKind.mapMembers(() => Tuple.make(RecheckPassed, RecheckConflict, RecheckRed)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RecheckOutcome", { description: "What the check of the merged tree found" })
)

export type RecheckOutcome = typeof RecheckOutcome.Type
export declare namespace RecheckOutcome {
  /**
   * Narrows `RecheckOutcome` to records whose `kind` is `"Passed"`.
   *
   * @category models
   */
  export type Passed = Extract<RecheckOutcome, { readonly kind: "Passed" }>
  /**
   * The wire representation of the `Passed` case of `RecheckOutcome` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Passed {
    /**
     * The `Passed` case of `RecheckOutcome` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Passed"
    }
  }
  /**
   * Narrows `RecheckOutcome` to records whose `kind` is `"Conflict"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Conflict = Extract<RecheckOutcome, { readonly kind: "Conflict" }>
  /**
   * The wire representation of the `Conflict` case of `RecheckOutcome` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Conflict {
    /**
     * The `Conflict` case of `RecheckOutcome` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Conflict"
      readonly files: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `RecheckOutcome` to records whose `kind` is `"Red"`. Read the decoded payload from `code`.
   *
   * @category models
   */
  export type Red = Extract<RecheckOutcome, { readonly kind: "Red" }>
  /**
   * The wire representation of the `Red` case of `RecheckOutcome` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Red {
    /**
     * The `Red` case of `RecheckOutcome` in its serialized form, with `code`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Red"
      readonly code: number
    }
  }
  /**
   * The encoded form accepted by the `RecheckOutcome` schema.
   *
   * @see {@link RecheckOutcome} for the schema that distinguishes the cases including `Passed.Encoded` and `Conflict.Encoded`
   * @category models
   */
  export type Encoded = Passed.Encoded | Conflict.Encoded | Red.Encoded
}

const HoldKind = LiteralKit(["Running", "Red"])

/** A check the base requires is still running on the head. */
class HoldRunning extends S.Opaque<HoldRunning, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Running"), sentence }).pipe(
    $I.annotate("HoldRunning", { description: "A check the base requires is still running on the head" })
  )
) {}

/** A check the base requires ended red on the head. */
class HoldRed extends S.Opaque<HoldRed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Red"), sentence }).pipe(
    $I.annotate("HoldRed", { description: "A check the base requires ended red on the head" })
  )
) {}

/**
 * Why the checks the base requires hold the pull request back
 *
 * **Details**
 *
 * The checks `main` requires come from more than the pull request's own run (the similar-code review is the Fallow
 * workflow's). While one has not passed, GitHub does not queue the pull request: it makes the enqueue an auto-merge
 * request, which queues it later without the gate. So the gate waits while one is running and refuses while one is red,
 * and submits nothing until every one has passed.
 *
 * @see {@link RequiredHold.Encoded} for the input alternatives `Running.Encoded` and `Red.Encoded`
 * @category models
 */
export const RequiredHold = HoldKind.mapMembers(() => Tuple.make(HoldRunning, HoldRed)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RequiredHold", { description: "Why the checks the base requires hold the pull request back" })
)

export type RequiredHold = typeof RequiredHold.Type
export declare namespace RequiredHold {
  /**
   * A check the base requires is still running on the head.
   *
   * @category models
   */
  export type Running = Extract<RequiredHold, { readonly kind: "Running" }>
  /**
   * The `Running` hold's wire form.
   *
   * @category models
   */
  export namespace Running {
    /**
     * The `Running` hold on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Running"
      readonly sentence: string
    }
  }
  /**
   * A check the base requires ended red on the head.
   *
   * @category models
   */
  export type Red = Extract<RequiredHold, { readonly kind: "Red" }>
  /**
   * The `Red` hold's wire form.
   *
   * @category models
   */
  export namespace Red {
    /**
     * The `Red` hold on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Red"
      readonly sentence: string
    }
  }
  /**
   * `RequiredHold` on the wire.
   *
   * @see {@link RequiredHold} for the schema that distinguishes the cases `Running.Encoded` and `Red.Encoded`
   * @category models
   */
  export type Encoded = Running.Encoded | Red.Encoded
}

/** A place in the merge queue, the first being 1, as GitHub counts them. */
const place = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description }))

/**
 * Where a pull request stands as GitHub has it now: its head, its place in the merge queue when it is in it, and
 * whether GitHub holds an auto-merge request for it.
 *
 * **Details**
 *
 * GitHub makes an enqueue an auto-merge request while a check it requires has not passed, and that request queues the
 * pull request later without the gate.
 *
 * @see {@link QueueStanding.Encoded} for fields such as `head` and `position`
 * @category models
 */
export class QueueStanding extends S.Opaque<QueueStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    head: commit("Its head commit as GitHub has it now"),
    position: place("Its place in the merge queue, when it is in it").pipe(S.OptionFromOptionalKey),
    autoMerge: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether GitHub holds an auto-merge request for it, which queues it on its own once its required checks pass"
      }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("QueueStanding", {
      description:
        "Where a pull request stands as GitHub has it now: its head, its place in the merge queue when it is in it, and whether GitHub holds an auto-merge request for it."
    })
  )
) {}

export declare namespace QueueStanding {
  /**
   * `QueueStanding` on the wire.
   *
   * @see {@link QueueStanding} for the schema that checks fields such as `head` and `position`
   * @category models
   */
  export interface Encoded {
    readonly head: string
    readonly position?: number
    readonly autoMerge: boolean
  }
}

/**
 * One attempt of a run of `ci.yml` on `main`, as the gate weighs it: the run and the commit it checked, which attempt
 * it is, whether it has finished and how it ended. A rerun keeps its run's id and adds an attempt, so a run that is
 * running again, or whose rerun was cancelled before its jobs began, still has the attempt before it.
 *
 * @see {@link RunAttempt.Encoded} for fields such as `runId` and `head`
 * @category models
 */
export class RunAttempt extends S.Opaque<RunAttempt, { readonly brand: unique symbol }>()(
  S.Struct({
    runId,
    head: commit("The commit of `main` the run checked"),
    attempt: place("Which attempt of the run it is, the first being 1"),
    finished: S.Boolean.pipe(S.annotateKey({ description: "Whether the attempt has finished" })),
    cutOff: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether it ended cancelled after a job had failed or was stopped at its work, as one that runs out of its time is; false for any other end"
      })
    ),
    conclusion: S.String.pipe(
      S.annotateKey({ description: "How the attempt ended, once it has, as GitHub words it" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("RunAttempt", {
      description:
        "One attempt of a run of `ci.yml` on `main`, as the gate weighs it: the run and the commit it checked, which attempt it is, whether it has finished and how it ended. A rerun keeps its run's id and adds an attempt, so a run that is running again, or whose rerun was cancelled before its jobs began, still has the attempt before it."
    })
  )
) {}

export declare namespace RunAttempt {
  /**
   * `RunAttempt` on the wire.
   *
   * @see {@link RunAttempt} for the schema that checks fields such as `runId` and `head`
   * @category models
   */
  export interface Encoded {
    readonly runId: number
    readonly head: string
    readonly attempt: number
    readonly finished: boolean
    readonly cutOff: boolean
    readonly conclusion?: string
  }
}

const SubmissionKind = LiteralKit(["Merged", "Queued", "HeadMoved"])

/** GitHub merged the pull request: the merge commit it reports. */
class Merged extends S.Opaque<Merged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Merged"), commit: commit("The merge commit GitHub reports") }).pipe(
    $I.annotate("Merged", { description: "GitHub merged the pull request" })
  )
) {}

/**
 * The pull request is in the merge queue, at the place GitHub gives when it gives one, or GitHub took a direct merge
 * request and still shows it open.
 */
class Queued extends S.Opaque<Queued, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Queued"),
    position: place("Its place in the merge queue, when GitHub gives it").pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("Queued", {
      description: "The pull request is in the merge queue, or GitHub still shows it open"
    })
  )
) {}

/** GitHub has another head for the pull request than the one the gate submits: it was pushed since. */
class HeadMoved extends S.Opaque<HeadMoved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("HeadMoved"),
    head: commit("The head GitHub has now, not the one submitted")
  }).pipe(
    $I.annotate("HeadMoved", {
      description: "The pull request was pushed since the head the gate submits"
    })
  )
) {}

/**
 * What GitHub said to the merge request: merged, in the merge queue, or refused because the head moved.
 *
 * @see {@link MergeSubmission.Encoded} for the input alternatives including `Merged.Encoded` and `Queued.Encoded`
 * @category models
 */
export const MergeSubmission = SubmissionKind.mapMembers(() => Tuple.make(Merged, Queued, HeadMoved)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MergeSubmission", {
    description: "What GitHub said to the merge request: merged, in the merge queue, or refused because the head moved."
  })
)

export type MergeSubmission = typeof MergeSubmission.Type

export declare namespace MergeSubmission {
  /**
   * GitHub merged the pull request.
   *
   * @category models
   */
  export type Merged = Extract<MergeSubmission, { readonly kind: "Merged" }>
  /**
   * The `Merged` answer's wire form.
   *
   * @category models
   */
  export namespace Merged {
    /**
     * The `Merged` answer on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Merged"
      readonly commit: string
    }
  }
  /**
   * The pull request is in the merge queue, or GitHub still shows it open.
   *
   * @category models
   */
  export type Queued = Extract<MergeSubmission, { readonly kind: "Queued" }>
  /**
   * The `Queued` answer's wire form.
   *
   * @category models
   */
  export namespace Queued {
    /**
     * The `Queued` answer on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Queued"
      readonly position?: number
    }
  }
  /**
   * The pull request was pushed since the head the gate submits.
   *
   * @category models
   */
  export type HeadMoved = Extract<MergeSubmission, { readonly kind: "HeadMoved" }>
  /**
   * The `HeadMoved` answer's wire form.
   *
   * @category models
   */
  export namespace HeadMoved {
    /**
     * The `HeadMoved` answer on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "HeadMoved"
      readonly head: string
    }
  }
  /**
   * `MergeSubmission` on the wire.
   *
   * @see {@link MergeSubmission} for the schema that distinguishes the cases including `Merged.Encoded` and `Queued.Encoded`
   * @category models
   */
  export type Encoded = Merged.Encoded | Queued.Encoded | HeadMoved.Encoded
}
