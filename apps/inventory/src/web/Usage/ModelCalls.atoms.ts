/**
 * The admin's live count of the day's model calls: the organization's `AllowanceToday`, followed through the usage
 * model's member Api, and today's UTC day, read again each minute. The one thing a reader must not break: used and
 * left are worked out against today's UTC day, never the view's, since the view keeps the day before's count until the
 * first call of a new day.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { dayOf } from "@inventory/usage-domain/Allowance/Allowance.state"

import { usageAtoms } from "@/Runtime/Models.runtime"

/**
 * One organization's count of the day's model calls, followed live: none until its first call, then the day of the
 * last call and how many that day took, each change as the view applies it.
 *
 * **Details**
 *
 * The watch is the member's own (`usageAtoms.watched`): closed when the page's member changes, opened again by itself
 * after a failure that may pass. A read the session refuses ends the watch with that refusal.
 *
 * @category getters
 */
export const allowanceTodayOf = usageAtoms.watched((usage, organizationId: OrganizationId) =>
  usage.AllowanceToday.watch(organizationId).pipe(Stream.map((snapshot) => O.fromNullOr(snapshot.state)))
)

/**
 * Today's UTC day, as the allowance counts days, read again each minute so a page left open past midnight UTC reads
 * the new day's forty before any call is taken.
 *
 * @category constants
 */
export const today = Atom.make(Effect.map(DateTime.now, dayOf)).pipe(Atom.withRefresh(Duration.minutes(1)))
