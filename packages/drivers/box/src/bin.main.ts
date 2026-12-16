#!/usr/bin/env bun
/**
 * Runs the Box driver's own commands. Today there is one: `generate`, which writes the generated models and
 * operations modules from the installed box-node-sdk (`bun run generate` in the package).
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"

import { generateCommand } from "./Generate.command.ts"

const rootCommand = Command.make("box").pipe(
  Command.withDescription("The Box driver's own commands"),
  Command.withSubcommands([generateCommand])
)

// The entry point: Bun's services are given once, for the run.
Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(rootCommand, { version: "0.0.0" })),
  Effect.scoped,
  Effect.provide(BunServices.layer),
  BunRuntime.runMain
)
