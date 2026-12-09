/**
 * Stripe billing for an organization, in test mode only. The plugin is absent until both secrets are set. A live key
 * is refused when the settings are read, before the Worker serves a request.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { GenericEndpointContext } from "@better-auth/core"
import { stripe, type StripePlan } from "@better-auth/stripe"
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import Stripe from "stripe"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { $I } from "./internal/identity.ts"

const blank = S.String.check(S.isPattern(/^\s*$/)).pipe(
  $I.annotate("BlankSetting", { description: "An empty setting" })
)

const absentWhenBlank = SchemaTransformation.transform({
  decode: (text: string): O.Option<Redacted.Redacted<string>> =>
    S.is(blank)(text) ? O.none() : O.some(Redacted.make(text)),
  encode: (value: O.Option<Redacted.Redacted<string>>) => O.match(value, { onNone: () => "", onSome: Redacted.value })
})

const liveKey = S.makeFilter((text: string) => !/^(?:sk|rk)_live_/.test(text), {
  title: "Live Stripe key",
  description: "A live Stripe key is refused at startup",
  expected: "a test key or an empty setting"
})

const testKey = /^(?:sk|rk)_test_\S+$/
const webhookKey = /^whsec_\S+$/

const blankOr = (secret: RegExp, expected: string) =>
  S.makeFilter((text: string) => S.is(blank)(text) || secret.test(text), {
    title: "Billing secret",
    description: "An empty setting, or the secret billing uses",
    expected
  })

/**
 * The Stripe secret key setting. Empty leaves billing off. A test key is kept. A live key does not decode.
 *
 * @category models
 */
export const StripeSecretSetting = S.String.check(liveKey)
  .check(blankOr(testKey, "an empty setting or a key starting with sk_test_ or rk_test_"))
  .pipe(
    S.decodeTo(S.String.check(S.isPattern(testKey)).pipe(S.Redacted, S.Option), absentWhenBlank),
    $I.annotate("StripeSecretSetting", { description: "A Stripe test secret key, or none when billing is off" })
  )

/**
 * The webhook signing secret. Empty leaves billing off.
 *
 * @category models
 */
export const WebhookSecretSetting = S.String.check(blankOr(webhookKey, "a whsec_ secret or an empty setting")).pipe(
  S.decodeTo(S.String.check(S.isPattern(webhookKey)).pipe(S.Redacted, S.Option), absentWhenBlank),
  $I.annotate("WebhookSecretSetting", { description: "The webhook signing secret, or none when billing is off" })
)

const OpReference = S.String.check(
  S.isPattern(/^op:\/\/[^\s<>"]+$/, {
    title: "1Password reference",
    description: "An op:// reference. A raw key is not configuration.",
    expected: "op://vault/item/field"
  })
).pipe($I.annotate("OpReference", { description: "A 1Password reference for a billing secret" }))

/**
 * Billing was named, but not as a pair of references or a pair of test secrets.
 *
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
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BillingSecretsIncomplete"
    readonly message: string
  }
}

/**
 * Whether an env file has turned billing on. Both names must be `op://` references. A raw key, including a live key,
 * is not configuration.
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

const SubscriptionPath = S.Literals([
  "/subscription/upgrade",
  "/subscription/cancel",
  "/subscription/restore",
  "/subscription/list",
  "/subscription/billing-portal"
])

class OrganizationCustomer extends S.Opaque<OrganizationCustomer, { readonly brand: unique symbol }>()(
  S.Struct({
    customerType: S.Literal("organization").pipe(
      S.annotateKey({ description: "The organization owns the subscription" })
    )
  }).pipe($I.annotate("OrganizationCustomer", { description: "A billing request for an organization" }))
) {}

class AdminMember extends S.Opaque<AdminMember, { readonly brand: unique symbol }>()(
  S.Struct({
    role: S.Literal("admin").pipe(S.annotateKey({ description: "The membership's role" }))
  }).pipe($I.annotate("AdminMember", { description: "An organization admin" }))
) {}

const personalSubscription = APIError.from("BAD_REQUEST", {
  code: "SUBSCRIPTION_ORGANIZATION_ONLY",
  message: "A subscription belongs to the organization."
})

const organizationOnly = {
  id: "organization-billing",
  hooks: {
    before: [
      {
        matcher: (context: { readonly path?: string }) => S.is(SubscriptionPath)(context.path),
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

const adminOfOrganization = (ctx: GenericEndpointContext, userId: string, organizationId: string) =>
  Effect.promise(() =>
    ctx.context.adapter.findOne<unknown>({
      model: "member",
      where: [
        { field: "userId", value: userId },
        { field: "organizationId", value: organizationId }
      ]
    })
  ).pipe(
    Effect.map((row) => O.isSome(S.decodeUnknownOption(AdminMember)(row))),
    Effect.runPromise
  )

const billingPlugin = (input: {
  readonly webhookSecret: Redacted.Redacted<string>
  readonly client: Stripe
}): AuthPluginDeclaration => {
  const plugin = stripe({
    stripeClient: input.client,
    stripeWebhookSecret: Redacted.value(input.webhookSecret),
    createCustomerOnSignUp: false,
    organization: { enabled: true },
    subscription: {
      enabled: true,
      plans: [] as Array<StripePlan>,
      authorizeReference: ({ user, referenceId }, ctx) => adminOfOrganization(ctx, user.id, referenceId)
    }
  })
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Both,
    plugins: [plugin, organizationOnly],
    disabledPaths: []
  }
}

/**
 * The Stripe client for a resolved test key. Construction does not call Stripe.
 *
 * @category constructors
 */
export const stripeClient = (secretKey: Redacted.Redacted<string>): Stripe => new Stripe(Redacted.value(secretKey))

/**
 * The billing plugin when both secrets are present, absent when neither is, and a failure when only one is.
 *
 * @category constructors
 */
export const organizationBilling = (input: {
  readonly secretKey: O.Option<Redacted.Redacted<string>>
  readonly webhookSecret: O.Option<Redacted.Redacted<string>>
  readonly client: (secretKey: Redacted.Redacted<string>) => Stripe
}): Result.Result<O.Option<AuthPluginDeclaration>, BillingSecretsIncomplete> => {
  const both = O.all({ secretKey: input.secretKey, webhookSecret: input.webhookSecret })
  if (O.isSome(both)) {
    return Result.succeed(
      O.some(
        billingPlugin({
          webhookSecret: both.value.webhookSecret,
          client: input.client(both.value.secretKey)
        })
      )
    )
  }
  if (O.isNone(input.secretKey) && O.isNone(input.webhookSecret)) return Result.succeed(O.none())
  return Result.fail(
    BillingSecretsIncomplete.make({
      message: "Stripe billing needs both a test secret key and a webhook secret."
    })
  )
}

/**
 * Billing from the resolved settings, using Stripe's client for the test key.
 *
 * @category constructors
 */
export const configuredBilling = (input: {
  readonly secretKey: O.Option<Redacted.Redacted<string>>
  readonly webhookSecret: O.Option<Redacted.Redacted<string>>
}) => organizationBilling({ ...input, client: stripeClient })
