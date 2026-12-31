/**
 * The inventory feed's commands with Docker stood in for. The rules that would hurt if wrong: a command touches this
 * checkout's own project and no other, a secret is never an argument or a printed line, and the relay sends its secret
 * to this computer alone.
 *
 * @packageDocumentation
 */

import type * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, vi } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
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
import { feedForJourney } from "../src/commands/Journey/ComparisonStand.task.ts"
import { Journey } from "../src/commands/Journey/Journey.service.ts"
import { built, cliOf, journeyServices, noTools, ranIn } from "./support/folder.ts"

const feed = (words: ReadonlyArray<string>) => cliOf(feedCommand)(words).pipe(built(journeyServices))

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

/** All six: the five that Compose is given, and the one the relay shows the site. */
const secretsOf = (known: FeedSecrets) => A.map([...R.values(composeEnv(known)), known.relaySecret], Redacted.value)

const notUp = CommandFailed.make({ message: "The inventory feed is not up. Start it with bun run beep app feed up." })

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** A process that said `stdout` and ended with `code`. */
const ended = ({ stdout, code }: { readonly stdout: string; readonly code: number }) => {
  const said = Stream.make(stdout).pipe(Stream.encodeText)
  const exit = ChildProcessSpawner.ExitCode(code)
  return ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Effect.succeed(exit),
    exitStatus: Effect.succeed(Exited({ code: exit })),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: said,
    stderr: Stream.empty,
    all: said,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void)
  })
}

const worker = ".cloudflare/output/v1/workers/inventory"

/** What the build of the site reads of a checkout, with the two tools it looks for. */
const checkout = {
  ...R.fromIterableWith(
    [
      ...["src/main.ts", "public/robots.txt", "index.html", "cloudflare.config.ts", "vite.config.ts", "package.json"],
      ...["tsconfig.json", "cli/tsconfig.json"]
    ],
    (file) => [`apps/inventory/${file}`, ""]
  ),
  "node_modules/vite/bin/vite.js": "",
  "node_modules/alchemy/bin/cli.js": ""
}

/**
 * `feed site` on a fresh checkout whose feed was started when Docker published other ports. Docker, the build and the
 * preview are stood in for: the build leaves a Worker, and the preview stops at once. Gives how the command ended,
 * and the settings the preview was started with beside those in the feed's own file.
 */
const servingSite = Effect.fnUntraced(function* (health: number): Effect.fn.Return<
  {
    readonly failure: unknown
    readonly given: O.Option<string>
    readonly kept: string
    readonly started: ReadonlyArray<string>
  },
  never,
  App | NodeServices.NodeServices | HttpClient.HttpClient | Scope.Scope
> {
  const whole = yield* App
  const fs = yield* FileSystem.FileSystem
  const started = MutableRef.make(A.empty<ChildProcess.StandardCommand>())
  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (
      command: ChildProcess.Command
    ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
      if (command._tag !== "StandardCommand") return ended({ stdout: "", code: 1 })
      MutableRef.update(started, A.append(command))
      if (command.command === "docker") return ended({ stdout: "127.0.0.1:40100\n", code: 0 })
      if (command.command !== "node") return ended({ stdout: "", code: 7 })
      const output = `${command.options.cwd}/${worker}`
      yield* fs.makeDirectory(`${output}/bundle/assets`, { recursive: true })
      yield* fs.writeFileString(`${output}/worker.config.json`, "{}")
      yield* fs.writeFileString(`${output}/bundle/index.js`, "")
      return ended({ stdout: "", code: 0 })
    })
  )
  const answering = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: health }))
  const run = Effect.gen(function* () {
    const app = yield* App
    const journey = yield* Journey
    const project = yield* feedProject
    const known = yield* project.mint
    yield* project.publishSettings({ known, postgres: 39_001, electric: 39_002 })
    const failure = yield* cliOf(feedCommand)(["feed", "site"]).pipe(
      Effect.provideService(Journey, Journey.of({ ...journey, freePort: Effect.succeed(40_199) })),
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ PATH: "/bin", HOME: app.dir })),
      Effect.flip
    )
    const kept = yield* fs.readFileString(app.file(".wrangler", "private-feed", "worker.json"))
    const commands = MutableRef.get(started)
    const given = A.findFirst(commands, ({ command }) => command === "bun").pipe(
      O.flatMap(({ options }) => O.fromNullishOr(options.env?.INVENTORY_FEED)),
      O.map((value) => (Redacted.isRedacted(value) ? Redacted.value(value) : value))
    )
    return { failure, given, kept, started: A.dedupe(A.map(commands, ({ command }) => command)) }
  })
  return yield* run.pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: whole.dir })),
    built(journeyServices.pipe(Layer.provideMerge(App.inFolder(whole.file("apps", "inventory"))))),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.provideService(FetchHttpClient.Fetch, answering),
    Effect.orDie
  )
})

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
    "refuses a fresh feed where one is there, and leaves that one alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { calls, tools } = dockerAnswering("")
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          Effect.gen(function* () {
            const project = yield* feedProject
            const known = yield* project.mint
            MutableRef.set(calls, A.empty())
            const refused = yield* feed(["feed", "up", "--fresh"]).pipe(Effect.flip)
            expect(refused).toEqual(
              CommandFailed.make({
                message: "This checkout already has an inventory feed. Remove it with bun run beep app feed down."
              })
            )
            const kept = yield* project.secrets
            assertSome(O.map(kept, secretsOf), secretsOf(known))
          })
        )
      })
      assertSuccess(ran.result, undefined)
      expect(MutableRef.get(calls)).toEqual([])
    })
  )

  it.effect(
    "leaves nothing of a fresh feed that could not be started",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const calls = MutableRef.make(A.empty<string>())
      const capture: AppShape["capture"] = ({ args }) =>
        Effect.sync(() => {
          const words = A.join(A.drop(args, 5), " ")
          MutableRef.update(calls, A.append(words))
          return { code: Str.startsWith("up")(words) ? 1 : 0, stdout: "", stderr: "no space left" }
        })
      const ran = yield* ranIn({
        tree: {},
        tools: () => Effect.succeed({ capture }),
        run: holdingLock(
          Effect.gen(function* () {
            const refused = yield* feed(["feed", "up", "--fresh"]).pipe(Effect.flip)
            expect(refused).toMatchObject({ message: expect.stringContaining("no space left") })
            const project = yield* feedProject
            const kept = yield* project.secrets
            assertNone(kept)
          })
        )
      })
      assertSuccess(ran.result, undefined)
      expect(MutableRef.get(calls)).toEqual(["down --volumes", "up --detach --wait postgres", "down --volumes"])
    })
  )

  for (const { code, started, ends } of [
    { code: 1, started: "refused", ends: [["up", "--fresh"]] },
    { code: 0, started: "started", ends: [["up", "--fresh"], ["down"]] }
  ])
    it.effect(
      `removes at a journey's end only a feed the journey started: ${started}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const verbs = MutableRef.make(A.empty<ReadonlyArray<string>>())
        const attach: AppShape["attach"] = ({ command, args }) =>
          Effect.sync(() => {
            expect(command).toBe("flock")
            MutableRef.update(verbs, A.append(A.drop(args, 5)))
            return code
          })
        const ran = yield* ranIn({
          tree: {},
          tools: () => Effect.succeed({ attach }),
          run: Effect.gen(function* () {
            const app = yield* App
            const environment = ConfigProvider.fromUnknown({ HOME: app.dir })
            const ended = yield* feedForJourney().pipe(
              Effect.scoped,
              Effect.provideService(ConfigProvider.ConfigProvider, environment),
              built(journeyServices),
              Effect.exit
            )
            expect(Exit.isSuccess(ended)).toBe(code === 0)
          })
        })
        assertSuccess(ran.result, undefined)
        expect(MutableRef.get(verbs)).toEqual(ends)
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
            expect(A.dedupe(secrets)).toHaveLength(6)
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
    "publishes Electric on a port it is given, and lets Docker choose otherwise",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { calls, tools } = dockerAnswering("")
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          Effect.gen(function* () {
            const project = yield* feedProject
            const known = FeedSecrets.mint()
            yield* project.compose({ known, words: ["up"], electric: O.some(40_107) })
            yield* project.compose({ known, words: ["up"] })
            const ports = pipe(
              MutableRef.get(calls),
              A.map(({ env }) => O.fromUndefinedOr(env?.FEED_ELECTRIC_PORT))
            )
            expect(ports).toEqual([O.some("40107"), O.none()])
          })
        )
      })
      assertSuccess(ran.result, undefined)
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
            expect(first).toHaveLength(6)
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

  it.effect(
    "says that a site which does not answer was not relayed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { tools } = dockerAnswering("127.0.0.1:40100\n")
      const refused = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError("fetch failed"))
      const ran = yield* ranIn({
        tree: {},
        tools,
        run: holdingLock(
          feedProject.pipe(
            Effect.flatMap(({ mint }) => mint),
            Effect.andThen(feed(["feed", "relay", "--origin", "http://127.0.0.1:4791"])),
            Effect.provideService(FetchHttpClient.Fetch, refused)
          )
        )
      })
      assertFailure(
        ran.result,
        CommandFailed.make({
          message: "The inventory could not be relayed: the site or the feed's database did not answer."
        })
      )
      expect(refused).toHaveBeenCalledOnce()
    })
  )

  it.effect(
    "builds the site in a fresh checkout and gives it the settings with the ports of now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const ran = yield* ranIn({
        tree: checkout,
        run: Effect.gen(function* () {
          const { failure, given, kept, started } = yield* servingSite(200)
          // The build and the preview both ran, and the preview is the one that stopped.
          expect(started).toEqual(["docker", "node", "bun"])
          expect(failure).toMatchObject({ message: expect.stringContaining("exited with code 7 before it was ready") })
          assertSome(given, kept)
          const electric = O.map(ComparisonFeedSettings.decodeJsonOption(kept), (settings) => settings.electric.href)
          assertSome(electric, "http://127.0.0.1:40100/")
        }).pipe(Effect.scoped)
      })
      assertSuccess(ran.result, undefined)
    })
  )

  it.effect(
    "refuses the site before its build while the feed does not answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const ran = yield* ranIn({
        tree: checkout,
        run: Effect.gen(function* () {
          const { failure, given, started } = yield* servingSite(503)
          expect(failure).toEqual(notUp)
          assertNone(given)
          expect(started).toEqual(["docker"])
        }).pipe(Effect.scoped)
      })
      assertSuccess(ran.result, undefined)
    })
  )

  it.effect(
    "refuses the site without a feed of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const ran = yield* ranIn({ tree: {}, tools: noTools, run: holdingLock(feed(["feed", "site"])) })
      assertFailure(ran.result, notUp)
    })
  )

  for (const { origin, message } of [
    {
      origin: "https://inventory.example.org",
      message: "The relay reads only a site on this computer: http://127.0.0.1:… or http://localhost:…"
    },
    {
      origin: "http://192.0.2.1:4791",
      message: "The relay reads only a site on this computer: http://127.0.0.1:… or http://localhost:…"
    },
    {
      origin: "https://localhost:4791",
      message: "The relay reads only a site on this computer: http://127.0.0.1:… or http://localhost:…"
    },
    {
      origin: "http://localhost:4791",
      message: "The inventory feed is not up. Start it with bun run beep app feed up."
    },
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
