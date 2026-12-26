/**
 * How this machine names its private models, and what a transcript shows of one: whether it ran in it, or after some
 * offset in it, and whose words it holds.
 *
 * **Details**
 *
 * The one thing not to break: a file that names no model gives nothing, and not that it is an ordinary one.
 *
 * @see {@link runsPrivately} for the same of some lines
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { UnknownValue } from "@beep/schema/Wire"

import { PrivateModelsUnreadable } from "./AgentRecordTool.errors.ts"
import { readPiecesFrom } from "./CaptureFile.task.ts"
import type { Beginning } from "./ClaudeLine.schema.ts"
import { SignLine } from "./ClaudeLine.schema.ts"
import { PrivateModelList } from "./PrivateModelList.schema.ts"
import { isAnswered, runsPrivately } from "./PrivateModels.rules.ts"
import { beginningOf } from "./ThreadSigns.rules.ts"

/**
 * How the names of the private models begin, read from `private-models.json` in the folder of another file of settings.
 *
 * @category getters
 */
export const readPrivateModels = Effect.fn("agents.readPrivateModels")(function* (
  settings: string
): Effect.fn.Return<PrivateModelList, PrivateModelsUnreadable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(path.dirname(settings), "private-models.json")
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(PrivateModelList.FromJson.decodeEffect),
    Effect.mapError(() => PrivateModelsUnreadable.make({ file }))
  )
})

/**
 * Say what `agents capture` will say where the private models are not listed, and nothing where they are.
 *
 * @see {@link readPrivateModels} for the commands that cannot run without the list
 * @category programs
 */
export const sayPrivateModelsMissing = (
  settings: string
): Effect.Effect<void, never, FileSystem.FileSystem | Path.Path> =>
  readPrivateModels(settings).pipe(
    Effect.catchTag("PrivateModelsUnreadable", ({ message }) => Console.log(message)),
    Effect.asVoid
  )

/**
 * What one transcript shows of whether its session may be kept
 *
 * @category models
 */
export interface Looked {
  /** Whether a private model ran in it, or nothing where it names no model. */
  readonly isPrivate: O.Option<boolean>
  /** Whether a model answered the last message in it, or nothing where it holds neither. */
  readonly isAnswered: O.Option<boolean>
  /** Whether it begins with a summary of what came before it. */
  readonly isLaterHalf: boolean
  /** The other sessions whose words it holds, by what its own lines say. */
  readonly holds: ReadonlyArray<string>
  /** Whether a line says that it holds the words of another session, and not which. */
  readonly hidesSource: boolean
  /** The other sessions that it says it goes on in. */
  readonly goesOnIn: ReadonlyArray<string>
  /** The marks of the compactions made in it. */
  readonly marks: ReadonlyArray<string>
  /** The mark of the compaction that it begins at. */
  readonly beginsAt: O.Option<string>
  /** The offset right after the last whole line that was looked at. */
  readonly end: number
}

/** The ids of sessions as the harness writes them in a line. Inside a text the quotes are escaped. */
const named = /"(?:sessionId|requestSessionId)":"([^"]+)"/g

/** Some lines of a session, and the session's id */
interface LinesOf {
  readonly lines: string
  readonly session: string
}

/** The other sessions that some lines of a session say it goes on in. */
const goesOnIn = ({ lines, session }: LinesOf): ReadonlyArray<string> =>
  pipe(
    A.filter(Str.split(lines, "\n"), Str.includes('"continuedInSessionId"')),
    A.filterMap(
      Filter.fromPredicateOption((line) =>
        UnknownValue.FromJson.decodeUnknownOption(line).pipe(
          O.flatMap(SignLine.decodeUnknownOption),
          O.flatMap(({ continuedInSessionId }) => continuedInSessionId)
        )
      )
    ),
    A.filter((id) => id !== session)
  )

/** The lines that link a session to another one, or that name another one. The others are not decoded. */
const linking = ({ lines, session }: LinesOf): ReadonlyArray<SignLine> =>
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
    )
  )

/** The marks of the compactions that some lines hold. */
const marksIn = (lines: string): ReadonlyArray<string> =>
  A.filterMap(
    A.filter(Str.split(lines, "\n"), Str.includes("compact_boundary")),
    Filter.fromPredicateOption((line) => O.flatMap(SignLine.spoken(line), SignLine.compaction))
  )

/**
 * Look at a transcript, or at what it holds after an offset, for whether its session may be kept.
 *
 * **Details**
 *
 * It reads on after a line that names a private model, because the sessions that the transcript goes on in stand after it.
 *
 * @see {@link nextModelIsPrivate} for the first model alone
 * @category programs
 */
export const lookAt = ({
  file,
  from,
  session,
  models
}: {
  readonly file: string
  readonly from: number
  readonly session: string
  readonly models: PrivateModelList
}): Effect.Effect<Looked, SourceUnreadable, FileSystem.FileSystem> =>
  readPiecesFrom({ file, from }).pipe(
    Stream.runFold(
      () => ({
        isPrivate: O.none<boolean>(),
        isAnswered: O.none<boolean>(),
        holds: A.empty<string>(),
        hidesSource: false,
        goesOnIn: A.empty<string>(),
        marks: A.empty<string>(),
        beginning: O.none<Beginning>(),
        end: from
      }),
      (before, { lines, end }) => {
        const links = linking({ lines, session })
        return {
          // One private model counts against all the others.
          isPrivate: O.contains(before.isPrivate, true)
            ? before.isPrivate
            : O.orElse(runsPrivately({ lines, models }), () => before.isPrivate),
          isAnswered: O.orElse(isAnswered(lines), () => before.isAnswered),
          holds: A.dedupe([...before.holds, ...A.filter(A.flatMap(links, SignLine.holds), (id) => id !== session)]),
          hidesSource: before.hidesSource || A.some(links, SignLine.hidesSource),
          goesOnIn: A.dedupe([...before.goesOnIn, ...goesOnIn({ lines, session })]),
          marks: [...before.marks, ...marksIn(lines)],
          beginning: O.orElse(before.beginning, () => beginningOf(lines)),
          end
        }
      }
    ),
    Effect.map(({ beginning, ...shown }) => ({
      ...shown,
      isLaterHalf: O.exists(beginning, (one) => one.isLaterHalf),
      beginsAt: O.flatMap(beginning, ({ compaction }) => compaction)
    }))
  )

/**
 * Whether the next model that a transcript names after an offset is a private one, or nothing where it names none there.
 *
 * **Details**
 *
 * It reads no further than the piece that names one.
 *
 * @see {@link lookAt} for all that stands there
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
