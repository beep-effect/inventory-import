/**
 * What a browser journey stands on: the browser it drives, a port nothing listens on, this checkout's development
 * server on that port, and Chromium launched. Both journeys (`journey grid-keys`, `journey two-reviewers`) reach them
 * through this one service, and each says in its own words what went wrong.
 *
 * @packageDocumentation
 */

import * as BunSocketServer from "@effect/platform-bun/BunSocketServer"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as NetAddress from "effect/net/NetAddress"

import type { Browser } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { $I } from "../../../../src/internal/identity.ts"
import type { Running } from "../../App.service.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { seedLocalPeople } from "../Seeds/LocalFounding.task.ts"
import type { JourneyFailed } from "./Journey.errors.ts"
import { BrowserMissing, ServerLate, ServerStopped, StepThrew } from "./Journey.errors.ts"
import { catalogOrigin, journeyLimit, serverLimit, servesOn, withoutColour } from "./Journey.rules.ts"
import { lateWords, noBrowser, stoppedWords } from "./TwoReviewers.rules.ts"

/** What the development server is started with: its port, and the variables it gets beside the process's own. */
export interface ServerRun {
  readonly port: number
  readonly env: R.ReadonlyRecord<string, string>
}

/**
 * What a journey stands on.
 *
 * @category services
 */
export interface JourneyShape {
  /** The browser to drive: the one CHROME_PATH names, or the first of the usual places that is there. */
  readonly browser: Effect.Effect<string, BrowserMissing>
  /** A port nothing listens on, asked of the system, so the server started on it is the only one that answers. */
  readonly freePort: Effect.Effect<number, StepThrew>
  /**
   * This checkout's development server (Vite, without colour) on the run's port, ready once it says it serves that
   * port. It is stopped when the scope closes; one that stops first, or says nothing of the port in 180 s, fails.
   */
  readonly served: (
    run: ServerRun
  ) => Effect.Effect<void, ServerStopped | ServerLate | CommandFailed | ToolUnstarted, Scope.Scope>
  /** The website origin after the seed succeeds on a disposable stack, stopped when the scope closes. */
  readonly servedCatalog: Effect.Effect<string, ServerStopped | ServerLate | ToolUnstarted | CommandFailed, Scope.Scope>
  /** Chromium (or Chrome) at `executablePath`, headless and without its sandbox; closed when the scope closes. */
  readonly launched: (executablePath: string) => Effect.Effect<Browser, StepThrew, Scope.Scope>
}

/**
 * Wait for this process's ready message while continuing to drain its output for the whole scope.
 *
 * @category processes
 */
export const waitForServer = Effect.fn("Journey.waitForServer")(function* (input: {
  readonly server: Running
  readonly port: number
  readonly originFrom: (said: string) => O.Option<string>
}): Effect.fn.Return<string, ServerStopped | ServerLate, Scope.Scope> {
  const said = yield* Ref.make("")
  const ready = yield* Deferred.make<string>()
  // Every piece is read, also after the server is ready: a pipe nobody reads fills, and the server stops.
  yield* input.server.said.pipe(
    Stream.runForEach((piece) =>
      Ref.updateAndGet(said, (before) => `${before}${withoutColour(piece)}`).pipe(
        Effect.flatMap((text) =>
          O.match(input.originFrom(text), {
            onNone: () => Effect.void,
            onSome: (origin) => Deferred.succeed(ready, origin).pipe(Effect.asVoid)
          })
        ),
        Effect.when(
          ready.pipe(
            Deferred.isDone,
            Effect.map((done) => !done)
          )
        )
      )
    ),
    Effect.forkScoped
  )
  const trimmed = Ref.get(said).pipe(Effect.map(Str.trim))
  const stopped = Effect.gen(function* () {
    const code = yield* input.server.exited
    const text = yield* trimmed
    return yield* ServerStopped.make({ code, said: text })
  })
  const late = Effect.gen(function* () {
    const text = yield* trimmed
    return yield* ServerLate.make({ port: input.port, said: text })
  })
  return yield* Deferred.await(ready).pipe(
    Effect.raceFirst(stopped),
    Effect.timeoutOrElse({ duration: serverLimit, orElse: () => late })
  )
})

/**
 * Close a page when its scope ends, waiting ten seconds at most: a Chromium that has stopped answering never says the
 * page closed, and the journey's own failure would wait for it. Closing the browser ends the page all the same.
 *
 * @category programs
 */
export const closing = (close: Parameters<typeof Effect.promise<void>>[0]): Effect.Effect<void> =>
  Effect.promise(close).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () => Console.warn("A page did not close within 10 seconds.")
    })
  )

/**
 * Play a journey in a scope of its own and end it after `journeyLimit`.
 *
 * **Details**
 *
 * Opening a page, closing it, counting what it holds and reading an answer's body wait without a limit of their own. A
 * journey that hangs there would run until its job is ended, and nothing would say where it stopped.
 *
 * @category programs
 */
export const withinLimit = <A, E, R>(input: {
  readonly name: string
  readonly play: Effect.Effect<A, E, R>
}): Effect.Effect<A, E | CommandFailed, Exclude<R, Scope.Scope>> =>
  Effect.scoped(input.play).pipe(
    Effect.timeoutOrElse({
      duration: journeyLimit,
      orElse: () =>
        CommandFailed.make({
          message: `${input.name} FAIL  It did not end within ${journeyLimit}.`
        })
    })
  )

const make = Effect.gen(function* () {
  const app = yield* App
  const http = yield* HttpClient.HttpClient

  const browser: JourneyShape["browser"] = findSystemChrome(app.exists).pipe(BrowserMissing.mapError())

  const freePort: JourneyShape["freePort"] = Effect.scoped(
    Effect.gen(function* () {
      const probe = yield* BunSocketServer.make({ port: 0, host: "127.0.0.1" }).pipe(StepThrew.mapError())
      return NetAddress.isInetAddress(probe.address)
        ? probe.address.port
        : yield* StepThrew.make({ thrown: "the system gave no port" })
    })
  )

  const served: JourneyShape["served"] = Effect.fn("Journey.served")(function* (
    run: ServerRun
  ): Effect.fn.Return<void, ServerStopped | ServerLate | CommandFailed | ToolUnstarted, Scope.Scope> {
    const vite = yield* app.installed(".bin/vite")
    const server = yield* app.running({
      command: vite,
      args: ["--port", `${run.port}`, "--strictPort"],
      env: { ...run.env, NO_COLOR: "1", FORCE_COLOR: "0" }
    })
    yield* waitForServer({
      server,
      port: run.port,
      originFrom: (said) => O.liftPredicate(`http://localhost:${run.port}`, () => servesOn({ said, port: run.port }))
    })
  })

  const servedCatalog: JourneyShape["servedCatalog"] = Effect.gen(function* () {
    const server = yield* app.running({
      command: "bun",
      args: ["run", "--cwd", app.file("..", ".."), "beep", "infra", "dev"],
      env: { NO_COLOR: "1", FORCE_COLOR: "0", INVENTORY_JOURNEY_SEED: "true" }
    })
    const origin = yield* waitForServer({ server, port: 1337, originFrom: catalogOrigin })
    // Fail here with the seed's diagnostic before a browser can try to open an account with no organization.
    yield* seedLocalPeople(origin).pipe(Effect.provideService(HttpClient.HttpClient, http))
    return origin
  })

  const launched: JourneyShape["launched"] = (executablePath) =>
    Effect.acquireRelease(
      Effect.tryPromise({
        try: () => chromium.launch({ executablePath, args: ["--no-sandbox"] }),
        catch: StepThrew.fromCause
      }),
      // Playwright kills a Chromium that has not closed after thirty seconds.
      (opened) => Effect.promise(() => opened.close())
    )

  return Journey.of({ browser, freePort, served, servedCatalog, launched })
})

/**
 * What a journey stands on.
 *
 * @category services
 */
export class Journey extends Context.Service<Journey, JourneyShape>()($I.id("Journey")) {
  /** The journey's ground, on the app around the CLI. */
  static readonly layer = Layer.effect(Journey, make)
}

/**
 * One step of a journey in the browser: the page's promise, failing as `CommandFailed` with the sentence `message` when
 * it rejects. The rejection itself is dropped, since a Playwright error can include the text typed into the page.
 *
 * @category constructors
 */
export const step =
  (message: string) =>
  <A>(run: Parameters<typeof Effect.promise<A>>[0]): Effect.Effect<A, CommandFailed> =>
    Effect.tryPromise({ try: run, catch: () => CommandFailed.make({ message }) }).pipe(
      // Only a limit around the step ends it this way, and that limit cannot say which step it cut off.
      Effect.onInterrupt(() => Console.error(`Cut off while waiting on this step: ${message}`))
    )

/**
 * The disposable Inventory site served and Chromium launched on it: where a journey that signs in on the site starts.
 *
 * @category programs
 */
export const servedInChromium: Effect.Effect<
  { readonly origin: string; readonly browser: Browser },
  ServerStopped | ServerLate | ToolUnstarted | CommandFailed | BrowserMissing | StepThrew,
  Journey | Scope.Scope
> = Effect.gen(function* () {
  const journey = yield* Journey
  const origin = yield* journey.servedCatalog
  const executable = yield* journey.browser
  const browser = yield* journey.launched(executable)
  return { origin, browser }
})

/**
 * Translate browser and Dev server failures for a named journey. Each command controls which browser
 * details are safe to include in its diagnostic.
 *
 * @category constructors
 */
export const journeyFailures = (input: {
  readonly name: string
  readonly stepMessage: (error: StepThrew) => string
}) => {
  const failed = (words: string) => Effect.fail(CommandFailed.make({ message: `${input.name} FAIL  ${words}` }))
  return {
    BrowserMissing: (error: BrowserMissing) => failed(noBrowser(error.places)),
    StepThrew: (error: StepThrew) => error.pipe(input.stepMessage, failed),
    JourneyFailed: (error: JourneyFailed) => failed(error.message),
    ServerStopped: (error: ServerStopped) => error.pipe(stoppedWords, failed),
    ServerLate: (error: ServerLate) => error.pipe(lateWords, failed)
  }
}
