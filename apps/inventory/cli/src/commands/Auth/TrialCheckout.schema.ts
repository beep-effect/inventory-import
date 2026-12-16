/**
 * The Stripe test session the trial browser may open.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../../../src/internal/identity.ts"

/**
 * A hosted Stripe test URL for the returned Checkout session
 *
 * @see {@link TrialCheckout.Encoded} for the test session ID and URL string to supply
 * @category models
 */
export class TrialCheckout extends S.Opaque<TrialCheckout, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.check(S.isPattern(/^cs_test_[A-Za-z0-9]+$/)).pipe(S.annotateKey({ description: "Test Checkout ID" })),
    url: S.URLFromString.pipe(S.annotateKey({ description: "Stripe's hosted test Checkout" }))
  })
    .check(
      S.makeFilter(
        ({ id, url }) =>
          url.origin === "https://checkout.stripe.com" &&
          Str.isEmpty(url.username) &&
          Str.isEmpty(url.password) &&
          (url.pathname === `/c/pay/${id}` || url.pathname === `/g/pay/${id}`),
        { expected: "a hosted Stripe payment URL for the same test session" }
      )
    )
    .pipe($I.annotate("TrialCheckout", { description: "A hosted Stripe test URL for the returned Checkout session" }))
) {}

export declare namespace TrialCheckout {
  /**
   * The session ID and URL returned by the subscription upgrade endpoint.
   *
   * @see {@link TrialCheckout} for the schema that parses the URL and checks that its path matches the test session ID
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly url: string
  }
}

/**
 * Stripe can mark a zero-dollar invoice paid even when Checkout created no payment intent.
 *
 * @category predicates
 */
export const isCardFreeTrialCheckout = S.is(
  S.Struct({
    livemode: S.Literal(false),
    // literal-case: Stripe Checkout mode for recurring subscriptions.
    mode: S.Literal("subscription"),
    // literal-case: Stripe Checkout session completion status.
    status: S.Literal("complete"),
    // literal-case: Stripe returns lowercase ISO currency codes.
    currency: S.Literal("usd"),
    amount_total: S.Literal(0),
    payment_intent: S.Null,
    // literal-case: Stripe payment statuses for a zero-dollar Checkout session.
    payment_status: S.Literals(["no_payment_required", "paid"])
  })
)
