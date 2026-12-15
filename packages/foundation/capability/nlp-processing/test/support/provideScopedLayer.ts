/**
 * Provides a layer to one test body inside a scope of its own, so the layer's finalizers run when the body ends.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/**
 * Builds `layer` in a scope of its own and provides it to the effect, closing the scope when the effect ends.
 *
 * @category combinators
 */
export const provideScopedLayer =
  <ROut, E2, RIn>(layer: Layer.Layer<ROut, E2, RIn>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | E2, RIn | Exclude<R, ROut>> =>
    Layer.build(layer).pipe(
      Effect.flatMap((context) => effect.pipe(Effect.provide(context))),
      Effect.scoped
    )
