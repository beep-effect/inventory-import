#!/usr/bin/env bun
/** Entry point for the app mapping CLI.
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"

import { makeEnding } from "@beep/cli-help/Ending"

import { mapCommand } from "./Map.command.ts"
import { ShapeInference } from "./ShapeInference.service.ts"

const { sayEnding } = makeEnding({ alsoSaid: () => false })

// The entry point: Bun's services are given once, for the run.
Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(mapCommand, { version: "0.0.0" })),
  Effect.scoped,
  Effect.tapCause(sayEnding),
  Effect.provide([BunServices.layer, ShapeInference.layer]),
  BunRuntime.runMain({ disableErrorReporting: true })
)
