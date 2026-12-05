#!/usr/bin/env bun
/**
 * Runs the ontology CLI. Use `bun run beep ontology write` to regenerate the ontology or the package’s `reason`
 * command to invoke the reasoner.
 *
 * **Details**
 *
 * A gate that failed has printed its lines and fails with `GateFailed`, which only sets the exit code. Anything else
 * is printed whole, once: the runtime's own report is off.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"

import { sayEnding } from "./Ending.rules.ts"
import { rootCommand } from "./Root.command.ts"

// The entry point: Bun's services are given once, for the run.
Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(rootCommand, { version: "0.0.0" })),
  Effect.scoped,
  Effect.tapCause(sayEnding),
  Effect.provide(BunServices.layer),
  BunRuntime.runMain({ disableErrorReporting: true })
)
