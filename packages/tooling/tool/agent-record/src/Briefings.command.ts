/**
 * Launch the enrolled machine's local briefing host with stdio inherited.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepositoryName } from "@beep/agent-record-model/Common"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { LocalEnrollmentFromJson } from "./LocalEnrollment.schema.ts"
import { urlOf } from "./Transfer.command.ts"

const stop = (reason: string) => TransferStopped.make({ reason })

/**
 * Start the local Witness server after checking the machine enrollment.
 *
 * @category programs
 */
export const briefingsCommand = Command.make(
  "mcp",
  {
    repository: Flag.String("repository").pipe(Flag.withDescription("The locally enrolled repository as owner/name")),
    enrollment: Flag.String("enrollment").pipe(
      Flag.withDescription("The local enrollment file (default ~/.config/agent-record/enrollment.json)"),
      Flag.optional
    ),
    worker: Flag.String("worker").pipe(
      Flag.withDescription("The record Worker origin (default from enrollment)"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* (
    args
  ): Effect.fn.Return<
    void,
    Config.ConfigError | S.SchemaError | TransferStopped | PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const repository = yield* S.decodeEffect(RepositoryName)(args.repository)
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const home = yield* Config.String("HOME")
    const enrollmentFile = O.getOrElse(args.enrollment, () =>
      path.join(home, ".config", "agent-record", "enrollment.json")
    )
    const enrollment = yield* fs.readFileString(enrollmentFile).pipe(
      Effect.flatMap(S.decodeEffect(LocalEnrollmentFromJson)),
      Effect.mapError(() => stop("Could not read the local agent-record enrollment."))
    )
    if (!A.some(enrollment.repositories, (item) => item.repository === repository)) {
      return yield* stop("This machine is not enrolled for the requested repository.")
    }
    const worker = yield* urlOf(O.getOrUndefined(args.worker) ?? enrollment.worker)
    const searchPath = yield* Config.String("PATH")
    const readToken = yield* Config.Redacted("AGENT_RECORD_READ")
    const entry = yield* path
      .fromFileUrl(new URL("../../../../agent-briefings/host/src/bin.main.ts", import.meta.url))
      .pipe(Effect.mapError(() => stop("Could not resolve the local Witness MCP host entry.")))
    const spawn = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawn.spawn(
      ChildProcess.make("bun", [entry, "--repository", repository, "--worker", worker], {
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
        extendEnv: false,
        env: { HOME: home, PATH: searchPath, AGENT_RECORD_READ: Redacted.value(readToken) }
      })
    )
    if ((yield* child.exitCode) !== 0) return yield* stop("The local Witness MCP host ended with an error.")
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Serve private briefings and read-only Witness SQL over local MCP for an enrolled repository."
  ),
  example({ words: "--repository owner/name", does: "Starts the MCP host with the machine read token" })
)
