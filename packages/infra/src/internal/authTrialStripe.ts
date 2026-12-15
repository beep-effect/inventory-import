/**
 * The Stripe catalog, customer and signing endpoint for one hosted authentication trial.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import * as Stripe from "@alchemy.run/stripe"
import { API_VERSION } from "@distilled.cloud/stripe/ApiVersion"
import * as StripeCredentials from "@distilled.cloud/stripe/Credentials"
import * as Output from "alchemy/Output"
import * as Provider from "alchemy/Provider"

import { $I } from "./identity.ts"

const StripeRun = S.String.check(S.isPattern(/^[1-9][0-9]*-[1-9][0-9]*$/)).pipe(
  $I.annotate("StripeRun", { description: "The GitHub run and attempt that own the Stripe trial" })
)

const TrialWebhookSecret = S.Redacted(S.String.check(S.isPattern(/^whsec_\S+$/))).pipe(
  $I.annotate("TrialWebhookSecret", { description: "The signing secret returned by the trial Stripe webhook endpoint" })
)

const stripeKey = Effect.gen(function* () {
  const key = yield* Config.Redacted("STRIPE_API_KEY")
  if (!/^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(Redacted.value(key)))
    return yield* Effect.die(new Error("The authentication trial requires a Stripe test key."))
  return key
})

/**
 * The checkout is optional on the auth-integration stage.
 *
 * @category constants
 */
export const stripeTrialRun = Config.schema(StripeRun, "AUTH_INTEGRATION_STRIPE_RUN").pipe(Config.option)

/**
 * Use the pinned Stripe resource implementations with the explicitly validated test-mode credentials.
 *
 * @category layers
 */
export const stripeTrialProviders = Layer.effect(
  Stripe.Providers,
  Provider.collection([Stripe.Product, Stripe.Price, Stripe.Customer, Stripe.WebhookEndpoint])
).pipe(
  Layer.provide(
    Layer.mergeAll(
      Stripe.ProductProvider(),
      Stripe.PriceProvider(),
      Stripe.CustomerProvider(),
      Stripe.WebhookEndpointProvider()
    )
  ),
  Layer.provideMerge(Layer.unwrap(stripeKey.pipe(Effect.map((apiKey) => StripeCredentials.credentials({ apiKey }))))),
  Layer.provideMerge(FetchHttpClient.layer),
  Layer.orDie
)

/**
 * Allocate Stripe's disposable test objects and bind their secrets to the site.
 *
 * @category programs
 */
export const trialStripe = Effect.gen(function* () {
  const run = yield* stripeTrialRun
  if (O.isNone(run)) return O.none()
  const account = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const org = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  if (account !== "29979135c6a99c5286187fac6a73f005" || org !== "org-floral-mode-51795665")
    return yield* Effect.die(
      new Error("The Stripe trial must use the designated preview Cloudflare and Neon accounts.")
    )
  const key = yield* stripeKey
  const metadata = { inventory_auth_trial_run: run.value }
  const product = yield* Stripe.Product("AuthTrialProduct", {
    name: `Inventory integration trial ${run.value}`,
    metadata
  })
  const price = yield* Stripe.Price("AuthTrialPrice", {
    product,
    currency: "usd",
    unitAmount: 0,
    recurring: { interval: "month" },
    metadata
  })
  const customer = yield* Stripe.Customer("AuthTrialCustomer", {
    name: `Inventory Prairie trial ${run.value}`,
    email: "reviewer@inventory-trial.invalid",
    metadata: { ...metadata, organizationId: "org_prairie", customerType: "organization" }
  })
  const endpoint = yield* Stripe.WebhookEndpoint("AuthTrialWebhook", {
    url: "https://inventory-website-auth-integration.elpresidank.workers.dev/api/auth/stripe/webhook",
    apiVersion: API_VERSION,
    enabledEvents: ["checkout.session.completed", "customer.subscription.created"],
    metadata
  })

  return O.some({
    bindings: {
      STRIPE_SECRET_KEY: key,
      STRIPE_WEBHOOK_SECRET: Output.mapEffect((secret: Redacted.Redacted<string> | undefined) =>
        S.decodeUnknownEffect(TrialWebhookSecret)(secret).pipe(
          Effect.catch(() => Effect.die(new Error("Stripe did not return a valid trial webhook signing secret.")))
        )
      )(endpoint.secret),
      AUTH_INTEGRATION_STRIPE_PRICE: price.id
    },
    outputs: {
      authStripeProduct: product.id,
      authStripePrice: price.id,
      authStripeCustomer: customer.id,
      authStripeEndpoint: endpoint.id
    }
  })
})
