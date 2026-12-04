/**
 * Report local briefing reads and their coverage from decoded Witness sessions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { WitnessSession } from "@beep/agent-record-model/Witness"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { localWitnessPointer, readWitnessSessions } from "./Parquet.task.ts"

const invalid = () => ViewStopped.make({ reason: "Give either a session ID or one UTC day with --day YYYY-MM-DD." })

const readSelector = Effect.fn("briefingReads.selection")(function* ({
  session,
  day
}: {
  readonly session: O.Option<string>
  readonly day: O.Option<string>
}): Effect.fn.Return<{ readonly session: string } | { readonly day: string }, ViewStopped> {
  if (O.isSome(session) && O.isSome(day)) return yield* invalid()
  const selected = O.orElse(
    O.map(session, (session) => ({ session })),
    () => O.map(day, (day) => ({ day }))
  )
  if (O.isNone(selected)) return yield* invalid()
  const selection = selected.value

  if ("day" in selection) {
    const date = S.decodeOption(S.DateTimeUtcFromString)(`${selection.day}T00:00:00Z`)
    if (!O.exists(date, (date) => DateTime.formatIsoDateUtc(date) === selection.day)) return yield* invalid()
  }
  return selection
})

const printSession = Effect.fn("briefingReads.session")(function* (
  rows: ReadonlyArray<WitnessSession>
): Effect.fn.Return<void, ViewStopped> {
  if (rows.length > 1) return yield* ViewStopped.make({ reason: "More than one session has that ID." })
  const row = A.head(rows)
  if (O.isNone(row))
    return yield* ViewStopped.make({ reason: "That session ID is absent from the local Witness tables." })
  const readings = row.value.briefingReads
  const coverage = O.exists(readings, (report) => report.complete)
    ? "Tool calls readable."
    : "Some or all tool calls were unread or unavailable."
  const subjects = O.map(readings, (report) => report.subjects).pipe(O.getOrElse(() => []))
  const labels = A.map(subjects, (subject) => `- ${subject.kind} ${subject.name}`)
  yield* Console.log(
    A.isReadonlyArrayEmpty(labels) ? `${coverage} No briefing reads confirmed.` : `${coverage}\n${A.join(labels, "\n")}`
  )
})

const printDay = ({ day, rows }: { readonly day: string; readonly rows: ReadonlyArray<WitnessSession> }) => {
  const read = A.filter(rows, ({ briefingReads }) => O.exists(briefingReads, (report) => report.complete)).length
  return Console.log(
    `${day} UTC: ${read} sessions with readable tool calls, ${rows.length - read} with unread or unavailable tool calls.`
  )
}

/**
 * Print the briefing subjects read by a session or tool-call coverage across one UTC day.
 *
 * @category programs
 */
export const briefingReadsCommand = Command.make(
  "briefing-reads",
  {
    session: Argument.String("session").pipe(
      Argument.withDescription("An exact harness session ID"),
      Argument.optional
    ),
    day: Flag.String("day").pipe(Flag.withDescription("UTC day to summarize, written YYYY-MM-DD"), Flag.optional),
    data: Flag.String("data").pipe(Flag.withDescription("The local rebuilt Witness record directory"), Flag.optional)
  },
  Effect.fnUntraced(function* ({
    session,
    day,
    data
  }): Effect.fn.Return<void, Config.ConfigError | ViewStopped, FileSystem.FileSystem | Path.Path> {
    const selection = yield* readSelector({ session, day })
    const fs = yield* FileSystem.FileSystem
    const pointer = yield* localWitnessPointer(data)
    const unavailable = () =>
      ViewStopped.make({ reason: "Could not read local Witness tables. Rebuild with --data first." })
    const tables = yield* fs.realPath(pointer).pipe(Effect.mapError(unavailable))
    const rows = yield* Effect.scoped(readWitnessSessions({ tables, selection, unavailable }))
    const current = yield* fs.realPath(pointer).pipe(Effect.mapError(unavailable))
    if (current !== tables) return yield* ViewStopped.make({ reason: "The Witness tables changed. Retry the report." })
    yield* "day" in selection ? printDay({ day: selection.day, rows }) : printSession(rows)
  })
).pipe(
  Command.withDescription("Print confirmed briefing reads for a session or unread tool-call coverage for a UTC day."),
  example({ words: "example-session", does: "Lists the package and skill briefings the session read" })
)
