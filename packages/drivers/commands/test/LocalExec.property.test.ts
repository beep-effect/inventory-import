import { describe } from "@effect/vitest"

import { ExecContext, Launcher, LauncherPrefixes, LocalExecError } from "@beep/commands/LocalExec"

import { roundTrips } from "./support/roundTrips.ts"

describe("LocalExec schema property floor", () => {
  roundTrips({ name: "Launcher", schema: Launcher })
  roundTrips({ name: "LauncherPrefixes", schema: LauncherPrefixes })
  roundTrips({ name: "ExecContext", schema: ExecContext })
  roundTrips({ name: "LocalExecError", schema: LocalExecError })
})
