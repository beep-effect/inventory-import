import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import model from "wink-eng-lite-web-model"
import winkNLP from "wink-nlp"

import { throwInTest } from "@beep/test-throw"
import { WinkEngineError } from "@beep/wink/WinkError"
import type { WinkIntrinsicNounActivationError, WinkIntrinsicNounError } from "@beep/wink/WinkIntrinsicNoun"
import { WinkIntrinsicNounRequest } from "@beep/wink/WinkIntrinsicNounModels"

import type { WinkIntrinsicOwner } from "../src/internal/winkIntrinsicRuntime.ts"
import { IntrinsicCache, constructWinkWithIntrinsicOwner } from "../src/internal/winkIntrinsicRuntime.ts"

type RuntimeTestError = WinkEngineError | WinkIntrinsicNounActivationError

const request = WinkIntrinsicNounRequest.make({ rawForm: "joint", remainingWork: 262_144 })

const isCoreFactory = (value: unknown): value is () => object => P.isFunction(value)

const failureReason = <A>(
  effect: Effect.Effect<A, WinkEngineError | WinkIntrinsicNounActivationError | WinkIntrinsicNounError>
): Effect.Effect<O.Option<string>> =>
  effect.pipe(
    Effect.result,
    Effect.map((result) =>
      result.pipe(
        Result.getFailure,
        O.flatMap((failure) => (S.is(WinkEngineError)(failure) ? O.none() : O.some(failure.reason)))
      )
    )
  )

const constructOwner = Effect.fnUntraced(function* (): Effect.fn.Return<WinkIntrinsicOwner, RuntimeTestError> {
  const { owner } = yield* constructWinkWithIntrinsicOwner(winkNLP, model)
  return owner
})

describe("WinkIntrinsicOwner guards every path before and after activation", () => {
  it.effect(
    "reports a released membership owner when queried before activation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      owner.setCurrent(Effect.succeed(true))
      const reason = yield* failureReason(owner.query(request))
      assertSome(reason, "Released")
    })
  )

  it.effect(
    "treats a missing current-engine check as a replaced engine",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      yield* owner.activate
      const reason = yield* failureReason(owner.query(request))
      assertSome(reason, "EngineReplaced")
    })
  )

  it.effect(
    "refuses an unchecked invalid request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      const invalid = WinkIntrinsicNounRequest.make({ rawForm: "", remainingWork: 1 }, { disableChecks: true })
      const reason = yield* failureReason(owner.query(invalid))
      assertSome(reason, "InvalidRequest")
    })
  )

  it.effect(
    "maps a throwing vendor membership call to QueryFailed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      yield* owner.activate
      owner.setCurrent(Effect.succeed(true))
      MutableRef.set(
        owner.cache,
        O.some(
          IntrinsicCache.make({
            hasSamePOS: () => throwInTest(new Error("synthetic vendor failure")),
            isOOV: () => false
          })
        )
      )
      const reason = yield* failureReason(owner.query(request))
      assertSome(reason, "QueryFailed")
    })
  )

  it.effect(
    "maps an undecodable vendor membership result to QueryFailed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      yield* owner.activate
      owner.setCurrent(Effect.succeed(true))
      MutableRef.set(owner.cache, O.some(IntrinsicCache.make({ hasSamePOS: () => "yes", isOOV: () => false })))
      const reason = yield* failureReason(owner.query(request))
      assertSome(reason, "QueryFailed")
    })
  )

  it.effect(
    "refuses activation after the owning scope released",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RuntimeTestError> {
      const owner = yield* constructOwner()
      yield* owner.release
      const reason = yield* failureReason(owner.activate)
      assertSome(reason, "CoreOwner")
    })
  )

  it.effect(
    "refuses activation when the owning scope releases while the cache is built",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | RuntimeTestError> {
      const baseCore = yield* Effect.fromOption(O.liftPredicate(model.core, isCoreFactory))
      const owner = MutableRef.make(O.none<WinkIntrinsicOwner>())
      const released = MutableRef.make(false)
      const releaseOnFeaturesRead = (key: string | symbol): void => {
        const pending = owner.pipe(
          MutableRef.get,
          O.filter(() => key === "features" && !MutableRef.get(released))
        )
        O.map(pending, (current) => {
          MutableRef.set(released, true)
          MutableRef.set(current.active, false)
        })
      }
      const releasingModel = Struct.assign(model, {
        core: () =>
          new Proxy(baseCore(), {
            get: (target, key, receiver) => {
              releaseOnFeaturesRead(key)
              return Reflect.get(target, key, receiver)
            }
          })
      })
      const constructed = yield* constructWinkWithIntrinsicOwner(winkNLP, releasingModel)
      MutableRef.set(owner, O.some(constructed.owner))
      const reason = yield* failureReason(constructed.owner.activate)
      assertTrue(MutableRef.get(released), "the features read lands between the pre-check and the post-build check")
      assertSome(reason, "CoreOwner")
    })
  )

  it.effect(
    "returns the captured core when the engine asks for it twice, then refuses the owner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const cores = MutableRef.make<ReadonlyArray<object>>([])
      const twiceEngine: typeof winkNLP = (adapter, ...rest) => {
        const core = O.liftPredicate(adapter.core, isCoreFactory)
        MutableRef.set(cores, A.getSomes([O.map(core, (build) => build()), O.map(core, (build) => build())]))
        return winkNLP(model, ...rest)
      }
      const reason = yield* failureReason(constructWinkWithIntrinsicOwner(twiceEngine, model))
      const seen = MutableRef.get(cores)
      strictEqual(A.length(seen), 2)
      A.get(seen, 0).pipe(
        O.exists((first) => A.get(seen, 1).pipe(O.exists((second) => first === second))),
        assertTrue
      )
      assertSome(reason, "CoreOwner")
    })
  )
})
