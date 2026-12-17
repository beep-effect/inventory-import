#!/usr/bin/env bun
/**
 * The entry of the knowledge CLI, which `bun run beep knowledge` starts with every word after `knowledge`. The one
 * thing not to break: a failure is said once, by `sayEnding`, and the runtime's own report is off, so an offline call
 * ends with "Not sent: no connection." alone.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { makeEnding } from "@beep/cli-help/Ending"

import { knowledgeCommand } from "./Knowledge.cli.ts"

// Each of this CLI's failures carries its own sentence for the person, which the command line prints.
const { sayEnding } = makeEnding({ alsoSaid: () => false })

// The entry point: Bun services and an HTTP client that rejects redirects are provided, for the run.
Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(knowledgeCommand, { version: "0.0.0" })),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.scoped,
  Effect.tapCause(sayEnding),
  Effect.provide([BunServices.layer, FetchHttpClient.layer]),
  BunRuntime.runMain({ disableErrorReporting: true })
)
