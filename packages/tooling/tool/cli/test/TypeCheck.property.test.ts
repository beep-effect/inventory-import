/**
 * The checker's wire values preserve the file version and distinguish a clean check from a missing verdict.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { FileDiagnostic, TypeCheckAnswer, TypeCheckQuestion } from "../src/commands/Check/TypeCheck.schema.ts"
import { TypeCheck } from "../src/commands/Check/TypeCheck.service.ts"

const question = {
  root: "/work/one",
  file: "src/index.ts",
  sha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
}

const questions = new TestSchema.Asserts(TypeCheckQuestion)
const answers = new TestSchema.Asserts(TypeCheckAnswer)

describe("TypeCheckQuestion", () => {
  it("generates only valid questions", () => {
    questions.arbitrary().verifyGeneration()
  })

  it.effect(
    "preserves the checkout even when the file and bytes are identical",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const other = { ...question, root: "/work/two" }
      yield* questions.decoding().succeedEffect(question, TypeCheckQuestion.make(question))
      yield* questions.encoding().succeedEffect(TypeCheckQuestion.make(other), other)
    })
  )

  const refuses = Effect.fnUntraced(function* (input: unknown): Effect.fn.Return<void, TypeCheckQuestion> {
    // Flipped, the decode's failure is the success: a question that decoded would fail the test.
    yield* Effect.flip(S.decodeUnknownEffect(TypeCheckQuestion)(input))
  })

  it.effect("refuses a relative checkout", () => refuses({ ...question, root: "work/one" }))
  it.effect("refuses a file outside the checkout", () => refuses({ ...question, file: "../index.ts" }))
  it.effect("refuses an absolute file", () => refuses({ ...question, file: "/src/index.ts" }))
  it.effect("refuses a truncated digest", () => refuses({ ...question, sha256: "0123" }))
})

const roundTrip = Effect.fnUntraced(function* (answer: TypeCheckAnswer): Effect.fn.Return<void> {
  yield* answers.encoding().succeedEffect(answer)
  yield* answers.decoding().succeedEffect(answer, answer)
})

describe("TypeCheckAnswer", () => {
  it("generates only valid answers", () => {
    answers.arbitrary().verifyGeneration()
  })

  it.effect("round trips generated answers", () => answers.verifyRoundTripEffect())
  it.effect("preserves a clean verdict", () => roundTrip(TypeCheckAnswer.cases.Clean.make({})))
  it.effect("discards a stale version", () => roundTrip(TypeCheckAnswer.cases.ContentChanged.make({})))
  it.effect("preserves a located error", () =>
    roundTrip(
      TypeCheckAnswer.cases.Errors.make({
        diagnostics: [
          FileDiagnostic.make({
            line: 7,
            column: 2,
            code: 2322,
            message: "Type 'string' is not assignable to type 'number'."
          })
        ]
      })
    )
  )
  it.effect(
    "distinguishes every reason for no verdict",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* roundTrip(TypeCheckAnswer.cases.Unanswered.make({ reason: "NotRunning" }))
      yield* roundTrip(TypeCheckAnswer.cases.Unanswered.make({ reason: "Busy" }))
      yield* roundTrip(TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" }))
      yield* roundTrip(TypeCheckAnswer.cases.Unanswered.make({ reason: "TimedOut" }))
    })
  )
})

describe("TypeCheck", () => {
  const known = TypeCheckQuestion.make(question)
  // A stand-in that knows one version of one file: the contract a server answers to, with no checker behind it.
  const oneFile = TypeCheck.of({
    ask: Effect.fn("TypeCheck.ask")(function* (asked: TypeCheckQuestion): Effect.fn.Return<TypeCheckAnswer> {
      if (asked.root !== known.root || asked.file !== known.file) {
        return TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" })
      }
      return asked.sha256 === known.sha256
        ? TypeCheckAnswer.cases.Clean.make({})
        : TypeCheckAnswer.cases.ContentChanged.make({})
    })
  })
  const ask = (asked: TypeCheckQuestion) =>
    TypeCheck.use((checker) => checker.ask(asked)).pipe(Effect.provideService(TypeCheck, oneFile))

  it.effect(
    "answers the version asked about and no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const clean = yield* ask(known)
      const stale = yield* ask(TypeCheckQuestion.make({ ...question, sha256: Str.repeat("f", 64) }))
      const elsewhere = yield* ask(TypeCheckQuestion.make({ ...question, root: "/work/two" }))
      expect(clean).toEqual(TypeCheckAnswer.cases.Clean.make({}))
      expect(stale).toEqual(TypeCheckAnswer.cases.ContentChanged.make({}))
      expect(elsewhere).toEqual(TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" }))
    })
  )
})
