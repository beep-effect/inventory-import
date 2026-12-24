/// <reference path="../../types/intrinsicRuntime.d.ts" />
/**
 * The pinned private API of `wink-nlp` that intrinsic membership reads: the owner of one engine's core and features,
 * which activates the private membership cache and answers queries until its engine scope releases it.
 *
 * **Details**
 *
 * The handles never leave their owning engine scope. A release clears every core, feature and cache reference, and a
 * query after it is refused as released.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type model from "wink-eng-lite-web-model"
import type winkNLP from "wink-nlp"
import type { WinkMethods } from "wink-nlp"
import type { MembershipCache } from "wink-nlp/src/cache.js"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { WinkEngineError } from "../Wink.errors.ts"
import type { WinkIntrinsicNounActivationReason } from "../WinkIntrinsicNoun.errors.ts"
import { WinkIntrinsicNounActivationError, WinkIntrinsicNounError } from "../WinkIntrinsicNoun.errors.ts"
import type { WinkIntrinsicNounShape } from "../WinkIntrinsicNounModels.rules.ts"
import {
  WinkIntrinsicNounRequest,
  WinkIntrinsicNounResult,
  winkIntrinsicNounQueryCost
} from "../WinkIntrinsicNounModels.rules.ts"
import { $I } from "./identity.ts"

type WinkEngineFactory = typeof winkNLP

type WinkModel = typeof model

const CoreFactory = S.declare<() => unknown>((value): value is () => unknown => P.isFunction(value)).pipe(
  $I.annotate("CoreFactory", {
    description: "External fixed SDK constructor; its opaque result is passed only to the same engine/cache owner."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const CacheFactory = S.declare<(core: unknown, features: unknown) => unknown>(
  (value): value is (core: unknown, features: unknown) => unknown => P.isFunction(value)
).pipe(
  $I.annotate("CacheFactory", {
    description: "Private pinned factory; no module or model export is modified."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const MembershipMethod = S.declare<(form: string, pos: "NOUN") => unknown>(
  (value): value is (form: string, pos: "NOUN") => unknown => P.isFunction(value)
).pipe(
  $I.annotate("MembershipMethod", {
    description: "Only the pinned exact-form NOUN query is exposed internally."
  })
)

const OovMethod = S.declare<(form: string) => unknown>((value): value is (form: string) => unknown =>
  P.isFunction(value)
).pipe($I.annotate("OovMethod", { description: "Read-only exact-form OOV membership." }))

/**
 * Driver-private procedural SDK handle, never a serialized or product-domain value.
 *
 * @see {@link IntrinsicCache.Encoded} for the `hasSamePOS` and `isOOV` fields
 * @category models
 */
export class IntrinsicCache extends S.Opaque<IntrinsicCache, { readonly brand: unique symbol }>()(
  S.Struct({
    hasSamePOS: MembershipMethod.pipe(S.annotateKey({ description: "The exact-form part-of-speech membership." })),
    isOOV: OovMethod.pipe(S.annotateKey({ description: "The exact-form out-of-vocabulary membership." }))
  }).pipe(
    $I.annotate("IntrinsicCache", {
      description: "Driver-private procedural SDK handle, never a serialized or product-domain value."
    })
  )
) {
  /**
   * Decodes a value the private factory gave as a membership cache.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(IntrinsicCache)
}
export declare namespace IntrinsicCache {
  /**
   * The encoded value of `IntrinsicCache`, written out: the two membership methods as the factory gave them.
   *
   * @see {@link IntrinsicCache} for the schema that checks the `hasSamePOS` and `isOOV` fields
   * @category models
   */
  export interface Encoded {
    readonly hasSamePOS: MembershipCache["hasSamePOS"]
    readonly isOOV: MembershipCache["isOOV"]
  }
}

class IntrinsicBits extends S.Opaque<IntrinsicBits, { readonly brand: unique symbol }>()(
  S.Struct({
    baseNoun: S.Boolean.pipe(S.annotateKey({ description: "Whether the form is a base noun lexeme." })),
    oov: S.Boolean.pipe(S.annotateKey({ description: "Whether the form is out of vocabulary." }))
  }).pipe($I.annotate("IntrinsicBits", { description: "Decode vendor results before publishing typed membership." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(IntrinsicBits)
}

class EngineVersion extends S.Opaque<EngineVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: a package version, matched as the package spells it
    version: S.Literal("2.4.0").pipe(S.annotateKey({ description: "The reviewed engine version." }))
  }).pipe(
    $I.annotate("EngineVersion", {
      description: "Only the reviewed installed engine version can activate this private API."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(EngineVersion)
}

class ModelVersion extends S.Opaque<ModelVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: a package version, matched as the package spells it
    version: S.Literal("1.8.1").pipe(S.annotateKey({ description: "The reviewed model version." }))
  }).pipe(
    $I.annotate("ModelVersion", {
      description: "Only the reviewed installed model version can activate intrinsic membership."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ModelVersion)
}

const activationError =
  (reason: WinkIntrinsicNounActivationReason) =>
  (cause: unknown): WinkIntrinsicNounActivationError =>
    WinkIntrinsicNounActivationError.make({ cause, reason })

interface MembershipRead {
  readonly cache: IntrinsicCache
  readonly remainingWork: number
  readonly request: WinkIntrinsicNounRequest
  readonly workDebit: number
}

const queryFailed =
  ({ remainingWork, workDebit }: Pick<MembershipRead, "remainingWork" | "workDebit">) =>
  (cause: unknown): WinkIntrinsicNounError =>
    WinkIntrinsicNounError.make({ cause, reason: "QueryFailed", remainingWork, workDebit })

const readMembership = Effect.fn("WinkIntrinsic.read")(function* (
  read: MembershipRead
): Effect.fn.Return<WinkIntrinsicNounResult, WinkIntrinsicNounError> {
  const { cache, remainingWork, request, workDebit } = read
  const raw = yield* Effect.try({
    try: () => ({ baseNoun: cache.hasSamePOS(request.rawForm, "NOUN"), oov: cache.isOOV(request.rawForm) }),
    catch: queryFailed(read)
  })
  const bits = yield* IntrinsicBits.decodeUnknownEffect(raw).pipe(Effect.mapError(queryFailed(read)))
  return WinkIntrinsicNounResult.cases.Known.make({
    baseNoun: bits.baseNoun,
    oov: bits.oov,
    rawForm: request.rawForm,
    remainingWork,
    workDebit
  })
})

const currentOf = (owner: WinkIntrinsicOwner): Effect.Effect<boolean> => {
  const current = MutableRef.get(owner.current)
  return O.isSome(current) ? current.value : Effect.succeed(false)
}

const releasedError = (remainingWork: number): WinkIntrinsicNounError =>
  WinkIntrinsicNounError.make({
    cause: "owning engine scope released",
    reason: "Released",
    remainingWork,
    workDebit: 0
  })

const queryOwner = Effect.fn("WinkIntrinsic.query")(function* (input: {
  readonly owner: WinkIntrinsicOwner
  readonly request: WinkIntrinsicNounRequest
}): Effect.fn.Return<WinkIntrinsicNounResult, WinkIntrinsicNounError> {
  const { owner } = input
  const request = yield* WinkIntrinsicNounRequest.decodeEffect(input.request).pipe(
    Effect.mapError((cause) =>
      WinkIntrinsicNounError.make({ cause, reason: "InvalidRequest", remainingWork: 0, workDebit: 0 })
    )
  )
  if (!MutableRef.get(owner.active)) return yield* releasedError(request.remainingWork)
  const workDebit = winkIntrinsicNounQueryCost(request.rawForm)
  if (request.remainingWork < workDebit) {
    return WinkIntrinsicNounResult.cases.WorkLimit.make({
      rawForm: request.rawForm,
      remainingWork: request.remainingWork,
      workDebit: 0
    })
  }
  const remainingWork = request.remainingWork - workDebit
  const stillCurrent = yield* currentOf(owner)
  if (!stillCurrent) {
    return yield* WinkIntrinsicNounError.make({
      cause: "engine reference no longer names the captured core owner",
      reason: "EngineReplaced",
      remainingWork,
      workDebit
    })
  }
  const cache = MutableRef.get(owner.cache)
  if (O.isNone(cache)) {
    return yield* WinkIntrinsicNounError.make({
      cause: "membership owner unavailable",
      reason: "Released",
      remainingWork,
      workDebit
    })
  }
  return yield* readMembership({ cache: cache.value, remainingWork, request, workDebit })
})

const loadPinnedModules = Effect.all(
  [
    Effect.tryPromise({ try: () => import("wink-nlp/src/cache.js"), catch: activationError("PrivateApi") }),
    Effect.tryPromise({
      try: () => import("wink-nlp/package.json", { with: { type: "json" } }),
      catch: activationError("Version")
    }),
    Effect.tryPromise({
      try: () => import("wink-eng-lite-web-model/package.json", { with: { type: "json" } }),
      catch: activationError("Version")
    })
  ],
  { concurrency: 2 }
)

const buildCache = Effect.fn("WinkIntrinsic.buildCache")(function* (input: {
  readonly cacheModule: unknown
  readonly owner: WinkIntrinsicOwner
}): Effect.fn.Return<IntrinsicCache, WinkIntrinsicNounActivationError> {
  const { cacheModule, owner } = input
  const factory = yield* CacheFactory.decodeUnknownEffect(cacheModule).pipe(
    Effect.mapError(activationError("PrivateApi"))
  )
  const core = MutableRef.get(owner.core)
  const features = MutableRef.get(owner.features)
  if (!MutableRef.get(owner.active) || O.isNone(core) || O.isNone(features)) {
    return yield* activationError("CoreOwner")("engine scope released before activation")
  }
  const raw = yield* Effect.try({
    try: () => factory(core.value, features.value),
    catch: activationError("PrivateApi")
  })
  return yield* IntrinsicCache.decodeUnknownEffect(raw).pipe(Effect.mapError(activationError("PrivateApi")))
})

const activateOwner = Effect.fn("WinkIntrinsic.activate")(function* (
  owner: WinkIntrinsicOwner
): Effect.fn.Return<WinkIntrinsicNounShape, WinkIntrinsicNounActivationError> {
  const [cacheModule, enginePackage, modelPackage] = yield* loadPinnedModules
  const engineVersion = yield* EngineVersion.decodeUnknownEffect(enginePackage.default).pipe(
    Effect.mapError(activationError("Version"))
  )
  const modelVersion = yield* ModelVersion.decodeUnknownEffect(modelPackage.default).pipe(
    Effect.mapError(activationError("Version"))
  )
  const cache = yield* buildCache({ cacheModule: cacheModule.default, owner })
  if (!MutableRef.get(owner.active)) {
    return yield* activationError("CoreOwner")("engine scope released during activation")
  }
  MutableRef.set(owner.cache, O.some(cache))
  const provider: WinkIntrinsicNounShape["provider"] = `wink-nlp@${engineVersion.version}/wink-eng-lite-web-model@${modelVersion.version}`
  const query: WinkIntrinsicNounShape["query"] = owner.query
  return { provider, query }
})

/**
 * One nonserializable SDK owner; release clears every added model and cache reference.
 *
 * **Details**
 *
 * `current` answers whether the engine reference still names the core this owner captured; until it is set, every
 * query is refused as an engine replaced.
 *
 * @category models
 */
export class WinkIntrinsicOwner {
  /** Whether the owning engine scope is still open. */
  readonly active: MutableRef.MutableRef<boolean> = MutableRef.make(true)
  /** The captured core, until release. */
  readonly core: MutableRef.MutableRef<O.Option<unknown>>
  /** The model's feature function, until release. */
  readonly features: MutableRef.MutableRef<O.Option<unknown>>
  /** The private membership cache, once activated and until release. */
  readonly cache: MutableRef.MutableRef<O.Option<IntrinsicCache>> = MutableRef.make(O.none())
  /** The check that the engine reference still names the captured core. */
  readonly current: MutableRef.MutableRef<O.Option<Effect.Effect<boolean>>> = MutableRef.make(O.none())

  constructor(captured: { readonly core: unknown; readonly features: unknown }) {
    this.core = MutableRef.make(O.some(captured.core))
    this.features = MutableRef.make(O.some(captured.features))
  }

  /** Sets the check that the engine reference still names the captured core. */
  readonly setCurrent = (current: Effect.Effect<boolean>): void => {
    MutableRef.set(this.current, O.some(current))
  }

  /** Clears every reference the owner holds; a later query or activation is refused. */
  readonly release: Effect.Effect<void> = Effect.sync(() => {
    MutableRef.set(this.active, false)
    MutableRef.set(this.core, O.none())
    MutableRef.set(this.features, O.none())
    MutableRef.set(this.cache, O.none())
    MutableRef.set(this.current, O.none())
  })

  /** Reserves a query's work, then reads the exact form's membership. */
  readonly query: WinkIntrinsicNounShape["query"] = (request) => queryOwner({ owner: this, request })

  /** Builds the private membership cache and gives the capability that queries it. */
  readonly activate: Effect.Effect<WinkIntrinsicNounShape, WinkIntrinsicNounActivationError> = activateOwner(this)
}

interface CoreCapture {
  readonly calls: number
  readonly captured: O.Option<unknown>
}

/**
 * Builds the pinned engine around a model whose core is captured, and the owner of that one core.
 *
 * **Details**
 *
 * The model's core is built once, on the engine's first call, and every later call gets the same core back. An engine
 * that does not ask for the core exactly once is refused as a core-owner mismatch.
 *
 * @category constructors
 */
export const constructWinkWithIntrinsicOwner: {
  /**
   * Data-last: the model first, the engine applied last.
   *
   * **Example** (Naming the model, then the engine)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import model from "wink-eng-lite-web-model"
   * import winkNLP from "wink-nlp"
   *
   * import { constructWinkWithIntrinsicOwner } from "./winkIntrinsicRuntime.ts"
   *
   * Effect.isEffect(constructWinkWithIntrinsicOwner(model)(winkNLP))
   * // => true
   * ```
   */
  (
    pinnedModel: WinkModel
  ): (
    engine: WinkEngineFactory
  ) => Effect.Effect<
    { readonly nlp: WinkMethods; readonly owner: WinkIntrinsicOwner },
    WinkEngineError | WinkIntrinsicNounActivationError
  >
  /**
   * Data-first: the engine and the model.
   *
   * **Example** (Building the engine and its owner)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import model from "wink-eng-lite-web-model"
   * import winkNLP from "wink-nlp"
   *
   * import { constructWinkWithIntrinsicOwner } from "./winkIntrinsicRuntime.ts"
   *
   * Effect.isEffect(constructWinkWithIntrinsicOwner(winkNLP, model))
   * // => true
   * ```
   */
  (
    engine: WinkEngineFactory,
    pinnedModel: WinkModel
  ): Effect.Effect<
    { readonly nlp: WinkMethods; readonly owner: WinkIntrinsicOwner },
    WinkEngineError | WinkIntrinsicNounActivationError
  >
} = dual(
  2,
  Effect.fn("WinkIntrinsic.construct")(function* (
    engine: WinkEngineFactory,
    pinnedModel: WinkModel
  ): Effect.fn.Return<
    { readonly nlp: WinkMethods; readonly owner: WinkIntrinsicOwner },
    WinkEngineError | WinkIntrinsicNounActivationError
  > {
    const coreFactory = yield* CoreFactory.decodeUnknownEffect(pinnedModel.core).pipe(
      Effect.mapError(activationError("CoreOwner"))
    )
    const capture = MutableRef.make<CoreCapture>({ calls: 0, captured: O.none() })
    const core = (): unknown => {
      const seen = MutableRef.get(capture)
      const built = O.isSome(seen.captured) ? seen.captured.value : coreFactory()
      MutableRef.set(capture, { calls: seen.calls + 1, captured: O.some(built) })
      return built
    }
    const adapter: WinkModel = Object.freeze({ ...pinnedModel, core })
    const nlp = yield* Effect.try({ try: () => engine(adapter), catch: WinkEngineError.fromCause("initialize") })
    const { calls, captured } = MutableRef.get(capture)
    if (calls !== 1 || O.isNone(captured)) {
      return yield* activationError("CoreOwner")("fixed engine did not construct exactly one core")
    }
    return { nlp, owner: new WinkIntrinsicOwner({ core: captured.value, features: pinnedModel.featureFn }) }
  })
)
