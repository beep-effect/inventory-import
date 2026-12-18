/**
 * With {@link configuredBilling}, a signed Stripe webhook updates one organization's subscription
 * and leaves the other organization's alone.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import Stripe from "stripe"

import { UnknownValue } from "@beep/schema/Wire"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import type { BillingSecretsIncomplete } from "@inventory/access-host/OrganizationBilling"
import { configuredBilling } from "@inventory/access-host/OrganizationBilling"

import { choices, secret } from "./support/authOptions.ts"

const baseURL = "https://inventory.example.test"
const webhookSecret = "whsec_test_signing_secret"
const key = `sk_test_${Str.repeat("0", 24)}`

type SubscriptionRow = {
  readonly id: string
  readonly plan: string
  readonly referenceId: string
  readonly stripeCustomerId: string
  readonly stripeSubscriptionId: string
  readonly status: string
}

const row = (organization: string): SubscriptionRow => ({
  id: `row_${organization}`,
  plan: "recorded",
  referenceId: organization,
  stripeCustomerId: `cus_${organization}`,
  stripeSubscriptionId: `sub_${organization}`,
  status: "incomplete"
})

const eventFor = (organization: string) =>
  UnknownValue.FromJson.encodeEffect({
    id: `evt_${organization}`,
    object: "event",
    type: "customer.subscription.updated",
    data: {
      object: {
        id: `sub_${organization}`,
        object: "subscription",
        customer: `cus_${organization}`,
        status: "active",
        cancel_at_period_end: false,
        cancel_at: null,
        canceled_at: null,
        ended_at: null,
        trial_start: null,
        trial_end: null,
        schedule: null,
        metadata: {},
        items: {
          object: "list",
          data: [
            {
              id: `si_${organization}`,
              object: "subscription_item",
              quantity: 1,
              current_period_start: 1700000000,
              current_period_end: 1702592000,
              price: {
                id: "price_unconfigured",
                object: "price",
                lookup_key: null,
                recurring: { interval: "month" }
              }
            }
          ]
        }
      }
    }
  })

// The webhook is verified with Stripe's own client for a test key. Constructing it does not call Stripe.
const handler = () => {
  const prairie = row("prairie")
  const northline = row("northline")
  return configuredBilling({
    trialPrice: O.none(),
    secretKey: O.some(Redacted.make(key)),
    webhookSecret: O.some(Redacted.make(webhookSecret))
  }).pipe(
    Effect.map((billing) => {
      const auth = betterAuth(
        composeAuth({
          rules: authOptions({
            ...choices,
            database: memoryAdapter({
              user: [],
              session: [],
              account: [],
              verification: [],
              organization: [],
              member: [],
              subscription: [prairie, northline]
            }),
            secret,
            baseURL: O.some(baseURL),
            rateLimit: false
          }),
          store: AuthStore.Enum.Postgres,
          declared: authPlugins({
            passkeySite: O.none(),
            challenge: O.none(),
            usernames: O.none(),
            signInCodes: O.none(),
            directory: O.none(),
            billing
          })
        })
      )
      return { auth, prairie, northline }
    })
  )
}

const post = ({ payload, signature }: { readonly payload: string; readonly signature: string }) =>
  new Request(`${baseURL}/api/auth/stripe/webhook`, {
    method: "POST",
    headers: { "stripe-signature": signature, "content-type": "application/json" },
    body: payload
  })

it.effect(
  "updates the organization named by a signed webhook and refuses a bad signature",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | BillingSecretsIncomplete> {
    const signed = yield* handler()
    const payload = yield* eventFor("prairie")
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret })
    const updated = yield* Effect.promise(() => signed.auth.handler(post({ payload, signature })))
    expect(updated.status).toBe(200)
    expect(signed.prairie).toMatchObject({ referenceId: "prairie", status: "active" })
    expect(signed.northline).toMatchObject({ referenceId: "northline", status: "incomplete" })

    const refused = yield* handler()
    const again = yield* eventFor("prairie")
    const bad = yield* Effect.promise(() =>
      refused.auth.handler(post({ payload: again, signature: "t=1,v1=not-a-signature" }))
    )
    expect(bad.status).toBe(400)
    expect(refused.prairie.status).toBe("incomplete")
    expect(refused.northline.status).toBe("incomplete")
  })
)
