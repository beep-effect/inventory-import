/**
 * Count the lines of one thread, from what is known of its files where that is enough and else from the files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"

import { readPieces } from "./CaptureFile.task.ts"
import type { CountedLines, LinesIn, NamedLine } from "./LinesOnce.rules.ts"
import { countedOnce, readingsOf } from "./LinesOnce.rules.ts"
import type { Shown } from "./ThreadSigns.rules.ts"
import { linesThatRan } from "./ThreadSigns.rules.ts"

/**
 * A file of a thread, with the lines that it was found to hold
 *
 * @category models
 */
export interface FileRan {
  readonly session: string
  readonly file: string
  readonly ran: Shown["ran"]
}

/**
 * What one session showed of where it ran.
 *
 * @category constructors
 */
export const readingOf = ({ session, ran }: Pick<FileRan, "session" | "ran">): ReadonlyArray<LinesIn> =>
  A.map(ran, (one) => ({ session, ...one }))

/** The lines of a file that ran in a folder, each with its name, or nothing where it cannot be read again. */
const namedIn = ({
  session,
  file
}: FileRan): Effect.Effect<O.Option<ReadonlyArray<NamedLine>>, never, FileSystem.FileSystem> =>
  readPieces(file).pipe(
    Stream.map((lines) => A.map(linesThatRan(lines), (line): NamedLine => ({ ...line, file, session }))),
    Stream.runCollect,
    Effect.map(A.flatten),
    Effect.option
  )

/**
 * Count the different lines of a thread, by session and folder.
 *
 * **Details**
 *
 * Most threads are settled by how many lines each file holds, whichever of them are the same. The files are read again
 * only where that leaves open whose the thread is.
 *
 * @see {@link countedOnce} for what counts of lines that may be the same
 * @category programs
 */
export const countLines = Effect.fn("LinesOnce.countLines")(function* (thread: {
  readonly files: ReadonlyArray<FileRan>
  /** What files showed that are gone. */
  readonly lost: ReadonlyArray<ReadonlyArray<LinesIn>>
  /** Whether it is the same person's however many of the lines are copies. */
  readonly isSettled: (counted: ReadonlyArray<CountedLines>) => boolean
}): Effect.fn.Return<ReadonlyArray<CountedLines>, never, FileSystem.FileSystem> {
  const { files, lost, isSettled } = thread
  const byFile = countedOnce([...A.map(files, readingOf), ...lost])
  if (isSettled(byFile)) return byFile
  const read = yield* Effect.forEach(files, (one) => Effect.map(namedIn(one), (named) => ({ one, named })), {
    concurrency: 4
  })
  const unread = A.flatMap(read, ({ one, named }) => (O.isNone(named) ? [readingOf(one)] : []))
  const lines = A.flatMap(read, ({ named }) => named.pipe(O.toArray, A.flatten))
  return countedOnce([...readingsOf(lines), ...unread, ...lost])
})
