import { describe } from "@effect/vitest"

import { ExecContext, Launcher, LocalExecError } from "@beep/commands/LocalExec"
import { CommandFailedError, CommandOutput, CommandOutputError } from "@beep/commands/Run"
import {
  MismatchPolicy,
  Tool,
  ToolSource,
  VersionFlag,
  VersionJson,
  VersionNone,
  VersionProbe
} from "@beep/commands/Tool"
import {
  ResolvedSource,
  ResolvedTool,
  ToolNotFoundError,
  ToolRefusedError,
  ToolVersionMismatchError
} from "@beep/commands/ToolDiscovery"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("commands public subpaths schema property floor", () => {
  roundTrips({ name: "ExecContext", schema: ExecContext })
  roundTrips({ name: "Launcher", schema: Launcher })
  roundTrips({ name: "LocalExecError", schema: LocalExecError })
  roundTrips({ name: "CommandFailedError", schema: CommandFailedError })
  roundTrips({ name: "CommandOutput", schema: CommandOutput })
  roundTrips({ name: "CommandOutputError", schema: CommandOutputError })
  roundTrips({ name: "MismatchPolicy", schema: MismatchPolicy })
  roundTrips({ name: "Tool", schema: Tool })
  roundTrips({ name: "ToolSource", schema: ToolSource })
  roundTrips({ name: "VersionFlag", schema: VersionFlag })
  roundTrips({ name: "VersionJson", schema: VersionJson })
  roundTrips({ name: "VersionNone", schema: VersionNone })
  roundTrips({ name: "VersionProbe", schema: VersionProbe })
  roundTrips({ name: "ResolvedSource", schema: ResolvedSource })
  roundTrips({ name: "ResolvedTool", schema: ResolvedTool })
  roundTrips({ name: "ToolNotFoundError", schema: ToolNotFoundError })
  roundTrips({ name: "ToolRefusedError", schema: ToolRefusedError })
  roundTrips({ name: "ToolVersionMismatchError", schema: ToolVersionMismatchError })
})
