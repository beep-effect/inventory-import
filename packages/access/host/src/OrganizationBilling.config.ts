/**
 * Stripe billing for an organization, in test mode only. {@link organizationBilling} omits the plugin until both
 * secrets are set. {@link StripeSecretSetting} refuses a live key when the settings are read, before the Worker
 * serves a request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { StripePlan } from "@better-auth/stripe"
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import type Stripe from "stripe"

import { HookRefused, hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { BlankSetting, absentWhenBlank } from "./internal/blankSetting.ts"
import { $I } from "./internal/identity.ts"

const liveKey = S.makeFilter((text: string) => !/^(?:sk|rk)_live_/.test(text), {
  title: "Live Stripe key",
  description: "A live Stripe key is refused at startup",
  expected: "a test key or an empty setting"
})

const testKey = /^(?:sk|rk)_test_\S+$/
const webhookKey = /^whsec_\S+$/

const blankOr = ({ secret, expected }: { readonly secret: RegExp; readonly expected: string }) =>
  S.makeFilter((text: string) => BlankSetting.is(text) || secret.test(text), {
    title: "Billing secret",
    description: "An empty setting, or the secret billing uses",
    expected
  })

/**
 * A Stripe test secret key, or none when billing is off
 *
 * **Details**
 *
 * The STRIPE_SECRET_KEY setting. Empty leaves billing off. A test key is kept. A live key does not decode.
 *
 * @see {@link StripeSecretSetting.Encoded} for the setting's text before it is decoded
 * @category models
 */
export const StripeSecretSetting = S.String.check(liveKey)
  .check(blankOr({ secret: testKey, expected: "an empty setting or a key starting with sk_test_ or rk_test_" }))
  .pipe(
    S.decodeTo(S.String.check(S.isPattern(testKey)).pipe(S.Redacted, S.Option), absentWhenBlank),
    $I.annotate("StripeSecretSetting", { description: "A Stripe test secret key, or none when billing is off" })
  )
export type StripeSecretSetting = typeof StripeSecretSetting.Type
export declare namespace StripeSecretSetting {
  /**
   * The setting's text before it is decoded: a test key, or blank.
   *
   * @see {@link StripeSecretSetting} for the schema that decodes this text and refuses a live key
   * @category models
   */
  export type Encoded = string
}

/**
 * The webhook signing secret, or none when billing is off
 *
 * **Details**
 *
 * The STRIPE_WEBHOOK_SECRET setting. Empty leaves billing off.
 *
 * @see {@link WebhookSecretSetting.Encoded} for the webhook secret or blank text supplied by the stage
 * @category models
 */
export const WebhookSecretSetting = S.String.check(
  blankOr({ secret: webhookKey, expected: "a whsec_ secret or an empty setting" })
).pipe(
  S.decodeTo(S.String.check(S.isPattern(webhookKey)).pipe(S.Redacted, S.Option), absentWhenBlank),
  $I.annotate("WebhookSecretSetting", { description: "The webhook signing secret, or none when billing is off" })
)
export type WebhookSecretSetting = typeof WebhookSecretSetting.Type
export declare namespace WebhookSecretSetting {
  /**
   * The setting's text before it is decoded: a whsec_ secret, or blank.
   *
   * @see {@link WebhookSecretSetting} for the schema that checks the webhook signing secret
   * @category models
   */
  export type Encoded = string
}

/**
 * A Stripe price identifier for the hosted trial
 *
 * @see {@link BillingTrialPrice.Encoded} for the price ID as the deployment supplies it
 * @category models
 */
export const BillingTrialPrice = S.String.check(S.isPattern(/^price_[A-Za-z0-9]+$/)).pipe(
  $I.annotate("BillingTrialPrice", { description: "A Stripe price identifier for the hosted trial" })
)
export type BillingTrialPrice = typeof BillingTrialPrice.Type
export declare namespace BillingTrialPrice {
  /**
   * The Stripe price ID supplied by the trial deployment.
   *
   * @see {@link BillingTrialPrice} for the schema that checks the price ID
   * @category models
   */
  export type Encoded = string
}

const OpReference = S.String.check(
  S.isPattern(/^op:\/\/[^\s<>"]+$/, {
    title: "1Password reference",
    description: "An op:// reference. A raw key is not configuration.",
    expected: "op://vault/item/field"
  })
).pipe($I.annotate("OpReference", { description: "A 1Password reference for a billing secret" }))

/**
 * Stripe billing was only partly configured
 *
 * **Details**
 *
 * Billing was named, but not as a pair of references for {@link billingReferences} or a pair of test secrets for
 * {@link organizationBilling}.
 *
 * @see {@link BillingSecretsIncomplete.Encoded} for the failure on the wire
 * @category errors
 */
export class BillingSecretsIncomplete extends S.TaggedError<
  BillingSecretsIncomplete,
  { readonly brand: unique symbol }
>($I.id("BillingSecretsIncomplete"))(
  "BillingSecretsIncomplete",
  { message: S.String.pipe(S.annotateKey({ description: "Why billing did not start" })) },
  { description: "Stripe billing was only partly configured" }
) {}

export declare namespace BillingSecretsIncomplete {
  /**
   * The failure on the wire.
   *
   * @see {@link BillingSecretsIncomplete} for the error this encodes and when it is raised
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BillingSecretsIncomplete"
    readonly message: string
  }
}

/**
 * Billing stays off when both settings are absent. Otherwise both must be `op://` references. A missing partner
 * or a raw key produces {@link BillingSecretsIncomplete}.
 *
 * @category getters
 */
export const billingReferences = (input: {
  readonly secretKey: O.Option<string>
  readonly webhookSecret: O.Option<string>
}): Result.Result<
  O.Option<{ readonly secretKey: string; readonly webhookSecret: string }>,
  BillingSecretsIncomplete
> => {
  if (O.isNone(input.secretKey) && O.isNone(input.webhookSecret)) return Result.succeed(O.none())
  const secretKey = O.flatMap(input.secretKey, (text) => S.decodeOption(OpReference)(text))
  const webhookSecret = O.flatMap(input.webhookSecret, (text) => S.decodeOption(OpReference)(text))
  const both = O.all({ secretKey, webhookSecret })
  if (O.isSome(both)) return Result.succeed(both)
  return Result.fail(
    BillingSecretsIncomplete.make({
      message: "Stripe turns on only when the secret key and the webhook secret are both op:// references."
    })
  )
}

// literal-case: Better Auth's Stripe endpoint paths, matched as it routes them
const SubscriptionPath = S.Literals([
  "/subscription/upgrade",
  "/subscription/cancel",
  "/subscription/restore",
  "/subscription/list",
  "/subscription/billing-portal"
]).pipe(withStatics((schema) => ({ is: S.is(schema) })))

class OrganizationCustomer extends S.Opaque<OrganizationCustomer, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Better Auth's Stripe customer type, sent and read as written
    customerType: S.Literal("organization").pipe(
      S.annotateKey({ description: "The organization owns the subscription" })
    )
  }).pipe($I.annotate("OrganizationCustomer", { description: "A billing request for an organization" }))
) {}

class AdminMember extends S.Opaque<AdminMember, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Better Auth's organization role, stored as written
    role: S.Literal("admin").pipe(S.annotateKey({ description: "The membership's role" }))
  }).pipe($I.annotate("AdminMember", { description: "An organization admin" }))
) {}

const personalSubscription = APIError.from("BAD_REQUEST", {
  code: "SUBSCRIPTION_ORGANIZATION_ONLY",
  message: "A subscription belongs to the organization."
})

const membershipUnreadable = () =>
  HookRefused.make({ message: "The organization's membership could not be read. Try again." })

const organizationOnly = {
  id: "organization-billing",
  hooks: {
    before: [
      {
        matcher: (context: { readonly path?: string }) => SubscriptionPath.is(context.path),
        handler: createAuthMiddleware((context) => {
          const named = O.orElse(S.decodeUnknownOption(OrganizationCustomer)(context.body), () =>
            S.decodeUnknownOption(OrganizationCustomer)(context.query)
          )
          return hook(O.isSome(named) ? Effect.void : Effect.fail(personalSubscription))
        })
      }
    ]
  }
} satisfies BetterAuthPlugin

const adminOfOrganization = Effect.fn("billing.adminOfOrganization")(function* (input: {
  readonly ctx: GenericEndpointContext
  readonly userId: string
  readonly organizationId: string
}): Effect.fn.Return<boolean, HookRefused> {
  const row = yield* Effect.tryPromise({
    try: () =>
      input.ctx.context.adapter.findOne({
        model: "member",
        where: [
          { field: "userId", value: input.userId },
          { field: "organizationId", value: input.organizationId }
        ]
      }),
    catch: membershipUnreadable
  })
  return O.isSome(S.decodeUnknownOption(AdminMember)(row))
})

// The plugin's module is loaded when billing is on, not when the Worker starts.
const billingPlugin = Effect.fn("billing.plugin")(function* (input: {
  readonly webhookSecret: Redacted.Redacted<string>
  readonly client: Stripe
  readonly trialPrice: O.Option<string>
}): Effect.fn.Return<AuthPluginDeclaration> {
  const { stripe } = yield* Effect.promise(() => import("@better-auth/stripe"))
  const plugin = stripe({
    stripeClient: input.client,
    stripeWebhookSecret: Redacted.value(input.webhookSecret),
    createCustomerOnSignUp: false,
    organization: { enabled: true },
    subscription: {
      enabled: true,
      plans: O.match(input.trialPrice, {
        onNone: () => A.empty<StripePlan>(),
        onSome: (priceId) => [{ name: "integration-trial", priceId, freeTrial: { days: 7 } }]
      }),
      ...(O.isSome(input.trialPrice)
        ? {
            getCheckoutSessionParams: () => ({
              params: {
                payment_method_collection: "if_required",
                subscription_data: { trial_settings: { end_behavior: { missing_payment_method: "cancel" } } }
              }
            })
          }
        : {}),
      authorizeReference: ({ user, referenceId }, ctx) =>
        hook(adminOfOrganization({ ctx, userId: user.id, organizationId: referenceId }))
    }
  })
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Both,
    plugins: [plugin, organizationOnly],
    disabledPaths: []
  }
})

/**
 * The Stripe client for a test key validated by {@link StripeSecretSetting}. Stripe's module is loaded here, not
 * when the Worker starts, and construction does not call Stripe.
 *
 * @category constructors
 */
export const stripeClient = (secretKey: Redacted.Redacted<string>): Effect.Effect<Stripe> =>
  Effect.promise(() => import("stripe")).pipe(
    Effect.map(({ default: StripeClient }) => new StripeClient(Redacted.value(secretKey)))
  )

/**
 * Returns the billing plugin when both {@link StripeSecretSetting} and {@link WebhookSecretSetting} supply secrets.
 * Returns none when both are absent and fails with {@link BillingSecretsIncomplete} when only one is present.
 *
 * @category constructors
 */
export const organizationBilling = Effect.fn("billing.organizationBilling")(function* (input: {
  readonly secretKey: O.Option<Redacted.Redacted<string>>
  readonly webhookSecret: O.Option<Redacted.Redacted<string>>
  readonly trialPrice: O.Option<BillingTrialPrice>
  readonly client: (secretKey: Redacted.Redacted<string>) => Effect.Effect<Stripe>
}): Effect.fn.Return<O.Option<AuthPluginDeclaration>, BillingSecretsIncomplete> {
  const both = O.all({ secretKey: input.secretKey, webhookSecret: input.webhookSecret })
  if (O.isSome(both)) {
    const client = yield* input.client(both.value.secretKey)
    const plugin = yield* billingPlugin({
      webhookSecret: both.value.webhookSecret,
      client,
      trialPrice: input.trialPrice
    })
    return O.some(plugin)
  }
  if (O.isNone(input.secretKey) && O.isNone(input.webhookSecret)) return O.none()
  return yield* BillingSecretsIncomplete.make({
    message: "Stripe billing needs both a test secret key and a webhook secret."
  })
})

/**
 * Pass the resolved settings to {@link organizationBilling} with {@link stripeClient} to construct the test client.
 *
 * @category constructors
 */
export const configuredBilling = (input: {
  readonly secretKey: O.Option<Redacted.Redacted<string>>
  readonly webhookSecret: O.Option<Redacted.Redacted<string>>
  readonly trialPrice: O.Option<BillingTrialPrice>
}) => organizationBilling({ ...input, client: stripeClient })
