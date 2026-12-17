/**
 * Organization settings through the same lazy browser client as sign-in. Only the fields needed for
 * domain verification leave this boundary. A registration reply can include the client secret.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { BetterAuthClientNotLoaded, BetterAuthRefused, ClientAnswer } from "./BetterAuthClient.schema.ts"
import { $I } from "./internal/identity.ts"

const providerId = S.NonEmptyString.annotateKey({ description: "The connection identifier used in the callback" })
const domain = S.NonEmptyString.annotateKey({ description: "The email domain to prove" })

class OrganizationProvider extends S.Opaque<OrganizationProvider, { readonly brand: unique symbol }>()(
  S.Struct({
    providerId,
    domain,
    organizationId: S.OptionFromOptionalNullOr(S.NonEmptyString).annotateKey({
      description: "The owning organization, absent on personal connections"
    }),
    domainVerified: S.Boolean.annotateKey({ description: "Whether the domain has passed DNS verification" })
  }).pipe($I.annotate("OrganizationProvider", { description: "One connection available to the current account" }))
) {}

class OrganizationProviders extends S.Opaque<OrganizationProviders, { readonly brand: unique symbol }>()(
  S.Struct({
    providers: S.Array(OrganizationProvider).annotateKey({ description: "All connections the account manages" })
  }).pipe($I.annotate("OrganizationProviders", { description: "The account's SSO connection list" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class OrganizationProof extends S.Opaque<OrganizationProof, { readonly brand: unique symbol }>()(
  S.Struct({
    domainVerificationToken: S.RedactedFromValue(S.NonEmptyString).annotateKey({
      description: "The TXT record value for the domain"
    })
  }).pipe($I.annotate("OrganizationProof", { description: "A pending DNS verification" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** The public fields for one organization's sign-in connection.
 * @category models
 */
export interface OrganizationConnection {
  readonly providerId: string
  readonly domain: string
  readonly domainVerified: boolean
}

/** Explicit OpenID Connect endpoints avoid granting an external issuer trust as an app origin.
 * @category models
 */
export interface OrganizationRegistration {
  readonly providerId: string
  readonly domain: string
  readonly issuer: string
  readonly clientId: string
  readonly clientSecret: Redacted.Redacted<string>
  readonly authorizationEndpoint: string
  readonly tokenEndpoint: string
  readonly jwksEndpoint: string
  readonly userInfoEndpoint: string
}

type Call = (request: {
  readonly path: string
  readonly options: {
    readonly method: "POST" | "GET"
    readonly body?: Record<string, unknown>
    readonly signal: AbortSignal
  }
}) => ReturnType<typeof import("./internal/browserClient.ts").ssoSignIn.start>

/** Bind the organization operations to a browser transport.
 * @category constructors
 */
export const makeOrganizationClient = <E>(load: Effect.Effect<Call, E>) => {
  const ask = ({ path, body }: { readonly path: string; readonly body?: Record<string, unknown> }) =>
    load.pipe(
      Effect.flatMap((call) =>
        Effect.tryPromise({
          try: (signal) =>
            call({ path, options: P.isUndefined(body) ? { method: "GET", signal } : { method: "POST", body, signal } }),
          catch: BetterAuthRefused.unanswered
        })
      ),
      Effect.flatMap((reply) =>
        ClientAnswer.decodeUnknownEffect(reply).pipe(
          Effect.mapError(BetterAuthRefused.unanswered),
          Effect.flatMap(({ error }) =>
            O.match(error, {
              onNone: () =>
                P.hasProperty(reply, "data") ? Effect.succeed(reply.data) : Effect.fail(BetterAuthRefused.unanswered()),
              onSome: Effect.fail
            })
          )
        )
      )
    )
  return {
    rename: ({ organizationId, name }: { readonly organizationId: string; readonly name: string }) =>
      ask({ path: "/organization/update", body: { organizationId, data: { name } } }).pipe(Effect.asVoid),
    list: (organizationId: string) =>
      ask({ path: "/sso/providers" }).pipe(
        Effect.flatMap((data) =>
          OrganizationProviders.decodeUnknownEffect(data).pipe(Effect.mapError(BetterAuthRefused.unanswered))
        ),
        Effect.map(({ providers }): ReadonlyArray<OrganizationConnection> =>
          A.filter(providers, (p) => O.contains(p.organizationId, organizationId))
        )
      ),
    register: ({
      organizationId,
      registration
    }: {
      readonly organizationId: string
      readonly registration: OrganizationRegistration
    }) =>
      Effect.suspend(() => {
        const { providerId, domain, issuer, clientSecret, ...endpoints } = registration
        return ask({
          path: "/sso/register",
          body: {
            organizationId,
            providerId,
            domain,
            issuer,
            oidcConfig: { ...endpoints, clientSecret: Redacted.value(clientSecret), pkce: true, skipDiscovery: true }
          }
        }).pipe(Effect.asVoid)
      }),
    proof: (providerId: string) =>
      ask({ path: "/sso/request-domain-verification", body: { providerId } }).pipe(
        Effect.flatMap((data) =>
          OrganizationProof.decodeUnknownEffect(data).pipe(Effect.mapError(BetterAuthRefused.unanswered))
        ),
        Effect.map(({ domainVerificationToken }) => domainVerificationToken)
      ),
    verify: (providerId: string) => ask({ path: "/sso/verify-domain", body: { providerId } }).pipe(Effect.asVoid)
  }
}

/** Requests from the organization page, using Better Auth's native fetch with its page headers.
 * @category constants
 */
export const organizationClient = makeOrganizationClient(
  Effect.tryPromise({
    try: () => import("./internal/browserClient.ts"),
    catch: BetterAuthClientNotLoaded.fromCause
  }).pipe(
    Effect.map(
      ({ ssoSignIn }): Call =>
        ({ path, options }) =>
          ssoSignIn.start(path, options)
    )
  )
)
