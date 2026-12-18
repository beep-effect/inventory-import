/**
 * {@link billingReferences} accepts both Stripe secrets or neither and rejects a partial pair.
 * {@link organizationBilling} leaves billing off without secrets. {@link StripeSecretSetting} rejects live keys.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import {
  BillingSecretsIncomplete,
  StripeSecretSetting,
  WebhookSecretSetting,
  billingReferences,
  organizationBilling,
  stripeClient
} from "@inventory/access-host/OrganizationBilling"
import { Invariant } from "@inventory/kernel/Invariant"

const absent = { secretKey: O.none(), webhookSecret: O.none() }

it("turns on only for a pair of op:// references", () => {
  assertSuccess(billingReferences(absent), O.none())
  assertSuccess(
    billingReferences({
      secretKey: O.some("op://vault/billing/secret"),
      webhookSecret: O.some("op://vault/billing/webhook")
    }),
    O.some({ secretKey: "op://vault/billing/secret", webhookSecret: "op://vault/billing/webhook" })
  )
  const incomplete = BillingSecretsIncomplete.make({
    message: "Stripe turns on only when the secret key and the webhook secret are both op:// references."
  })
  for (const partial of [
    { secretKey: O.some("op://vault/billing/secret"), webhookSecret: O.none() },
    { secretKey: O.none(), webhookSecret: O.some("op://vault/billing/webhook") },
    { secretKey: O.some("sk_test_not_a_reference"), webhookSecret: O.some("whsec_not_a_reference") },
    { secretKey: O.some("sk_live_not_a_reference"), webhookSecret: O.some("op://vault/billing/webhook") }
  ]) {
    assertFailure(billingReferences(partial), incomplete)
  }
})

it("refuses a live key and accepts a test key", () => {
  assertNone(S.decodeOption(StripeSecretSetting)("sk_live_refused"))
  assertNone(S.decodeOption(StripeSecretSetting)("rk_live_refused"))
  assertSuccess(S.decodeResult(StripeSecretSetting)(""), O.none())
  assertSuccess(S.decodeResult(WebhookSecretSetting)(""), O.none())
  assertSuccess(
    Result.map(S.decodeResult(StripeSecretSetting)("sk_test_configured"), O.map(Redacted.value)),
    O.some("sk_test_configured")
  )
  assertSuccess(
    Result.map(S.decodeResult(WebhookSecretSetting)("whsec_configured"), O.map(Redacted.value)),
    O.some("whsec_configured")
  )
})

it.effect(
  "builds the plugin only when both secrets are present",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BillingSecretsIncomplete> {
    const client = () =>
      Effect.die(Invariant.make({ message: "The Stripe client is built only when both secrets are present." }))
    const off = yield* organizationBilling({ ...absent, trialPrice: O.none(), client })
    assertNone(off)
    const testKey = O.some(Redacted.make("sk_test_configured"))
    const partial = yield* Effect.result(
      organizationBilling({ secretKey: testKey, webhookSecret: O.none(), trialPrice: O.none(), client })
    )
    assertFailure(
      partial,
      BillingSecretsIncomplete.make({ message: "Stripe billing needs both a test secret key and a webhook secret." })
    )
    const billing = yield* organizationBilling({
      secretKey: testKey,
      webhookSecret: O.some(Redacted.make("whsec_configured")),
      trialPrice: O.none(),
      client: stripeClient
    })
    assertSome(
      O.map(billing, (declared) => declared.id),
      "stripe"
    )
  })
)
