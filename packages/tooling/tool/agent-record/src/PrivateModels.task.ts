/**
 * What a transcript shows of a private model: whether one ran in it, or after some offset in it, and whose words it holds.
 *
 * **Details**
 *
 * The one thing not to break: a file that names no model gives nothing, and not that it is an ordinary one.
 *
 * @see {@link runsPrivately} for the same of some lines
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { UnknownValue } from "@beep/schema/Wire"

import { readPieces, readPiecesFrom } from "./CaptureFile.task.ts"
import type { Beginning } from "./ClaudeLine.schema.ts"
import { SignLine } from "./ClaudeLine.schema.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { runsPrivately } from "./PrivateModels.rules.ts"
import { beginningOf } from "./ThreadSigns.rules.ts"

/**
 * What one transcript shows of whether its session may be kept
 *
 * @category models
 */
export interface Looked {
  /** Whether a private model ran in it, or nothing where it names no model. */
  readonly isPrivate: O.Option<boolean>
  /** The other sessions whose words it holds, by what its own lines say. */
  readonly holds: ReadonlyArray<string>
  /** The marks of the compactions made in it. */
  readonly marks: ReadonlyArray<string>
  /** The mark of the compaction that it begins at. */
  readonly beginsAt: O.Option<string>
  /** The offset right after the last whole line that was looked at. */
  readonly end: number
}

/** The ids of sessions as the harness writes them in a line. Inside a text the quotes are escaped. */
const named = /"(?:sessionId|requestSessionId)":"([^"]+)"/g

/** The other sessions whose words some lines of a session hold. Only a line that names another one is decoded. */
const holdsIn = ({ lines, session }: { readonly lines: string; readonly session: string }): ReadonlyArray<string> =>
  pipe(
    A.filter(
      Str.split(lines, "\n"),
      (line) =>
        Str.includes('"derived-from"')(line) ||
        A.some(A.fromIterable(Str.matchAll(named)(line)), ([, id]) => id !== session)
    ),
    A.filterMap(
      Filter.fromPredicateOption((line) =>
        O.flatMap(UnknownValue.FromJson.decodeUnknownOption(line), SignLine.decodeUnknownOption)
      )
    ),
    A.flatMap(SignLine.holds),
    A.filter((id) => id !== session)
  )

/** The marks of the compactions that some lines hold. */
const marksIn = (lines: string): ReadonlyArray<string> =>
  A.filterMap(
    A.filter(Str.split(lines, "\n"), Str.includes("compact_boundary")),
    Filter.fromPredicateOption((line) => O.flatMap(SignLine.spoken(line), SignLine.compaction))
  )

/**
 * Look at a transcript for whether its session may be kept.
 *
 * **Details**
 *
 * It stops at the piece in which a line names a private model, so what else it tells of such a transcript is only part.
 *
 * @see {@link nextModelIsPrivate} for the first model alone
 * @category programs
 */
export const lookAt = ({
  file,
  session,
  models
}: {
  readonly file: string
  readonly session: string
  readonly models: PrivateModelList
}): Effect.Effect<Looked, SourceUnreadable, FileSystem.FileSystem> =>
  readPiecesFrom({ file, from: 0 }).pipe(
    Stream.map((piece) => ({ ...piece, isPrivate: runsPrivately({ lines: piece.lines, models }) })),
    Stream.takeUntil(({ isPrivate }) => O.contains(isPrivate, true)),
    Stream.runFold(
      () => ({
        isPrivate: O.none<boolean>(),
        holds: A.empty<string>(),
        marks: A.empty<string>(),
        beginning: O.none<Beginning>(),
        end: 0
      }),
      (before, { lines, end, isPrivate }) => ({
        isPrivate: O.orElse(isPrivate, () => before.isPrivate),
        holds: A.dedupe([...before.holds, ...holdsIn({ lines, session })]),
        marks: [...before.marks, ...marksIn(lines)],
        beginning: O.orElse(before.beginning, () => beginningOf(lines)),
        end
      })
    ),
    Effect.map(({ beginning, ...shown }) => ({
      ...shown,
      beginsAt: O.flatMap(beginning, ({ compaction }) => compaction)
    }))
  )

/**
 * Whether a private model ran in what a transcript holds after an offset.
 *
 * @see {@link lookAt} for a whole transcript
 * @category programs
 */
export const isPrivateAfter = (at: {
  readonly file: string
  readonly from: number
  readonly models: PrivateModelList
}): Effect.Effect<boolean, SourceUnreadable, FileSystem.FileSystem> =>
  readPiecesFrom(at).pipe(
    Stream.filter(({ lines }) => O.contains(runsPrivately({ lines, models: at.models }), true)),
    Stream.runHead,
    Effect.map(O.isSome)
  )

/**
 * Those of some marks of compactions that stand anywhere in a transcript, a private one too. Nothing else of it is told.
 *
 * @category programs
 */
export const marksHeld = ({
  file,
  marks
}: {
  readonly file: string
  readonly marks: ReadonlyArray<string>
}): Effect.Effect<ReadonlyArray<string>, SourceUnreadable, FileSystem.FileSystem> =>
  readPieces(file).pipe(
    Stream.runFold(
      () => A.empty<string>(),
      (held, lines) => [...held, ...A.filter(A.difference(marks, held), (mark) => Str.includes(mark)(lines))]
    )
  )

/**
 * Whether the next model that a transcript names after an offset is a private one, or nothing where it names none there.
 *
 * **Details**
 *
 * It reads no further than the piece that names one.
 *
 * @see {@link isPrivateAfter} for all that stands there
 * @category programs
 */
export const nextModelIsPrivate = (at: {
  readonly file: string
  readonly from: number
  readonly models: PrivateModelList
}): Effect.Effect<O.Option<boolean>, SourceUnreadable, FileSystem.FileSystem> =>
  readPiecesFrom(at).pipe(
    Stream.map(({ lines }) => runsPrivately({ lines, models: at.models })),
    Stream.filter(O.isSome),
    Stream.runHead,
    Effect.map(O.flatten)
  )
