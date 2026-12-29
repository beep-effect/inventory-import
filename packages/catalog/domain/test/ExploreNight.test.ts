/**
 * The seed of the nightly search: the number a run was given, or the day's own, and a refusal that says what to type.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as TestClock from "effect/testing/TestClock"

import { seedOfTheDay } from "./exploreNight.ts"

/** The seed of a run whose environment is `env`. */
const seedWith = (env: Record<string, string>) =>
  Effect.provideService(seedOfTheDay(), ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env }))

it.effect(
  "numbers in a row give as many seeds on one day",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const nights = A.range(0, 12)
    const seeds = yield* Effect.forEach(nights, (night) => seedWith({ EXPLORE_SEED: `${night}` }), { concurrency: 1 })
    expect(seeds).toEqual(nights)
  })
)

it.effect.each([
  { when: "absent", env: {} },
  { when: "empty, as a workflow passes an input nobody typed", env: { EXPLORE_SEED: "" } }
])(
  "the seed is the day since 1970 when the number is $when",
  Effect.fnUntraced(function* ({ env }): Effect.fn.Return<void> {
    yield* Duration.hours(24 * 5 + 9).pipe(Duration.toMillis, TestClock.setTime)
    const one = yield* seedWith(env)
    yield* TestClock.adjust(Duration.days(1))
    const next = yield* seedWith(env)
    expect({ one, next }).toEqual({ one: 5, next: 6 })
  })
)

it.effect.each([{ typed: "1.5" }, { typed: "-1" }, { typed: "1e3" }, { typed: "tonight" }, { typed: " " }])(
  "a number that is not whole is refused in words that say what to type: $typed",
  Effect.fnUntraced(function* ({ typed }): Effect.fn.Return<void> {
    const said = yield* seedWith({ EXPLORE_SEED: typed }).pipe(
      Effect.map((seed) => `took ${seed}`),
      Effect.catchCause(flow(Cause.pretty, Effect.succeed))
    )
    expect(said).toContain("Expected a whole number in digits, such as 12, or nothing for the day's own")
    expect(said).toContain("EXPLORE_SEED")
  })
)
