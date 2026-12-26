/**
 * A message decodes as the table gives it, its author's sign belongs to the kind of author, and its words are ones a
 * table can hold.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { Message, MessageAuthor, MessageText } from "@beep/agent-record-model/Message"
import { MessageCoverage, SearchPhrase } from "@beep/agent-record-model/MessageSearch"

const row = {
  session: { harness: "ClaudeCode", sessionId: "session-1" },
  writer: { person: "octocat", machine: "dankstation", account: { kind: "Unknown" } },
  repository: "example/widgets",
  file: "session-1.jsonl",
  place: 0,
  at: null,
  author: { kind: "Person", sign: "TypedAtPrompt" },
  text: "Count the widgets again",
  segment: Str.repeat("a", 64),
  bytes: { from: 0, length: 120 },
  line: null,
  copiedFrom: null,
  behind: [],
  parsedBy: "claude-code@3"
} as const satisfies Message.Encoded

describe("Message", () => {
  const message = new TestSchema.Asserts(Message)

  it.effect(
    "reads a missing time, line and copy from the table's nulls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(Message)(row)
      strictEqual(read.text, "Count the widgets again")
      assertNone(read.at)
      assertNone(read.line)
      assertNone(read.copiedFrom)
    })
  )

  it.effect("goes to the wire and back unchanged", () => message.verifyRoundTripEffect())
})

describe("MessageAuthor", () => {
  const isAuthor = S.is(MessageAuthor)

  it("takes the sign of its own kind only", () => {
    assertTrue(isAuthor({ kind: "Harness", sign: "Reminder" }))
    assertTrue(isAuthor({ kind: "Person", sign: "UnmarkedInT3" }))
    assertTrue(isAuthor({ kind: "Person", sign: "SuggestionAccepted" }))
    assertTrue(isAuthor({ kind: "Person", sign: "AnsweredInT3" }))
    assertTrue(isAuthor({ kind: "Unknown", sign: "NotUserInput" }))
    assertFalse(isAuthor({ kind: "Person", sign: "NotUserInput" }))
    assertTrue(isAuthor({ kind: "OtherAgent", sign: "Plan" }))
    assertFalse(isAuthor({ kind: "Person", sign: "Reminder" }))
  })
})

describe("MessageText", () => {
  it("puts a sign in the place of what no table can hold", () => {
    assertSome(MessageText.ofWords("a\0b\uD800c"), MessageText.make("a\uFFFDb\uFFFDc"))
  })

  it("keeps a character that takes two halves", () => {
    assertSome(MessageText.ofWords("done 👍"), MessageText.make("done 👍"))
  })

  it("has nothing for blank words", () => {
    assertNone(MessageText.ofWords(" \n\t"))
  })
})

describe("SearchPhrase", () => {
  it("refuses what the search compares as nothing or as a space", () => {
    const isPhrase = S.is(SearchPhrase)
    deepStrictEqual(A.map(["gate", " gate", "%", "e\u0301"], isPhrase), [true, true, true, true])
    deepStrictEqual(A.map(["", " \n", "\u0301", " \u0301 "], isPhrase), [false, false, false, false])
  })
})

describe("MessageCoverage", () => {
  const coverage = new TestSchema.Asserts(MessageCoverage.FromJson)

  it.effect("goes to text and back unchanged", () => coverage.verifyRoundTripEffect())
})
