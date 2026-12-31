/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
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
const isRowUndo = QueuedCommand.guards.UndoRowStep
const isGroupUndo = QueuedCommand.guards.UndoGroup
const isUndo = QueuedCommand.isAnyOf(["UndoRowStep", "UndoGroup"])

const groupHolds = ({ group, row }: { readonly group: DecideGroup.Command; readonly row: string }) =>
  O.exists(GroupRows.decodeOption(group.rows), (patches) => A.some(patches, (rows) => A.contains(rows, row)))

/**
 * The changes that the queue's saved undos took back. A saved act among them is not what its rows have any more.
 *
 * @category getters
 */
export const takenBackIn = (queue: ReadonlyArray<ReviewActEntry>): HashSet.HashSet<number> => {
  const saved = A.filter(queue, ReviewActEntry.guards.Saved)
  return HashSet.fromIterable(A.flatMap(saved, ({ act }) => (isUndo(act.command) ? [act.command.undo] : [])))
}

/** What a row press names of the row it is made on. An undo names no `saw` and no `asItReads`. */
type RowView = Pick<DecideRow.Command, "saw" | "sawUndone" | "sawGroup" | "covered" | "asItReads">

/**
 * What a saved undo adds to a row press after it: the act it took back, as the last one undone on the row, and a
 * group's undo as the import's last group act.
 */
const viewOverUndo = ({
  view,
  row,
  saved: { act, change }
}: {
  readonly view: RowView
  readonly row: DecideRow.Command["row"]
  readonly saved: ActSaved
}): RowView => {
  const undone = act.command
  if (isRowUndo(undone) && undone.row === row) return Struct.assign(view, { sawUndone: undone.undo })
  return isGroupUndo(undone) && change > view.sawGroup ? Struct.assign(view, { sawGroup: change }) : view
}

/**
 * What a saved press on several rows adds to a row press after it. The model asks every row press for the import's last
 * group, whichever rows that group holds.
 */
const viewOverGroup = ({
  view,
  change,
  isDrawn
}: {
  readonly view: RowView
  readonly change: number
  /** Whether the group holds the row and was not taken back, so the row was drawn as it says. */
  readonly isDrawn: boolean
}): RowView => {
  if (change <= view.sawGroup) return view
  return isDrawn
    ? Struct.assign(view, { sawGroup: change, covered: true, asItReads: false })
    : Struct.assign(view, { sawGroup: change })
}

/** What a saved decision adds to a row press after it: the person saw it on the row, though their review is older. */
const viewOverDecision = ({
  view,
  row,
  isTakenBack,
  saved: { act, change }
}: {
  readonly view: RowView
  readonly row: DecideRow.Command["row"]
  readonly isTakenBack: boolean
  readonly saved: ActSaved
}): RowView => {
  const saved = act.command
  if (isGroup(saved)) return viewOverGroup({ view, change, isDrawn: !isTakenBack && groupHolds({ group: saved, row }) })
  const isSeen = isRow(saved) && saved.row === row && !isTakenBack && change > view.saw
  return isSeen ? Struct.assign(view, { saw: change, covered: false, asItReads: false }) : view
}

/**
 * A row press over the saved acts, in the order they were saved. One that was taken back again leaves the row as it was
 * before it. A group's undo counts only where the group is among the saved acts too: one the review holds is still drawn,
 * so a press after its undo was made on a row that is not covered any more.
 */
const viewOverSaved = ({
  view,
  row,
  saved
}: {
  readonly view: RowView
  readonly row: DecideRow.Command["row"]
  readonly saved: ReadonlyArray<ActSaved>
}): RowView => {
  const takenBack = takenBackIn(saved)
  const changes = HashSet.fromIterable(A.map(saved, ({ change }) => change))
  return A.reduce(saved, view, (current, entry) => {
    const { command } = entry.act
    if (!isUndo(command))
      return viewOverDecision({ view: current, row, saved: entry, isTakenBack: HashSet.has(takenBack, entry.change) })
    return isRowUndo(command) || HashSet.has(changes, command.undo)
      ? viewOverUndo({ view: current, row, saved: entry })
      : current
  })
}

/**
 * Whether a saved act of the queue decided a row this group holds. A group undone names no rows, so it counts as one
 * that did.
 *
 * @category predicates
 */
export const isDecidedSince = ({
  queue,
  group
}: {
  readonly queue: ReadonlyArray<ReviewActEntry>
  readonly group: DecideGroup.Command
}): boolean => {
  const rows = GroupRows.decodeOption(group.rows).pipe(O.toArray, A.flatten, A.flatten)
  return A.some(
    A.filter(queue, ReviewActEntry.guards.Saved),
    ({ act: { command } }) =>
      isGroupUndo(command) ||
      (isGroup(command)
        ? A.some(rows, (row) => groupHolds({ group: command, row }))
        : groupHolds({ group, row: command.row }))
  )
}

/** The change a press names once the saved acts that follow it one by one are counted in. */
const seenOverSaved = ({ seen, saved }: { readonly seen: number; readonly saved: ReadonlyArray<ActSaved> }): number =>
  A.reduce(saved, seen, (reached, { change }) => (change === reached + 1 ? change : reached))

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
}): QueuedCommand => {
  const saved = A.filter(queue, ReviewActEntry.guards.Saved)
  return QueuedCommand.match(command, {
    DecideRow: (row): QueuedCommand => {
      const { saw, sawUndone, sawGroup, covered, asItReads } = viewOverSaved({ view: row, row: row.row, saved })
      return DecideRow.Command.make(Struct.assign(row, { saw, sawUndone, sawGroup, covered, asItReads }))
    },
    UndoRowStep: (undo) => {
      const view = { ...Struct.pick(undo, ["sawUndone", "sawGroup", "covered"]), saw: 0, asItReads: false }
      const { sawUndone, sawGroup, covered } = viewOverSaved({ view, row: undo.row, saved })
      return UndoRowStep.Command.make(Struct.assign(undo, { sawUndone, sawGroup, covered }))
    },
    DecideGroup: (group) =>
      DecideGroup.Command.make(Struct.assign(group, { seen: seenOverSaved({ seen: group.seen, saved }) })),
    UndoGroup: (undo) =>
      UndoGroup.Command.make(Struct.assign(undo, { seen: seenOverSaved({ seen: undo.seen, saved }) }))
  })
}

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
