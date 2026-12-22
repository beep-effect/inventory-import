/**
 * What `ci census` spends of GitHub's quota, as schemas: the core quota `gh api rate_limit` reports, the count of calls
 * a census is about to make, the plan it makes from that count, and what a guarded read of a window's runs gives back.
 *
 * **Details**
 *
 * A census lists a window's runs, then reads the jobs of each run it measures, one call a run. The jobs of an
 * attempt of a completed run never change, so they are kept on disk and a run already kept costs no call. The plan is
 * made from the quota read before the listing: a census takes at most half of what remained, or the `--budget` it was
 * given.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Census, RunRead, WorkflowRun } from "./Census.schema.ts"

const count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * GitHub's core quota for the account
 *
 * **Details**
 *
 * The calls the account may make to GitHub's REST API in the hour, how many of them are left, and when the count
 * starts again. Every session of the account draws on the same quota.
 *
 * @see {@link CoreQuota.Encoded} for fields such as `limit` and `remaining`
 * @category models
 */
export class CoreQuota extends S.Opaque<CoreQuota, { readonly brand: unique symbol }>()(
  S.Struct({
    limit: count.pipe(S.annotateKey({ description: "The calls the account may make in the hour" })),
    remaining: count.pipe(S.annotateKey({ description: "The calls left until the reset" })),
    resetsAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the count starts again" }))
  }).pipe($I.annotate("CoreQuota", { description: "GitHub's core quota for the account" }))
) {}

export declare namespace CoreQuota {
  /**
   * `CoreQuota` on the wire.
   *
   * @see {@link CoreQuota} for the schema that checks fields such as `limit` and `remaining`
   * @category models
   */
  export interface Encoded {
    readonly limit: number
    readonly remaining: number
    readonly resetsAt: string
  }
}

/**
 * The calls a census is about to make
 *
 * **Details**
 *
 * Counted after the listing, before any jobs call: the listing's pages already made, the runs whose jobs are kept and
 * the runs whose jobs are not, the quota as it stood before the listing, and the budget given with `--budget`, none
 * when none was given.
 *
 * @see {@link CallCount.Encoded} for fields such as `listing` and `cached`
 * @category models
 */
export class CallCount extends S.Opaque<CallCount, { readonly brand: unique symbol }>()(
  S.Struct({
    listing: count.pipe(
      S.annotateKey({ description: "The call that counts the window's runs and the listing's pages, one call each" })
    ),
    cached: count.pipe(S.annotateKey({ description: "The runs whose jobs are kept on disk" })),
    uncached: count.pipe(S.annotateKey({ description: "The runs whose jobs cost a call each" })),
    quota: CoreQuota,
    budget: count.pipe(
      S.annotateKey({ description: "The most calls this census may make; null when not given" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("CallCount", { description: "The calls a census is about to make" }))
) {}

export declare namespace CallCount {
  /**
   * `CallCount` on the wire.
   *
   * @see {@link CallCount} for the schema that checks fields such as `listing` and `cached`
   * @category models
   */
  export interface Encoded {
    readonly listing: number
    readonly cached: number
    readonly uncached: number
    readonly quota: CoreQuota.Encoded
    readonly budget: number | null
  }
}

/**
 * What a census does with its calls
 *
 * **Details**
 *
 * `need` is the listing's calls and one for each run not kept; `allowed` is the most the census may make (half of what
 * remained, or the budget, never more than remained); `reads` is how many runs not kept it reads now, the oldest first,
 * and `left` how many it leaves for the next census. A refused census reads none.
 *
 * @see {@link CallPlan.Encoded} for fields such as `need` and `allowed`
 * @see {@link CallCount} for the units used to budget requests
 * @category models
 */
export class CallPlan extends S.Opaque<CallPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    need: count.pipe(S.annotateKey({ description: "The calls the whole census needs" })),
    allowed: count.pipe(S.annotateKey({ description: "The most calls the census may make" })),
    reads: count.pipe(S.annotateKey({ description: "The runs not kept whose jobs are read now" })),
    left: count.pipe(S.annotateKey({ description: "The runs not kept left for the next census" })),
    refused: S.Boolean.pipe(S.annotateKey({ description: "Whether the census refuses to make the calls" }))
  }).pipe($I.annotate("CallPlan", { description: "What a census does with its calls" }))
) {}

export declare namespace CallPlan {
  /**
   * `CallPlan` on the wire.
   *
   * @see {@link CallPlan} for the schema that checks fields such as `need` and `allowed`
   * @category models
   */
  export interface Encoded {
    readonly need: number
    readonly allowed: number
    readonly reads: number
    readonly left: number
    readonly refused: boolean
  }
}

/**
 * A window's runs with the jobs read
 *
 * **Details**
 *
 * Every run the listing gave, the runs chosen whose jobs were read (from the cache or from GitHub), the plan the read
 * followed, the calls made to GitHub, how many runs came from the cache, and the quota left at the end. While the
 * plan leaves runs for the next census, `reads` holds only part of the runs chosen.
 *
 * @see {@link RunsWithJobs.Encoded} for fields such as `listed` and `reads`
 * @see {@link CallPlan} for how the budget limits the runs read
 * @category models
 */
export class RunsWithJobs extends S.Opaque<RunsWithJobs, { readonly brand: unique symbol }>()(
  S.Struct({
    listed: S.Array(WorkflowRun).pipe(S.annotateKey({ description: "Every run the listing gave" })),
    reads: S.Array(RunRead).pipe(S.annotateKey({ description: "The runs chosen, with their jobs" })),
    plan: CallPlan,
    made: count.pipe(S.annotateKey({ description: "The calls made to GitHub" })),
    fromCache: count.pipe(S.annotateKey({ description: "The runs whose jobs came from the cache" })),
    quota: CoreQuota
  }).pipe($I.annotate("RunsWithJobs", { description: "A window's runs with the jobs read" }))
) {}

export declare namespace RunsWithJobs {
  /**
   * `RunsWithJobs` on the wire.
   *
   * @see {@link RunsWithJobs} for the schema that checks fields such as `listed` and `reads`
   * @category models
   */
  export interface Encoded {
    readonly listed: ReadonlyArray<WorkflowRun.Encoded>
    readonly reads: ReadonlyArray<RunRead.Encoded>
    readonly plan: CallPlan.Encoded
    readonly made: number
    readonly fromCache: number
    readonly quota: CoreQuota.Encoded
  }
}

/**
 * A census and the read it came from
 *
 * **Details**
 *
 * The census is none while the read left runs for the next census: a table of part of the runs would read as the
 * whole.
 *
 * @see {@link CensusTake.Encoded} for the `census` and `read` fields
 * @see {@link RunsWithJobs} for the read that may leave runs for the next census
 * @category models
 */
export class CensusTake extends S.Opaque<CensusTake, { readonly brand: unique symbol }>()(
  S.Struct({
    census: S.OptionFromNullOr(Census),
    read: RunsWithJobs
  }).pipe($I.annotate("CensusTake", { description: "A census and the read it came from" }))
) {}

export declare namespace CensusTake {
  /**
   * `CensusTake` on the wire.
   *
   * @see {@link CensusTake} for the schema that checks the `census` and `read` fields
   * @category models
   */
  export interface Encoded {
    readonly census: Census.Encoded | null
    readonly read: RunsWithJobs.Encoded
  }
}
