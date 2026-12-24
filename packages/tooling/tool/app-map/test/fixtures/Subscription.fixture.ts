/**
 * Run the same socket owner against a loopback peer under Node and Bun.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { buildSchema } from "graphql"

import type { CaptureRefusal } from "../../src/CaptureRefusals.task.ts"
import { installCaptureSocket } from "../../src/CaptureSocket.task.ts"
import type { Decision } from "../../src/Guard.rules.ts"
import { observeOwnerSockets } from "../../src/OwnerSocket.task.ts"
import type { SessionPace } from "../../src/SessionPace.task.ts"
import { makeSessionPace } from "../../src/SessionPace.task.ts"
import { Target } from "../../src/Target.schema.ts"
import { fixtureBrowser } from "./Browser.fixture.ts"

/** Check the browser event sequence and return the owner observations for the harness. */
export const subscriptionTrial = Effect.fn("Fixture.subscriptionTrial")(function* (origin: string): Effect.fn.Return<
  {
    readonly counts: ReadonlyArray<number>
    readonly refusals: ReadonlyArray<readonly [string, string]>
    readonly stops: ReadonlyArray<string>
    readonly traffic: ReadonlyArray<string>
    readonly agent: string
  },
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const { context, raw } = yield* fixtureBrowser()
  yield* Effect.promise(() => context.setOffline(true))
  yield* Effect.promise(() => context.addCookies([{ url: origin, name: "session", value: "fixture", httpOnly: true }]))
  const traffic: string[] = []
  yield* observeOwnerSockets({
    context,
    emit: (line) => {
      traffic.push(line.kind)
    }
  })
  const host = new URL(origin).host
  const target = Target.make({
    id: "socket-fixture",
    hosts: [host],
    apiHost: host,
    graphqlPaths: ["/graphql", "/graphql-refused"],
    denyPaths: [],
    rules: [],
    pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
    capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [],
    folders: { raw, lock: "unused", map: "unused" }
  })
  const budget = yield* makeSessionPace(target)
  const counts: number[] = []
  const request: SessionPace["request"] = dual(
    2,
    (url: string, decide: (count: number) => Decision): Effect.Effect<Decision> =>
      budget.request(url, (count) => {
        counts.push(count)
        return decide(count)
      })
  )
  const refusals: Array<readonly [string, string]> = []
  const stops: string[] = []
  yield* installCaptureSocket({
    context,
    target,
    pace: Struct.assign(budget, { request }),
    schema: buildSchema(
      "type Query { ready: Boolean } type Subscription { tick: String } type Mutation { mark: Boolean }"
    ),
    onRefusal: ({ key, reason }: CaptureRefusal): void => {
      refusals.push([key, reason])
    },
    stop: (reason) => {
      stops.push(reason)
    }
  })
  yield* Effect.promise(() => context.setOffline(false))
  const page = yield* Effect.promise(() => context.newPage())
  yield* Effect.promise(() => page.goto(origin))
  yield* Effect.promise(() =>
    page
      .getByText("graphql-transport-ws ready 4001 done 1008 1008 error 1006", { exact: true })
      .waitFor({ timeout: 8000 })
  )

  const agent = yield* Effect.promise(() => page.evaluate<string>("navigator.userAgent"))
  return { counts, refusals, stops, traffic, agent }
})
