/**
 * The timer invokes capture before send using the machine's existing enrollment.
 *
 * @packageDocumentation
 */

import { homedir, platform } from "node:os"
import { execPath } from "node:process"
import { fileURLToPath } from "node:url"

import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import manifest from "../package.json" with { type: "json" }
import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { examples } from "./Door.data.ts"
import { folders } from "./MachineRecord.command.ts"
import { sayPrivateModelsMissing } from "./PrivateModels.task.ts"

const unit = "agent-record"
const defaultDir = `${homedir()}/.config/systemd/user`
const systemctl = Effect.fnUntraced(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<void, PlatformError.PlatformError | TransferStopped, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("systemctl", ["--user", ...args]))
  if (code !== 0)
    return yield* TransferStopped.make({
      reason: "systemctl could not update the user timer. Check the user manager and try again."
    })
})
const timer = `[Unit]
Description=Capture and send the agent record every hour

[Timer]
OnCalendar=hourly
Persistent=true

[Install]
WantedBy=timers.target
`
const argument = (value: string) =>
  '"' +
  pipe(
    value,
    Str.replaceAll("\\", "\\\\"),
    Str.replaceAll('"', '\\"'),
    Str.replaceAll("%", "%%"),
    Str.replaceAll("$", "$$$$")
  ) +
  '"'

const removeUnits = Effect.fnUntraced(function* ({
  apply,
  serviceFile,
  timerFile
}: {
  readonly apply: boolean
  readonly serviceFile: string
  readonly timerFile: string
}): Effect.fn.Return<
  void,
  PlatformError.PlatformError | TransferStopped,
  FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  if (apply && (yield* fs.exists(timerFile))) yield* systemctl(["disable", "--now", unit + ".timer"])
  yield* fs.remove(timerFile, { force: true })
  yield* fs.remove(serviceFile, { force: true })
  if (apply) {
    yield* systemctl(["daemon-reload"])
    return yield* Console.log("Removed the user timer and service.")
  }
  yield* Console.log("Removed the unit files. Run systemctl --user daemon-reload to refresh systemd.")
  return
})

/**
 * Install or remove the machine's user units.
 *
 * @category programs
 */
export const scheduleCommand = Command.make(
  "schedule",
  {
    unitDir: Flag.String("unit-dir").pipe(
      Flag.withDescription("Directory for the two user unit files (default ~/.config/systemd/user)"),
      Flag.withDefault(defaultDir)
    ),
    apply: Flag.Boolean("apply").pipe(
      Flag.withDescription("Activate the timer or stop and disable it on removal"),
      Flag.withDefault(false)
    ),
    remove: Flag.Boolean("remove").pipe(
      Flag.withDescription("Remove the timer and service files"),
      Flag.withDefault(false)
    )
  },
  Effect.fnUntraced(function* ({
    unitDir,
    apply,
    remove
  }): Effect.fn.Return<
    void,
    Config.ConfigError | PlatformError.PlatformError | TransferStopped,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    if (platform() !== "linux")
      return yield* TransferStopped.make({ reason: "Scheduling requires a Linux machine with systemd user timers." })
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const serviceFile = path.join(unitDir, unit + ".service")
    const timerFile = path.join(unitDir, unit + ".timer")
    if (apply && path.resolve(unitDir) !== path.resolve(defaultDir))
      return yield* TransferStopped.make({ reason: "Use --apply only with the user manager's unit directory." })
    if (remove) return yield* removeUnits({ apply, serviceFile, timerFile })
    const entry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", manifest.bin["agent-record"])
    if (/[\r\n]/.test(execPath + entry))
      return yield* TransferStopped.make({ reason: "The Bun and CLI paths must fit on one unit-file line." })
    const invoke = `${argument(execPath)} ${argument(entry)}`
    const service = `[Unit]
Description=Capture and send the agent record

[Service]
Type=oneshot
ExecStart=${invoke} capture
ExecStart=${invoke} send
`
    yield* fs.makeDirectory(unitDir, { recursive: true })
    yield* fs.writeFileString(serviceFile, service)
    yield* fs.writeFileString(timerFile, timer)
    const { enrollment } = yield* folders({ enrollment: O.none(), data: O.none(), projects: O.none() })
    yield* sayPrivateModelsMissing(enrollment)
    if (apply) {
      yield* systemctl(["daemon-reload"])
      yield* systemctl(["enable", "--now", unit + ".timer"])
      return yield* Console.log("Enabled the hourly user timer.")
    }
    yield* Console.log("Run systemctl --user daemon-reload && systemctl --user enable --now agent-record.timer")
  })
).pipe(
  Command.withDescription(
    "Install the hourly Linux systemd user timer for capture and send, and print its activation command"
  ),
  examples([
    { words: "", does: "Writes the service and timer for your user" },
    { words: "--apply", does: "Writes and enables the hourly timer in the user manager" },
    { words: "--unit-dir /tmp/agent-units", does: "Writes the two unit files into the specified directory" },
    {
      words: "--remove",
      does: "Removes the files. Use --remove --apply to stop and disable an enabled timer as well"
    }
  ])
)
