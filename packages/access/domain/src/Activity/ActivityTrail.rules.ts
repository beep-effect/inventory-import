/**
 * How one page of Activity is made from the trail's own lines and the lines the catalog's model keeps: each confirm and
 * take-back said once, newest first. The one thing not to break: a trail line the model's line stands in for is never
 * shown, and no other line of either source is dropped from a page it belongs on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashSet from "effect/HashSet"
import * as Order from "effect/Order"

import type { Activity } from "@inventory/kernel/Activity"
import type { ActivityId } from "@inventory/kernel/Ids"

/**
 * How many lines one page of Activity holds: the newest 500.
 *
 * @see {@link newestTrail} for how the limit applies after merging both sources
 * @category constants
 */
export const trailPage = 500

const newestFirst = Order.flip(Order.mapInput(DateTime.Order, (line: Activity) => line.createdAt))

/**
 * How many of the trail's own lines a page has to read so that, once the lines stood in for are left out, it still
 * holds a full page of them.
 *
 * **Details**
 *
 * Every line left out is one of `standIn`, so reading that many more than a page is always enough.
 *
 * **Example** (Reading past the lines left out)
 *
 * ```ts
 * import { ownLinesToRead } from "@inventory/access-domain/Activity/ActivityTrail.rules"
 *
 * ownLinesToRead([])
 * // => 500
 * ```
 *
 * @see {@link trailPage} for the number of lines to keep after merging
 * @see {@link newestTrail} for how the two sources are combined
 * @category getters
 */
export const ownLinesToRead = (standIn: ReadonlyArray<ActivityId>): number => trailPage + standIn.length

/**
 * One page of Activity: the trail's own lines but those the model's lines stand in for, and the model's lines, newest
 * first, the newest 500.
 *
 * **When to use**
 *
 * Wherever the audit trail is read and the catalog's model keeps lines of its own: both sources are worded first, then
 * merged here.
 *
 * **Details**
 *
 * Ordered by each line's own time. A line of the trail and one of the model's at the same moment keep the trail's
 * first, as the sort is stable and the trail's lines come first.
 *
 * **Gotchas**
 *
 * `own` must hold at least `ownLinesToRead(standIn)` of the trail's newest lines, or all of them, for the page to be
 * whole.
 *
 * **Example** (A confirm said once)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * import { newestTrail } from "@inventory/access-domain/Activity/ActivityTrail.rules"
 * import { Activity } from "@inventory/kernel/Activity"
 * import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
 *
 * const line = (id: string, at: number) =>
 *   Activity.make({
 *     id: ActivityId.make(id),
 *     organizationId: OrganizationId.make("org_prairie"),
 *     actorId: MemberId.make("mem_dana"),
 *     actorName: "Dana",
 *     action: "ImportedItems",
 *     detail: "",
 *     agent: O.none(),
 *     createdAt: DateTime.makeUnsafe(at)
 *   })
 * const before = ActivityId.make("00000000-0000-4000-8000-000000000001")
 * newestTrail({
 *   own: [line(before, 1)],
 *   model: [line("00000000-0000-4000-8000-000000000002", 2)],
 *   standIn: [before]
 * }).length
 * // => 1
 * ```
 *
 * @see {@link ownLinesToRead} for how many trail lines to fetch before merging
 * @see {@link trailPage} for the maximum number of lines returned after merging
 * @category combinators
 */
export const newestTrail = (input: {
  readonly own: ReadonlyArray<Activity>
  readonly model: ReadonlyArray<Activity>
  readonly standIn: ReadonlyArray<ActivityId>
}): ReadonlyArray<Activity> => {
  const stoodIn = HashSet.fromIterable(input.standIn)
  const kept = A.filter(input.own, (line) => !HashSet.has(stoodIn, line.id))
  return A.take(A.sort(A.appendAll(kept, input.model), newestFirst), trailPage)
}
