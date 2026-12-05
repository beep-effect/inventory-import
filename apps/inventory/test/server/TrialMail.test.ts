import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as HttpClient from "effect/http/HttpClient"

import { throwInTest } from "@beep/test-throw"

import { trialMail } from "../../src/server/SignInCodeDelivery.layer.ts"

const mail = {
  send: () => throwInTest(new Error("Reading the trial bindings must not send a message."))
}
const sender = "noreply@example.test"

describe("the trial's mail bindings", () => {
  it("enables Resend only for one complete, exclusive inbox configuration", () => {
    const inbox = {
      accessOnly: false,
      binding: undefined,
      from: sender,
      resendKey: "synthetic",
      http: HttpClient.make(() => throwInTest(new Error("Reading trial bindings must not send mail."))),
      recipient: "operator@example.test"
    }
    expect(trialMail(inbox).ready).toBe(true)
    for (const configuration of [
      { ...inbox, accessOnly: true },
      { ...inbox, binding: mail },
      { ...inbox, resendKey: "" },
      { ...inbox, recipient: undefined },
      { ...inbox, from: undefined }
    ]) {
      expect(trialMail(configuration).ready).toBe(false)
      assertNone(trialMail(configuration).delivery)
    }
  })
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
