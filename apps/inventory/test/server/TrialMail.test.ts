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

import * as Resend from "@distilled.cloud/resend"

import { UnknownValue } from "@beep/schema/Wire"
import { throwInTest } from "@beep/test-throw"

import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { InvitationMessage } from "@inventory/access-domain/Session/values/InvitationMessage.value"
import { SignInCodeMessage } from "@inventory/access-domain/Session/values/SignInCode.value"

import { profileMailbox } from "../../src/server/ProfileMail.layer.ts"
import { previewMail, trialMail } from "../../src/server/SignInCodeDelivery.layer.ts"

const mail = {
  send: () => throwInTest(new Error("Reading the trial bindings must not send a message."))
}
const sender = "noreply@example.test"

describe("the Profile verification mailbox", () => {
  it("requires the exact production origin and a single recipient", () => {
    const site = "https://inventory.beep-effect.com"
    const setting =
      '{"origin":"https://inventory.beep-effect.com","recipient":"ana@example.test","from":"noreply@example.test","key":"synthetic"}'
    assertNone(profileMailbox({ BETTER_AUTH_URL: site }))
    assertNone(profileMailbox({ BETTER_AUTH_URL: "https://preview.example.test", PROFILE_VERIFICATION_MAIL: setting }))
    assertNone(profileMailbox({ BETTER_AUTH_URL: site, PROFILE_VERIFICATION_MAIL: "{}" }))
    expect(O.toArray(profileMailbox({ BETTER_AUTH_URL: site, PROFILE_VERIFICATION_MAIL: setting }))).toHaveLength(1)
  })
})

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
const messageTo = (to: string) => SignInCodeMessage.decodeUnknownEffect({ to, code, purpose: "sign-in" })

const resendAnswering = (input: { readonly response: Response; readonly recipient: string }) => {
  const sent: Array<HttpClientRequest.HttpClientRequest> = []
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      sent.push(request)
      return HttpClientResponse.fromWeb(request, input.response.clone())
    })
  )
  const { delivery } = trialMail({
    accessOnly: false,
    binding: undefined,
    from: sender,
    resendKey: "synthetic",
    recipient: input.recipient,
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
      const inbox = resendAnswering({
        response: Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" }),
        recipient
      })
      const { deliver } = yield* inbox.delivery
      const message = yield* messageTo(recipient)
      yield* deliver(message)
      expect(inbox.sent).toHaveLength(1)
      const [request] = inbox.sent
      assertDefined(request)
      expect(request.method).toBe("POST")
      expect(Resend.DEFAULT_API_BASE_URL).toBe("https://api.resend.com")
      expect(request.url).toBe(`${Resend.DEFAULT_API_BASE_URL}/emails`)
      expect(request.headers.authorization).toBe("Bearer synthetic")
      assertInstanceOf(request.body, HttpBody.Uint8Array)
      const text = new TextDecoder().decode(request.body.body)
      const body = yield* UnknownValue.FromJson.decodeUnknownEffect(text)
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
    { reason: "a labeled non-resend recipient", to: "operator+tag@example.test", requests: 0 },
    { reason: "a rate-limited request", to: recipient, requests: 1 }
  ])(
    "refuses $reason without another send",
    Effect.fnUntraced(function* ({ to, requests }): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError> {
      const inbox = resendAnswering({
        response: Response.json({ name: "rate_limit_exceeded", message: "Fixture provider detail" }, { status: 429 }),
        recipient
      })
      const { deliver } = yield* inbox.delivery
      const message = yield* messageTo(to)
      const result = yield* deliver(message).pipe(Effect.result)
      assertFailure(result, SignInCodeUndelivered.make({ provider: "Resend" }))
      expect(inbox.sent).toHaveLength(requests)
    })
  )

  it.effect(
    "delivers codes and invitations to labeled @resend.dev test addresses derived from delivered@resend.dev",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | S.SchemaError | SignInCodeUndelivered
    > {
      const inbox = resendAnswering({
        response: Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" }),
        recipient: "delivered@resend.dev"
      })
      const { deliver, deliverInvitation } = yield* inbox.delivery
      const verifyMessage = yield* messageTo("delivered+verify@resend.dev")
      yield* deliver(verifyMessage)
      const inviteMessage = yield* S.decodeEffect(InvitationMessage)({
        to: "delivered+invite@resend.dev",
        organization: "Prairie",
        invitationId: "inv_123"
      })
      yield* deliverInvitation(inviteMessage)
      expect(inbox.sent).toHaveLength(2)
      const [first, second] = inbox.sent
      assertDefined(first)
      assertDefined(second)
      assertInstanceOf(first.body, HttpBody.Uint8Array)
      const firstBody = yield* UnknownValue.FromJson.decodeUnknownEffect(new TextDecoder().decode(first.body.body))
      expect(firstBody).toEqual({
        from: sender,
        to: ["delivered+verify@resend.dev"],
        subject: "Your Inventory sign-in code",
        text: "Your Inventory sign-in code is 123456. It expires in five minutes."
      })
      assertInstanceOf(second.body, HttpBody.Uint8Array)
      const secondBody = yield* UnknownValue.FromJson.decodeUnknownEffect(new TextDecoder().decode(second.body.body))
      expect(secondBody).toEqual({
        from: sender,
        to: ["delivered+invite@resend.dev"],
        subject: "Invitation to an Inventory organization",
        text: "You are invited to join Prairie on Inventory. The invitation id is inv_123."
      })
    })
  )

  it.effect.each([
    { reason: "a different resend sink local part", to: "bounced+verify@resend.dev" },
    { reason: "an empty resend label", to: "delivered+@resend.dev" },
    { reason: "an external address", to: "other@example.test" }
  ])(
    "refuses $reason under delivered@resend.dev with zero requests",
    Effect.fnUntraced(function* ({ to }): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError> {
      const inbox = resendAnswering({
        response: Response.json({ id: "unused" }),
        recipient: "delivered@resend.dev"
      })
      const { deliver } = yield* inbox.delivery
      const message = yield* SignInCodeMessage.decodeUnknownEffect({ to, code, purpose: "sign-in" })
      const result = yield* deliver(message).pipe(Effect.result)
      assertFailure(result, SignInCodeUndelivered.make({ provider: "Resend" }))
      expect(inbox.sent).toHaveLength(0)
    })
  )
})

const preview = {
  BETTER_AUTH_URL: "https://inventory-website-pr-123-abc12.account.workers.dev",
  AUTH_PREVIEW_FROM: sender,
  AUTH_PREVIEW_RESEND_KEY: "synthetic",
  AUTH_PREVIEW_RECIPIENTS: "reader@example.test, Operator@Example.test"
}

describe("D1 preview code delivery", () => {
  it("leaves production, local sites and incomplete senders off even with copied settings", () => {
    for (const bindings of [
      { ...preview, BETTER_AUTH_URL: "https://inventory.beep-effect.com" },
      { ...preview, BETTER_AUTH_URL: "http://localhost:5173" },
      { ...preview, BETTER_AUTH_URL: preview.BETTER_AUTH_URL + ".example.test" },
      { ...preview, AUTH_PREVIEW_FROM: "invalid" },
      { ...preview, AUTH_PREVIEW_RECIPIENTS: "reader@example.test," },
      { ...preview, AUTH_PREVIEW_RESEND_KEY: " " },
      { BETTER_AUTH_URL: preview.BETTER_AUTH_URL }
    ])
      assertNone(previewMail(bindings))
  })

  it.effect.each([
    { purpose: "sign-in", subject: "Your Inventory sign-in code" },
    { purpose: "forget-password", subject: "Your Inventory password reset code" },
    { purpose: "email-verification", subject: "Your Inventory address verification code" },
    { purpose: "change-email", subject: "Your Inventory email change code" }
  ])(
    "sends one $purpose message only to a named preview recipient",
    Effect.fnUntraced(function* ({
      purpose,
      subject
    }): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError | SignInCodeUndelivered> {
      const open = yield* Effect.fromOption(previewMail(preview))
      const sent: Array<HttpClientRequest.HttpClientRequest> = []
      const { deliver } = open(
        HttpClient.make((request) =>
          Effect.sync(() => {
            sent.push(request)
            return HttpClientResponse.fromWeb(request, Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" }))
          })
        )
      )
      const outside = yield* SignInCodeMessage.decodeUnknownEffect({ to: "outside@example.test", code, purpose })
      const refused = yield* Effect.result(deliver(outside))
      assertFailure(refused, SignInCodeUndelivered.make({ provider: "Resend" }))
      expect(sent).toHaveLength(0)
      const message = yield* SignInCodeMessage.decodeUnknownEffect({ to: recipient, code, purpose })
      yield* deliver(message)
      expect(sent).toHaveLength(1)
      const [request] = sent
      assertDefined(request)
      assertInstanceOf(request.body, HttpBody.Uint8Array)
      const body = yield* UnknownValue.FromJson.decodeUnknownEffect(new TextDecoder().decode(request.body.body))
      expect(body).toEqual({
        from: sender,
        to: [recipient],
        subject,
        text: `${subject} is 123456. It expires in five minutes.`
      })
    })
  )
})
