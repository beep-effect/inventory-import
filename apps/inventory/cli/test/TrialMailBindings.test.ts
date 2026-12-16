/**
 * Observed Cloudflare bindings for each hosted mail mode, including drift on the private model.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type * as Workers from "@distilled.cloud/cloudflare/workers"

import { trialMailProblem } from "../src/commands/Auth/TrialMailBindings.rules.ts"

const hostname = "auth-integration.example.test"
const mailbox = Redacted.make("fixture@example.test")
const sender = "sender@example.test"
const marker = { type: "plain_text", name: "AUTH_TRIAL_ACCESS_ONLY", text: "true" } as const
const from = { type: "plain_text", name: "AUTH_EMAIL_FROM", text: sender } as const
const key = { type: "secret_text", name: "AUTH_RESEND_KEY", text: "" } as const
const recipient = { type: "secret_text", name: "AUTH_RESEND_TO", text: "" } as const
const native = {
  type: "send_email" as const,
  name: "AUTH_EMAIL",
  allowedSenderAddresses: ["noreply@mail." + hostname],
  destinationAddress: Redacted.value(mailbox)
}

const site = { hostname, mailbox, accessOnly: false, resendFrom: O.some(Redacted.make(sender)), modelBindings: [] }

describe("the trial's observed Worker bindings", () => {
  it("accepts the configured Resend site and refuses incomplete or mixed senders", () => {
    assertNone(trialMailProblem({ ...site, siteBindings: [from, key, recipient] }))
    for (const siteBindings of [
      [from, key],
      [from, recipient],
      [from, key, recipient, native],
      [key, recipient, { ...from, text: "wrong@example.test" }]
    ]) {
      assertSome(
        trialMailProblem({ ...site, siteBindings }),
        "The Resend trial requires its site-only credential, recipient and expected sender."
      )
    }
  })

  it("keeps the sender address, mail credentials and directory credential off the private model", () => {
    const forbidden: Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList = [
      from,
      key,
      recipient,
      native,
      { ...key, name: "AUTH_SCIM_TOKEN" },
      { ...from, name: "AUTH_EMAIL" }
    ]
    for (const binding of forbidden) {
      assertSome(
        trialMailProblem({ ...site, siteBindings: [from, key, recipient], modelBindings: [binding] }),
        "The private model has a site-only mail or SCIM binding."
      )
    }
  })

  it("requires the access marker on the password-only site and the single allowed recipient on the native sender", () => {
    const access = { ...site, accessOnly: true, resendFrom: O.none() }
    assertNone(trialMailProblem({ ...access, siteBindings: [marker] }))
    assertSome(
      trialMailProblem({ ...access, siteBindings: [] }),
      "The trial's password-only marker differs from the expected mode."
    )
    for (const siteBindings of [
      [marker, from],
      [marker, native]
    ]) {
      assertSome(trialMailProblem({ ...access, siteBindings }), "The access trial must have email disabled.")
    }
    const email = { ...site, resendFrom: O.none() }
    assertNone(trialMailProblem({ ...email, siteBindings: [native] }))
    for (const siteBindings of [[native, key], [{ ...native, destinationAddress: "different@example.test" }]]) {
      assertSome(
        trialMailProblem({ ...email, siteBindings }),
        "The send binding differs from the controlled inbox trial."
      )
    }
  })
})
