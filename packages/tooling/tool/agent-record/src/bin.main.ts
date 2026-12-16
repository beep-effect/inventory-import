#!/usr/bin/env bun
/**
 * The entry of the agent record's CLI, which `bun run beep agents` starts with every word after `agents`. The one thing not to break: a failure is said once, by
 * `sayEnding`; the runtime's own report is off.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { makeEnding } from "@beep/cli-help/Ending"

import { agentsCommand } from "./Agents.command.ts"

// Each of this CLI's failures carries its own sentence for the person, which the ending prints.
const { sayEnding } = makeEnding({ alsoSaid: () => false })

// The entry point: Bun services, hashing, secure randomness, and an HTTP client that rejects redirects are provided, for the run.
Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(agentsCommand, { version: "0.0.0" })),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.scoped,
  Effect.tapCause(sayEnding),
  Effect.provide([BunServices.layer, Digest.layerWebCrypto, SecureRandom.layerWebCrypto, FetchHttpClient.layer]),
  BunRuntime.runMain({ disableErrorReporting: true })
)
