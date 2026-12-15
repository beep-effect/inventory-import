/**
 * Running a test program against one fresh build of a layer, so no test provides a layer to an effect directly.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/**
 * Builds `layer` once, runs the program with what it provides, and closes the layer's scope after the program ends.
 *
 * @category combinators
 */
export const providedBy =
  <ROut, E2, R2>(layer: Layer.Layer<ROut, E2, R2>) =>
  <A, E, R>(program: Effect.Effect<A, E, R>): Effect.Effect<A, E | E2, Exclude<R, ROut> | R2> =>
    Layer.build(layer).pipe(
      Effect.flatMap((context) => program.pipe(Effect.provideContext(context))),
      Effect.scoped
    )
