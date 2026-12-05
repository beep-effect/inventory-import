/**
 * Drizzle's reads for a store of the access context: `Drizzle.query` with the store's own `Drizzle`, resolved once
 * where the store's Layer is built, so a method of the port asks for no service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"

import type { DrizzleReads } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

/**
 * The read runner of the `Drizzle` in context: a select built from the read builders, run as an Effect, for
 * `SqlSchema`'s `execute`.
 *
 * @category constructors
 */
export const drizzleReads = Effect.gen(function* () {
  const drizzle = yield* Drizzle
  return <A>(build: (db: DrizzleReads) => Effect.Effect<A, EffectDrizzleQueryError>) =>
    Drizzle.query(build).pipe(Effect.provideService(Drizzle, drizzle))
})
