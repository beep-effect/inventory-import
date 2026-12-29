/**
 * Whether a group decision that was refused can be sent again as it was made, from what the import has recorded since
 * the person decided it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { matchingOf } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import type * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type { RequestId } from "@inventory/kernel/Ids"

import { decodeGroupRows, importActs } from "./ReviewHistoryAct.rules.ts"
import type { ReviewRead } from "./ReviewPressAct.rules.ts"
import { SinceDecided } from "./values/SinceDecided.value.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

/** The import moved on in a way that names no row of the group. */
const movedAtLarge: O.Option<ReadonlyArray<string>> = O.some([])

/**
 * What these acts of the import did: who took each, the rows they touched, and how many of them tell their rows. A
 * group act tells its rows only while the group's decision is among the acts.
 */
const actsTold = Effect.fnUntraced(function* (
  acts: ReadonlyArray<Stream.Success<ReturnType<typeof importActs>>>
): Effect.fn.Return<
  { readonly actors: ReadonlyArray<string>; readonly rows: ReadonlyArray<string>; readonly told: number },
  S.SchemaError
> {
  const groups = A.filter(acts, GroupDecided.Event.is)
  const rowActs = A.filter(acts, ActCounted.Event.is)
  const groupActs = A.filter(acts, GroupCounted.Event.is)
  const decided = A.filterMap(
    groupActs,
    Filter.fromPredicateOption((act) => A.findFirst(groups, (group) => group.step === act.step))
  )
  const grouped = yield* Effect.forEach(decided, (group) => decodeGroupRows(group.rows), { concurrency: 1 })
  return {
    actors: A.appendAll(
      A.map(rowActs, (act) => act.actor),
      A.map(groupActs, (act) => act.by)
    ),
    rows: A.appendAll(
      A.map(rowActs, (act) => act.row),
      A.flatten(A.flatten(grouped))
    ),
    told: rowActs.length + decided.length
  }
})

/**
 * What keeps a refused group decision from being saved as it was made: none when nothing does, otherwise the group's
 * rows that changed since, with no row when the change was not on one of them or cannot be told.
 *
 * **Details**
 *
 * Only the member's own saves on rows outside the group leave the decision as good as it was. Another person's act, a
 * confirm, a column matched again or a change that is not in the import's record yet asks for a look first, which is
 * what the model does when it refuses a group from a screen behind it.
 *
 * @category programs
 */
export const groupMovedSince = Effect.fnUntraced(function* ({
  client,
  command,
  me,
  read
}: {
  readonly client: Client
  readonly command: DecideGroup.Command
  readonly me: string
  readonly read: ReviewRead
}): Effect.fn.Return<
  O.Option<ReadonlyArray<string>>,
  Effect.Error<ReturnType<Client["ImportActs"]["list"]>> | S.SchemaError
> {
  const { importId, seen } = command
  const last = read.place.change
  if (read.opening !== command.opening || matchingOf(read) !== command.madeOn) return movedAtLarge
  if (last === seen) return O.none()
  const since = importActs({ client, importId, where: { change: { gt: seen, lte: last } } })
  const { actors, rows, told } = yield* since.pipe(Stream.runCollect, Effect.flatMap(actsTold))
  const own = yield* decodeGroupRows(command.rows)
  const changed = A.intersection(A.dedupe(A.flatten(own)), rows)
  const onlyMine = told === last - seen && A.every(actors, (actor) => actor === me)
  return onlyMine && A.isReadonlyArrayEmpty(changed) ? O.none() : O.some(changed)
})

/**
 * What a check of refused group decisions says of one of them. Nothing moved only where the check finished and says so:
 * a check that runs again, failed, or has not reached the decision yet says that instead. Rows it once found changed
 * stay changed.
 *
 * @category getters
 */
export const sinceDecidedOf = ({
  check,
  commandId
}: {
  readonly check: AsyncResult.AsyncResult<HashMap.HashMap<RequestId, O.Option<ReadonlyArray<string>>>, unknown>
  readonly commandId: RequestId
}): SinceDecided => {
  const found = O.flatMap(AsyncResult.value(check), HashMap.get(commandId))
  const moved = O.flatten(found)
  if (O.isSome(moved)) return SinceDecided.cases.Moved.make({ rows: moved.value })
  if (check.waiting) return SinceDecided.cases.Checking.make({})
  if (AsyncResult.isFailure(check)) return SinceDecided.cases.Unread.make({})
  return O.isSome(found) ? SinceDecided.cases.Unmoved.make({}) : SinceDecided.cases.Checking.make({})
}
