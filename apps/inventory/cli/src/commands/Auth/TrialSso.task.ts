/**
 * Prairie's two Entra single sign-on providers on the integration stage: `entra-oidc` by OpenID Connect and
 * `entra-saml` by SAML, registered through Better Auth's SSO plugin by the Prairie admin, their domain marked verified
 * on that stage alone, and the routes a person's sign-in starts from read back.
 *
 * **Details**
 *
 * The tenant, the client, its secret, the metadata address and the domain come from the run's settings. None of them
 * is printed, and no failure names one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import * as Utf8 from "@beep/text/Utf8"

import { IntegrationHost } from "@inventory/access-host/IntegrationStage"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, failed, holds, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/**
 * The organization both providers sign people into.
 *
 * @category constants
 */
export const ssoOrganization = "org_prairie"

/**
 * The two providers' ids, as their callback and service-provider routes name them.
 *
 * @category constants
 */
export const entraProviders = { oidc: "entra-oidc", saml: "entra-saml" } as const

/** The SAML attribute Entra sends the address in. */
const emailClaim = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"

/** The SSO plugin refuses IdP metadata above this many bytes (its `saml.maxMetadataSize` default). */
const metadataLimit = ByteSize.kibibytes(100)

const microsoftLogin = "login.microsoftonline.com"

const TenantId = S.String.check(S.isUUID()).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const ClientId = S.String.check(S.isUUID()).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const MetadataUrl = S.String.check(S.isPattern(/^https:\/\/login\.microsoftonline\.com\/\S+$/)).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)
const EntraDomain = S.String.check(S.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/)).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * The Entra settings Prairie's two SSO providers are made from
 *
 * **Details**
 *
 * The tenant and the client are UUIDs, the metadata is served by Microsoft's sign-in host, and the domain is a
 * lower-case host name. The registration keeps each setting redacted.
 *
 * @see {@link EntraSso.Encoded} for fields such as `tenantId` and `clientId`
 * @category models
 */
export class EntraSso extends S.Opaque<EntraSso, { readonly brand: unique symbol }>()(
  S.Struct({
    tenantId: S.RedactedFromValue(TenantId).pipe(S.annotateKey({ description: "The Entra tenant's id" })),
    clientId: S.RedactedFromValue(ClientId).pipe(S.annotateKey({ description: "The OIDC app's client id" })),
    clientSecret: S.RedactedFromValue(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The OIDC app's client secret" })
    ),
    metadataUrl: S.RedactedFromValue(MetadataUrl).pipe(
      S.annotateKey({ description: "Where Entra serves the SAML app's federation metadata" })
    ),
    domain: S.RedactedFromValue(EntraDomain).pipe(
      S.annotateKey({ description: "The email domain both providers serve for Prairie" })
    )
  }).pipe($I.annotate("EntraSso", { description: "The Entra settings Prairie's two SSO providers are made from" }))
) {}

export declare namespace EntraSso {
  /**
   * The settings as the run supplies them.
   *
   * @see {@link EntraSso} for the schema that checks fields such as `tenantId` and `clientId`
   * @category models
   */
  export interface Encoded {
    readonly tenantId: string
    readonly clientId: string
    readonly clientSecret: string
    readonly metadataUrl: string
    readonly domain: string
  }
}

/** Each setting's variable; a missing or malformed one is named by its variable, never by its value. */
const variables = {
  tenantId: "AUTH_INTEGRATION_ENTRA_TENANT_ID",
  clientId: "AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_ID",
  clientSecret: "AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_SECRET",
  metadataUrl: "AUTH_INTEGRATION_ENTRA_SAML_METADATA_URL",
  domain: "AUTH_INTEGRATION_ENTRA_DOMAIN"
} as const

const settingChecks = {
  tenantId: TenantId.is,
  clientId: ClientId.is,
  clientSecret: S.is(S.NonEmptyString),
  metadataUrl: MetadataUrl.is,
  domain: EntraDomain.is
} as const

const setting = Effect.fn("TrialSso.setting")(function* (
  key: keyof typeof variables
): Effect.fn.Return<string, CommandFailed | Config.ConfigError> {
  const value = yield* Config.Redacted(variables[key])
  if (!settingChecks[key](Redacted.value(value))) return yield* failed(`${variables[key]} is not a valid setting.`)
  return Redacted.value(value)
})

/**
 * The Entra settings from the run's environment.
 *
 * @category programs
 */
export const entraSettings = Effect.gen(function* () {
  const encoded = {
    tenantId: yield* setting("tenantId"),
    clientId: yield* setting("clientId"),
    clientSecret: yield* setting("clientSecret"),
    metadataUrl: yield* setting("metadataUrl"),
    domain: yield* setting("domain")
  }
  return yield* S.decodeEffect(EntraSso)(encoded).pipe(
    Effect.mapError(() => failed("The Entra settings could not be read."))
  )
})

const issuerOf = (settings: EntraSso) => {
  const tenantId = Redacted.value(settings.tenantId)
  return `https://${microsoftLogin}/${tenantId}/v2.0`
}

/**
 * The SAML service provider's entity id on the stage: its own metadata address.
 *
 * @category constructors
 */
export const samlEntityId = (origin: string) =>
  `${origin}/api/auth/sso/saml2/sp/metadata?providerId=${entraProviders.saml}`

/**
 * Where Entra posts its SAML assertion: the plugin's assertion consumer service for `entra-saml`.
 *
 * @category constructors
 */
export const samlAcs = (origin: string) => `${origin}/api/auth/sso/saml2/sp/acs/${entraProviders.saml}`

/**
 * The `/sso/register` body for `entra-oidc`: Entra's v2.0 issuer and its published endpoints, the client from the
 * settings, and Prairie's domain. The plugin derives the callback, `/api/auth/sso/callback/entra-oidc`.
 *
 * **Details**
 *
 * The endpoints are given and discovery is skipped: the plugin fetches a discovery document only from a trusted
 * origin, and the site trusts its own address alone. Each endpoint still passes the plugin's public-host check.
 *
 * @category constructors
 */
export const oidcRegistration = (settings: EntraSso) => {
  const issuer = issuerOf(settings)
  const tenantId = Redacted.value(settings.tenantId)
  const tenant = `https://${microsoftLogin}/${tenantId}`
  return {
    providerId: entraProviders.oidc,
    issuer,
    domain: Redacted.value(settings.domain),
    organizationId: ssoOrganization,
    oidcConfig: {
      clientId: Redacted.value(settings.clientId),
      clientSecret: Redacted.value(settings.clientSecret),
      skipDiscovery: true,
      authorizationEndpoint: `${tenant}/oauth2/v2.0/authorize`,
      tokenEndpoint: `${tenant}/oauth2/v2.0/token`,
      jwksEndpoint: `${tenant}/discovery/v2.0/keys`,
      userInfoEndpoint: "https://graph.microsoft.com/oidc/userinfo",
      pkce: true
    }
  }
}

/**
 * The `/sso/register` body for `entra-saml`: Entra's own metadata document, the service provider's entity id on the
 * stage, signed assertions, and the address read from Entra's email claim. The NameID Entra sends (the UPN) is the
 * account's subject; the plugin derives the assertion consumer service from the stage's base address.
 *
 * @category constructors
 */
export const samlRegistration = (input: {
  readonly settings: EntraSso
  readonly origin: string
  readonly metadata: string
}) => {
  const tenant = Redacted.value(input.settings.tenantId)
  return {
    providerId: entraProviders.saml,
    issuer: `https://sts.windows.net/${tenant}/`,
    domain: Redacted.value(input.settings.domain),
    organizationId: ssoOrganization,
    samlConfig: {
      entryPoint: `https://${microsoftLogin}/${tenant}/saml2`,
      idpMetadata: { metadata: input.metadata },
      spMetadata: { entityID: samlEntityId(input.origin) },
      wantAssertionsSigned: true,
      mapping: { email: emailClaim }
    }
  }
}

/** The providers the Prairie admin can see, as `/sso/providers` lists them. */
class Registered extends S.Opaque<Registered, { readonly brand: unique symbol }>()(
  S.Struct({
    providers: S.Array(
      S.Struct({
        providerId: S.String.pipe(S.annotateKey({ description: "The provider's id" }))
      })
    ).pipe(S.annotateKey({ description: "Every provider the admin may manage" }))
  }).pipe($I.annotate("Registered", { description: "The SSO providers already registered" }))
) {}

export declare namespace Registered {
  /**
   * The list as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly providers: ReadonlyArray<{ readonly providerId: string }>
  }
}

/** Where `/sign-in/sso` sends the browser. */
class Started extends S.Opaque<Started, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The identity provider's sign-in address" })),
    redirect: S.Boolean.pipe(S.annotateKey({ description: "Whether the browser is to follow it" }))
  }).pipe($I.annotate("Started", { description: "A started single sign-on" }))
) {}

export declare namespace Started {
  /**
   * The answer as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly redirect: boolean
  }
}

const hostOf = S.decodeUnknownOption(S.URLFromString)

/** Entra's SAML metadata document, read from the address in the settings and refused when the plugin would. */
const samlMetadata = Effect.fn("TrialSso.samlMetadata")(function* (
  settings: EntraSso
): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const unreadable = () => failed("The Entra SAML metadata could not be read.")
  const response = yield* settings.metadataUrl.pipe(
    Redacted.value,
    HttpClientRequest.get,
    HttpClient.execute,
    Effect.timeout("30 seconds"),
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.mapError(unreadable)
  )
  const text = yield* response.text.pipe(Effect.mapError(unreadable))
  yield* holds({
    ok: Str.includes("EntityDescriptor")(text),
    message: "The Entra SAML metadata is not a SAML document."
  })
  yield* holds({
    ok: ByteSize.isLessThanOrEqualTo(Utf8.size(text), metadataLimit),
    message: `The Entra SAML metadata is larger than the ${ByteSize.toNumberUnsafe(metadataLimit)} bytes the SSO plugin accepts.`
  })
  return text
})

/**
 * Mark both providers' domain verified in the stage's store, and answer how many carry the mark afterwards. The
 * command gives it the trial branch it verified; nothing else does.
 *
 * @category models
 */
export type MarkVerified = (input: {
  readonly providerIds: ReadonlyArray<string>
  readonly organizationId: string
  readonly domain: Redacted.Redacted<string>
}) => Effect.Effect<{ readonly marked: number; readonly verified: number }, CommandFailed>

const isIntegrationHost = S.is(IntegrationHost)

/**
 * Register Prairie's two Entra providers on the integration stage, unless they are already there; mark their domain
 * verified; then read back the service provider's metadata and where each sign-in starts.
 *
 * @category programs
 */
export const registerEntraSso = Effect.fn("TrialSso.register")(function* (input: {
  readonly settings: EntraSso
  readonly markVerified: MarkVerified
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient> {
  const { settings } = input
  const origin = yield* trialOrigin
  // The verified-domain mark is the integration stage's alone: its pinned host, never any other site.
  yield* holds({
    ok: O.exists(hostOf(origin), (url) => url.protocol === "https:" && isIntegrationHost(url.hostname)),
    message: "Only the integration stage's own site may mark an SSO domain verified."
  })
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "The Prairie admin's sign-in" })
  const listed = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/sso/providers",
    status: 200,
    cookies,
    what: "Listing the SSO providers"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Registered, what: "Listing the SSO providers" })))
  const present = A.map(listed.providers, (provider) => provider.providerId)
  const register = Effect.fn("TrialSso.registerOne")(function* (entry: {
    readonly providerId: string
    readonly body: Effect.Effect<unknown, CommandFailed, HttpClient.HttpClient>
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    if (A.contains(present, entry.providerId))
      return yield* Console.log(`${entry.providerId} is already registered for Prairie.`)
    yield* send({
      origin,
      method: "POST",
      path: "/api/auth/sso/register",
      status: 200,
      cookies,
      body: yield* entry.body,
      what: `Registering ${entry.providerId}`
    })
    yield* Console.log(`Registered ${entry.providerId} for Prairie (HTTP 200).`)
  })
  yield* register({ providerId: entraProviders.oidc, body: Effect.succeed(oidcRegistration(settings)) })
  yield* register({
    providerId: entraProviders.saml,
    body: samlMetadata(settings).pipe(Effect.map((metadata) => samlRegistration({ settings, origin, metadata })))
  })
  const providerIds = [entraProviders.oidc, entraProviders.saml]
  const mark = yield* input.markVerified({ providerIds, organizationId: ssoOrganization, domain: settings.domain })
  yield* holds({ ok: mark.verified === providerIds.length, message: "Both providers' domain is not marked verified." })
  yield* Console.log(
    mark.marked === 0
      ? "Both providers' domain was already marked verified on the integration stage."
      : `Marked the domain verified for ${mark.marked} provider(s) on the integration stage.`
  )
  yield* checkSignIn(origin)
})

/** The stage serves `entra-saml`'s service-provider metadata, and each sign-in starts at Microsoft's sign-in host. */
const checkSignIn = Effect.fn("TrialSso.checkSignIn")(function* (
  origin: string
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const what = "Reading entra-saml's service-provider metadata"
  const metadata = yield* send({
    origin,
    method: "GET",
    path: `/api/auth/sso/saml2/sp/metadata?providerId=${entraProviders.saml}`,
    status: 200,
    headers: R.singleton("accept", "application/xml"),
    what
  }).pipe(Effect.flatMap((response) => response.text.pipe(Effect.mapError(() => failed(`${what} failed.`)))))
  yield* holds({
    ok: Str.includes(`entityID="${samlEntityId(origin)}"`)(metadata) && Str.includes(samlAcs(origin))(metadata),
    message: "The service-provider metadata does not name the stage's entity id and assertion consumer service."
  })
  yield* Console.log("The stage serves entra-saml's service-provider metadata with its entity id and ACS (HTTP 200).")
  yield* Effect.forEach(
    [entraProviders.oidc, entraProviders.saml],
    Effect.fnUntraced(function* (providerId): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
      const started = yield* send({
        origin,
        method: "POST",
        path: "/api/auth/sign-in/sso",
        status: 200,
        challenge: true,
        body: { providerId, callbackURL: "/" },
        what: `Starting the ${providerId} sign-in`
      }).pipe(
        Effect.flatMap((response) => decoded({ response, schema: Started, what: `Starting the ${providerId} sign-in` }))
      )
      yield* holds({
        ok: started.redirect && O.exists(hostOf(started.url), (url) => url.hostname === microsoftLogin),
        message: `The ${providerId} sign-in does not send the browser to ${microsoftLogin}.`
      })
      yield* Console.log(`The ${providerId} sign-in sends the browser to ${microsoftLogin}.`)
    }),
    { concurrency: 1, discard: true }
  )
})
