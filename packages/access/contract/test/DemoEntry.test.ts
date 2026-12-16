/**
 * Only the email proof crosses the redemption boundary. The browser cannot supply an identity or a role.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { DemoTicket } from "@inventory/access-contract/Session/values/DemoTicket.value"

it("generates only valid proofs and mailboxes", () => {
  new TestSchema.Asserts(DemoTicket).arbitrary().verifyGeneration()
  new TestSchema.Asserts(DemoEntry).arbitrary().verifyGeneration()
  new TestSchema.Asserts(DemoMailbox).arbitrary().verifyGeneration()
  new TestSchema.Asserts(DemoSession).arbitrary().verifyGeneration()
})

it.effect(
  "keeps only the redacted ticket and refuses truncated or malformed values",
  Effect.fnUntraced(function* () {
    const ticket = Str.repeat(32)("ab")
    const read = DemoEntry.decodeUnknownOption({ ticket, userId: "other", role: "admin", organizationId: "elsewhere" })
    assertTrue(O.isSome(read))
    expect(Redacted.isRedacted(read.value.ticket)).toBe(true)
    const encoded = yield* DemoEntry.encodeEffect(read.value)
    expect(encoded).toEqual({ ticket })
    assertNone(DemoTicket.decodeOption(Str.repeat(31)("ab")))
    assertNone(DemoTicket.decodeOption(Str.repeat(64)("g")))
    assertNone(DemoEntry.decodeUnknownOption({ email: "casey@example.test" }))
  })
)

it("normalizes the address before comparison and keeps it redacted", () => {
  const read = DemoMailbox.decodeUnknownOption({ email: " Casey@Example.Test " })
  assertTrue(O.isSome(read))
  expect(Redacted.value(read.value.email)).toBe("casey@example.test")
  assertNone(DemoMailbox.decodeUnknownOption({ email: "casey" }))
})
