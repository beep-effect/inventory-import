/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RequestId } from "@inventory/kernel/Ids"

import { ActSent, ActWaiting, ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { ReviewActSend } from "./values/ReviewActSend.value.ts"

/**
 * Claim the oldest waiting act only when this tab has no send in flight.
 *
 * @category getters
 */
export const sendNextAct = (queue: ReadonlyArray<ReviewActEntry>): O.Option<ReviewActSend> => {
  if (A.some(queue, ReviewActEntry.guards.Sent)) return O.none()
  return O.map(A.findFirst(queue, ReviewActEntry.guards.Waiting), ({ act }) =>
    ReviewActSend.make({
      act,
      queue: A.map(queue, (entry) => (entry.act.commandId === act.commandId ? ActSent.make({ act: entry.act }) : entry))
    })
  )
}

/**
 * Remove the sent act only when its own receipt arrives. Refusals are settled separately.
 *
 * @category combinators
 */
export const acknowledgeAct: {
  /**
   * Data-last. Preserving a sent command when another request is acknowledged.
   *
   * **Example** (Preserving a sent command when another request is acknowledged)
   *
   * ```ts
   * import { acknowledgeAct } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { RequestId } from "@inventory/kernel/Ids"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
   * import * as O from "effect/Option"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
   * const firstId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
   * const press = {
   *   importId,
   *   row: RowId.make("row-2"),
   *   step: "leave-row-2-out",
   *   opening: 0,
   *   sawGroup: 0,
   *   covered: false,
   *   asItReads: false,
   *   saw: 0,
   *   sawUndone: 0,
   *   flags: '{"out":true}',
   *   madeOn: 0,
   *   label: "Leave out row 2",
   *   redoes: O.none(),
   *   notice: ""
   * }
   * const act = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
   *
   * const other = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")
   * acknowledgeAct(other)([ActSent.make({ act })]).length // => 1
   * ```
   */
  (commandId: RequestId): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  /**
   * Data-first. Removing the sent command named by a reply.
   *
   * **Example** (Removing the sent command named by a reply)
   *
   * ```ts
   * import { acknowledgeAct } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { RequestId } from "@inventory/kernel/Ids"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
   * import * as O from "effect/Option"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
   * const firstId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
   * const press = {
   *   importId,
   *   row: RowId.make("row-2"),
   *   step: "leave-row-2-out",
   *   opening: 0,
   *   sawGroup: 0,
   *   covered: false,
   *   asItReads: false,
   *   saw: 0,
   *   sawUndone: 0,
   *   flags: '{"out":true}',
   *   madeOn: 0,
   *   label: "Leave out row 2",
   *   redoes: O.none(),
   *   notice: ""
   * }
   * const act = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
   *
   * acknowledgeAct([ActSent.make({ act })], firstId) // => []
   * ```
   */
  (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry>
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry> =>
  A.filter(queue, (entry) => !ReviewActEntry.guards.Sent(entry) || entry.act.commandId !== commandId)
)

/**
 * On reload any send can have landed. Requeue it in place with its unchanged command id.
 *
 * @category combinators
 */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) => (ReviewActEntry.guards.Sent(entry) ? ActWaiting.make({ act: entry.act }) : entry))
