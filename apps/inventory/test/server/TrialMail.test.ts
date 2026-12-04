import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { trialMail } from "../../src/server/SignInCodeDelivery.layer.ts"

const mail = {
  send: () => {
    throw new Error("Reading the trial bindings must not send a message.")
  }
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
    expect(O.isNone(access.delivery)).toBe(true)

    const inbox = trialMail({ accessOnly: false, binding, from })
    expect(inbox.ready).toBe(inboxReady)
    expect(O.isSome(inbox.delivery)).toBe(inboxReady)
  })
})
