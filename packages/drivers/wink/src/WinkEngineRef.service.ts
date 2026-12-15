/**
 * Compatibility service exposing the shared live wink runtime ref.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

import type { WinkEntityError } from "./Wink.errors.ts"
import type { WinkEngineRuntimeState } from "./Wink.service.ts"
import { WinkEngine } from "./Wink.service.ts"
import type { WinkEngineCustomEntities } from "./WinkModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The operations of the wink engine ref service.
 *
 * @category services
 */
export interface WinkEngineRefShape {
  /** The shared ref holding the engine's runtime state. */
  readonly getRef: () => Ref.Ref<WinkEngineRuntimeState>
  /** Teaches the engine a group of custom entities and returns the runtime state after it. */
  readonly updateWithCustomEntities: (
    customEntities: WinkEngineCustomEntities
  ) => Effect.Effect<WinkEngineRuntimeState, WinkEntityError>
}

/**
 * Compatibility service for reading the live wink runtime ref and updating custom entities.
 *
 * **Details**
 *
 * Use it when code needs the shared `Ref` itself, such as cache invalidation. For ordinary NLP operations use the
 * `WinkEngine` service.
 *
 * **Example** (Reading the shared runtime ref)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as Ref from "effect/Ref"
 * import { WinkEngineLive } from "@beep/wink/Wink"
 * import { WinkEngineRef, WinkEngineRefLive } from "@beep/wink/WinkEngineRef"
 *
 * const work = Effect.gen(function* () {
 *   const ref = yield* WinkEngineRef
 *   const state = yield* Ref.get(ref.getRef())
 *   return state.instanceId
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkEngineRefLive.pipe(Layer.provide(WinkEngineLive)))
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class WinkEngineRef extends Context.Service<WinkEngineRef, WinkEngineRefShape>()($I.id("WinkEngineRef")) {}

/**
 * Live compatibility layer backed by the shared wink engine runtime.
 *
 * @category layers
 */
export const WinkEngineRefLive = Layer.effect(
  WinkEngineRef,
  Effect.gen(function* () {
    const engine = yield* WinkEngine
    const stateRef = yield* engine.getRef

    const getRef: WinkEngineRefShape["getRef"] = () => stateRef

    const updateWithCustomEntities: WinkEngineRefShape["updateWithCustomEntities"] = Effect.fn(
      "Wink.WinkEngineRef.updateWithCustomEntities"
    )(function* (customEntities: WinkEngineCustomEntities): Effect.fn.Return<WinkEngineRuntimeState, WinkEntityError> {
      yield* engine.learnCustomEntities(customEntities)
      return yield* Ref.get(stateRef)
    })

    return WinkEngineRef.of({ getRef, updateWithCustomEntities })
  }).pipe(Effect.withSpan("Wink.WinkEngineRef.make"))
)
