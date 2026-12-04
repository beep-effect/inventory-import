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

const readDay = (day: O.Option<string>) =>
  O.filter(day, (day) =>
    O.exists(
      S.decodeOption(S.DateTimeUtcFromString)(`${day}T00:00:00Z`),
      (date) => DateTime.formatIsoDateUtc(date) === day
    )
  ).pipe(
    O.map((day) => ({ day })),
    Effect.fromOption,
    Effect.mapError(invalid)
  )

const readSelector = ({
  session,
  day
}: {
  readonly session: O.Option<string>
  readonly day: O.Option<string>
}): Effect.Effect<{ readonly session: string } | { readonly day: string }, ViewStopped> =>
  O.match(session, {
    onNone: () => readDay(day),
    onSome: (session) => (O.isNone(day) ? Effect.succeed({ session }) : Effect.fail(invalid()))
  })

const sessionText = (readings: WitnessSession["briefingReads"]) => {
  const coverage = O.exists(readings, (report) => report.complete)
    ? "Tool calls readable."
    : "Some or all tool calls were unread or unavailable."
  const subjects = O.map(readings, (report) => report.subjects).pipe(O.getOrElse(() => []))
  const labels = A.map(subjects, (subject) => `- ${subject.kind} ${subject.name}`)
  return A.isReadonlyArrayEmpty(labels)
    ? `${coverage} No briefing reads confirmed.`
    : `${coverage}\n${A.join(labels, "\n")}`
}

const printSession = Effect.fn("briefingReads.session")(function* (
  rows: ReadonlyArray<WitnessSession>
): Effect.fn.Return<void, ViewStopped> {
  if (rows.length > 1) return yield* ViewStopped.make({ reason: "More than one session has that ID." })
  const row = yield* Effect.fromOption(A.head(rows)).pipe(
    Effect.mapError(() => ViewStopped.make({ reason: "That session ID is absent from the local Witness tables." }))
  )
  yield* row.briefingReads.pipe(sessionText, Console.log)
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
