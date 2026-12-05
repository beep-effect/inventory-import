/**
 * Stripe billing stays off until both secrets are configured, and a live key never decodes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome, assertSuccess } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type Stripe from "stripe"

import {
  StripeSecretSetting,
  WebhookSecretSetting,
  billingReferences,
  organizationBilling
} from "@inventory/access-host/OrganizationBilling"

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
  for (const partial of [
    { secretKey: O.some("op://vault/billing/secret"), webhookSecret: O.none() },
    { secretKey: O.none(), webhookSecret: O.some("op://vault/billing/webhook") },
    { secretKey: O.some("sk_test_not_a_reference"), webhookSecret: O.some("whsec_not_a_reference") },
    { secretKey: O.some("sk_live_not_a_reference"), webhookSecret: O.some("op://vault/billing/webhook") }
  ]) {
    expect(Result.isFailure(billingReferences(partial))).toBe(true)
  }
})

it("refuses a live key and accepts a test key", () => {
  expect(Result.isFailure(S.decodeUnknownResult(StripeSecretSetting)("sk_live_refused"))).toBe(true)
  expect(Result.isFailure(S.decodeUnknownResult(StripeSecretSetting)("rk_live_refused"))).toBe(true)
  assertSuccess(S.decodeUnknownResult(StripeSecretSetting)(""), O.none())
  assertSuccess(S.decodeUnknownResult(WebhookSecretSetting)(""), O.none())
  const testKey = S.decodeUnknownResult(StripeSecretSetting)("sk_test_configured")
  const webhook = S.decodeUnknownResult(WebhookSecretSetting)("whsec_configured")
  expect(Result.isSuccess(testKey)).toBe(true)
  expect(Result.isSuccess(webhook)).toBe(true)
  if (Result.isFailure(testKey) || Result.isFailure(webhook)) return
  assertSome(O.map(testKey.success, Redacted.value), "sk_test_configured")
  assertSome(O.map(webhook.success, Redacted.value), "whsec_configured")
})

it("builds the plugin only when both secrets are present", () => {
  const client = () => {
    throw new Error("The Stripe client is built only when both secrets are present.")
  }
  assertSuccess(organizationBilling({ ...absent, client }), O.none())
  const testKey = O.some(Redacted.make("sk_test_configured"))
  expect(Result.isFailure(organizationBilling({ secretKey: testKey, webhookSecret: O.none(), client }))).toBe(true)
  const billing = organizationBilling({
    secretKey: testKey,
    webhookSecret: O.some(Redacted.make("whsec_configured")),
    client: () => ({}) as Stripe
  })
  assertSuccess(
    Result.map(billing, (plugin) => O.map(plugin, (declared) => declared.id)),
    O.some("stripe")
  )
})
