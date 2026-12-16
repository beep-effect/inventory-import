/**
 * A pasted Outlook link or raw id decodes to a Graph message or conversation reference in Graph's REST alphabet: new
 * and classic Outlook links, bare ids with or without percent-encoding, and the `message:` and `conversation:` forms
 * that encoding writes back. Other hosts, links without an id, bad escapes and non-id text are refused.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { OutlookItemRef, OutlookItemRefFromInput } from "@beep/m365/OutlookItemRef"

/** The reference a pasted text decodes to. */
const decode = (input: string): Effect.Effect<OutlookItemRef, S.SchemaError> =>
  OutlookItemRefFromInput.decodeEffect(input)

/** The tag of the failure a refused text decodes to. */
const refuses = (input: string): Effect.Effect<string, OutlookItemRef> =>
  Effect.flip(decode(input)).pipe(Effect.map((error) => error._tag))

describe("OutlookItemRefFromInput", () => {
  it.effect(
    "decodes a new-Outlook conversation link and maps the id to the REST alphabet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const ref = yield* decode("https://outlook.cloud.microsoft/mail/inbox/id/AAQkAGI2%2BQx%2FZz%3D%3D")

      deepStrictEqual(ref, OutlookItemRef.cases.Conversation.make({ id: "AAQkAGI2_Qx-Zz==" }))
    })
  )

  it.effect(
    "decodes a message link without a folder segment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const ref = yield* decode("https://outlook.office.com/mail/id/AAMkAGI2%2Fmsg%3D")

      deepStrictEqual(ref, OutlookItemRef.cases.Message.make({ id: "AAMkAGI2-msg=" }))
    })
  )

  it.effect(
    "reads the classic ItemID query without turning + into a space",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const ref = yield* decode(
        "https://outlook.office365.com/owa/?ItemID=AAMkAGI2+raw%2Bencoded%3D&exvsurl=1&viewmodel=ReadMessageItem"
      )

      deepStrictEqual(ref, OutlookItemRef.cases.Message.make({ id: "AAMkAGI2_raw_encoded=" }))
    })
  )

  it.effect(
    "accepts a bare id, percent-encoded or not, with surrounding whitespace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const padded = yield* decode("  AAQkAGI2%2FConv%3D ")
      const plain = yield* decode("AAQkAGI2/Conv=")
      const unknownPrefix = yield* decode("ZZZ-not-a-known-prefix")

      strictEqual(padded.id, "AAQkAGI2-Conv=")
      strictEqual(plain._tag, "Conversation")
      strictEqual(unknownPrefix._tag, "Message")
    })
  )

  it.effect(
    "takes the kind from a message:/conversation: prefix and gets every reference back from its encoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shaped = OutlookItemRef.cases.Message.make({ id: "AAQkMsgShaped" })
      const conversation = OutlookItemRef.cases.Conversation.make({ id: "AAQkAGI2" })
      const prefixed = yield* decode("message:AAQkMsgShaped")
      const spaced = yield* decode("conversation: AAMkAGI2%2Fx ")
      const encodedMessage = yield* OutlookItemRefFromInput.encodeEffect(shaped)
      const message = yield* decode(encodedMessage)
      const encodedConversation = yield* OutlookItemRefFromInput.encodeEffect(conversation)
      const conversationBack = yield* decode(encodedConversation)

      deepStrictEqual(prefixed, shaped)
      deepStrictEqual(spaced, OutlookItemRef.cases.Conversation.make({ id: "AAMkAGI2-x" }))
      strictEqual(encodedMessage, "message:AAQkMsgShaped")
      deepStrictEqual(message, shaped)
      deepStrictEqual(conversationBack, conversation)
    })
  )

  it.effect(
    "refuses other hosts, links without an id, bad escapes and non-id text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OutlookItemRef> {
      const tags = yield* Effect.forEach(
        [
          "https://mail.example.test/mail/id/AAMk1",
          "https://outlook.cloud.microsoft/mail/inbox",
          "AAMk%E0%A4%A",
          "two words",
          "",
          "message:",
          "ticket:AAMk1"
        ],
        refuses,
        { concurrency: 1 }
      )

      deepStrictEqual(tags, A.replicate("SchemaError", 7))
    })
  )
})
