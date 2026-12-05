import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertInstanceOf, assertNone, assertSome } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { throwInTest } from "@beep/test-throw"

import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeMessage } from "@inventory/access-domain/Session/values/SignInCode.value"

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

const recipient = "operator@example.test"
const code = "123456"
const decodeMessage = S.decodeUnknownEffect(SignInCodeMessage)
const messageTo = (to: string) => decodeMessage({ to, code })
const decodeBody = S.decodeUnknownEffect(S.fromJsonString(S.Unknown))

const resendAnswering = (response: Response) => {
  const sent: Array<HttpClientRequest.HttpClientRequest> = []
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      sent.push(request)
      return HttpClientResponse.fromWeb(request, response.clone())
    })
  )
  const { delivery } = trialMail({
    accessOnly: false,
    binding: undefined,
    from: sender,
    resendKey: "synthetic",
    recipient,
    http
  })
  return { sent, delivery: Effect.fromOption(delivery) }
}

describe("the Resend trial sender", () => {
  it.effect(
    "sends one addressed message through the SDK",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | S.SchemaError | SignInCodeUndelivered
    > {
      const inbox = resendAnswering(Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" }))
      const { deliver } = yield* inbox.delivery
      const message = yield* messageTo(recipient)
      yield* deliver(message)
      expect(inbox.sent).toHaveLength(1)
      const [request] = inbox.sent
      assertDefined(request)
      expect(request.method).toBe("POST")
      expect(request.url).toBe("https://api.resend.com/emails")
      expect(request.headers.authorization).toBe("Bearer synthetic")
      assertInstanceOf(request.body, HttpBody.Uint8Array)
      const text = new TextDecoder().decode(request.body.body)
      const body = yield* decodeBody(text)
      expect(body).toEqual({
        from: sender,
        to: [recipient],
        subject: "Your Inventory sign-in code",
        text: "Your Inventory sign-in code is 123456. It expires in five minutes."
      })
    })
  )

  it.effect.each([
    { reason: "a different recipient", to: "other@example.test", requests: 0 },
    { reason: "a rate-limited request", to: recipient, requests: 1 }
  ])(
    "refuses $reason without another send",
    Effect.fnUntraced(function* ({ to, requests }): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError> {
      const inbox = resendAnswering(
        Response.json({ name: "rate_limit_exceeded", message: "Fixture provider detail" }, { status: 429 })
      )
      const { deliver } = yield* inbox.delivery
      const message = yield* messageTo(to)
      const result = yield* deliver(message).pipe(Effect.result)
      assertFailure(result, SignInCodeUndelivered.make({ provider: "Resend" }))
      expect(inbox.sent).toHaveLength(requests)
    })
  )
})
