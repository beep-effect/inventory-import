/**
 * `telemetry up` and `telemetry down` run through the app's command line (`Command.runWith`, read through
 * `TestConsole`), with Docker and the stack's two addresses stood in for, for the cases step 2's proof compared:
 * Docker absent, for both commands (exit 1 with the sentence), and the stack started, answering and removed (exit 0).
 * A stack that never answers waits two minutes on the real clock, and was not provoked in the proof either.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Result from "effect/Result"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { AppShape, ToolRun } from "../src/App.service.ts"
import { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { telemetryCommand } from "../src/commands/Telemetry/Telemetry.command.ts"
import { noDocker, runningText, stopped } from "../src/commands/Telemetry/Telemetry.rules.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const telemetry = cliOf(telemetryCommand)

/** An HTTP client that answers every request with a 200 and keeps each address it was asked. */
const answering = (asked: MutableRef.MutableRef<ReadonlyArray<string>>) =>
  HttpClient.make((request) =>
    Effect.sync(() => {
      MutableRef.update(asked, A.append(`${request.method} ${request.url}`))
      return HttpClientResponse.fromWeb(request, new Response(null, { status: 200 }))
    })
  )

/** Docker stood in for: there and ending well, keeping each run, or not installed. */
const docker = (input: { readonly there: boolean; readonly ran: MutableRef.MutableRef<ReadonlyArray<ToolRun>> }) =>
  Effect.fnUntraced(function* (_root: string): Effect.fn.Return<Partial<AppShape>> {
    const attach: AppShape["attach"] = (tool) =>
      input.there
        ? Effect.sync(() => {
            MutableRef.update(input.ran, A.append(tool))
            return 0
          })
        : Effect.fail(ToolUnstarted.make({ tool: tool.command, reason: "spawn docker ENOENT" }))
    return { attach }
  })

describe("telemetry, run through its command line", () => {
  it.effect(
    "says the stack needs Docker, for up and for down, when docker is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = MutableRef.make(A.empty<ToolRun>())
      const asked = MutableRef.make(A.empty<string>())
      const client = answering(asked)
      const up = yield* ranIn({
        tree: {},
        run: telemetry(["telemetry", "up"]).pipe(Effect.provideService(HttpClient.HttpClient, client)),
        tools: docker({ there: false, ran })
      })
      const down = yield* ranIn({
        tree: {},
        run: telemetry(["telemetry", "down"]).pipe(Effect.provideService(HttpClient.HttpClient, client)),
        tools: docker({ there: false, ran })
      })
      expect(up.result).toEqual(Result.fail(CommandFailed.make({ message: noDocker })))
      expect(down.result).toEqual(Result.fail(CommandFailed.make({ message: noDocker })))
      expect([up.out, up.err, down.out, down.err]).toEqual([[], [], [], []])
      expect(MutableRef.get(asked)).toEqual([])
    })
  )

  it.effect(
    "starts the stack, asks both addresses, and says where to look once it answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = MutableRef.make(A.empty<ToolRun>())
      const asked = MutableRef.make(A.empty<string>())
      const up = yield* ranIn({
        tree: {},
        run: telemetry(["telemetry", "up"]).pipe(Effect.provideService(HttpClient.HttpClient, answering(asked))),
        tools: docker({ there: true, ran }),
        env: { GRAFANA_PORT: "3100", OTLP_HTTP_PORT: "4400" }
      })
      expect(up.result).toEqual(Result.succeed(undefined))
      expect(up.out).toEqual([runningText({ grafana: 3100, otlp: 4400 })])
      expect(up.err).toEqual([])
      expect(MutableRef.get(asked)).toEqual([
        "GET http://localhost:3100/api/health",
        "POST http://localhost:4400/v1/traces"
      ])
      expect(A.map(MutableRef.get(ran), (tool) => [tool.command, ...A.drop(tool.args, 3)])).toEqual([
        ["docker", "up", "-d"]
      ])
    })
  )

  it.effect(
    "stops the stack, removes it and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = MutableRef.make(A.empty<ToolRun>())
      const asked = MutableRef.make(A.empty<string>())
      const down = yield* ranIn({
        tree: {},
        run: telemetry(["telemetry", "down"]).pipe(Effect.provideService(HttpClient.HttpClient, answering(asked))),
        tools: docker({ there: true, ran })
      })
      expect(down.result).toEqual(Result.succeed(undefined))
      expect([down.out, down.err]).toEqual([[stopped], []])
      expect(A.map(MutableRef.get(ran), (tool) => [tool.command, ...tool.args])).toEqual([
        ["docker", "compose", "-f", `${down.root}/telemetry/compose.yaml`, "down"]
      ])
    })
  )
})
