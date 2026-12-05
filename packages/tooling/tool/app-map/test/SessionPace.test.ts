/**
 * Exercise simultaneous admissions and independent action spacing at the edges of a rolling minute.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as TestClock from "effect/testing/TestClock"

import { pass, refuse } from "../src/Guard.rules.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"

const api = "https://api.test/records"
const assets = "https://static.test/image.png"

it.effect(
  "rechecks waiting reads at their individual expiry times and lets unrelated decisions proceed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const pace = yield* makeSessionPace({ apiHost: "api.test", pace: { requestsPerMinute: 2, actionIntervalMs: 3000 } })
    const released: Array<bigint> = []
    const enter = pace
      .request(api, () => pass)
      .pipe(
        Effect.andThen(Clock.monotonicTimeNanos),
        Effect.tap((time) =>
          Effect.sync(() => {
            released.push(time)
          })
        )
      )
    yield* enter
    yield* TestClock.adjust("30 seconds")
    yield* enter
    const first = yield* Effect.forkChild(enter)
    const second = yield* Effect.forkChild(enter)
    yield* TestClock.adjust("29999 millis")
    expect(released).toEqual([0n, 30_000_000_000n])
    const denial = refuse("not permitted")
    const refused = yield* pace.request(api, () => denial)
    expect(refused).toEqual(denial)
    const other = yield* pace.request(assets, (count) => {
      expect(count).toBe(0)
      return pass
    })
    expect(other).toEqual(pass)
    const actionTime = yield* pace.action(Clock.monotonicTimeNanos)
    expect(actionTime).toBe(59_999_000_000n)
    yield* TestClock.adjust("1 millis")
    expect(released).toHaveLength(3)
    yield* TestClock.adjust("30 seconds")
    yield* Fiber.join(first)
    yield* Fiber.join(second)
    expect(released).toEqual([0n, 30_000_000_000n, 60_000_000_000n, 90_000_000_000n])
  })
)

it.effect(
  "spaces actions while polling reads use only the API budget",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const pace = yield* makeSessionPace({ apiHost: "api.test", pace: { requestsPerMinute: 1, actionIntervalMs: 3000 } })
    const first = yield* pace.action(Clock.monotonicTimeNanos)
    const second = yield* Effect.forkChild(pace.action(Clock.monotonicTimeNanos))
    yield* pace.request(api, () => pass)
    yield* TestClock.adjust("2999 millis")
    expect(second.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust("1 millis")
    const admitted = yield* Fiber.join(second)
    expect(admitted - first).toBe(3_000_000_000n)
  })
)

it.effect(
  "counts only the named API paths when the API host also serves the page's assets",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const pace = yield* makeSessionPace({
      apiHost: "app.test",
      apiPaths: ["/api/"],
      pace: { requestsPerMinute: 1, actionIntervalMs: 0 }
    })
    yield* pace.request("https://app.test/api/v1/session", () => pass)
    for (let chunk = 0; chunk < 40; chunk++) {
      const asset = yield* pace.request(`https://app.test/assets/chunk-${chunk}.js`, (count) => {
        expect(count).toBe(0)
        return pass
      })
      expect(asset).toEqual(pass)
    }
    const held = yield* Effect.forkChild(pace.request("https://app.test/api/v1/items", () => pass))
    yield* TestClock.adjust("59999 millis")
    expect(held.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust("1 millis")
    const joined = yield* Fiber.join(held)
    expect(joined).toEqual(pass)
  })
)
