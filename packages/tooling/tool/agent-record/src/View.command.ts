/**
 * Open one session from the local Witness tables as a foreground trace viewer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { WitnessRow } from "@beep/agent-record-model/Witness"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { readSessionWitness } from "./Parquet.task.ts"
import { sessionTrace } from "./SessionTrace.rules.ts"
import { openViewer } from "./Viewer.task.ts"

/** `agents view <session>`. */
export const viewCommand = Command.make(
  "view",
  {
    session: Argument.String("session").pipe(Argument.withDescription("The exact session ID recorded by the harness")),
    data: Flag.String("data").pipe(
      Flag.withDescription("The local rebuilt record directory (default ~/.local/share/agent-record)"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* ({
    session: sessionId,
    data
  }): Effect.fn.Return<
    never,
    Config.ConfigError | ViewStopped,
    FileSystem.FileSystem | Path.Path | SecureRandom.SecureRandom
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dataDirectory = yield* O.match(data, {
      onSome: Effect.succeed,
      onNone: () => Config.String("HOME").pipe(Effect.map((home) => path.join(home, ".local", "share", "agent-record")))
    })
    const tables = path.resolve(dataDirectory, "tables")
    const generation = yield* fs.realPath(tables).pipe(
      Effect.mapError(() =>
        ViewStopped.make({
          reason: "Local Witness tables are unavailable. Run bun run beep agents rebuild --data <directory> first."
        })
      )
    )
    const rows = yield* Effect.scoped(readSessionWitness({ tables: generation, sessionId }))
    const current = yield* fs.realPath(tables).pipe(Effect.option)
    if (!O.contains(generation)(current))
      return yield* ViewStopped.make({ reason: "The Witness tables changed during the read. Run the viewer again." })
    const sessions = A.filter(rows, WitnessRow.guards.session)
    if (!A.isReadonlyArrayNonEmpty(sessions))
      return yield* ViewStopped.make({
        reason:
          "That session ID is absent from the local Witness tables. Check the ID and the directory passed to --data."
      })
    if (sessions.length > 1)
      return yield* ViewStopped.make({
        reason: "More than one session has that ID. Rebuild a local record containing a single matching session."
      })
    const session = A.headNonEmpty(sessions)
    const events = [
      ...A.filter(rows, WitnessRow.guards.turn),
      ...A.filter(rows, WitnessRow.guards.modelCall),
      ...A.filter(rows, WitnessRow.guards.toolCall)
    ]
    const traceId = yield* SecureRandom.SecureRandom.use((random) => random.uuidV4()).pipe(
      Effect.map(Str.replace(/-/g, ""))
    )
    const trace = sessionTrace({
      traceId,
      session,
      events: A.filter(events, (row) => row.session.harness === session.session.harness)
    })
    return yield* Effect.scoped(
      openViewer(trace).pipe(
        Effect.flatMap((url) => Console.log(`Open ${url} in a browser. Press Ctrl+C to close the viewer.`)),
        Effect.andThen(Effect.never)
      )
    )
  })
).pipe(
  Command.withDescription(
    "View one locally rebuilt session as OpenTelemetry spans. The viewer listens only on loopback and closes when the command ends"
  ),
  example({
    words: "example-session --data /home/me/record",
    does: "Prints the local viewer URL for the exact session ID"
  })
)
