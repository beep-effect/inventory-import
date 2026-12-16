/**
 * Check the hosted Checkout address before the browser follows it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { stripeCheckoutFrames } from "../src/commands/Auth/TrialBrowser.task.ts"
import { TrialCheckout, isCardFreeTrialCheckout } from "../src/commands/Auth/TrialCheckout.schema.ts"

const decode = S.decodeUnknownOption(TrialCheckout)
const id = "cs_test_Example123"
const origin = "https://checkout.stripe.com"

it("keeps Stripe's query and fragment on both hosted payment paths", () => {
  for (const path of ["c", "g"]) {
    const url = `${origin}/${path}/pay/${id}?locale=en#checkout`
    assertSome(
      O.map(decode({ id, url }), (session) => session.url.href),
      url
    )
  }
})

it("rejects other destinations, credentials, live sessions and mismatched IDs", () => {
  for (const url of [
    `https://checkout.stripe.com.example.org/g/pay/${id}`,
    `http://checkout.stripe.com/g/pay/${id}`,
    `https://user@checkout.stripe.com/g/pay/${id}`,
    `${origin}/g/pay/cs_test_Other`,
    `${origin}/c/pay/${id}/extra`,
    `${origin}/other/pay/${id}`
  ]) {
    assertNone(decode({ id, url }))
  }
  assertNone(decode({ id: "cs_live_Example", url: `${origin}/g/pay/cs_live_Example` }))
})

it("includes the embedded Stripe form and excludes lookalike and unrelated frames", () => {
  const page = { url: () => `${origin}/g/pay/${id}` }
  const form = { url: () => "https://js.stripe.com/v3/checkout" }
  expect(
    stripeCheckoutFrames([
      page,
      { url: () => "about:blank" },
      { url: () => "https://js.stripe.com.example.org/" },
      { url: () => "https://js.stripe.com@other.example.org/" },
      { url: () => "http://js.stripe.com/" },
      form
    ])
  ).toEqual([page, form])
})

it("accepts a paid zero-dollar trial only without a payment intent", () => {
  const completed = {
    livemode: false,
    mode: "subscription",
    status: "complete",
    currency: "usd",
    amount_total: 0,
    payment_intent: null,
    payment_status: "paid"
  }
  expect(isCardFreeTrialCheckout(completed)).toBe(true)
  expect(isCardFreeTrialCheckout({ ...completed, payment_status: "no_payment_required" })).toBe(true)
  for (const change of [
    { livemode: true },
    { mode: "payment" },
    { status: "open" },
    { currency: "eur" },
    { amount_total: 1 },
    { amount_total: null },
    { payment_intent: "pi_example" },
    { payment_status: "unpaid" }
  ]) {
    expect(isCardFreeTrialCheckout({ ...completed, ...change })).toBe(false)
  }
})
