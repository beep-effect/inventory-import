/**
 * `ci census`'s guard on GitHub's quota, as pure rules: the calls a listing made, the plan a count of calls gives
 * (all the runs, part of them under a budget, or a refusal), and the sentences a census says about its calls.
 *
 * **Details**
 *
 * A census takes at most half of the core quota that remained when it started, so the account's other sessions keep
 * the other half. `--budget` replaces the half with a number of its own, never more than remained; under a budget
 * smaller than the need, the census reads the oldest runs not kept, keeps them, and leaves the rest for the next one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { groupedCount } from "../../internal/reportFormatting.ts"
import type { SpanListing } from "./Census.schema.ts"
import type { CoreQuota } from "./CensusQuota.schema.ts"
import { CallCount, CallPlan } from "./CensusQuota.schema.ts"

/**
 * The runs on one page of a listing, as the census asks for them.
 *
 * @category constants
 */
export const runsPerPage = 100

/**
 * The calls a set of listings made: one for each page of a hundred runs, and one for a listing that found none.
 *
 * **Example** (No listings, no calls)
 *
 * ```ts
 * import { listingCalls } from "./CensusQuota.rules.ts"
 *
 * listingCalls([]) // => 0
 * ```
 *
 * @category getters
 */
export const listingCalls = (listings: ReadonlyArray<SpanListing>): number =>
  Num.sumAll(A.map(listings, (listing) => Num.max(Math.ceil(listing.runs.length / runsPerPage), 1)))

/**
 * The calls a census makes to count a window's runs before it lists them.
 *
 * @category constants
 */
export const countingCalls = 1

/** The most calls a census may make: its budget, never more than remains, or half of what remains without one. */
const allowedOf = (given: { readonly quota: CoreQuota; readonly budget: O.Option<number> }): number =>
  O.match(given.budget, {
    onNone: () => Math.floor(given.quota.remaining / 2),
    onSome: (budget) => Num.min(budget, given.quota.remaining)
  })

/**
 * The plan a count of calls gives.
 *
 * **Details**
 *
 * Without a budget, the census may make half of the calls that remained, rounded down, and refuses when the runs not
 * kept would take it past that; a census with every run kept is never refused here, since its listing is already
 * made (`listingRefusal` refuses a listing that is too much before it is made).
 * With a budget, it may make the budget's calls, never more than remained, and reads the oldest runs not kept up to
 * them; what does not fit is left for the next census.
 *
 * **Example** (A census that fits in half the quota)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { planOf } from "./CensusQuota.rules.ts"
 * import { CallCount, CoreQuota } from "./CensusQuota.schema.ts"
 *
 * const quota = CoreQuota.make({ limit: 5000, remaining: 4000, resetsAt: DateTime.makeUnsafe("2026-12-05T20:00:00Z") })
 * planOf(CallCount.make({ listing: 2, cached: 10, uncached: 30, quota, budget: O.none() })).reads // => 30
 * ```
 *
 * @category getters
 */
export const planOf = (count: CallCount): CallPlan => {
  const need = count.listing + count.uncached
  const allowed = allowedOf(count)
  const refused = O.isNone(count.budget) && count.uncached > 0 && need > allowed
  const reads = refused ? 0 : Num.clamp(allowed - count.listing, { minimum: 0, maximum: count.uncached })
  return CallPlan.make({ need, allowed, reads, left: count.uncached - reads, refused })
}

/** An instant to the second, as GitHub writes one. */
const instantText = (at: DateTime.Utc): string =>
  at.pipe(DateTime.startOf("second"), DateTime.formatIso, Str.replace(/\.\d{3}Z$/, "Z"))

/** What remains of the quota and when it starts again. */
const quotaText = (quota: CoreQuota): string =>
  `${groupedCount(quota.remaining)} of ${groupedCount(quota.limit)} remain until ${instantText(quota.resetsAt)}`

/**
 * The sentence a census refuses with before it lists a window, none when the listing fits.
 *
 * **Details**
 *
 * The listing costs a call for each hundred runs, at least one, after the call that counted them. It is refused when
 * those pass what the census may make: its budget, or half of what remains without one. A window of more runs than
 * one listing gives is counted again by halves, so its listing costs more than is counted here.
 *
 * **Example** (A window whose listing alone is too much)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { listingRefusal } from "./CensusQuota.rules.ts"
 * import { CoreQuota } from "./CensusQuota.schema.ts"
 *
 * const quota = CoreQuota.make({ limit: 5000, remaining: 60, resetsAt: DateTime.makeUnsafe("2026-12-05T20:00:00Z") })
 * O.isSome(listingRefusal({ runs: 4285, quota, budget: O.none() })) // => true
 * ```
 *
 * @category formatting
 */
export const listingRefusal = (asked: {
  readonly runs: number
  readonly quota: CoreQuota
  readonly budget: O.Option<number>
}): O.Option<string> => {
  const need = countingCalls + Num.max(Math.ceil(asked.runs / runsPerPage), 1)
  const allowed = allowedOf(asked)
  const most = O.isSome(asked.budget) ? "its budget" : "half of what remains"
  return need > allowed
    ? O.some(
        `Listing the window's ${groupedCount(asked.runs)} completed runs needs ${groupedCount(need)} calls to GitHub (one to count them, one for each hundred listed), and ${quotaText(asked.quota)}; the census makes at most ${most} (${groupedCount(allowed)}). No run was listed. Run it again after ${instantText(asked.quota.resetsAt)}, or give a shorter window with --since and --until.`
      )
    : O.none()
}

/**
 * The sentence a refused census ends with: the calls it needs, what remains and when it resets, how many runs are
 * already kept, and what to do.
 *
 * **Example** (A refusal)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 * import { planOf, refusalText } from "./CensusQuota.rules.ts"
 * import { CallCount, CoreQuota } from "./CensusQuota.schema.ts"
 *
 * const quota = CoreQuota.make({ limit: 5000, remaining: 100, resetsAt: DateTime.makeUnsafe("2026-12-05T20:00:00Z") })
 * const count = CallCount.make({ listing: 2, cached: 0, uncached: 300, quota, budget: O.none() })
 * Str.includes("one for each of 300 runs not in the cache")(refusalText({ count, plan: planOf(count) })) // => true
 * ```
 *
 * @category formatting
 */
export const refusalText = (input: { readonly count: CallCount; readonly plan: CallPlan }): string =>
  `The census needs ${groupedCount(input.plan.need)} calls to GitHub (${groupedCount(input.count.listing)} to count and list the window, one for each of ${groupedCount(input.count.uncached)} runs not in the cache), and ${quotaText(input.count.quota)}; it makes at most half of what remains (${groupedCount(input.plan.allowed)}). ${groupedCount(input.count.cached)} runs are already in the cache. Run it again after ${instantText(input.count.quota.resetsAt)}, or give --budget <calls> to read the oldest runs that fit and keep them for the next census.`

/**
 * The sentence of a census that read part of its runs under a budget: how many it read and kept, and how many are
 * left for the next one.
 *
 * **Example** (Part of the runs read)
 *
 * ```ts
 * import { partialText } from "./CensusQuota.rules.ts"
 * import { CallPlan } from "./CensusQuota.schema.ts"
 *
 * partialText(CallPlan.make({ need: 302, allowed: 52, reads: 50, left: 250, refused: false })).length > 0 // => true
 * ```
 *
 * @category formatting
 */
export const partialText = (plan: CallPlan): string =>
  `Read and kept the jobs of ${groupedCount(plan.reads)} of the ${groupedCount(plan.reads + plan.left)} runs not in the cache, the oldest first, within a budget of ${groupedCount(plan.allowed)} calls; ${groupedCount(plan.left)} are left for the next census. No table is printed until every run is read: part of the runs would read as the whole.`

/**
 * The line every census ends with: the calls it made to GitHub, the runs it read from the cache, and the quota left.
 *
 * **Example** (The summary line)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { summaryLine } from "./CensusQuota.rules.ts"
 * import { CoreQuota } from "./CensusQuota.schema.ts"
 *
 * const quota = CoreQuota.make({ limit: 5000, remaining: 4990, resetsAt: DateTime.makeUnsafe("2026-12-05T20:00:00Z") })
 * summaryLine({ made: 10, fromCache: 140, quota })
 * // => "Calls to GitHub: 10 made; runs read from the cache: 140; core quota: 4,990 of 5,000 remain until 2026-12-05T20:00:00Z."
 * ```
 *
 * @category formatting
 */
export const summaryLine = (input: {
  readonly made: number
  readonly fromCache: number
  readonly quota: CoreQuota
}): string =>
  `Calls to GitHub: ${groupedCount(input.made)} made; runs read from the cache: ${groupedCount(input.fromCache)}; core quota: ${quotaText(input.quota)}.`
