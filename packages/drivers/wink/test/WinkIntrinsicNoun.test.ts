import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import model from "wink-eng-lite-web-model"
import type winkNLP from "wink-nlp"

import { throwInTest } from "@beep/test-throw"
import { WinkEngine, WinkEngineLive } from "@beep/wink/Wink"
import type { WinkTokenizationError } from "@beep/wink/WinkError"
import { WinkEngineError } from "@beep/wink/WinkError"
import type { WinkIntrinsicNounActivationError, WinkIntrinsicNounError } from "@beep/wink/WinkIntrinsicNoun"
import {
  WinkIntrinsicNounRequest,
  WinkIntrinsicNounResult,
  winkIntrinsicNounQueryCost
} from "@beep/wink/WinkIntrinsicNounModels"

import { constructWinkWithIntrinsicOwner } from "../src/internal/winkIntrinsicRuntime.ts"

interface Sample {
  readonly word: string
  readonly pos: string
  readonly noun: boolean
  readonly oov: boolean
}

const samples: ReadonlyArray<Sample> = [
  { word: "joint", pos: "ADJ", noun: true, oov: false },
  { word: "terminal", pos: "NOUN", noun: true, oov: false },
  { word: "inaccessible", pos: "ADJ", noun: false, oov: false },
  { word: "unpainted", pos: "ADJ", noun: false, oov: false },
  { word: "smooth", pos: "ADJ", noun: true, oov: false },
  { word: "porous", pos: "ADJ", noun: false, oov: false },
  { word: "green", pos: "ADJ", noun: true, oov: false },
  { word: "elderly", pos: "ADJ", noun: true, oov: false },
  { word: "nouffle", pos: "NOUN", noun: false, oov: true }
]

const fullWork = 262_144

const requestFor = (rawForm: string): WinkIntrinsicNounRequest =>
  WinkIntrinsicNounRequest.make({ rawForm, remainingWork: fullWork })

type IntrinsicTestError =
  | WinkEngineError
  | WinkIntrinsicNounActivationError
  | WinkIntrinsicNounError
  | WinkTokenizationError

const rawAndIntrinsic = Effect.fn("IntrinsicTest.observations")(function* (): Effect.fn.Return<
  void,
  IntrinsicTestError,
  WinkEngine
> {
  const engine = yield* WinkEngine
  const capability = yield* engine.intrinsicNoun
  const repeated = yield* engine.intrinsicNoun
  strictEqual(capability, repeated)
  strictEqual(capability.provider, "wink-nlp@2.4.0/wink-eng-lite-web-model@1.8.1")
  const its = yield* engine.its
  yield* Effect.forEach(
    samples,
    Effect.fnUntraced(function* (sample: Sample): Effect.fn.Return<void, IntrinsicTestError> {
      const tokens = yield* engine.getWinkTokens(`A system comprising a welded ${sample.word} is fixed.`)
      const token = A.findFirst(tokens, (candidate) => candidate.out(its.value) === sample.word)
      assertSome(
        O.map(token, (found) => found.out(its.pos)),
        sample.pos
      )
      const result = yield* capability.query(requestFor(sample.word))
      const cost = winkIntrinsicNounQueryCost(sample.word)
      deepStrictEqual(
        result,
        WinkIntrinsicNounResult.cases.Known.make({
          baseNoun: sample.noun,
          oov: sample.oov,
          rawForm: sample.word,
          remainingWork: fullWork - cost,
          workDebit: cost
        })
      )
    }),
    { concurrency: 1, discard: true }
  )
})

const budgetAndOov = Effect.fn("IntrinsicTest.budgetAndOov")(function* (): Effect.fn.Return<
  void,
  IntrinsicTestError,
  WinkEngine
> {
  const engine = yield* WinkEngine
  const capability = yield* engine.intrinsicNoun
  const declined = yield* capability.query(WinkIntrinsicNounRequest.make({ rawForm: "joint", remainingWork: 1 }))
  deepStrictEqual(
    declined,
    WinkIntrinsicNounResult.cases.WorkLimit.make({ rawForm: "joint", remainingWork: 1, workDebit: 0 })
  )
  yield* engine.getWinkTokens("A system comprising a zzqxvproofowner.")
  const unknown = yield* capability.query(requestFor("zzqxvproofowner"))
  const known = yield* capability.query(requestFor("joint"))
  assertTrue(WinkIntrinsicNounResult.guards.Known(unknown) && unknown.oov && !unknown.baseNoun)
  assertTrue(WinkIntrinsicNounResult.guards.Known(known) && known.baseNoun)
})

const replacedReference = Effect.fn("IntrinsicTest.replacedReference")(function* (): Effect.fn.Return<
  void,
  IntrinsicTestError,
  WinkEngine
> {
  const engine = yield* WinkEngine
  const capability = yield* engine.intrinsicNoun
  const ref = yield* engine.getRef
  const original = yield* Ref.get(ref)
  const replaced = Struct.assign(original, { nlp: { ...original.nlp } })
  const result = yield* Ref.set(ref, replaced).pipe(
    Effect.andThen(Effect.result(capability.query(requestFor("joint")))),
    Effect.ensuring(Ref.set(ref, original))
  )
  assertSome(
    result.pipe(
      Result.getFailure,
      O.map((failure) => ({
        reason: failure.reason,
        total: failure.remainingWork + failure.workDebit,
        workDebit: failure.workDebit
      }))
    ),
    { reason: "EngineReplaced", total: fullWork, workDebit: winkIntrinsicNounQueryCost("joint") }
  )
})

describe("intrinsic membership preserves raw contextual POS and engine ownership", () => {
  it.effect(
    "retains an actual synchronous engine initialization failure as typed availability",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const cause = new Error("synthetic SDK constructor failure")
      const failingEngine: typeof winkNLP = () => throwInTest(cause)
      const result = yield* Effect.result(constructWinkWithIntrinsicOwner(failingEngine, model))
      const engineFailure = result.pipe(Result.getFailure, O.filter(S.is(WinkEngineError)))
      assertSome(
        O.map(engineFailure, (failure) => ({ cause: failure.cause, operation: failure.operation })),
        { cause, operation: "initialize" }
      )
    })
  )

  it.layer(WinkEngineLive, { timeout: "30 seconds" })("one owning engine", (it) => {
    it.effect("retains nine raw observations and exact-form membership", rawAndIntrinsic)
    it.effect("refuses insufficient work and remains intrinsic after OOV tokenization", budgetAndOov)
    it.effect("refuses a replaced runtime reference after reserving the actual query debit", replacedReference)
  })

  it.effect(
    "an escaped capability refuses query after its real engine scope releases",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WinkEngineError | WinkIntrinsicNounActivationError> {
      const capability = yield* Effect.scoped(
        Effect.gen(function* () {
          const context = yield* Layer.build(WinkEngineLive)
          const engine = Context.get(context, WinkEngine)
          return yield* engine.intrinsicNoun
        })
      )
      const result = yield* Effect.result(capability.query(requestFor("joint")))
      assertSome(
        result.pipe(
          Result.getFailure,
          O.map((failure) => failure.reason)
        ),
        "Released"
      )
    })
  )
})
