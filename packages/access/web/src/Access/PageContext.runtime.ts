/**
 * Supplies the installed page services to work owned by an atom or form.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import { pageRuntime } from "@beep/browser/PageRuntime"

/** Keeps the calling fiber's registry, scope and scheduler while supplying page logging and tracing from
 * {@link pageRuntime}.
 *
 * @category combinators
 */
export const withPageContext = <A, E, R>(work: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.suspend(() =>
    Effect.flatMap(pageRuntime().contextEffect, (page) =>
      Effect.updateContext(work, (current: Context.Context<R>) => Context.merge(page, current))
    )
  )
