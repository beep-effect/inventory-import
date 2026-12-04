/**
 * THE PAGE'S RUNTIME, the one every package that runs in the browser reaches. The one thing a reader must not break:
 * nothing here runs an Effect on Effect's default runtime, where the page's loggers, tracer and defect reporter are
 * not, and there is one holder for the whole page.
 *
 * **Details**
 *
 * The app gives its one runtime to `installPageRuntime` at startup. Before then, and in a package test,
 * work runs on an empty runtime.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"

let page: ManagedRuntime.ManagedRuntime<never, never> = ManagedRuntime.make(Layer.empty)

/**
 * Gives the page's one runtime: every Effect a package runs outside an atom runs on it from now on.
 *
 * @category programs
 */
export const installPageRuntime = (runtime: ManagedRuntime.ManagedRuntime<never, never>): void => {
  page = runtime
}

/**
 * The page's runtime, for work that is not an atom's: a timer, a chunk fetched ahead, a file handed to the person.
 *
 * @example pageRuntime().runFork(loadChunk(load).pipe(Effect.ignore({ log: "Debug", message: "…" })))
 *
 * @category getters
 */
export const pageRuntime = (): ManagedRuntime.ManagedRuntime<never, never> => page
