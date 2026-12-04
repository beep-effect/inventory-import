/**
 * What `pr merge` reads and decides, as schemas: a job of a CI run and its state, the pull request's own run on its
 * head and the `main` it tested, `main`'s last finished run, everything the gate weighs, its answer, and what the
 * check of the head merged with the current `main` found.
 *
 * The one thing not to break: the gate merges only on `Merge`, and every other answer says in words what to do.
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
 * @category models
 */
export const JobState = LiteralKit(["Passed", "Red", "Running"]).pipe(
  $I.annotate("JobState", { description: "Where a job of a CI run stands" })
)

/**
 * The decoded value of `JobState`.
 *
 * @category models
 */
export type JobState = typeof JobState.Type
/** `JobState` on the wire. */
export declare namespace JobState {
  export type Encoded = "Passed" | "Red" | "Running"
}

/**
 * A job of a CI run
 *
 * **Details**
 *
 * A job of a CI run, by the name GitHub shows.
 *
 * @category models
 */
export class CiJob extends S.Opaque<CiJob, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The job's name, as the run shows it" })),
    state: JobState.pipe(S.annotateKey({ description: "Where it stands" }))
  }).pipe($I.annotate("CiJob", { description: "A job of a CI run" }))
) {}

/** `CiJob` on the wire. */
export declare namespace CiJob {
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
 * @category models
 */
export const PrRun = RunKind.mapMembers(() => Tuple.make(NoRun, FoundRun)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("PrRun", { description: "The pull request's own CI run on its head, or none" })
)

/**
 * The decoded value of `PrRun`.
 *
 * @category models
 */
export type PrRun = typeof PrRun.Type
/** `PrRun`'s cases and their wire forms. */
export declare namespace PrRun {
  export type None = Extract<PrRun, { readonly kind: "None" }>
  export namespace None {
    export interface Encoded {
      readonly kind: "None"
    }
  }
  export type Found = Extract<PrRun, { readonly kind: "Found" }>
  export namespace Found {
    export interface Encoded {
      readonly kind: "Found"
      readonly runId: number
      readonly jobs: ReadonlyArray<CiJob.Encoded>
      readonly testedMain?: string
    }
  }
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
    jobs
  }).pipe($I.annotate("FoundMainRun", { description: "main's last finished push run of CI" }))
) {}

/**
 * main's last finished push run of CI, or none
 *
 * **Details**
 *
 * `main`'s last finished push run of CI (a cancelled one passed over), or none.
 *
 * @category models
 */
export const MainRun = RunKind.mapMembers(() => Tuple.make(NoMainRun, FoundMainRun)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MainRun", { description: "main's last finished push run of CI, or none" })
)

/**
 * The decoded value of `MainRun`.
 *
 * @category models
 */
export type MainRun = typeof MainRun.Type
/** `MainRun`'s cases and their wire forms. */
export declare namespace MainRun {
  export type None = Extract<MainRun, { readonly kind: "None" }>
  export namespace None {
    export interface Encoded {
      readonly kind: "None"
    }
  }
  export type Found = Extract<MainRun, { readonly kind: "Found" }>
  export namespace Found {
    export interface Encoded {
      readonly kind: "Found"
      readonly runId: number
      readonly head: string
      readonly jobs: ReadonlyArray<CiJob.Encoded>
    }
  }
  export type Encoded = None.Encoded | Found.Encoded
}

/**
 * A pull request, as the merge gate reads it
 *
 * **Details**
 *
 * The pull request as the gate reads it.
 *
 * @category models
 */
export class MergeTarget extends S.Opaque<MergeTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Its number" })),
    head: commit("Its head commit"),
    body: S.String.pipe(S.annotateKey({ description: "Its body as it stands" })),
    open: S.Boolean.pipe(S.annotateKey({ description: "Whether it is open" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    base: S.String.pipe(S.annotateKey({ description: "The branch it merges into" }))
  }).pipe($I.annotate("MergeTarget", { description: "A pull request, as the merge gate reads it" }))
) {}

/** `MergeTarget` on the wire. */
export declare namespace MergeTarget {
  export interface Encoded {
    readonly number: number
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
    mainNow: commit("The commit `origin/main` names now")
  }).pipe($I.annotate("MergeInput", { description: "What the gate weighs for one pull request" }))
) {}

/** `MergeInput` on the wire. */
export declare namespace MergeInput {
  export interface Encoded {
    readonly number: number
    readonly head: string
    readonly mends: ReadonlyArray<string>
    readonly run: PrRun.Encoded
    readonly main: MainRun.Encoded
    readonly mainNow: string
  }
}

const VerdictKind = LiteralKit(["Merge", "Wait", "Recheck", "Refuse"])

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

/** The run passed on an older `main`, or names none: check the head merged with the current one first. */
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
 * @category models
 */
export const MergeVerdict = VerdictKind.mapMembers(() => Tuple.make(Merge, Wait, Recheck, Refuse)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MergeVerdict", { description: "The gate's answer for one pull request" })
)

/**
 * The decoded value of `MergeVerdict`.
 *
 * @category models
 */
export type MergeVerdict = typeof MergeVerdict.Type
/** `MergeVerdict`'s cases and their wire forms. */
export declare namespace MergeVerdict {
  export type Merge = Extract<MergeVerdict, { readonly kind: "Merge" }>
  export namespace Merge {
    export interface Encoded {
      readonly kind: "Merge"
      readonly sentence: string
    }
  }
  export type Wait = Extract<MergeVerdict, { readonly kind: "Wait" }>
  export namespace Wait {
    export interface Encoded {
      readonly kind: "Wait"
      readonly runId: number
      readonly sentence: string
    }
  }
  export type Recheck = Extract<MergeVerdict, { readonly kind: "Recheck" }>
  export namespace Recheck {
    export interface Encoded {
      readonly kind: "Recheck"
      readonly from?: string
      readonly to: string
      readonly sentence: string
    }
  }
  export type Refuse = Extract<MergeVerdict, { readonly kind: "Refuse" }>
  export namespace Refuse {
    export interface Encoded {
      readonly kind: "Refuse"
      readonly sentence: string
    }
  }
  export type Encoded = Merge.Encoded | Wait.Encoded | Recheck.Encoded | Refuse.Encoded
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
 * @category models
 */
export const RecheckOutcome = RecheckKind.mapMembers(() => Tuple.make(RecheckPassed, RecheckConflict, RecheckRed)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RecheckOutcome", { description: "What the check of the merged tree found" })
)

/**
 * The decoded value of `RecheckOutcome`.
 *
 * @category models
 */
export type RecheckOutcome = typeof RecheckOutcome.Type
/** `RecheckOutcome`'s cases and their wire forms. */
export declare namespace RecheckOutcome {
  export type Passed = Extract<RecheckOutcome, { readonly kind: "Passed" }>
  export namespace Passed {
    export interface Encoded {
      readonly kind: "Passed"
    }
  }
  export type Conflict = Extract<RecheckOutcome, { readonly kind: "Conflict" }>
  export namespace Conflict {
    export interface Encoded {
      readonly kind: "Conflict"
      readonly files: ReadonlyArray<string>
    }
  }
  export type Red = Extract<RecheckOutcome, { readonly kind: "Red" }>
  export namespace Red {
    export interface Encoded {
      readonly kind: "Red"
      readonly code: number
    }
  }
  export type Encoded = Passed.Encoded | Conflict.Encoded | Red.Encoded
}
