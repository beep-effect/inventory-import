/**
 * The live wink-nlp engine: one runtime per layer, its custom entities and the intrinsic noun owner of its core.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type {
  AsHelpers,
  CustomEntityExample,
  ItemToken,
  ItsHelpers,
  Document as WinkDocument,
  WinkMethods
} from "wink-nlp"

import { WinkEngineError, WinkEntityError, WinkTokenizationError } from "./Wink.errors.ts"
import type { WinkIntrinsicNounActivationError } from "./WinkIntrinsicNoun.errors.ts"
import type { WinkIntrinsicNounShape } from "./WinkIntrinsicNounModels.rules.ts"
import { WinkEngineCustomEntities } from "./WinkModels.schema.ts"
import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { $I } from "./internal/identity.ts"
import { itemsOf } from "./internal/items.ts"
import type { WinkIntrinsicOwner } from "./internal/winkIntrinsicRuntime.ts"
import { constructWinkWithIntrinsicOwner } from "./internal/winkIntrinsicRuntime.ts"

/**
 * Stable identifier for one live wink engine instance.
 *
 * **Example** (Making an instance identifier)
 *
 * ```ts
 * import { InstanceId } from "@beep/wink/Wink"
 *
 * InstanceId.make("wink-engine-example-1")
 * // => "wink-engine-example-1"
 * ```
 *
 * @see {@link InstanceId.Encoded} for the instance id supplied as a string
 * @category models
 */
export const InstanceId = S.NonEmptyString.pipe(
  S.brand("InstanceId"),
  $I.annotate("InstanceId", {
    description: "Stable identifier for one live wink engine instance."
  })
)

/**
 * Stable identifier for one live wink engine instance.
 *
 * @category models
 */
export type InstanceId = typeof InstanceId.Type

export declare namespace InstanceId {
  /**
   * Encoded representation of {@link InstanceId}.
   *
   * @see {@link InstanceId} for the schema that checks the instance id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Serializable metadata describing one live wink engine instance.
 *
 * @see {@link WinkEngineState.Encoded} for the `customEntities` and `instanceId` fields
 * @category models
 */
export class WinkEngineState extends S.Opaque<WinkEngineState, { readonly brand: unique symbol }>()(
  S.Struct({
    customEntities: WinkEngineCustomEntities.pipe(
      S.annotateKey({ description: "The custom entities the engine learned last, when it learned any." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    instanceId: InstanceId.pipe(S.annotateKey({ description: "The identifier of the engine instance." }))
  }).pipe(
    $I.annotate("WinkEngineState", {
      description: "Serializable metadata describing one live wink engine instance."
    })
  )
) {}

export declare namespace WinkEngineState {
  /**
   * Encoded representation of {@link WinkEngineState}.
   *
   * @see {@link WinkEngineState} for the schema that checks the `customEntities` and `instanceId` fields
   * @category models
   */
  export interface Encoded {
    readonly customEntities?: WinkEngineCustomEntities.Encoded
    readonly instanceId: string
  }
}

/**
 * The runtime state stored in the shared wink engine ref: the serializable metadata and the live wink-nlp instance.
 *
 * @category models
 */
export interface WinkEngineRuntimeState {
  /** The custom entities the engine learned last, when it learned any. */
  readonly customEntities: O.Option<WinkEngineCustomEntities>
  /** The identifier of the engine instance, renewed by every learning. */
  readonly instanceId: InstanceId
  /** The live wink-nlp instance. */
  readonly nlp: WinkMethods
}

/**
 * The operations of the live wink engine.
 *
 * @category services
 */
export interface WinkEngineShape {
  /** The wink `as` reducers of the live instance. */
  readonly as: Effect.Effect<AsHelpers, WinkEngineError>
  /** The shared ref holding the engine's runtime state. */
  readonly getRef: Effect.Effect<Ref.Ref<WinkEngineRuntimeState>>
  /** The wink tokens of a text, in order. */
  readonly getWinkTokens: (text: string) => Effect.Effect<ReadonlyArray<ItemToken>, WinkTokenizationError>
  /** The wink document read from a text. */
  readonly getWinkDoc: (text: string) => Effect.Effect<WinkDocument, WinkTokenizationError>
  /** The number of wink tokens in a text. */
  readonly getWinkTokenCount: (text: string) => Effect.Effect<number, WinkTokenizationError>
  /** The custom entities the engine learned last, when it learned any. */
  readonly getCurrentCustomEntities: Effect.Effect<O.Option<WinkEngineCustomEntities>>
  /** The wink `its` readers of the live instance. */
  readonly its: Effect.Effect<ItsHelpers, WinkEngineError>
  /** The intrinsic noun membership of the engine's core, activated once on first use. */
  readonly intrinsicNoun: Effect.Effect<WinkIntrinsicNounShape, WinkIntrinsicNounActivationError>
  /** Teaches the engine a group of custom entities and renews its instance identifier. */
  readonly learnCustomEntities: (customEntities: WinkEngineCustomEntities) => Effect.Effect<void, WinkEntityError>
}

/**
 * The live wink-nlp engine service.
 *
 * **Example** (Counting tokens with the live engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { WinkEngine, WinkEngineLive } from "@beep/wink/Wink"
 *
 * const work = Effect.gen(function* () {
 *   const engine = yield* WinkEngine
 *   return yield* engine.getWinkTokenCount("Ada wrote code.")
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkEngineLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class WinkEngine extends Context.Service<WinkEngine, WinkEngineShape>()($I.id("WinkEngine")) {}

const lazyBundlerVisibleWinkRuntime = Effect.all(
  [
    Effect.tryPromise({ try: () => import("wink-nlp"), catch: WinkEngineError.fromCause("initialize") }),
    Effect.tryPromise({ try: () => import("wink-eng-lite-web-model"), catch: WinkEngineError.fromCause("initialize") })
  ],
  { concurrency: 2 }
).pipe(Effect.flatMap(([engine, model]) => constructWinkWithIntrinsicOwner(engine.default, model.default)))

const nextInstanceId = (stamp: { readonly nowMs: number; readonly counter: number }): InstanceId =>
  InstanceId.make(`wink-engine-${stamp.nowMs}-${stamp.counter}`)

const copyCustomEntities = (customEntities: WinkEngineCustomEntities): Array<CustomEntityExample> =>
  A.map(customEntities.toWinkFormat(), (example) => ({ ...example, patterns: A.fromIterable(example.patterns) }))

const observeEngine = (operation: string) => observeWinkWorkflow({ name: `engine.${operation}` })

const releaseOwner = (owner: WinkIntrinsicOwner): Effect.Effect<void> => owner.release

const makeWinkEngine = Effect.gen(function* () {
  const runtime = yield* Effect.acquireRelease(lazyBundlerVisibleWinkRuntime, (acquired) =>
    releaseOwner(acquired.owner)
  )
  const { nlp } = runtime
  const owner: WinkIntrinsicOwner = runtime.owner
  const intrinsicNoun = yield* Effect.cached(owner.activate)
  const instanceCounterRef = yield* Ref.make(0)
  const initialTimeMs = yield* Clock.currentTimeMillis
  const stateRef = yield* Ref.make<WinkEngineRuntimeState>({
    customEntities: O.none(),
    instanceId: nextInstanceId({ counter: 0, nowMs: initialTimeMs }),
    nlp
  })

  owner.setCurrent(Ref.get(stateRef).pipe(Effect.map((state) => state.nlp === nlp)))

  const allocateInstanceId = Effect.fnUntraced(function* (): Effect.fn.Return<InstanceId> {
    const counter = yield* Ref.updateAndGet(instanceCounterRef, Num.increment)
    const nowMs = yield* Clock.currentTimeMillis
    return nextInstanceId({ counter, nowMs })
  })

  const as: WinkEngineShape["as"] = Ref.get(stateRef).pipe(Effect.map((state) => state.nlp.as))

  const getRef: WinkEngineShape["getRef"] = Effect.succeed(stateRef)

  const getWinkDoc: WinkEngineShape["getWinkDoc"] = Effect.fn("Wink.WinkEngine.getWinkDoc")(function* (
    text: string
  ): Effect.fn.Return<WinkDocument, WinkTokenizationError> {
    const state = yield* Ref.get(stateRef)
    return yield* Effect.try({
      try: () => state.nlp.readDoc(text),
      catch: WinkTokenizationError.fromCause("readDoc", { text })
    })
  }, observeEngine("get_wink_doc"))

  const getWinkTokens: WinkEngineShape["getWinkTokens"] = Effect.fn("Wink.WinkEngine.getWinkTokens")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<ItemToken>, WinkTokenizationError> {
    const state = yield* Ref.get(stateRef)
    return yield* Effect.try({
      try: () => itemsOf<ItemToken>(state.nlp.readDoc(text).tokens()),
      catch: WinkTokenizationError.fromCause("tokens", { text })
    })
  }, observeEngine("get_wink_tokens"))

  const getWinkTokenCount: WinkEngineShape["getWinkTokenCount"] = Effect.fn("Wink.WinkEngine.getWinkTokenCount")(
    function* (text: string): Effect.fn.Return<number, WinkTokenizationError> {
      const state = yield* Ref.get(stateRef)
      return yield* Effect.try({
        try: () => state.nlp.readDoc(text).tokens().length(),
        catch: WinkTokenizationError.fromCause("tokenCount", { text })
      })
    },
    observeEngine("get_wink_token_count")
  )

  const getCurrentCustomEntities: WinkEngineShape["getCurrentCustomEntities"] = Ref.get(stateRef).pipe(
    Effect.map((state) => state.customEntities)
  )

  const its: WinkEngineShape["its"] = Ref.get(stateRef).pipe(Effect.map((state) => state.nlp.its))

  const learnCustomEntities: WinkEngineShape["learnCustomEntities"] = Effect.fn("Wink.WinkEngine.learnCustomEntities")(
    function* (customEntities: WinkEngineCustomEntities): Effect.fn.Return<void, WinkEntityError> {
      const currentState = yield* Ref.get(stateRef)
      yield* Effect.try({
        try: () => {
          currentState.nlp.learnCustomEntities(copyCustomEntities(customEntities))
        },
        catch: WinkEntityError.fromCause("learnCustomEntities", { entityName: customEntities.name })
      })
      const instanceId = yield* allocateInstanceId()
      yield* Ref.set(stateRef, { customEntities: O.some(customEntities), instanceId, nlp: currentState.nlp })
    },
    observeEngine("learn_custom_entities")
  )

  return WinkEngine.of({
    as,
    getCurrentCustomEntities,
    getRef,
    getWinkDoc,
    getWinkTokenCount,
    getWinkTokens,
    intrinsicNoun,
    its,
    learnCustomEntities
  })
}).pipe(observeWinkWorkflow({ name: "engine.make" }))

/**
 * The live wink engine layer: it loads wink-nlp and its English model once, and releases the engine's intrinsic owner
 * when the layer's scope closes.
 *
 * **Example** (Providing the live engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { WinkEngine, WinkEngineLive } from "@beep/wink/Wink"
 *
 * const work = Effect.gen(function* () {
 *   const engine = yield* WinkEngine
 *   return yield* engine.getCurrentCustomEntities
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkEngineLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category layers
 */
export const WinkEngineLive = Layer.effect(WinkEngine, makeWinkEngine)
