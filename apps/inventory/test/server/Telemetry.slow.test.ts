import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Scheduler from "effect/Scheduler"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { toTracedServe } from "../../src/server/App.layer.ts"
import { RequestTelemetry } from "../../src/server/RequestTelemetry.service.ts"
import { collector } from "../../src/server/Telemetry.layer.ts"
import {
  afterAnswerInto,
  inMemoryApp,
  settingsLayer,
  settled,
  standInHttp,
  testOrigin,
  testSettings,
  unreachable
} from "./support/app.ts"

// A collector that cannot be reached (src/server/Telemetry.layer.ts): its exporters retry each batch for seconds under
// `waitUntil`. The first failed connection marks a miss, and for thirty seconds after it nothing is built for the
// collector, so later requests stop paying for it. The stand-in at http://collector.test refuses every connection: the
// app's HTTP client, answered in Effect. The exporters' retry delays and the cooldown share the test clock.

const endpoint = "http://collector.test"

const tom = Member.make({
  id: MemberId.make("mem_tom"),
  name: "Tom Becker",
  role: "editor",
  organizationId: OrganizationId.make("org_northline"),
  organizationName: "Sample Supply Co. (test)"
})

it.effect(
  "after a refused connection, the next requests build nothing for the collector until the cooldown ends",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const settings = { ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint }
    const first = yield* Deferred.make<string>()
    const attempts: Array<{ readonly url: string; readonly at: number }> = []
    const network = standInHttp((request) =>
      Clock.currentTimeMillis.pipe(
        Effect.tap((at) => {
          attempts.push({ url: request.url, at })
          return Deferred.succeed(first, request.url)
        }),
        Effect.andThen(unreachable(request))
      )
    )
    const time = yield* Effect.context().pipe(
      Effect.map((context) => context.pipe(Context.pick(Clock.Clock, Scheduler.Scheduler), Layer.succeedContext))
    )
    const pending: Array<Fiber.Fiber<void>> = []
    const served = yield* Effect.acquireRelease(
      Effect.sync(() =>
        toTracedServe({
          app: inMemoryApp({
            docs: false,
            member: tom,
            ai: OpenRouterTest.off("noKey", ModelId.make("test/model")),
            http: network,
            settings
          }).pipe(Layer.merge(time)),
          telemetry: RequestTelemetry.layer.pipe(
            Layer.provide(collector({ production: false })),
            Layer.provide(network),
            Layer.provide(settingsLayer(settings)),
            Layer.merge(time)
          ),
          afterAnswer: afterAnswerInto(pending)
        })
      ),
      (served) => served.dispose
    )
    const ask = () => served.serve(new Request(`${testOrigin}/api/v1/identity/me`))
    expect((yield* ask()).status).toBe(200)
    const firstUrl = yield* Deferred.await(first)
    const flushed = yield* settled(pending).pipe(Effect.forkChild)
    // OtlpExporter retries transient failures at one-second intervals.
    yield* TestClock.adjust("4 seconds")
    expect(flushed.pollUnsafe()).toBeDefined()
    yield* Fiber.join(flushed)
    const afterFirst = attempts.length
    expect(afterFirst).toBeGreaterThan(0)
    expect(A.some(attempts, ({ url, at }) => url === firstUrl && at === 1000)).toBe(true)
    const lastMiss = Math.max(...A.map(attempts, ({ at }) => at))
    // The miss is remembered: two more requests answer, and neither tries the collector.
    expect((yield* ask()).status).toBe(200)
    yield* TestClock.setTime(lastMiss + 30_000)
    expect((yield* ask()).status).toBe(200)
    const duringCooldown = yield* settled(pending).pipe(Effect.forkChild)
    yield* TestClock.adjust("0 millis")
    expect(attempts.length).toBe(afterFirst)
    expect(duringCooldown.pollUnsafe()).toBeDefined()
    yield* Fiber.join(duringCooldown)

    yield* TestClock.adjust("1 millis")
    expect((yield* ask()).status).toBe(200)
    const afterCooldown = yield* settled(pending).pipe(Effect.forkChild)
    yield* TestClock.adjust("4 seconds")
    expect(afterCooldown.pollUnsafe()).toBeDefined()
    yield* Fiber.join(afterCooldown)
    expect(attempts.length).toBeGreaterThan(afterFirst)
  })
)
