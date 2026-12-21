#!/usr/bin/env bun
/**
 * The local Witness MCP process. Standard output carries only MCP messages.
 * The command opens the repository snapshot with {@link openWitness} and passes the reader to {@link serveWitness}.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Logger from "effect/Logger"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { RepositoryName } from "@beep/agent-record-model/Common"
import type { WitnessSqlRefused } from "@beep/agent-record-model/WitnessSql"

import { serveWitness } from "./Witness.mcp.ts"
import { openWitness } from "./WitnessRead.adapter.ts"

const command = Command.make(
  "agent-briefings-host",
  {
    repository: Flag.String("repository").pipe(Flag.withDescription("Enrolled repository as owner/name")),
    worker: Flag.String("worker").pipe(Flag.withDescription("Origin of the record Worker"))
  },
  Effect.fnUntraced(function* ({
    repository: name,
    worker
  }): Effect.fn.Return<
    void,
    Config.ConfigError | S.SchemaError | WitnessSqlRefused | Cause.IllegalArgumentError,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | Scope.Scope | Stdio.Stdio
  > {
    const repository = yield* RepositoryName.decodeEffect(name)
    const token = yield* Config.Redacted("AGENT_RECORD_READ")
    const reader = yield* openWitness({ repository, worker, token })
    yield* serveWitness(reader)
  })
)

Stdio.Stdio.use((stdio) => stdio.args).pipe(
  Effect.flatMap(Command.runWith(command, { version: "0.0.0" })),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.scoped,
  Effect.provide([
    BunServices.layer,
    FetchHttpClient.layer,
    Logger.layer([Logger.withConsoleError(Logger.formatLogFmt), Logger.tracerLogger])
  ]),
  Effect.tapCause((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : cause.pipe(Cause.pretty, Console.error))),
  BunRuntime.runMain({ disableErrorReporting: true })
)
