/**
 * The codecs the gates read text through (goals/schema-and-unions, lane i): a CURIE and a concept's local name split
 * into their parts and joined back, a boolean read as the word the files write, words held to NFC, the version a
 * Java names in what `java -version` prints, and the outcome a reasoner's result comes to.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { ConceptLocal, ConceptName } from "../src/Pointers.rules.ts"
import { JavaVersionFromProbe, ReasonOutcome, ReasonOutcomeFromResult, RobotResult } from "../src/Reason.service.ts"
import { BooleanText, NfcText } from "../src/Write.rules.ts"
import { Curie, CurieParts } from "../src/internal/terms.ts"

describe("a CURIE is its prefix and its local name", () => {
  it.effect(
    "splits at the first colon and joins again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(Curie)
      yield* asserts.decoding().succeedEffect("inv:Member", CurieParts.make({ prefix: "inv", local: "Member" }))
      yield* asserts.decoding().succeedEffect("inv:a:b", CurieParts.make({ prefix: "inv", local: "a:b" }))
      yield* asserts.decoding().failEffect("Member", "Expected a CURIE, prefix:local")
      yield* asserts.encoding().succeedEffect(CurieParts.make({ prefix: "inv", local: "a:b" }), "inv:a:b")
      new TestSchema.Asserts(CurieParts).arbitrary().verifyGeneration()
    })
  )
})

describe("a concept's local name is its scheme key and its notation", () => {
  it.effect(
    "splits at the first hyphen, after a key that ends in Scheme, and joins again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ConceptLocal)
      const name = ConceptName.make({ scheme: "MemberRoleScheme", notation: "stock-keeper" })
      yield* asserts.decoding().succeedEffect("MemberRoleScheme-stock-keeper", name)
      yield* asserts.encoding().succeedEffect(name, "MemberRoleScheme-stock-keeper")
      yield* asserts
        .decoding()
        .failEffect("MemberRole-admin", "Expected a concept's local name, <SchemeKey>-<notation>")
      new TestSchema.Asserts(ConceptName).arbitrary().verifyGeneration()
    })
  )
})

describe("the words the files write", () => {
  it.effect(
    "reads a boolean as its Turtle keyword and back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(BooleanText)
      yield* asserts.decoding().succeedEffect(true, "true")
      yield* asserts.decoding().succeedEffect(false, "false")
      yield* asserts.encoding().succeedEffect("false", false)
      new TestSchema.Asserts(BooleanText).arbitrary().verifyGeneration()
    })
  )

  it.effect(
    "holds words to the composed form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(NfcText)
      yield* asserts.decoding().succeedEffect("café")
      yield* asserts.decoding().failEffect("cafe\u0301", "Expected words in Unicode's composed form, NFC")
    })
  )
})

describe("the reasoner's machine", () => {
  it.effect(
    "reads the version java -version names, and none when it names none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(JavaVersionFromProbe)
      yield* asserts.decoding().succeedEffect('openjdk version "17.0.2" 2022-01-18\nOpenJDK Runtime', O.some("17.0.2"))
      yield* asserts.decoding().succeedEffect("bash: java: command not found", O.none())
    })
  )

  it.effect(
    "reads a result as consistent, inconsistent or stopped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ReasonOutcomeFromResult).decoding()
      yield* asserts.succeedEffect(
        RobotResult.cases.Exited.make({ code: 0, output: "" }),
        ReasonOutcome.Enum.Consistent
      )
      yield* asserts.succeedEffect(
        RobotResult.cases.Exited.make({ code: 1, output: "ERROR The ontology is inconsistent" }),
        ReasonOutcome.Enum.Inconsistent
      )
      yield* asserts.succeedEffect(
        RobotResult.cases.Exited.make({ code: 1, output: "stopped after 5m" }),
        ReasonOutcome.Enum.Stopped
      )
      // A run that never reached an exit is a stop, even when what was written holds ROBOT's sentence.
      yield* asserts.succeedEffect(
        RobotResult.cases.Stopped.make({ output: "ERROR The ontology is inconsistent\nstopped after 5m" }),
        ReasonOutcome.Enum.Stopped
      )
    })
  )
})
