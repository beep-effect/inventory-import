/**
 * The inventory feed's commands with Docker stood in for. The rules that would hurt if wrong: a command touches this
 * checkout's own project and no other, a secret is never an argument or a printed line, and the relay sends its secret
 * to this computer alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it, vi } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as TestConsole from "effect/testing/TestConsole"

import { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { ComparisonFeedSettings } from "../../src/server/ComparisonFeed.config.ts"
import type { AppShape, ToolRun } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { localProxy } from "../src/commands/Dev/LocalProxy.service.ts"
import { feedCommand } from "../src/commands/Feed/Feed.command.ts"
import { composeEnv, hasStopped, relayRefusal, relayText } from "../src/commands/Feed/Feed.rules.ts"
import { FeedSecrets } from "../src/commands/Feed/Feed.schema.ts"
import { feedProject } from "../src/commands/Feed/Feed.service.ts"
import { startFeed } from "../src/commands/Feed/FeedStart.task.ts"
import { Journey } from "../src/commands/Journey/Journey.service.ts"
import { built, cliOf, noTools, ranIn } from "./support/folder.ts"

const feed = (words: ReadonlyArray<string>) =>
  cliOf(feedCommand)(words).pipe(built(Layer.merge(SecureRandom.layerWebCrypto, Journey.layer)))

/** Runs `effect` as the child that already holds this checkout's lock. */
const holdingLock = <Out, E, Needs>(effect: Effect.Effect<Out, E, Needs>) =>
  App.pipe(
    Effect.flatMap((app) =>
      Effect.provideService(
        effect,
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({
          HOME: app.dir,
          INVENTORY_FEED_LOCK: app.file(".wrangler", "private-feed", "lifecycle.lock")
        })
      )
    )
  )

/** Docker as `answers` says, with every call kept. */
const dockerAnswering = (stdout: string) => {
  const calls = MutableRef.make(A.empty<ToolRun>())
  const capture: AppShape["capture"] = (tool) =>
    Effect.sync(() => {
      MutableRef.update(calls, A.append(tool))
      return { code: 0, stdout, stderr: "" }
    })
  return { calls, tools: () => Effect.succeed({ capture }) }
}

const secretsOf = (known: FeedSecrets) => A.map(R.values(composeEnv(known)), Redacted.value)

describe("the inventory feed's commands", () => {
  it.effect(
    "stops and removes this checkout's project alone, with its secrets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { calls, tools } = dockerAnswering("")
      const ran = yield* ranIn({
        tree: {
          ".wrangler/private-feed/secrets.json": "{}",
          ".wrangler/private-feed/worker.json": "{}",
          ".wrangler/private-telemetry/http-port": "40002"
        },
        tools,
        run: holdingLock(
          Effect.gen(function* () {
            const app = yield* App
            const fs = yield* FileSystem.FileSystem
            const proxy = yield* localProxy
            yield* feed(["feed", "down"])
            const project = proxy.name("inventory-feed")
            expect(A.map(MutableRef.get(calls), ({ command, args }) => [command, ...args])).toEqual([
              ["docker", "compose", "-p", project, "-f", app.file("feed", "compose.yaml"), "down", "--volumes"]
            ])
            const left = yield* fs.readDirectory(app.file(".wrangler", "private-feed"))
            expect(left).toEqual([])
            const other = yield* app.exists(app.file(".wrangler", "private-telemetry", "http-port"))
            expect(other).toBe(true)
          })
        )
      })
      assertSuccess(ran.result, undefined)
      expect(ran.out).toEqual(["Inventory feed stopped and removed, with its copy."])
    })
  )

  it.effect(
    "keeps its secrets in files of the owner's alone, out of every argument",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { calls, tools } = dockerAnswering("127.0.0.1:40100\n")
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          Effect.gen(function* () {
            const app = yield* App
            const fs = yield* FileSystem.FileSystem
            const project = yield* feedProject
            const known = yield* project.mint
            const secrets = secretsOf(known)
            expect(A.dedupe(secrets)).toHaveLength(5)
            const port = yield* project.port({ known, of: "electric" })
            expect(port).toBe(40100)
            yield* project.publishSettings({ known, postgres: 40101, electric: port })
            const kept = yield* project.secrets
            assertSome(O.map(kept, secretsOf), secrets)
            for (const name of ["secrets.json", "worker.json"]) {
              const { mode } = yield* fs.stat(app.file(".wrangler", "private-feed", name))
              expect([name, mode & 0o777]).toEqual([name, 0o600])
            }
            const text = yield* fs.readFileString(app.file(".wrangler", "private-feed", "worker.json"))
            const settings = O.map(
              ComparisonFeedSettings.decodeJsonOption(text),
              ({ electric, reader, relaySecret }) => [
                electric.href,
                Redacted.value(reader),
                Redacted.value(relaySecret)
              ]
            )
            assertSome(settings, [
              "http://127.0.0.1:40100/",
              `postgresql://inventory_reader:${Redacted.value(known.reader)}@127.0.0.1:40101/feed`,
              Redacted.value(known.relaySecret)
            ])
            const words = A.join(
              A.flatMap(MutableRef.get(calls), ({ args }) => args),
              " "
            )
            expect(A.filter(secrets, (secret) => Str.includes(secret)(words))).toEqual([])
          })
        )
      })
      assertSuccess(ran.result, undefined)
      expect([ran.out, ran.err]).toEqual([[], []])
    })
  )

  it.effect(
    "publishes the table before Electric starts, and starts again with the same secrets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { calls, tools } = dockerAnswering("127.0.0.1:40100\n")
      const answering = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 200 }))
      const databases = MutableRef.make(A.empty<string>())
      const start = startFeed((url) =>
        Effect.sync(() => {
          MutableRef.update(databases, A.append(Redacted.value(url)))
          MutableRef.update(calls, A.append({ command: "tables", args: [], env: {} }))
        })
      ).pipe(Effect.provideService(FetchHttpClient.Fetch, answering))
      const kept = feedProject.pipe(
        Effect.flatMap(({ secrets }) => secrets),
        Effect.flatMap(Effect.fromOption),
        Effect.map(secretsOf)
      )
      const stepsOf = A.map(({ command, args }: ToolRun) => A.join([command, ...A.drop(args, 5)], " "))
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          Effect.gen(function* () {
            yield* start
            const first = yield* kept
            const steps = [
              "docker up --detach --wait postgres",
              "docker port postgres 5432",
              "tables",
              "docker exec -T postgres psql --quiet --username=postgres --dbname=feed --file=/feed/publish.sql",
              "docker up --detach electric",
              "docker port electric 3000"
            ]
            expect(stepsOf(MutableRef.get(calls))).toEqual(["docker down --volumes", ...steps])
            MutableRef.set(calls, A.empty())
            yield* start
            const second = yield* kept
            expect(stepsOf(MutableRef.get(calls))).toEqual(steps)
            expect(first).toHaveLength(5)
            expect(second).toEqual(first)
            expect(A.dedupe(MutableRef.get(databases))).toHaveLength(1)
            const words = A.flatMap(MutableRef.get(calls), ({ args }) => args)
            const console = yield* TestConsole.logLines
            const said = A.join([...words, ...A.map(console, String)], " ")
            expect(said).toContain("Restart one that is already running")
            expect(A.filter(first, (secret) => Str.includes(secret)(said))).toEqual([])
          })
        )
      })
      assertSuccess(ran.result, undefined)
    })
  )

  it.effect(
    "repeats what Docker said of a failure without the secrets in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const capture: AppShape["capture"] = ({ env }) =>
        Effect.succeed({
          code: 1,
          stdout: "",
          stderr: `no space left: ${A.join(
            A.map(R.values(env), (value) => (Redacted.isRedacted(value) ? Redacted.value(value) : value)),
            " "
          )}`
        })
      const ran = yield* ranIn({
        tree: {},
        tools: () => Effect.succeed({ capture }),
        run: holdingLock(
          Effect.gen(function* () {
            const project = yield* feedProject
            const known = FeedSecrets.mint()
            const { message } = yield* project.compose({ known, words: ["up"] }).pipe(Effect.flip)
            expect(message).toBe(
              `Docker Compose failed for ${project.project}. no space left: <secret> <secret> <secret> <secret> <secret>`
            )
          })
        )
      })
      assertSuccess(ran.result, undefined)
    })
  )

  it.effect(
    "tells a site that refuses the relay's secret from one that does not answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { tools } = dockerAnswering("127.0.0.1:40100\n")
      const refusing = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 403 }))
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          feedProject.pipe(
            Effect.flatMap(({ mint }) => mint),
            Effect.andThen(feed(["feed", "relay", "--origin", "http://127.0.0.1:4791"])),
            Effect.provideService(FetchHttpClient.Fetch, refusing)
          )
        )
      })
      assertFailure(
        ran.result,
        CommandFailed.make({
          message:
            "The site refused the relay. It was started with the settings of another feed: stop it and start it again with bun run beep app feed site."
        })
      )
      assertNone(relayRefusal(200))
      assertSome(relayRefusal(404), "The site offers no inventory feed. Start it with bun run beep app feed site.")
    })
  )

  for (const { origin, message } of [
    {
      origin: "https://inventory.example.org",
      message: "The relay reads only a site on this computer: http://127.0.0.1:…"
    },
    { origin: "http://192.0.2.1:4791", message: "The relay reads only a site on this computer: http://127.0.0.1:…" },
    {
      origin: "http://127.0.0.1:4791",
      message: "The inventory feed is not up. Start it with bun run beep app feed up."
    }
  ])
    it.effect(
      `relays nothing from ${origin} without a feed of its own`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const ran = yield* ranIn({
          tree: {},
          tools: noTools,
          run: holdingLock(feed(["feed", "relay", "--origin", origin]))
        })
        assertFailure(ran.result, CommandFailed.make({ message }))
      })
    )

  it("says how a pass ended in counts and names no organization", () => {
    const organizationId = OrganizationId.make("org_prairie")
    const stopped = RelayOutcome.cases.Stopped.make({ organizationId, reason: "Gap" })
    const outcomes = [RelayOutcome.cases.Behind.make({ organizationId }), stopped, stopped]
    expect(relayText(outcomes)).toBe("Organizations relayed. Behind: 1, Stopped (Gap): 2.")
    expect([hasStopped(outcomes), hasStopped(A.take(outcomes, 1))]).toEqual([true, false])
    expect(relayText([])).toBe("The inventory has no organizations.")
  })
})
