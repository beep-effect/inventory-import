/**
 * Which refused decisions of a row its line shows, and which of them go when the person settles that line.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { Step } from "@inventory/catalog-domain/values/Step.value"

import { QueuedCommand } from "./values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"
import { ReviewActEntry } from "./values/ReviewActEntry.value.ts"

type Queue = ReadonlyArray<ReviewActEntry>

/**
 * Whether a queued command decides one row.
 *
 * @category predicates
 */
export const isRow = QueuedCommand.guards.DecideRow

/** The row a queued act decides, when it decides one. */
const rowOf = ({ command }: QueuedReviewAct): O.Option<string> => (isRow(command) ? O.some(command.row) : O.none())

/**
 * The unsaved acts another act is settling. They stay on disk until its receipt releases those exact command ids.
 *
 * @category getters
 */
export const settlingIds = (queue: Queue) =>
  pipe(
    queue,
    A.map(({ act }) => act.settles),
    A.getSomes,
    A.flatten,
    HashSet.fromIterable
  )

/**
 * The steps of these decisions and of every unsaved decision they were made over.
 *
 * @category getters
 */
export const stepsHeldBy = (entries: Queue): ReadonlyArray<Step> =>
  A.dedupe(A.flatMap(entries, ({ act }) => pipe(O.toArray(act.over), A.flatten, A.append(act.command.step))))

/**
 * A press on a row, with the row's unsaved decisions it was made over.
 *
 * **Details**
 *
 * The review draws a row with its decisions that still wait for an answer, so the press holds them. It draws none that
 * was refused, so the press holds none of those, and settling it must not settle them.
 *
 * @category combinators
 */
export const madeOver = ({ act, queue }: { readonly act: QueuedReviewAct; readonly queue: Queue }): QueuedReviewAct => {
  if (!isRow(act.command)) return act
  const under = A.filter(queue, (entry) => !ReviewActEntry.isRefused(entry) && Eq.equals(rowOf(entry.act), rowOf(act)))
  return A.isReadonlyArrayEmpty(under)
    ? act
    : QueuedReviewAct.make(Struct.assign(act, { over: O.some(stepsHeldBy(under)) }))
}

/**
 * An act sent again with what a newer read changed of its command. It stays the same decision, made over the same ones.
 *
 * @category combinators
 */
export const sentAgainAs = ({
  act,
  again
}: {
  readonly act: QueuedReviewAct
  readonly again: QueuedReviewAct
}): QueuedReviewAct => QueuedReviewAct.make(Struct.assign(act, { commandId: again.commandId, command: again.command }))

/**
 * The refused row decisions the lines above the review show, in the order they were made.
 *
 * **Details**
 *
 * A decision that a newer refused one holds is never shown. Of the others a tab made on one row, only the newest is
 * shown: the next has the line once that one is settled. A row with a decision being settled has no line until the
 * answer is there.
 *
 * @category getters
 */
export const refusedRowsShown = ({ queue, tab }: { readonly queue: Queue; readonly tab: O.Option<string> }): Queue => {
  const refused = A.filter(queue, (entry) => ReviewActEntry.isRefused(entry) && isRow(entry.act.command))
  const settling = settlingIds(queue)
  const settled = A.filter(refused, ({ act }) => HashSet.has(settling, act.commandId))
  const held = pipe(
    refused,
    A.map(({ act }) => act.over),
    A.getSomes,
    A.flatten,
    HashSet.fromIterable
  )
  const originOf = ({ originTab }: QueuedReviewAct) => O.orElse(originTab, () => tab)
  return pipe(
    refused,
    A.filter(
      ({ act }) =>
        !HashSet.has(held, act.command.step) && !A.some(settled, (other) => Eq.equals(rowOf(other.act), rowOf(act)))
    ),
    A.reverse,
    A.dedupeWith(
      (newer, older) =>
        Eq.equals(rowOf(newer.act), rowOf(older.act)) && Eq.equals(originOf(newer.act), originOf(older.act))
    ),
    A.reverse
  )
}

/**
 * The refused decisions of a row that are among these steps.
 *
 * @category getters
 */
export const refusedWithin = ({
  queue,
  row,
  steps
}: {
  readonly queue: Queue
  readonly row: string
  readonly steps: ReadonlyArray<Step>
}): Queue =>
  A.filter(
    queue,
    (entry) =>
      ReviewActEntry.isRefused(entry) && O.contains(rowOf(entry.act), row) && A.contains(steps, entry.act.command.step)
  )

/**
 * The refused decisions that a saved one says again, with those they were made over.
 *
 * **Details**
 *
 * The person decided the row again as they had before, and that is saved, so there is nothing left to ask about them.
 *
 * @category getters
 */
export const refusedSaidAgain = ({ act, queue }: { readonly act: QueuedReviewAct; readonly queue: Queue }): Queue => {
  const { command } = act
  if (!isRow(command)) return []
  const decision = FlagsText.decodeOption(command.flags)
  const same = A.filter(
    queue,
    (entry) =>
      ReviewActEntry.isRefused(entry) &&
      isRow(entry.act.command) &&
      entry.act.command.row === command.row &&
      Eq.equals(FlagsText.decodeOption(entry.act.command.flags), decision)
  )
  return refusedWithin({ queue, row: command.row, steps: stepsHeldBy(same) })
}
