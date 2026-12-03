/**
 * Installing and removing a schedule touches only the chosen unit directory.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"

import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"

import { scheduleCommand } from "../src/Schedule.command.ts"

layer(NodeServices.layer)("schedule", (it) => {
  it.effect(
    "writes ordered daily user units and removes both",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | CliError.CliError | TransferStopped,
      Scope.Scope | Command.Environment
    > {
      const fs = yield* FileSystem.FileSystem
      const dir = yield* fs.makeTempDirectoryScoped()
      const run = Command.runWith(scheduleCommand, { version: "0.0.0" })
      yield* run(["--unit-dir", dir])
      const service = yield* fs.readFileString(dir + "/agent-record.service")
      const timer = yield* fs.readFileString(dir + "/agent-record.timer")
      assertTrue(/Type=oneshot\nExecStart=(.+) capture\nExecStart=\1 send\n/.test(service))
      strictEqual(Str.includes("token")(service), false)
      assertTrue(Str.includes("OnCalendar=daily\nPersistent=true")(timer))
      yield* run(["--unit-dir", dir, "--remove"])
      const files = yield* fs.readDirectory(dir)
      deepStrictEqual(files, [])
    })
  )
})
