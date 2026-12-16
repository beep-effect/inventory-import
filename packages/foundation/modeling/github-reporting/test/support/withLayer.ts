/**
 * Scoped layer runner shared across `CheckDocument` tests.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/**
 * Provide `layer` inside a dedicated scope so finalizers run when the effect completes.
 *
 * @category combinators
 */
export const withLayer = <ROut, EIn, RIn>(layer: Layer.Layer<ROut, EIn, RIn>) =>
  Effect.fn("CheckDocument.test.withLayer")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>
  ): Effect.fn.Return<A, E | EIn, RIn | Exclude<R, ROut>> {
    return yield* Effect.scopedWith((scope) =>
      layer.pipe(
        Layer.buildWithScope(scope),
        Effect.flatMap((context) => Effect.provideContext(self, context))
      )
    )
  })
