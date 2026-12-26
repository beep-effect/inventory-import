/**
 * How the stored ranges of one file are laid end to end, and what a person is told of the result.
 *
 * **Gotchas**
 *
 * The one thing not to break: a file is called the same as its original only when nothing of it was missing, unreadable
 * or stored twice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import type { Segment } from "@beep/agent-record-model/Evidence"
import { Cursor } from "@beep/agent-record-model/Evidence"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RestoreProblem } from "./RestoreProblem.rules.ts"

/** One opened range of a file. */
interface Opened {
  readonly segment: Segment
  readonly bytes: O.Option<Uint8Array>
}

/**
 * One stretch of a file's text, and where the original holds it: a range, or nothing when the file was stored whole.
 *
 * @category models
 */
export interface Stretch {
  readonly bytes: Uint8Array
  readonly range: O.Option<{ readonly from: number; readonly to: number }>
}

/**
 * The text of one file as the store holds it, in order, and what is wrong with it
 *
 * @category models
 */
export interface LaidOut {
  readonly stretches: ReadonlyArray<Stretch>
  /** How many bytes of the original no range holds, before the last one that is stored. */
  readonly missing: number
  /** How many ranges begin before the one in front of them ends, so that some lines stand twice. */
  readonly doubled: number
  /** How many ranges are of a different file that once was at this path: inside another, or beside a whole reading. */
  readonly leftOut: number
  /** How many ranges are stored and cannot be opened. */
  readonly unopened: number
  /** The offset in the original that the ranges reach. It is 0 for a file that was stored whole. */
  readonly reach: number
  /** When a file that was stored whole was last read with this text. */
  readonly wholeAt: O.Option<DateTime.Utc>
}

/** Why a restored file says nothing of its original. */
const NotCompared = LiteralKit(["NoOriginal", "OtherMachine", "NoName", "Unreadable", "Rewritten"])

/**
 * Why a restored file was not compared with an original.
 *
 * @category models
 */
export type NotCompared = typeof NotCompared.Type

/**
 * What a comparison with the original found.
 *
 * @category models
 */
export interface Compared {
  /** How many ranges are not the original's text with its secrets replaced. */
  readonly different: number
  /** How many bytes the original holds after the last stored range. */
  readonly later: number
}

/**
 * One file that was written back
 *
 * @category models
 */
export interface RestoredFile extends Omit<LaidOut, "stretches" | "reach" | "wholeAt"> {
  /** Where it was written. */
  readonly written: string
  /** What the comparison found, or why there was none. */
  readonly compared: Result.Result<Compared, NotCompared>
}

/**
 * What came back of a session, and what could not be read of the store meanwhile
 *
 * @category models
 */
export interface Restored {
  readonly files: ReadonlyArray<RestoredFile>
  readonly problems: ReadonlyArray<RestoreProblem>
}

/** The newest reading of a file that was stored whole each time it changed. */
const newestWhole = (parts: ReadonlyArray<Opened>): O.Option<Opened> =>
  A.last(
    A.sort(
      parts,
      Order.mapInput(DateTime.Order, ({ segment }: Opened) => segment.capturedAt)
    )
  )

/**
 * Lay the stored ranges of one file end to end, in the order of the original.
 *
 * **Details**
 *
 * A transcript is stored in ranges as it grows. A file that is rewritten is stored whole each time, and its newest
 * reading is the one given back. Ranges beside such a reading are of another file, so they are counted as left out.
 *
 * **Gotchas**
 *
 * Two ranges that cross are both kept, because the offsets are the original's and the text is not: a replaced secret has
 * another length, so nothing says where to cut. The lines they share then stand twice.
 *
 * @category converting
 */
export const layOut = (parts: ReadonlyArray<Opened>): LaidOut => {
  const ranges = A.flatMap(parts, ({ segment, bytes }) =>
    Cursor.guards.Bytes(segment.cursor) && O.isSome(bytes)
      ? [{ bytes: bytes.value, from: segment.cursor.from, to: segment.cursor.to }]
      : []
  )
  type Range = (typeof ranges)[number]
  // The widest of those that begin at one place comes first.
  const ordered = A.sort(
    ranges,
    Order.combineAll([
      Order.mapInput(Num.Order, ({ from }: Range) => from),
      Order.flip(Order.mapInput(Num.Order, ({ to }: Range) => to))
    ])
  )
  const unopened = A.countBy(parts, ({ bytes }) => O.isNone(bytes))
  const nothing: LaidOut = {
    stretches: A.empty<Stretch>(),
    missing: 0,
    doubled: 0,
    leftOut: 0,
    unopened,
    reach: 0,
    wholeAt: O.none()
  }
  const whole = newestWhole(A.filter(parts, ({ segment }) => Cursor.guards.Whole(segment.cursor)))
  if (O.isSome(whole))
    return {
      ...nothing,
      leftOut: ranges.length,
      wholeAt: O.some(whole.value.segment.capturedAt),
      stretches: whole.value.bytes.pipe(
        O.map((bytes) => ({ bytes, range: O.none() })),
        O.toArray
      )
    }
  return A.reduce(ordered, nothing, (laid, { bytes, from, to }) =>
    // The opener keeps one reading of a range, so one inside another is of a file that was replaced at that path.
    to <= laid.reach
      ? { ...laid, leftOut: laid.leftOut + 1 }
      : {
          ...laid,
          stretches: A.append(laid.stretches, { bytes, range: O.some({ from, to }) }),
          missing: laid.missing + Num.max(from - laid.reach, 0),
          doubled: laid.doubled + (from < laid.reach ? 1 : 0),
          reach: to
        }
  )
}

/** A count worth a word. */
const someOf = (count: number): O.Option<number> => O.liftPredicate(count, Num.isGreaterThan(0))

/** Whether all that the store holds of a file was written back, once and in one piece. */
const isWhole = (file: RestoredFile): boolean =>
  file.missing === 0 && file.doubled === 0 && file.leftOut === 0 && file.unopened === 0

/** Whether all of a file was written back, and nothing here can say whether it is right. */
const isUncompared = (file: RestoredFile): boolean => isWhole(file) && Result.isFailure(file.compared)

/** Whether a restored file is known to be the original with its secrets replaced, as far as it was captured. */
const isSame = (file: RestoredFile): boolean =>
  isWhole(file) && Result.isSuccess(file.compared) && file.compared.success.different === 0

/** Why a file was not compared, as a person reads it. */
const whyNot = (reason: NotCompared): string =>
  NotCompared.match(reason, {
    NoOriginal: () => "not compared, the original is not on this machine",
    OtherMachine: () => "not compared, it was captured on another machine",
    NoName: () => "not compared, this machine has no enrollment that gives its name",
    Unreadable: () => "not compared, the original could not be read",
    Rewritten: () => "not compared, the original was written again after it was captured"
  })

/** What a comparison found that is worth knowing. */
const foundIn = ({ different, later }: Compared): ReadonlyArray<string> =>
  A.getSomes([
    O.map(someOf(different), (count) => `ranges that differ from the original with its secrets replaced: ${count}`),
    O.map(someOf(later), (count) => `bytes written since it was captured: ${count}`)
  ])

/** What is wrong with a restored file, or worth knowing of it, each as its own words. */
const notesOn = (file: RestoredFile): ReadonlyArray<string> => [
  ...A.getSomes([
    O.map(someOf(file.unopened), (count) => `stored ranges that cannot be opened: ${count}`),
    O.map(someOf(file.missing), (count) => `bytes of the original that no range holds: ${count}`),
    O.map(someOf(file.doubled), (count) => `ranges that repeat lines of the one before: ${count}`),
    O.map(someOf(file.leftOut), (count) => `ranges of another file at the same path, left out: ${count}`)
  ]),
  ...Result.match(file.compared, { onFailure: (reason) => [whyNot(reason)], onSuccess: foundIn })
]

/**
 * What a person is told of a restored session: one line with the counts, which add up, then one for each file with
 * something to say about it, then one for each thing that could not be read of the store.
 *
 * @category formatting
 */
export const restoredLines = ({
  files,
  problems,
  to
}: Restored & {
  readonly to: string
}): ReadonlyArray<string> => {
  const same = A.countBy(files, isSame)
  const alone = A.countBy(files, isUncompared)
  return [
    `Restored to ${to}. Files: ${files.length}. The same as the original with its secrets replaced: ${same}. ` +
      `Not compared: ${alone}. Different or not whole: ${files.length - same - alone}.`,
    ...A.flatMap(files, (file) =>
      A.match(notesOn(file), {
        onEmpty: () => [],
        onNonEmpty: (notes) => [`${file.written}: ${A.join(notes, "; ")}`]
      })
    ),
    ...A.map(problems, ({ words }) => words)
  ]
}

/**
 * Whether anything of a restored session is missing, repeated or not what the original says, or may be missing.
 *
 * **Details**
 *
 * A file that could not be compared is no fault. The lines say why. What could not be read of the store is one only where
 * it may hold more of the session.
 *
 * @see {@link restoredLines} for what is said of each
 * @category predicates
 */
export const hasFault = ({ files, problems }: Restored): boolean =>
  A.some(files, (file) => !isSame(file) && !isUncompared(file)) || A.some(problems, ({ mayHoldMore }) => mayHoldMore)
