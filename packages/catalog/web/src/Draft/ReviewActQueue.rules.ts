/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import type { RequestId } from "@inventory/kernel/Ids"

import { QueuedCommand } from "./values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"
import { ActSaved, ActSent, ActWaiting, ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { ReviewActSend } from "./values/ReviewActSend.value.ts"

const isRow = QueuedCommand.guards.DecideRow
const targetsRow = QueuedCommand.isAnyOf(["DecideRow", "UndoRowStep"])
const pending = ReviewActEntry.isAnyOf(["Waiting", "Sent"])
const sameRowView = Equivalence.Struct({
  opening: Equivalence.Number,
  madeOn: Equivalence.Number,
  saw: Equivalence.Number,
  sawUndone: Equivalence.Number,
  sawGroup: Equivalence.Number
})

const isGroup = QueuedCommand.guards.DecideGroup

const groupHolds = ({ group, row }: { readonly group: DecideGroup.Command; readonly row: DecideRow.Command["row"] }) =>
  O.exists(GroupRows.decodeOption(group.rows), (patches) => A.some(patches, (rows) => A.contains(rows, row)))

/** A row press over one saved act: the person saw that act on the row, though the review they pressed on is older. */
const rowOverSaved = ({
  command,
  saved: { act, change }
}: {
  readonly command: DecideRow.Command
  readonly saved: ActSaved
}): DecideRow.Command => {
  const saved = act.command
  if (isRow(saved) && saved.row === command.row && change > command.saw)
    return DecideRow.Command.make(Struct.assign(command, { saw: change, covered: false, asItReads: false }))
  if (!isGroup(saved) || change <= command.sawGroup) return command
  // The model asks every row press for the import's last group, whichever rows that group holds.
  return groupHolds({ group: saved, row: command.row })
    ? DecideRow.Command.make(Struct.assign(command, { sawGroup: change, covered: true, asItReads: false }))
    : DecideRow.Command.make(Struct.assign(command, { sawGroup: change }))
}

/**
 * A press made while acts are saved and not read back carries what they recorded, else the model refuses it for the
 * person's own act. A group press names every change its sender has: only a saved act that is the very next one is known
 * to be the only thing between.
 */
const overSaved = ({
  queue,
  command
}: {
  readonly queue: ReadonlyArray<ReviewActEntry>
  readonly command: QueuedCommand
}): QueuedCommand =>
  A.reduce(A.filter(queue, ReviewActEntry.guards.Saved), command, (current, saved): QueuedCommand => {
    const seenNext = (seen: number) => (saved.change === seen + 1 ? saved.change : seen)
    return QueuedCommand.match(current, {
      DecideRow: (row) => rowOverSaved({ command: row, saved }),
      DecideGroup: (group) => DecideGroup.Command.make(Struct.assign(group, { seen: seenNext(group.seen) })),
      UndoGroup: (undo) => UndoGroup.Command.make(Struct.assign(undo, { seen: seenNext(undo.seen) })),
      UndoRowStep: (undo) => undo
    })
  })

/**
 * Link a new row press to the pending press it follows on the same view of that row.
 *
 * **Details**
 *
 * A press over acts that are saved and not read back yet first takes in the changes they recorded.
 *
 * @category constructors
 */
export const waitingReviewPress: {
  /**
   * Data-last. Supply the new press before passing in the queue.
   *
   * **Example** (Queueing the first press on a row)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { waitingReviewPress } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { RequestId } from "@inventory/kernel/Ids"
   *
   * const act = QueuedReviewAct.make({
   *   commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
   *   command: DecideRow.Command.make({
   *     importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"), row: RowId.make("row-2"),
   *     step: "accept-sku", label: "Accept SKU", notice: "", flags: '{"accepted":["sku"]}',
   *     opening: 0, madeOn: 1, saw: 0, sawUndone: 0, sawGroup: 0, covered: false, asItReads: false
   *   })
   * })
   * O.isNone(pipe([], waitingReviewPress(act)).follows)
   * // => true
   * ```
   */
  (act: QueuedReviewAct): (queue: ReadonlyArray<ReviewActEntry>) => ActWaiting
  /**
   * Data-first. Supply the queue followed by the new press.
   *
   * **Example** (Linking a second press to the first send)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { waitingReviewPress } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
   * import { RequestId } from "@inventory/kernel/Ids"
   *
   * const act = QueuedReviewAct.make({
   *   commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
   *   command: DecideRow.Command.make({
   *     importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"), row: RowId.make("row-2"),
   *     step: "accept-sku", label: "Accept SKU", notice: "", flags: '{"accepted":["sku"]}',
   *     opening: 0, madeOn: 1, saw: 0, sawUndone: 0, sawGroup: 0, covered: false, asItReads: false
   *   })
   * })
   * const next = QueuedReviewAct.make({ ...act, commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62") })
   * const waiting = waitingReviewPress([ActSent.make({ act })], next)
   * O.contains(waiting.follows, act.commandId)
   * // => true
   * ```
   */
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct): ActWaiting
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, pressed: QueuedReviewAct): ActWaiting => {
  const command = overSaved({ queue, command: pressed.command })
  const act = QueuedReviewAct.make(Struct.assign(pressed, { command }))
  if (!isRow(command) || O.isSome(command.redoes)) return ActWaiting.make({ act })
  // A group command or an undo on this row breaks the sequence. Other rows can progress independently.
  const prior = A.findLast(queue, ({ act: { command: other } }) =>
    targetsRow(other) ? other.row === command.row : true
  )
  const follows = O.flatMap(prior, (entry) => {
    const previous = entry.act.command
    return pending(entry) && isRow(previous) && sameRowView(previous, command) ? O.some(entry.act.commandId) : O.none()
  })
  return ActWaiting.make({ act, follows })
})

/**
 * Claim the oldest waiting act only when this tab has no send in flight.
 *
 * @category combinators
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
 * Mark the act as saved in its place and pass its row change on to the waiting presses that explicitly followed it.
 *
 * **Details**
 *
 * An act that changed nothing stays as well, with the change 0. The server may have answered so because a colleague had
 * decided the same, which the review it was made on does not show yet.
 *
 * @category combinators
 */
export const applyReviewReceipt: {
  /**
   * Data-last. Supply the acknowledged press and its recorded change before the queue.
   *
   * **Example** (Keeping a saved act until a review holds it)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { applyReviewReceipt } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
   * import { RequestId } from "@inventory/kernel/Ids"
   *
   * const act = QueuedReviewAct.make({
   *   commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
   *   command: DecideRow.Command.make({
   *     importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"), row: RowId.make("row-2"),
   *     step: "accept-sku", label: "Accept SKU", notice: "", flags: '{"accepted":["sku"]}',
   *     opening: 0, madeOn: 1, saw: 0, sawUndone: 0, sawGroup: 0, covered: false, asItReads: false
   *   })
   * })
   * pipe([ActSent.make({ act })], applyReviewReceipt(act, 4), A.map((entry) => entry.state))
   * // => ["Saved"]
   * ```
   */
  (act: QueuedReviewAct, change: number): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  /**
   * Data-first. Supply the queue, the acknowledged press and its recorded change.
   *
   * **Example** (Advancing the linked press to the acknowledged row version)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import { applyReviewReceipt, waitingReviewPress } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
   * import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
   * import { ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
   * import { RequestId } from "@inventory/kernel/Ids"
   *
   * const act = QueuedReviewAct.make({
   *   commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
   *   command: DecideRow.Command.make({
   *     importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"), row: RowId.make("row-2"),
   *     step: "accept-sku", label: "Accept SKU", notice: "", flags: '{"accepted":["sku"]}',
   *     opening: 0, madeOn: 1, saw: 0, sawUndone: 0, sawGroup: 0, covered: false, asItReads: false
   *   })
   * })
   * const next = QueuedReviewAct.make({ ...act, commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62") })
   * const sent = ActSent.make({ act })
   * const waiting = waitingReviewPress([sent], next)
   * const [, remaining] = applyReviewReceipt([sent, waiting], act, 4)
   * const command = remaining?.act.command
   * command?._tag === "DecideRow" && command.saw === 4
   * // => true
   * ```
   */
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct, change: number): ReadonlyArray<ReviewActEntry>
} = dual(
  3,
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct, change: number): ReadonlyArray<ReviewActEntry> => {
    const remaining = A.map(queue, (entry) =>
      ReviewActEntry.guards.Sent(entry) && entry.act.commandId === act.commandId
        ? ActSaved.make({ act: entry.act, change })
        : entry
    )
    if (!isRow(act.command)) return remaining
    // A no-op records zero. It can still pass on the change an earlier press in this sequence recorded.
    const saw = Math.max(change, act.command.saw)
    return A.map(remaining, (entry) => {
      if (!ReviewActEntry.guards.Waiting(entry) || !O.contains(entry.follows, act.commandId)) return entry
      const { command } = entry.act
      if (!isRow(command) || saw <= command.saw) return ActWaiting.make({ act: entry.act })
      return ActWaiting.make({
        act: QueuedReviewAct.make(
          Struct.assign(entry.act, {
            command: DecideRow.Command.make(Struct.assign(command, { saw, covered: false, asItReads: false }))
          })
        )
      })
    })
  }
)

/**
 * Whether an entry is a saved act the server answered with no change of its own. No review's number tells that it holds
 * such an act: only one asked for after the answer does.
 *
 * @category predicates
 */
export const changedNothing = (entry: ReviewActEntry): entry is ActSaved =>
  ReviewActEntry.guards.Saved(entry) && entry.change === 0

/**
 * Whether an entry is a saved act that a review at this change holds, so the queue need not draw it any more. Never one
 * that changed nothing (`changedNothing`).
 *
 * @category predicates
 */
export const isReadBack =
  (reached: number) =>
  (entry: ReviewActEntry): boolean =>
    ReviewActEntry.guards.Saved(entry) && entry.change > 0 && entry.change <= reached

/**
 * On reload any send can have landed. Requeue it in place with its unchanged command id.
 *
 * @category combinators
 */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) => (ReviewActEntry.guards.Sent(entry) ? ActWaiting.make({ act: entry.act }) : entry))
