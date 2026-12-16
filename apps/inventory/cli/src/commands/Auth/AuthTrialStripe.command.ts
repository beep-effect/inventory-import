/**
 * Exercise the hosted authentication trial through Stripe Checkout, then read back and retire its test objects.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { API_VERSION } from "@distilled.cloud/stripe/ApiVersion"
import * as Credentials from "@distilled.cloud/stripe/Credentials"
import * as Stripe from "@distilled.cloud/stripe/stripe"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { step } from "../Journey/Journey.service.ts"
import { stripeCheckoutFrames } from "./TrialBrowser.task.ts"
import { TrialCheckout, isCardFreeTrialCheckout } from "./TrialCheckout.schema.ts"
import {
  decoded,
  failed,
  holds,
  launchTrialChromium,
  northlineOnly,
  prairieId,
  reviewer,
  send,
  signIn,
  trialOrigin
} from "./TrialSite.task.ts"

// literal-case: Stripe defines the Checkout session modes on the wire.
const CheckoutMode = LiteralKit(["payment", "setup", "subscription"]).pipe(
  $I.annotate("CheckoutMode", { description: "The mode of a Stripe Checkout session" })
)

// literal-case: Stripe Checkout session statuses on the wire
const CheckoutStatus = LiteralKit(["open", "complete", "expired"]).pipe(
  $I.annotate("CheckoutStatus", { description: "The status of a Stripe Checkout session" })
)

// literal-case: Stripe webhook endpoint statuses on the wire
const EndpointStatus = LiteralKit(["enabled", "disabled"]).pipe(
  $I.annotate("EndpointStatus", { description: "The status of a Stripe webhook endpoint" })
)

class Subscription extends S.Opaque<Subscription, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The stored subscription ID" })),
    referenceId: S.String.pipe(S.annotateKey({ description: "The subscriber organization" })),
    stripeSubscriptionId: S.String.pipe(S.annotateKey({ description: "The provider subscription ID" })),
    priceId: S.String.pipe(S.annotateKey({ description: "The provider price ID" })),
    plan: S.String.pipe(S.annotateKey({ description: "The Inventory subscription plan" })),
    status: S.String.pipe(S.annotateKey({ description: "The stored status" })),
    trialStart: S.String.pipe(S.annotateKey({ description: "When the trial began" })),
    trialEnd: S.String.pipe(S.annotateKey({ description: "When the trial ends" }))
  }).pipe($I.annotate("Subscription", { description: "The active organization subscription returned by Better Auth" }))
) {}

const plan = "integration-trial"
const customerQuery = 'metadata["organizationId"]:"org_prairie" AND metadata["customerType"]:"organization"'
const retry = { times: 24, schedule: Schedule.spaced("5 seconds") }
const ownedTrial = Config.all({
  run: Config.NonEmptyString("AUTH_INTEGRATION_STRIPE_RUN"),
  product: Config.NonEmptyString("AUTH_INTEGRATION_STRIPE_PRODUCT"),
  price: Config.NonEmptyString("AUTH_INTEGRATION_STRIPE_PRICE"),
  customer: Config.NonEmptyString("AUTH_INTEGRATION_STRIPE_CUSTOMER"),
  endpoint: Config.NonEmptyString("AUTH_INTEGRATION_STRIPE_ENDPOINT")
})

const stripeKey = Effect.gen(function* () {
  const key = yield* Config.Redacted("STRIPE_API_KEY")
  yield* holds({
    ok: /^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(Redacted.value(key)),
    message: "Only a Stripe test key can run the authentication trial."
  })
  return key
})

const checkAvailable = Stripe.GetCustomersSearch({ query: customerQuery, limit: 2 }).pipe(
  Effect.mapError(() => failed("Could not search the test account for existing Prairie trial customers.")),
  Effect.flatMap(({ data, has_more }) =>
    holds({
      ok: A.isReadonlyArrayEmpty(data) && !has_more,
      message: "A Stripe test customer already matches Prairie. This run may not reuse it."
    })
  ),
  Effect.tap(() => Console.log("Verified the Stripe test key can search and Prairie has no matching test customer."))
)

const subscriptions = (input: { readonly origin: string; readonly cookies: Cookies.Cookies; readonly what: string }) =>
  send({
    ...input,
    method: "GET",
    path: `/api/auth/subscription/list?customerType=organization&referenceId=${prairieId}`,
    status: 200
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: S.Array(Subscription), what: input.what })))

const completeCheckout = Effect.fn("TrialStripe.completeCheckout")(function* (
  checkout: TrialCheckout
): Effect.fn.Return<void, CommandFailed | Config.ConfigError, Scope.Scope> {
  const browser = yield* launchTrialChromium("Could not open Chromium for Stripe Checkout.")
  // A fresh browser has no Inventory session. Only the signed webhook can update the subscription.
  const page = yield* step("Could not open a fresh Checkout page.")(() => browser.newPage())
  yield* step("Could not load Stripe Checkout.")(() => page.goto(checkout.url.href, { waitUntil: "domcontentloaded" }))
  // Stripe mounts the form after navigation. Re-read the frame tree on each attempt.
  const start = yield* Effect.suspend(() =>
    Effect.findFirst(
      A.map(stripeCheckoutFrames(page.frames()), (frame) =>
        frame.getByRole("button", { name: /^Start (?:free )?trial$/i })
      ),
      (button) => step("Could not inspect the Stripe trial button.")(() => button.isVisible())
    )
  ).pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.retry({ times: 60, schedule: Schedule.spaced("500 millis") }),
    Effect.mapError(() => failed("Stripe Checkout did not offer Start trial."))
  )
  const card = yield* Effect.findFirst(page.frames(), (frame) =>
    step("Could not check the payment fields.")(() =>
      frame.locator('input[autocomplete="cc-number"]:visible, input[name="cardNumber"]:visible').first().isVisible()
    )
  )
  yield* holds({ ok: O.isNone(card), message: "Stripe Checkout asked for card details." })
  yield* step("Could not submit the card-free trial.")(() => start.click())
  yield* Console.log("Stripe Checkout displayed Start trial and accepted the submission without card details.")
})

const resendCreated = Effect.fn("TrialStripe.resendCreated")(function* (input: {
  readonly event: string
  readonly endpoint: string
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient> {
  const key = yield* stripeKey
  yield* holds({
    ok: /^evt_[A-Za-z0-9]+$/.test(input.event) && /^we_[A-Za-z0-9]+$/.test(input.endpoint),
    message: "The Stripe resend requires an observed event and endpoint ID."
  })
  // This is Stripe CLI's events resend operation. The pinned Distilled package has no operation for it.
  const response = yield* HttpClient.execute(
    HttpClientRequest.post(`https://api.stripe.com/v1/events/${input.event}/retry`).pipe(
      HttpClientRequest.bearerToken(key),
      HttpClientRequest.bodyUrlParams({ webhook_endpoint: input.endpoint })
    )
  ).pipe(Effect.mapError(() => failed("Stripe could not resend the subscription-created event.")))
  yield* holds({
    ok: response.status >= 200 && response.status < 300,
    message: `Stripe refused event resend (HTTP ${response.status}).`
  })
})

const verifiedCatalog = Effect.gen(function* () {
  const ids = yield* ownedTrial
  const origin = yield* trialOrigin
  const { product, price, endpoint, customers } = yield* Effect.all(
    {
      product: Stripe.GetProduct({ id: ids.product }),
      price: Stripe.GetPrice({ price: ids.price }),
      endpoint: Stripe.GetWebhookEndpoint({ webhook_endpoint: ids.endpoint }),
      customers: Stripe.GetCustomersSearch({ query: customerQuery, limit: 2 }).pipe(
        Effect.filterOrFail(
          ({ data, has_more }) => !has_more && data.length === 1 && data[0]?.id === ids.customer,
          () => failed("The run's customer is not yet the sole Stripe search result for Prairie.")
        ),
        Effect.retry(retry)
      )
    },
    { concurrency: 1 }
  ).pipe(Effect.mapError(() => failed("Could not read the run's Stripe catalog, endpoint and customer.")))
  const customer = customers.data[0]
  yield* holds({
    ok: !product.livemode && product.active && product.metadata.inventory_auth_trial_run === ids.run,
    message: "The active test product must belong to this trial."
  })
  yield* holds({
    ok: Bool.every([
      !price.livemode,
      price.active,
      price.product === ids.product,
      price.unit_amount === 0,
      price.currency === "usd",
      price.recurring?.interval === "month",
      price.metadata.inventory_auth_trial_run === ids.run
    ]),
    message: "This run needs its own active monthly USD 0 test price for the trial product."
  })
  yield* holds({
    ok: Bool.every([
      !endpoint.livemode,
      EndpointStatus.is.enabled(endpoint.status),
      endpoint.api_version === API_VERSION,
      endpoint.url === `${origin}/api/auth/stripe/webhook`,
      endpoint.metadata.inventory_auth_trial_run === ids.run
    ]),
    message: "The trial webhook must be enabled in test mode at this site's endpoint with the pinned API version."
  })
  yield* holds({
    ok: customer?.livemode === false && customer.metadata?.inventory_auth_trial_run === ids.run,
    message: "The Prairie test customer must belong to this trial."
  })
  yield* Console.log(
    `Stripe test-mode readback: ${ids.product}, ${ids.price} (USD 0), ${ids.customer}, ${ids.endpoint}.`
  )

  return { ids, origin }
})

const signedCheckout = Effect.gen(function* () {
  const { ids, origin } = yield* verifiedCatalog
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const otherPassword = yield* Config.Redacted("AUTH_INTEGRATION_NORTHLINE_PASSWORD")
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "Sign in as the Prairie admin" })
  const other = yield* signIn({
    origin,
    email: northlineOnly,
    password: otherPassword,
    what: "Sign in as the Northline-only member"
  })
  const body = {
    plan,
    customerType: "organization",
    referenceId: prairieId,
    successUrl: "/",
    cancelUrl: "/",
    disableRedirect: true,
    metadata: { inventory_auth_trial_run: ids.run }
  }
  const upgrade = { origin, method: "POST", path: "/api/auth/subscription/upgrade", body } as const
  yield* send({ ...upgrade, cookies: other, status: 401, what: "Cross-organization checkout" })
  yield* send({
    origin,
    method: "GET",
    path: `/api/auth/subscription/list?customerType=organization&referenceId=${prairieId}`,
    cookies: other,
    status: 401,
    what: "Cross-organization subscription read"
  })
  yield* Console.log(
    "The Northline-only account was denied both checkout and subscription readback for Prairie (HTTP 401)."
  )
  const before = yield* subscriptions({ origin, cookies, what: "Read Prairie subscriptions before checkout" })
  yield* holds({ ok: A.isReadonlyArrayEmpty(before), message: "Prairie already has a visible subscription." })

  const startedAt = Math.floor((yield* Clock.currentTimeMillis) / 1000)
  const response = yield* send({ ...upgrade, cookies, status: 200, what: "Start Stripe checkout for Prairie" })
  const checkout = yield* decoded({ response, schema: TrialCheckout, what: "Start Stripe checkout for Prairie" })
  const opened = yield* Stripe.GetCheckoutSession({ session: checkout.id }).pipe(
    Effect.mapError(() => failed("Stripe could not read back the opened Checkout session."))
  )
  yield* holds({
    ok: Bool.every([
      !opened.livemode,
      CheckoutMode.is.subscription(opened.mode),
      opened.customer === ids.customer,
      CheckoutStatus.is.open(opened.status),
      opened.amount_total === 0,
      opened.payment_method_collection === "if_required"
    ]),
    message: "Stripe Checkout does not match the owned customer and card-free zero-dollar session."
  })
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/stripe/webhook",
    status: 400,
    body: { type: "checkout.session.completed" },
    what: "Unsigned Stripe webhook"
  })
  yield* completeCheckout(checkout)
  const completed = yield* Stripe.GetCheckoutSession({ session: checkout.id }).pipe(
    Effect.mapError(() => failed("Stripe could not read back completion.")),
    Effect.filterOrFail(
      (session) => CheckoutStatus.is.complete(session.status),
      () => failed("Stripe Checkout did not complete.")
    ),
    Effect.retry(retry)
  )
  const subscriptionId = completed.subscription
  if (typeof subscriptionId !== "string") return yield* failed("Checkout returned no subscription ID.")
  yield* holds({
    ok: isCardFreeTrialCheckout(completed) && completed.customer === ids.customer,
    message: "Checkout did not complete as a zero-dollar test subscription."
  })

  const { subscription, methods, invoices } = yield* Effect.all(
    {
      subscription: Stripe.GetSubscription({ subscription_exposed_id: subscriptionId }),
      methods: Stripe.GetCustomerPaymentMethods({ customer: ids.customer, limit: 1 }),
      invoices: Stripe.GetInvoices({ customer: ids.customer, limit: 25 })
    },
    { concurrency: 1 }
  ).pipe(Effect.mapError(() => failed("Could not read the Stripe subscription, payment methods and invoices.")))
  yield* holds({
    ok: Bool.every([
      !subscription.livemode,
      subscription.status === "trialing",
      subscription.customer === ids.customer,
      subscription.items.data.length === 1,
      subscription.items.data[0]?.price.id === ids.price,
      subscription.default_payment_method == null,
      A.isReadonlyArrayEmpty(methods.data),
      !invoices.has_more,
      A.every(invoices.data, (invoice) => invoice.amount_paid === 0 && invoice.amount_due === 0)
    ]),
    message: "Stripe's subscription readback did not confirm a card-free trial with zero due and zero paid."
  })

  const listed = yield* subscriptions({
    origin,
    cookies,
    what: "Read the subscription created by the signed webhook"
  }).pipe(
    Effect.filterOrFail(
      (rows) => rows.length === 1 && rows[0]?.stripeSubscriptionId === subscriptionId,
      () => failed("The signed webhook has not populated Prairie's subscription.")
    ),
    Effect.retry(retry)
  )
  const row = listed[0]
  if (row === undefined) return yield* failed("Prairie has no stored subscription.")
  yield* holds({
    ok: Bool.every([
      row.plan === plan,
      row.status === "trialing",
      row.referenceId === prairieId,
      row.priceId === ids.price
    ]),
    message: "The webhook's subscription did not match Prairie's trial."
  })
  yield* Console.log(
    `Hosted test Checkout completed (${checkout.id}, ${subscriptionId}). Stripe read back trialing, no payment method and USD 0 paid. Inventory refused an unsigned webhook and read back Prairie's signed-webhook subscription.`
  )

  return { origin, cookies, row, subscriptionId, startedAt, endpoint: ids.endpoint }
})

const prove = Effect.gen(function* () {
  const { origin, cookies, row, subscriptionId, startedAt, endpoint } = yield* signedCheckout
  const matchesSubscription = S.is(S.Struct({ id: S.Literal(subscriptionId) }))
  const event = yield* Stripe.GetEvents({
    type: "customer.subscription.created",
    created: { gte: startedAt },
    delivery_success: true,
    limit: 100
  }).pipe(
    Effect.mapBoth({
      onFailure: () => failed("Could not read delivered Stripe subscription-created events."),
      onSuccess: ({ data }) => A.findFirst(data, (item) => !item.livemode && matchesSubscription(item.data.object))
    }),
    Effect.filterOrFail(O.isSome, () => failed("Stripe has not recorded delivery of the subscription-created event.")),
    Effect.retry(retry)
  )
  yield* resendCreated({ event: event.value.id, endpoint })
  yield* Effect.sleep("5 seconds")
  const after = yield* subscriptions({ origin, cookies, what: "Read Prairie after the signed event resend" })
  yield* holds({
    ok: Bool.every([
      after.length === 1,
      after[0]?.id === row.id,
      after[0]?.status === row.status,
      after[0]?.stripeSubscriptionId === row.stripeSubscriptionId,
      after[0]?.trialStart === row.trialStart,
      after[0]?.trialEnd === row.trialEnd
    ]),
    message: "The duplicate event changed Prairie's stored subscription."
  })
  yield* Console.log(
    `Stripe accepted resend of ${event.value.id} to ${endpoint}. The existing Prairie subscription stayed at one row with the same ID, status and trial dates.`
  )
})

const expire = Effect.gen(function* () {
  const ids = yield* ownedTrial
  const customer = yield* Stripe.GetCustomer({ customer: ids.customer }).pipe(
    Effect.mapError(() => failed("Could not read the trial customer before closing Checkout."))
  )
  yield* holds({
    ok: "livemode" in customer && !customer.livemode && customer.metadata?.inventory_auth_trial_run === ids.run,
    message: "This run cannot retire an unowned Stripe customer."
  })
  const sessions = yield* Stripe.GetCheckoutSessions({ customer: ids.customer, limit: 100 }).pipe(
    Effect.mapError(() => failed("Could not list active trial Checkout sessions before teardown."))
  )
  yield* holds({
    ok:
      !sessions.has_more && A.every(sessions.data, (session) => !session.livemode && session.customer === ids.customer),
    message: "Stripe returned an unexpected collection of trial Checkout sessions."
  })
  yield* Effect.forEach(
    sessions.data,
    Effect.fnUntraced(function* (session): Effect.fn.Return<
      void,
      CommandFailed | Stripe.StripeOpError,
      Stripe.StripeOpContext
    > {
      if (CheckoutStatus.is.open(session.status)) {
        const expired = yield* Stripe.CreateCheckoutSessionExpire({ session: session.id })
        yield* holds({
          ok: CheckoutStatus.is.expired(expired.status),
          message: "The test Checkout session did not expire."
        })
      }
      if (typeof session.subscription === "string") {
        const subscription = yield* Stripe.GetSubscription({ subscription_exposed_id: session.subscription })
        yield* holds({
          ok:
            !subscription.livemode &&
            subscription.customer === ids.customer &&
            A.every(subscription.items.data, (item) => item.price.id === ids.price),
          message: "This run cannot cancel an unowned Stripe subscription."
        })
        if (subscription.status !== "canceled") {
          const canceled = yield* Stripe.DeleteSubscription({
            subscription_exposed_id: subscription.id,
            invoice_now: false,
            prorate: false
          })
          yield* holds({ ok: canceled.status === "canceled", message: "The test subscription did not cancel." })
        }
        yield* Console.log(`Verified test subscription ${subscription.id} canceled.`)
      }
    }),
    { discard: true, concurrency: 1 }
  ).pipe(Effect.mapError(() => failed("Could not retire the run's Stripe Checkout or subscription.")))
})

const removed = Effect.gen(function* () {
  const ids = yield* ownedTrial
  const { product, price, customer, endpoint } = yield* Effect.all(
    {
      product: Stripe.GetProduct({ id: ids.product }),
      price: Stripe.GetPrice({ price: ids.price }),
      customer: Stripe.GetCustomer({ customer: ids.customer }),
      endpoint: Stripe.GetWebhookEndpoint({ webhook_endpoint: ids.endpoint }).pipe(
        Effect.match({
          onSuccess: () => false,
          onFailure: (error) =>
            error._tag === "NotFound" ||
            (error._tag === "InvalidRequestError" && (error.status === 404 || error.code === "resource_missing"))
        })
      )
    },
    { concurrency: 1 }
  ).pipe(Effect.mapError(() => failed("Could not verify Stripe resources after Alchemy destroy.")))
  yield* holds({
    ok: !product.livemode && !product.active && product.metadata.inventory_auth_trial_run === ids.run,
    message: "The trial product must be archived."
  })
  yield* holds({
    ok: !price.livemode && !price.active && price.metadata.inventory_auth_trial_run === ids.run,
    message: "The trial price must be archived."
  })
  yield* holds({ ok: "deleted" in customer && customer.deleted, message: "The test customer must be deleted." })
  yield* holds({ ok: endpoint, message: "The test webhook endpoint must be absent." })
  yield* Console.log(
    `Verified Stripe product ${ids.product} and price ${ids.price} archived, customer ${ids.customer} deleted and webhook ${ids.endpoint} absent.`
  )
})

/**
 * Check, exercise, or verify teardown of the Stripe integration trial.
 *
 * @category commands
 */
export const authTrialStripeCommand = Command.make(
  "trial-stripe",
  {
    phase: Flag.Literals("phase", ["available", "proof", "expire", "removed"]).pipe(
      Flag.withDescription("Check availability, run Checkout, expire the trial, or verify removal.")
    )
  },
  ({ phase }) => ({ available: checkAvailable, proof: Effect.scoped(prove), expire, removed })[phase]
).pipe(
  Command.provide(
    Layer.merge(
      stripeKey.pipe(
        Effect.map((apiKey) => Credentials.credentials({ apiKey })),
        Layer.unwrap
      ),
      FetchHttpClient.layer
    )
  ),
  Command.withDescription("Check, exercise, or verify teardown of the hosted Stripe test checkout."),
  example({ words: "--phase proof", does: "Runs the hosted test Checkout and verifies the signed webhook" })
)
