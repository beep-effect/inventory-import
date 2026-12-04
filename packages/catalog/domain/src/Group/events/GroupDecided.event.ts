/**
 * One event of an act on a group, and what it makes of a group.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { InForce } from "../../values/ActStanding.value.ts"
import { Change } from "../../values/Change.value.ts"
import * as GroupState from "../Group.state.ts"

/**
 * One act on a group of rows was recorded: its rows, what it does to each, and whose it is
 *
 * **Details**
 *
 * It says which rows the act names and what it does to each, as which change of its import, by whom and on which
 * matching. `under` is the last group in force on the import when this one was decided (0 for none), so that taking
 * this one back makes that one the last in force again.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "GroupDecided",
  {
    ...GroupState.act,
    under: Change,
    byName: S.String.pipe(
      absentAsNone({ description: "The group author’s display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  { description: "One act on a group of rows was recorded: its rows, what it does to each, and whose it is" }
) {}

/**
 * What a group is after `GroupDecided`: the act, in force.
 *
 * **Details**
 *
 * Only a group no act was decided for takes it. A group that is already decided is left as it is, so a step decides
 * one group, once.
 *
 * **Example** (Decide an untouched group)
 *
 * ```ts
 * import * as ImportKey from "../../values/ImportKey.id.ts"
 * import * as GroupState from "../Group.state.ts"
 * import * as GroupDecided from "./GroupDecided.event.ts"
 *
 * const decided = GroupDecided.evolve(
 *   GroupState.Untouched.make({}),
 *   GroupDecided.Event.make({
 *     importId: ImportKey.ImportKey.make("imp-1"),
 *     organizationId: "org-1",
 *     change: 5,
 *     by: "ana",
 *     step: "s-4",
 *     patch: '{"brand":"Acme"}',
 *     rows: '["row-1","row-2"]',
 *     count: 2,
 *     madeOn: 1,
 *     label: "Fill brand",
 *     under: 0
 *   })
 * )
 *
 * GroupState.guards.Decided(decided) && decided.standing.kind // => "InForce"
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Group/events/GroupDecided.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(e)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (e: Event): (s: GroupState.State) => GroupState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Group/events/GroupDecided.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(s, e)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: GroupState.State, e: Event): GroupState.State
} = dual(2, (s: GroupState.State, e: Event): GroupState.State =>
  GroupState.guards.Untouched(s)
    ? GroupState.Decided.make({
        importId: e.importId,
        organizationId: e.organizationId,
        change: e.change,
        by: e.by,
        step: e.step,
        patch: e.patch,
        rows: e.rows,
        count: e.count,
        madeOn: e.madeOn,
        label: e.label,
        // Written, not left to the default: the prover reads a field only as the evolve writes it.
        standing: InForce.make({}),
        under: e.under
      })
    : s
)
