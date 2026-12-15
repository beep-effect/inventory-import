/**
 * Running a test program against one fresh build of a layer, so no test provides a layer to an effect directly.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

/**
 * Builds `layer` once, runs the program with what it provides, and closes the layer's scope after the program ends.
 *
 * **When to use**
 *
 * In a test whose program needs a layer of the test's making (a scripted spawner, a fixture client, a collector of
 * warnings): the layer lives for this run alone.
 *
 * **Details**
 *
 * The layer is built in a scope of its own, so its finalizers run when the program ends, not when the caller's scope
 * closes, as they would with `Effect.provide` inside a scoped test. The program keeps every requirement the layer does
 * not provide, and gains the layer's own.
 *
 * @category combinators
 */
export const providedBy: {
  /**
   * Data-last: the layer first, giving a function over the program, for a pipe.
   *
   * **Example** (Providing a layer in a pipe)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import { providedBy } from "@beep/layer-tests/ProvidedBy"
   *
   * class Greeting extends Context.Service<Greeting, { readonly text: string }>()("@beep/layer-tests/test/doc-examples/ProvidedBy.1/Greeting") {}
   * const program = Greeting.pipe(Effect.map((greeting) => greeting.text))
   *
   * Effect.runSync(program.pipe(providedBy(Layer.succeed(Greeting, { text: "hello" }))))
   * // => "hello"
   * ```
   */
  <ROut, E2, R2>(
    layer: Layer.Layer<ROut, E2, R2>
  ): <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.Effect<A, E | E2, Exclude<R, ROut> | R2>
  /**
   * Data-first: the program and the layer in one call.
   *
   * **Example** (Providing a layer to a program)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import { providedBy } from "@beep/layer-tests/ProvidedBy"
   *
   * class Greeting extends Context.Service<Greeting, { readonly text: string }>()("@beep/layer-tests/test/doc-examples/ProvidedBy.2/Greeting") {}
   * const program = Greeting.pipe(Effect.map((greeting) => greeting.text))
   *
   * const greeted = providedBy(program, Layer.succeed(Greeting, { text: "hello" }))
   * Effect.runSync(greeted)
   * // => "hello"
   * ```
   */
  <A, E, R, ROut, E2, R2>(
    program: Effect.Effect<A, E, R>,
    layer: Layer.Layer<ROut, E2, R2>
  ): Effect.Effect<A, E | E2, Exclude<R, ROut> | R2>
} = dual(
  2,
  <A, E, R, ROut, E2, R2>(
    program: Effect.Effect<A, E, R>,
    layer: Layer.Layer<ROut, E2, R2>
  ): Effect.Effect<A, E | E2, Exclude<R, ROut> | R2> =>
    Layer.build(layer).pipe(
      Effect.flatMap((context) => program.pipe(Effect.provideContext(context))),
      Effect.scoped
    )
)
