import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { throwInTest } from "@beep/test-throw"

import { trialMail } from "../../src/server/SignInCodeDelivery.layer.ts"

const mail = {
  send: () => throwInTest(new Error("Reading the trial bindings must not send a message."))
}
const sender = "noreply@example.test"

describe("the trial's mail bindings", () => {
  it.each([
    { name: "both absent", binding: undefined, from: undefined, accessReady: true, inboxReady: false },
    { name: "binding alone", binding: mail, from: undefined, accessReady: false, inboxReady: false },
    { name: "sender alone", binding: undefined, from: sender, accessReady: false, inboxReady: false },
    { name: "empty sender alone", binding: undefined, from: "", accessReady: false, inboxReady: false },
    { name: "binding and empty sender", binding: mail, from: "", accessReady: false, inboxReady: false },
    { name: "binding and sender", binding: mail, from: sender, accessReady: false, inboxReady: true }
  ])("$name", ({ binding, from, accessReady, inboxReady }) => {
    const access = trialMail({ accessOnly: true, binding, from })
    expect(access.ready).toBe(accessReady)
    assertNone(access.delivery)

    const inbox = trialMail({ accessOnly: false, binding, from })
    expect(inbox.ready).toBe(inboxReady)
    if (inboxReady) {
      assertSome(
        O.map(inbox.delivery, ({ deliver }) => typeof deliver),
        "function"
      )
    } else {
      assertNone(inbox.delivery)
    }
  })
})
