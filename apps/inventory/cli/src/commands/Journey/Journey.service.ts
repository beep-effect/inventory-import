/**
 * What a browser journey stands on: the browser it drives, a port nothing listens on, this checkout's development
 * server on that port, and Chromium launched. Both journeys (`journey grid-keys`, `journey two-reviewers`) reach them
 * through this one service, and each says in its own words what went wrong.
 *
 * @packageDocumentation
 */

import * as BunSocketServer from "@effect/platform-bun/BunSocketServer"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as NetAddress from "effect/net/NetAddress"

import type { Browser } from "playwright-core"
import { chromium } from "playwright-core"

import { App } from "../../App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../../Cli.errors.ts"
import { BrowserMissing, ServerLate, ServerStopped, StepThrew } from "./Journey.errors.ts"
import { browserPlaces, serverLimit, servesOn, withoutColour } from "./Journey.rules.ts"

/** What the development server is started with: its port, and the variables it gets beside the process's own. */
export interface ServerRun {
  readonly port: number
  readonly env: Readonly<Record<string, string>>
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
  /** Chromium (or Chrome) at `executablePath`, headless and without its sandbox; closed when the scope closes. */
  readonly launched: (executablePath: string) => Effect.Effect<Browser, StepThrew, Scope.Scope>
}

/** What a step threw, kept whole for the journey to word. */
const threw = (thrown: unknown) => StepThrew.make({ thrown })

const make = Effect.gen(function* () {
  const app = yield* App

  const browser: JourneyShape["browser"] = Effect.gen(function* () {
    const named = yield* Config.option(Config.String("CHROME_PATH")).pipe(Effect.orElseSucceed(O.none))
    const places = browserPlaces(named)
    const found = yield* Effect.findFirst(places, (place) => app.exists(place))
    return yield* Effect.fromOption(found).pipe(Effect.mapError(() => BrowserMissing.make({ places })))
  })

  const freePort: JourneyShape["freePort"] = Effect.scoped(
    Effect.gen(function* () {
      const probe = yield* BunSocketServer.make({ port: 0, host: "127.0.0.1" }).pipe(Effect.mapError(threw))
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
    const said = yield* Ref.make("")
    const ready = yield* Deferred.make<void>()
    // Every piece is read, also after the server is ready: a pipe nobody reads fills, and the server stops.
    yield* server.said.pipe(
      Stream.runForEach((piece) =>
        Ref.updateAndGet(said, (before) => `${before}${withoutColour(piece)}`).pipe(
          Effect.flatMap((text) =>
            Effect.when(Deferred.succeed(ready, undefined), Effect.succeed(servesOn({ said: text, port: run.port })))
          )
        )
      ),
      Effect.forkScoped
    )
    const trimmed = Ref.get(said).pipe(Effect.flatMap(S.decodeEffect(S.Trim)), Effect.orDie)
    const stopped = Effect.gen(function* () {
      const code = yield* server.exited
      const text = yield* trimmed
      return yield* ServerStopped.make({ code, said: text })
    })
    const late = Effect.gen(function* () {
      const text = yield* trimmed
      return yield* ServerLate.make({ port: run.port, said: text })
    })
    yield* Deferred.await(ready).pipe(
      Effect.raceFirst(stopped),
      Effect.timeoutOrElse({ duration: serverLimit, orElse: () => late })
    )
  })

  const launched: JourneyShape["launched"] = (executablePath) =>
    Effect.acquireRelease(
      Effect.tryPromise({ try: () => chromium.launch({ executablePath, args: ["--no-sandbox"] }), catch: threw }),
      (opened) => Effect.promise(() => opened.close())
    )

  return Journey.of({ browser, freePort, served, launched })
})

/**
 * What a journey stands on.
 *
 * @category services
 */
export class Journey extends Context.Service<Journey, JourneyShape>()(
  "@inventory/app/cli/src/commands/Journey/Journey.service/Journey"
) {
  /** The journey's ground, on the app around the CLI. */
  static readonly layer = Layer.effect(Journey, make)
}
