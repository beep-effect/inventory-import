/**
 * Installing and removing a schedule touches only the chosen unit directory.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"

import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { PrivateModelsUnreadable } from "@beep/agent-record/AgentRecordTool"

import { scheduleCommand } from "../src/Schedule.command.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listPrivateModels } from "./support/ModelLines.fixture.ts"

type Fails = Config.ConfigError | PlatformError.PlatformError | CliError.CliError | TransferStopped

/** Run the command on a machine with an invented home folder, and give the lines it printed. */
const scheduledIn = (home: string) => (args: ReadonlyArray<string>) =>
  Command.runWith(scheduleCommand, { version: "0.0.0" })(args).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home })),
    withLines,
    Effect.map(({ lines }) => lines)
  )

layer(NodeServices.layer)("schedule", (it) => {
  it.effect(
    "says what capture will say as long as the private models are not listed, and still writes the units",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Scope.Scope | Command.Environment> {
      const fs = yield* FileSystem.FileSystem
      const home = yield* fs.makeTempDirectoryScoped()
      const settings = `${home}/.config/agent-record`
      yield* fs.makeDirectory(settings, { recursive: true })
      const run = scheduledIn(home)
      const { message } = PrivateModelsUnreadable.make({ file: `${settings}/private-models.json` })
      const [first] = yield* run(["--unit-dir", home])
      strictEqual(first, message)
      const isWritten = yield* fs.exists(`${home}/agent-record.timer`)
      assertTrue(isWritten)
      yield* listPrivateModels(settings)
      const listed = yield* run(["--unit-dir", home])
      assertTrue(!A.contains(listed, message))
    })
  )

  it.effect(
    "writes ordered hourly user units and removes both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Scope.Scope | Command.Environment> {
      const fs = yield* FileSystem.FileSystem
      const dir = yield* fs.makeTempDirectoryScoped()
      const run = scheduledIn(dir)
      yield* run(["--unit-dir", dir])
      const service = yield* fs.readFileString(dir + "/agent-record.service")
      const timer = yield* fs.readFileString(dir + "/agent-record.timer")
      assertTrue(/Type=oneshot\nExecStart=(.+) capture\nExecStart=\1 send\n/.test(service))
      strictEqual(Str.includes("token")(service), false)
      assertTrue(Str.includes("OnCalendar=hourly\nPersistent=true")(timer))
      yield* run(["--unit-dir", dir, "--remove"])
      const files = yield* fs.readDirectory(dir)
      deepStrictEqual(files, [])
    })
  )
})
