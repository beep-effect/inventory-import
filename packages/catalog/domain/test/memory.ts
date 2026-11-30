/**
 * The library's memory host for a test, on the test's clock: one helper for every test that hosts the catalog's model
 * in memory.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as InMemory from "@alchemy.run/domain/InMemory"

/**
 * The library's memory host, stamping each command with the test's clock instead of the wall clock it reads by default
 * (`Date.now()` in `@alchemy.run/domain/InMemory`), so its stamps and its timers follow the test too.
 */
export const memoryOnTestClock: Effect.Effect<ReturnType<typeof InMemory.make>> = Effect.clockWith((clock) =>
  Effect.succeed(InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }))
)
