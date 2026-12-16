/**
 * The live lane a live suite runs on, built once at the suite's entry from the process settings: the service and the
 * mailbox it is scoped to when every setting is set, else none, so each case can skip instead of calling Graph.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { M365Shape } from "@beep/m365/M365"
import { M365 } from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"

import { $T } from "./identity.ts"

/**
 * The service of a configured lane and the mailbox its calls name, none for the signed-in user.
 *
 * @category models
 */
export interface LiveFound {
  readonly m365: M365Shape
  readonly userId: O.Option<string>
}

/**
 * What a live case reads: the configured lane, or none when a setting is missing.
 *
 * @category models
 */
export interface LiveLaneShape {
  readonly found: O.Option<LiveFound>
}

/**
 * The live lane of a suite.
 *
 * @category services
 */
export class LiveLane extends Context.Service<LiveLane, LiveLaneShape>()($T.id("LiveLane")) {}

/**
 * Where a lane's settings come from, the layer they build and the mailbox they scope the calls to.
 *
 * @category models
 */
export interface LiveLaneSource<Env> {
  readonly env: Effect.Effect<O.Option<Env>, Config.ConfigError>
  readonly layer: (env: Env) => Layer.Layer<M365, M365Error>
  readonly userId: (env: Env) => O.Option<string>
}

/** The lane built from its settings, kept open for the suite's scope. */
const builtLane = Effect.fnUntraced(function* <Env>(
  source: LiveLaneSource<Env>
): Effect.fn.Return<LiveLaneShape, M365Error | Config.ConfigError, Scope.Scope> {
  const env = yield* source.env
  const found: LiveLaneShape["found"] = yield* O.match(env, {
    onNone: () => Effect.succeedNone,
    onSome: (settings) =>
      Layer.build(source.layer(settings)).pipe(
        Effect.map((services) => O.some({ m365: Context.get(services, M365), userId: source.userId(settings) }))
      )
  })
  return LiveLane.of({ found })
})

/**
 * The suite-entry layer of a live lane.
 *
 * @category layers
 */
export const liveLaneLayer = <Env>(
  source: LiveLaneSource<Env>
): Layer.Layer<LiveLane, M365Error | Config.ConfigError> => Layer.effect(LiveLane, builtLane(source))
