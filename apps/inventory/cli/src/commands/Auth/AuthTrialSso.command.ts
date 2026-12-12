/**
 * Hosted SSO verification on the deployed integration stage: non-admin registration refusal, pending-domain and DNS TXT
 * refusals, headless Chromium walk of `WorkAccountSignIn` before and after stage verification, SAML SP-initiated
 * sign-in, replay and `Assertion/@ID` refusals, provisioning refusals for unlisted and wrong-org users, and the
 * Prairie/Northline removal proof across HTTP, private model RPC, and live WebSocket `ImportStatus.watch`.
 *
 * @packageDocumentation
 */

import * as NodeSocket from "@effect/platform-node/NodeSocket"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Socket from "effect/socket/Socket"

import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"
import type { Browser, Page, Route } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { NotSignedIn } from "@inventory/kernel/AccessError"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { step } from "../Journey/Journey.service.ts"
import { submitAndWaitPost, waitForChallenge } from "./TrialBrowser.task.ts"
import { pressImport, pressOf, stageTemporaryImport, temporaryUploadBody } from "./TrialImport.task.ts"
import { extractRelayState, makeTrialSamlIdp } from "./TrialSamlIdp.task.ts"
import {
  decoded,
  exchange,
  failed,
  hasSessionCookie,
  holds,
  kept,
  launchTrialChromium,
  northlineId,
  northlineOnly,
  prairieId,
  refusalOf,
  reviewer,
  selectOrganization,
  send,
  signIn,
  ssoDomain,
  ssoMember,
  ssoNorthline,
  ssoUnlisted,
  trialOrigin
} from "./TrialSite.task.ts"
import { countUsersByEmailOnBranch, markSsoVerifiedOnBranch, verifiedTrialBranch } from "./TrialStageDb.task.ts"

const prairieTrialProviderId = "prairie-trial-saml"
const northlineTrialProviderId = "northline-trial-saml"
const prairieTrialIssuer = `https://idp.${ssoDomain}`
const northlineTrialIssuer = "https://idp.northline-sso.invalid"
const workAccountButton = "Sign in with your work account (SSO)"
const workEmailLabel = "Work email"
const workSubmitButton = "Continue with single sign-on"
const workRefusedAlert =
  "Work account sign-in did not start for that email. Check the address, or ask your admin whether single sign-on is set up for it."

class RegisteredProviders extends S.Opaque<RegisteredProviders, { readonly brand: unique symbol }>()(
  S.Struct({
    providers: S.Array(
      S.Struct({
        providerId: S.String.pipe(S.annotateKey({ description: "Registered SSO provider id" }))
      })
    ).pipe(S.annotateKey({ description: "All SSO providers visible to the signed-in admin" }))
  }).pipe($I.annotate("RegisteredProviders", { description: "SSO providers listed by /api/auth/sso/providers" }))
) {}

class RegisteredSsoProvider extends S.Opaque<RegisteredSsoProvider, { readonly brand: unique symbol }>()(
  S.Struct({
    domainVerified: S.Boolean.pipe(S.annotateKey({ description: "Whether the provider domain is verified" })),
    domainVerificationToken: S.RedactedFromValue(S.NonEmptyString).pipe(
      S.annotateKey({ description: "DNS TXT token issued for domain verification" })
    )
  }).pipe($I.annotate("RegisteredSsoProvider", { description: "Response returned by /api/auth/sso/register" }))
) {}

class StartedSso extends S.Opaque<StartedSso, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.NonEmptyString.pipe(S.annotateKey({ description: "Identity-provider redirect URL" })),
    redirect: S.Boolean.pipe(S.annotateKey({ description: "Whether the client follows the redirect" }))
  }).pipe($I.annotate("StartedSso", { description: "Response returned by /api/auth/sign-in/sso" }))
) {}

class SessionReady extends S.Opaque<SessionReady, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("Ready").pipe(S.annotateKey({ description: "Ready session state marker" })),
    actor: S.Struct({
      id: S.String.pipe(S.annotateKey({ description: "Active organization member identifier" })),
      organizationId: S.String.pipe(S.annotateKey({ description: "Active organization identifier" }))
    }).pipe(S.annotateKey({ description: "Active member summary" }))
  }).pipe($I.annotate("SessionReady", { description: "Ready /api/v1/identity/session envelope" }))
) {}

class PrairiePeople extends S.Opaque<PrairiePeople, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "Member identifier" }))
  }).pipe($I.annotate("PrairiePeople", { description: "Member entry from /api/v1/people" }))
) {}

const PrairiePeopleList = S.Array(PrairiePeople)
const ParsedUrl = S.URLFromString.pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

type SyntheticIdp = Effect.Success<ReturnType<typeof makeTrialSamlIdp>>

const cookieHeaderOf = (cookies: Cookies.Cookies): string => Cookies.toCookieHeader(cookies)

const locationOf = (response: HttpClientResponse.HttpClientResponse): O.Option<string> =>
  O.fromUndefinedOr(response.headers["location"]).pipe(O.filter(Str.isNonEmpty))

const redirectsWith = ({ location, part }: { readonly location: O.Option<string>; readonly part: string }): boolean =>
  O.exists(location, Str.includes(part))

const isSamlRefusal = (response: HttpClientResponse.HttpClientResponse): boolean =>
  response.status === 400 ||
  response.status === 401 ||
  response.status === 403 ||
  redirectsWith({ location: locationOf(response), part: "error" })

const socketsWithHeaders = Effect.fnUntraced(function* (
  headers: Readonly<Record<string, string>>
): Effect.fn.Return<Socket.WebSocketConstructor["Service"], never, Scope.Scope> {
  const node = yield* Layer.build(NodeSocket.layerWebSocketConstructor)
  const open = Context.get(node, Socket.WebSocketConstructor)
  return Socket.WebSocketConstructor.of((address, options) =>
    open(address, P.isString(options) || A.isArray(options) ? { protocols: options, headers } : { ...options, headers })
  )
})

const samlProviderBody = (input: {
  readonly origin: string
  readonly providerId: string
  readonly organizationId: string
  readonly idp: SyntheticIdp
}) => ({
  providerId: input.providerId,
  issuer: input.idp.issuer,
  domain: ssoDomain,
  organizationId: input.organizationId,
  samlConfig: {
    issuer: `${input.origin}/saml/${input.providerId}`,
    entryPoint: `${input.idp.issuer}/sso`,
    cert: input.idp.certificate,
    wantAssertionsSigned: true,
    authnRequestsSigned: false,
    callbackUrl: "/",
    idpMetadata: { metadata: input.idp.metadata, entityID: input.idp.issuer },
    identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
    mapping: { email: "email" }
  }
})

const registerSamlProvider = Effect.fn("AuthTrialSso.registerSamlProvider")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly providerId: string
  readonly organizationId: string
  readonly idp: SyntheticIdp
  readonly tracked: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<RegisteredSsoProvider, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sso/register",
    status: 200,
    cookies: input.cookies,
    body: samlProviderBody(input),
    what: `Registering synthetic SAML provider ${input.providerId}`
  })
  yield* Ref.update(input.tracked, A.append(input.providerId))
  return yield* decoded({
    response,
    schema: RegisteredSsoProvider,
    what: `Decoding registration response for ${input.providerId}`
  })
})

const deleteProviderIfListed = Effect.fn("AuthTrialSso.deleteProviderIfListed")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly providerId: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sso/delete-provider",
    status: 200,
    cookies: input.cookies,
    body: { providerId: input.providerId },
    what: `Deleting synthetic SSO provider ${input.providerId}`
  })
})

const listProviders = Effect.fn("AuthTrialSso.listProviders")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
}): Effect.fn.Return<ReadonlyArray<string>, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/sso/providers",
    status: 200,
    cookies: input.cookies,
    what: "Listing registered SSO providers"
  })
  const listed = yield* decoded({ response, schema: RegisteredProviders, what: "Decoding SSO provider list" })
  return A.map(listed.providers, (provider) => provider.providerId)
})

const cleanupTrialProviders = Effect.fn("AuthTrialSso.cleanupTrialProviders")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly candidateIds: ReadonlyArray<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const present = yield* listProviders(input)
  const targets = A.filter(A.dedupe(input.candidateIds), (id) => A.contains(present, id))
  yield* Effect.forEach(
    targets,
    (providerId) => deleteProviderIfListed({ origin: input.origin, cookies: input.cookies, providerId }),
    { concurrency: 1, discard: true }
  )
  const remaining = yield* listProviders(input)
  const leaked = A.some(input.candidateIds, (id) => A.contains(remaining, id))
  yield* holds({ ok: !leaked, message: "Synthetic SSO trial providers remained registered after cleanup." })
})

const fetchSpMetadata = Effect.fn("AuthTrialSso.fetchSpMetadata")(function* (input: {
  readonly origin: string
  readonly providerId: string
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/auth/sso/saml2/sp/metadata?providerId=${input.providerId}`,
    status: 200,
    headers: { accept: "application/xml" },
    what: `Reading SAML SP metadata for ${input.providerId}`
  })
  return yield* response.text.pipe(
    Effect.mapError(() => failed(`Could not read SAML SP metadata text for ${input.providerId}.`))
  )
})

const postSamlAcs = Effect.fn("AuthTrialSso.postSamlAcs")(function* (input: {
  readonly origin: string
  readonly idpIssuer: string
  readonly providerId: string
  readonly startedCookies: Cookies.Cookies
  readonly samlResponse: string
  readonly relayState: O.Option<string>
  readonly what: string
}): Effect.fn.Return<
  { readonly response: HttpClientResponse.HttpClientResponse; readonly cookies: Cookies.Cookies },
  CommandFailed,
  HttpClient.HttpClient
> {
  const form = O.match(input.relayState, {
    onNone: () => ({ SAMLResponse: input.samlResponse }),
    onSome: (RelayState) => ({ SAMLResponse: input.samlResponse, RelayState })
  })
  const response = yield* exchange({
    origin: input.origin,
    method: "POST",
    path: `/api/auth/sso/saml2/sp/acs/${input.providerId}`,
    cookies: input.startedCookies,
    headers: { origin: input.idpIssuer, "sec-fetch-site": "cross-site" },
    form,
    what: input.what
  })
  return { response, cookies: kept({ held: Cookies.empty, response }) }
})

const attemptSamlSignIn = Effect.fn("AuthTrialSso.attemptSamlSignIn")(function* (input: {
  readonly origin: string
  readonly providerId: string
  readonly serviceProvider: string
  readonly idp: SyntheticIdp
  readonly email: string
  readonly assertionId: O.Option<string>
  readonly what: string
}): Effect.fn.Return<
  {
    readonly startedCookies: Cookies.Cookies
    readonly samlResponse: string
    readonly relayState: O.Option<string>
    readonly assertionId: string
    readonly response: HttpClientResponse.HttpClientResponse
    readonly cookies: Cookies.Cookies
  },
  CommandFailed,
  HttpClient.HttpClient
> {
  const started = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/sso",
    status: 200,
    challenge: true,
    body: { providerId: input.providerId, callbackURL: "/", errorCallbackURL: "/" },
    what: `Starting SAML sign-in for ${input.what}`
  })
  const startedCookies = kept({ held: Cookies.empty, response: started })
  const startedBody = yield* decoded({
    response: started,
    schema: StartedSso,
    what: `Decoding SSO start URL for ${input.what}`
  })
  const relayState = extractRelayState(startedBody.url)
  const signed = yield* input.idp.sign({
    serviceProvider: input.serviceProvider,
    redirect: startedBody.url,
    email: input.email,
    assertionId: input.assertionId
  })
  const posted = yield* postSamlAcs({
    origin: input.origin,
    idpIssuer: input.idp.issuer,
    providerId: input.providerId,
    startedCookies,
    samlResponse: signed.response,
    relayState,
    what: `Posting SAML ACS for ${input.what}`
  })
  return {
    startedCookies,
    samlResponse: signed.response,
    relayState,
    assertionId: signed.assertionId,
    response: posted.response,
    cookies: posted.cookies
  }
})

const assertReadySession = Effect.fn("AuthTrialSso.assertReadySession")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly memberId: string
  readonly organizationId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/identity/session",
    status: 200,
    cookies: input.cookies,
    what: `Reading session for ${input.what}`
  })
  const ready = yield* decoded({ response, schema: SessionReady, what: `Decoding Ready session for ${input.what}` })
  yield* holds({
    ok: ready.actor.id === input.memberId && ready.actor.organizationId === input.organizationId,
    message: `${input.what} resolved actor ${ready.actor.id} in ${ready.actor.organizationId} instead of ${input.memberId} in ${input.organizationId}.`
  })
})

const verifyPendingRefusals = Effect.fn("AuthTrialSso.verifyPendingRefusals")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly idpIssuer: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/sso",
    status: 401,
    challenge: true,
    body: { providerId: prairieTrialProviderId, callbackURL: "/" },
    what: "Refusing pending SSO sign-in by providerId"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/sso",
    status: 401,
    challenge: true,
    body: { email: ssoMember, callbackURL: "/" },
    what: "Refusing pending SSO sign-in by email"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: `/api/auth/sso/saml2/sp/acs/${prairieTrialProviderId}`,
    status: 401,
    headers: { origin: input.idpIssuer, "sec-fetch-site": "cross-site" },
    form: { SAMLResponse: "dummy" },
    what: "Refusing SAML ACS for unverified domain"
  })
  const missingTxt = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sso/verify-domain",
    status: 502,
    cookies: input.reviewerPrairie,
    body: { providerId: prairieTrialProviderId },
    what: "Refusing live DNS verify-domain without a TXT record"
  })
  const missingTxtBody = yield* refusalOf({ response: missingTxt, what: "Decoding verify-domain failure" })
  yield* holds({
    ok: missingTxtBody.code === "DOMAIN_VERIFICATION_FAILED",
    message: `Expected DOMAIN_VERIFICATION_FAILED from /sso/verify-domain, got ${missingTxtBody.code}.`
  })
})

const openWorkAccountForm = Effect.fn("AuthTrialSso.openWorkAccountForm")(function* (input: {
  readonly page: Page
  readonly origin: string
}): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not open the sign-in screen in Chromium.")(() => input.page.goto(input.origin))
  yield* step(`Sign-in screen did not offer "${workAccountButton}".`)(() =>
    input.page.getByRole("button", { name: workAccountButton, exact: true }).click()
  )
  yield* step(`WorkAccountSignIn did not show the "${workEmailLabel}" field.`)(() =>
    input.page.getByLabel(workEmailLabel, { exact: true }).waitFor()
  )
})

const submitWorkAccountSso = (page: Page) =>
  submitAndWaitPost({
    page,
    pathname: "/api/auth/sign-in/sso",
    buttonName: workSubmitButton,
    responseError: "WorkAccountSignIn /api/auth/sign-in/sso request did not answer.",
    clickError: `Could not click "${workSubmitButton}" on WorkAccountSignIn.`
  })

const submitPendingWorkEmail = Effect.fn("AuthTrialSso.submitPendingWorkEmail")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not fill the work email input.")(() =>
    page.getByLabel(workEmailLabel, { exact: true }).fill(ssoMember)
  )
  yield* waitForChallenge(page)
  const [answered] = yield* submitWorkAccountSso(page)
  yield* holds({
    ok: answered.status() === 401,
    message: `Pending WorkAccountSignIn returned HTTP ${answered.status()} instead of 401.`
  })
  const alert = page.getByRole("alert")
  yield* step("WorkAccountSignIn refusal alert did not appear.")(() => alert.waitFor())
  const text = yield* step("Could not read WorkAccountSignIn refusal alert text.")(() => alert.textContent())
  yield* holds({
    ok: O.fromNullOr(text).pipe(O.exists(Str.includes(workRefusedAlert))),
    message: "WorkAccountSignIn refusal alert did not carry the expected message."
  })
  yield* Console.log(
    `Screen [work-account-pending]: opened "${workAccountButton}", typed ${ssoMember} in "${workEmailLabel}", clicked "${workSubmitButton}", observed POST /api/auth/sign-in/sso HTTP 401 and alert "${workRefusedAlert}"`
  )
})

const submitVerifiedWorkEmail = Effect.fn("AuthTrialSso.submitVerifiedWorkEmail")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  const idpRoute = yield* Deferred.make<Route>()
  yield* step("Could not register synthetic IdP Playwright route intercept.")(() =>
    page.route(
      `${prairieTrialIssuer}/**`,
      (route) => {
        Deferred.doneUnsafe(idpRoute, Effect.succeed(route))
      },
      { times: 1 }
    )
  )
  yield* waitForChallenge(page)
  const [answered] = yield* submitWorkAccountSso(page)
  yield* holds({
    ok: answered.status() === 200,
    message: `Verified WorkAccountSignIn returned HTTP ${answered.status()} instead of 200.`
  })
  const intercepted = yield* Deferred.await(idpRoute).pipe(
    Effect.timeoutOption("30 seconds"),
    Effect.flatMap(Effect.fromOption),
    Effect.mapError(() => failed("Browser did not request the synthetic IdP endpoint."))
  )
  yield* step("Could not fulfill intercepted synthetic IdP route.")(() =>
    intercepted.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<html><body>SSO IdP reached</body></html>"
    })
  )
  yield* step("Browser did not follow SSO redirect to the synthetic IdP endpoint.")(() =>
    page.waitForURL(`${prairieTrialIssuer}/**`, { timeout: 30_000 })
  )
  yield* step("Intercepted synthetic IdP page did not render.")(() => page.getByText("SSO IdP reached").waitFor())
  const parsed = ParsedUrl.decodeUnknownOption(page.url())
  const samlRequest = O.flatMap(parsed, (url) => O.fromNullishOr(url.searchParams.get("SAMLRequest"))).pipe(
    O.exists(Str.isNonEmpty)
  )
  const relayState = O.flatMap(parsed, (url) => O.fromNullishOr(url.searchParams.get("RelayState"))).pipe(
    O.exists(Str.isNonEmpty)
  )
  yield* holds({
    ok:
      O.exists(parsed, (url) => url.origin === prairieTrialIssuer && url.pathname === "/sso") &&
      samlRequest &&
      relayState,
    message: "WorkAccountSignIn did not redirect to the IdP with both SAMLRequest and RelayState."
  })
  yield* Console.log(
    `Screen [work-account-redirect]: after stage domain verification, submitted ${ssoMember} in "${workEmailLabel}", observed POST /api/auth/sign-in/sso HTTP 200 and browser redirect to ${prairieTrialIssuer}/sso with SAMLRequest and RelayState.`
  )
})

const openBrowserContext = Effect.fn("AuthTrialSso.openBrowserContext")(function* (
  browser: Browser
): Effect.fn.Return<Page, CommandFailed, Scope.Scope> {
  const context = yield* Effect.acquireRelease(
    step("Could not create Chromium browser context.")(() => browser.newContext()),
    (opened) => Effect.promise(() => opened.close())
  )
  return yield* step("Could not open browser page.")(() => context.newPage())
})

const walkWorkAccountScreen = Effect.fn("AuthTrialSso.walkWorkAccountScreen")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly connection: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient> {
  yield* Effect.gen(function* () {
    const browser = yield* launchTrialChromium("Could not launch Chromium for WorkAccountSignIn walkthrough.")
    const page = yield* openBrowserContext(browser)
    yield* openWorkAccountForm({ page, origin: input.origin })
    yield* submitPendingWorkEmail(page)

    // Stage-only Neon write: markSsoVerifiedOnBranch runs solely inside this CLI command, never in any Worker HTTP route.
    const mark = yield* markSsoVerifiedOnBranch(input.connection)({
      providerIds: [prairieTrialProviderId],
      organizationId: prairieId,
      domain: Redacted.make(ssoDomain)
    })
    yield* holds({
      ok: mark.verified === 1,
      message: `Expected 1 verified provider after stage-only domain mark, got ${mark.verified}.`
    })
    const verifiedAlready = yield* send({
      origin: input.origin,
      method: "POST",
      path: "/api/auth/sso/verify-domain",
      status: 409,
      cookies: input.reviewerPrairie,
      body: { providerId: prairieTrialProviderId },
      what: "Checking /sso/verify-domain after domain verification"
    })
    const alreadyBody = yield* refusalOf({ response: verifiedAlready, what: "Decoding already-verified response" })
    yield* holds({
      ok: alreadyBody.code === "DOMAIN_VERIFIED",
      message: `Expected DOMAIN_VERIFIED from /sso/verify-domain, got ${alreadyBody.code}.`
    })

    yield* submitVerifiedWorkEmail(page)
  }).pipe(Effect.scoped)
})

const verifySamlSignInAndReplays = Effect.fn("AuthTrialSso.verifySamlSignInAndReplays")(function* (input: {
  readonly origin: string
  readonly serviceProvider: string
  readonly idp: SyntheticIdp
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const first = yield* attemptSamlSignIn({
    origin: input.origin,
    providerId: prairieTrialProviderId,
    serviceProvider: input.serviceProvider,
    idp: input.idp,
    email: ssoMember,
    assertionId: O.none(),
    what: "Prairie initial SAML sign-in"
  })
  const firstLocation = locationOf(first.response)
  yield* holds({
    ok:
      first.response.status === 302 &&
      !redirectsWith({ location: firstLocation, part: "error" }) &&
      hasSessionCookie(first.cookies),
    message: `Initial Prairie SAML sign-in did not establish a session (status ${first.response.status}).`
  })
  yield* assertReadySession({
    origin: input.origin,
    cookies: first.cookies,
    memberId: "mem_sso_prairie",
    organizationId: prairieId,
    what: "Prairie SAML member session"
  })

  const exactReplay = yield* postSamlAcs({
    origin: input.origin,
    idpIssuer: input.idp.issuer,
    providerId: prairieTrialProviderId,
    startedCookies: first.startedCookies,
    samlResponse: first.samlResponse,
    relayState: first.relayState,
    what: "Exact SAML response replay"
  })
  yield* holds({
    ok: isSamlRefusal(exactReplay.response) && !hasSessionCookie(exactReplay.cookies),
    message: "Replaying the exact signed SAML response was not refused."
  })

  const idReplay = yield* attemptSamlSignIn({
    origin: input.origin,
    providerId: prairieTrialProviderId,
    serviceProvider: input.serviceProvider,
    idp: input.idp,
    email: ssoMember,
    assertionId: O.some(first.assertionId),
    what: "SAML Assertion ID replay"
  })
  yield* holds({
    ok:
      redirectsWith({ location: locationOf(idReplay.response), part: "error=replay_detected" }) &&
      !hasSessionCookie(idReplay.cookies),
    message: "Reusing the SAML Assertion/@ID on a fresh InResponseTo did not fail with error=replay_detected."
  })

  return first.cookies
})

const prairiePeopleCount = Effect.fn("AuthTrialSso.prairiePeopleCount")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
}): Effect.fn.Return<number, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/people",
    status: 200,
    cookies: input.cookies,
    what: "Listing Prairie members"
  })
  const people = yield* decoded({ response, schema: PrairiePeopleList, what: "Decoding Prairie member list" })
  return people.length
})

const verifyProvisioningRefusals = Effect.fn("AuthTrialSso.verifyProvisioningRefusals")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly connection: Redacted.Redacted<string>
  readonly serviceProvider: string
  readonly idp: SyntheticIdp
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const beforeCount = yield* prairiePeopleCount({ origin: input.origin, cookies: input.reviewerPrairie })
  const unlisted = yield* attemptSamlSignIn({
    origin: input.origin,
    providerId: prairieTrialProviderId,
    serviceProvider: input.serviceProvider,
    idp: input.idp,
    email: ssoUnlisted,
    assertionId: O.none(),
    what: "Unlisted SAML subject"
  })
  yield* holds({
    ok: isSamlRefusal(unlisted.response) && !hasSessionCookie(unlisted.cookies),
    message: "Unlisted SAML subject was not refused."
  })
  const storedUnlisted = yield* countUsersByEmailOnBranch({ connection: input.connection, email: ssoUnlisted })
  yield* holds({
    ok: storedUnlisted === 0,
    message: `Unlisted SAML subject created ${storedUnlisted} user row(s) on the integration branch.`
  })
  const afterUnlistedCount = yield* prairiePeopleCount({ origin: input.origin, cookies: input.reviewerPrairie })
  yield* holds({
    ok: afterUnlistedCount === beforeCount,
    message: "Unlisted SAML attempt changed the Prairie member count."
  })

  const wrongOrg = yield* attemptSamlSignIn({
    origin: input.origin,
    providerId: prairieTrialProviderId,
    serviceProvider: input.serviceProvider,
    idp: input.idp,
    email: ssoNorthline,
    assertionId: O.none(),
    what: "Northline-only member on Prairie SAML"
  })
  yield* holds({
    ok: isSamlRefusal(wrongOrg.response) && !hasSessionCookie(wrongOrg.cookies),
    message: "Northline-only member was not refused on Prairie SAML."
  })
  const afterWrongOrgCount = yield* prairiePeopleCount({ origin: input.origin, cookies: input.reviewerPrairie })
  yield* holds({
    ok: afterWrongOrgCount === beforeCount,
    message: "Northline-only SAML attempt created a Prairie membership."
  })
})

type MemberClient = Effect.Success<ReturnType<typeof CatalogMemberApi.clientHttp>>

interface WatchedDraft {
  readonly uploadId: string
  readonly importId: ImportId
  readonly initialSeen: number
  readonly memberHttp: MemberClient
  readonly sockets: Socket.WebSocketConstructor["Service"]
  readonly frames: Queue.Queue<boolean>
  readonly watching: Fiber.Fiber<boolean>
  readonly rpcHeaders: Readonly<Record<string, string>>
}

const openWatchedDraft = Effect.fn("AuthTrialSso.openWatchedDraft")(function* (input: {
  readonly origin: string
  readonly prairieSsoCookies: Cookies.Cookies
}): Effect.fn.Return<WatchedDraft, CommandFailed, HttpClient.HttpClient | Scope.Scope> {
  const { uploadId, finished } = yield* stageTemporaryImport({
    origin: input.origin,
    cookies: input.prairieSsoCookies,
    keyPrefix: "trial-sso-prairie",
    fileName: "trial-sso-prairie.csv",
    startWhat: "Starting temporary Prairie SSO draft",
    chunkWhat: "Uploading temporary Prairie SSO chunk",
    finishWhat: "Finishing temporary Prairie SSO upload",
    discardWhat: "Discarding incomplete Prairie SSO upload"
  })
  const importId = yield* Effect.fromOption(ImportId.decodeOption(uploadId)).pipe(
    Effect.mapError(() => failed("The Prairie SSO upload id was not a valid ImportId."))
  )
  yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/v1/imports/${uploadId}`,
    status: 200,
    cookies: input.prairieSsoCookies,
    what: "Reading temporary Prairie SSO import view"
  })
  const initialPress = yield* pressOf({
    view: finished.success,
    origin: input.origin,
    cookies: input.prairieSsoCookies,
    uploadId,
    what: "Confirming temporary Prairie SSO press"
  })
  const cookieHeader = cookieHeaderOf(input.prairieSsoCookies)
  const rpcHeaders = { origin: input.origin, cookie: cookieHeader }
  const memberHttp = yield* CatalogMemberApi.clientHttp(`${input.origin}/api/model/catalog/member`)
  yield* memberHttp
    .MySteps({ importId }, { headers: rpcHeaders, atLeast: [] })
    .pipe(Effect.mapError(() => failed("Prairie SSO member MySteps call failed before removal.")))

  const sockets = yield* socketsWithHeaders(rpcHeaders)
  const memberWs = yield* CatalogMemberApi.clientWebSocket(
    `${input.origin}/api/model/catalog/member?member=mem_sso_prairie`
  ).pipe(Effect.provideService(Socket.WebSocketConstructor, sockets))
  const frames = yield* Queue.unbounded<boolean>()
  const watching = yield* memberWs.ImportStatus.watch(importId).pipe(
    Stream.runForEach(({ state }) =>
      Queue.offer(frames, O.fromNullishOr(state).pipe(O.exists(ImportState.guards.Open)))
    ),
    Effect.result,
    Effect.map(
      (outcome) => Result.isFailure(outcome) && (ImportNotFound.is(outcome.failure) || NotSignedIn.is(outcome.failure))
    ),
    Effect.forkScoped
  )
  const opened = yield* Effect.raceFirst(
    Queue.take(frames),
    Fiber.join(watching).pipe(
      Effect.andThen(Effect.fail(failed("Prairie ImportStatus watch closed before its Open frame.")))
    )
  ).pipe(Effect.timeoutOption("30 seconds"))
  yield* holds({
    ok: O.contains(opened, true),
    message: "Prairie ImportStatus watch did not emit an initial Open frame."
  })

  return { uploadId, importId, initialSeen: initialPress.seen, memberHttp, sockets, frames, watching, rpcHeaders }
})

const assertPrairieHttpAndRpcRevoked = Effect.fn("AuthTrialSso.assertPrairieHttpAndRpcRevoked")(function* (input: {
  readonly origin: string
  readonly prairieSsoCookies: Cookies.Cookies
  readonly drafted: WatchedDraft
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { uploadId, importId, memberHttp, sockets, rpcHeaders } = input.drafted
  yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/v1/imports/${uploadId}`,
    status: 401,
    cookies: input.prairieSsoCookies,
    what: "Refusing stale Prairie SSO GET /api/v1/imports/:id after removal"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/imports/uploads",
    status: 401,
    cookies: input.prairieSsoCookies,
    body: temporaryUploadBody({ keyPrefix: "trial-sso-revoked", fileName: "revoked.csv" }),
    what: "Refusing stale Prairie SSO POST /api/v1/imports/uploads after removal"
  })
  const staleRpc = yield* memberHttp.MySteps({ importId }, { headers: rpcHeaders, atLeast: [] }).pipe(Effect.result)
  yield* holds({
    ok: Result.isFailure(staleRpc) && NotSignedIn.is(staleRpc.failure),
    message: "Removed Prairie SSO member's HTTP model MySteps call was not refused NotSignedIn."
  })

  const reconnectResult = yield* Effect.gen(function* () {
    const reconnectWs = yield* CatalogMemberApi.clientWebSocket(
      `${input.origin}/api/model/catalog/member?member=mem_sso_prairie`
    ).pipe(Effect.provideService(Socket.WebSocketConstructor, sockets))
    return yield* reconnectWs.ImportStatus.watch(importId).pipe(Stream.runHead, Effect.result)
  }).pipe(Effect.scoped, Effect.timeoutOption("30 seconds"))
  yield* holds({
    ok:
      O.isSome(reconnectResult) &&
      Result.isFailure(reconnectResult.value) &&
      NotSignedIn.is(reconnectResult.value.failure),
    message: "Removed Prairie SSO member's fresh WebSocket reconnect was not refused NotSignedIn."
  })
})

const assertPrairieWatchClosedAndReloginRefused = Effect.fn("AuthTrialSso.assertPrairieWatchClosedAndReloginRefused")(
  function* (input: {
    readonly origin: string
    readonly reviewerPrairie: Cookies.Cookies
    readonly prairieSpMetadata: string
    readonly prairieIdp: SyntheticIdp
    readonly drafted: WatchedDraft
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    const { uploadId, initialSeen, frames, watching } = input.drafted
    yield* pressImport({
      origin: input.origin,
      cookies: input.reviewerPrairie,
      uploadId,
      method: "DELETE",
      pathSuffix: "",
      initialSeen,
      commandId: SecureRandom.uuidV4Unsafe(),
      status: 204,
      what: "Reviewer deleting temporary Prairie SSO draft after member removal"
    })
    const ended = yield* Fiber.join(watching).pipe(Effect.timeoutOption("90 seconds"))
    yield* holds({
      ok: O.contains(ended, true),
      message: "Open Prairie SSO ImportStatus watch did not close with ImportNotFound or NotSignedIn after removal."
    })
    const extraFrames = yield* Queue.size(frames)
    yield* holds({
      ok: extraFrames === 0,
      message: `Open Prairie SSO watch emitted ${extraFrames} unexpected post-removal frame(s).`
    })

    const reLogin = yield* attemptSamlSignIn({
      origin: input.origin,
      providerId: prairieTrialProviderId,
      serviceProvider: input.prairieSpMetadata,
      idp: input.prairieIdp,
      email: ssoMember,
      assertionId: O.none(),
      what: "Removed Prairie SSO member re-authentication"
    })
    yield* holds({
      ok: isSamlRefusal(reLogin.response) && !hasSessionCookie(reLogin.cookies),
      message: "Removed Prairie member was still able to sign in through Prairie SAML."
    })
  }
)

const assertNorthlineKept = Effect.fn("AuthTrialSso.assertNorthlineKept")(function* (input: {
  readonly origin: string
  readonly northlineSsoCookies: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* assertReadySession({
    origin: input.origin,
    cookies: input.northlineSsoCookies,
    memberId: "mem_sso_northline",
    organizationId: northlineId,
    what: "Northline SSO session after Prairie removal"
  })
  yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/imports/open",
    status: 200,
    cookies: input.northlineSsoCookies,
    what: "Listing Northline open imports after Prairie removal"
  })
  const { uploadId, finished } = yield* stageTemporaryImport({
    origin: input.origin,
    cookies: input.northlineSsoCookies,
    keyPrefix: "trial-sso-northline",
    fileName: "trial-sso-northline.csv",
    startWhat: "Starting temporary Northline SSO draft after Prairie removal",
    chunkWhat: "Uploading temporary Northline SSO chunk",
    finishWhat: "Finishing temporary Northline SSO upload",
    discardWhat: "Discarding incomplete Northline SSO upload"
  })
  yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/v1/imports/${uploadId}`,
    status: 200,
    cookies: input.northlineSsoCookies,
    what: "Reading temporary Northline SSO import after Prairie removal"
  })
  const press = yield* pressOf({
    view: finished.success,
    origin: input.origin,
    cookies: input.northlineSsoCookies,
    uploadId,
    what: "Resolving temporary Northline SSO press"
  })
  yield* pressImport({
    origin: input.origin,
    cookies: input.northlineSsoCookies,
    uploadId,
    method: "DELETE",
    pathSuffix: "",
    initialSeen: press.seen,
    commandId: SecureRandom.uuidV4Unsafe(),
    status: 204,
    what: "Cleaning up temporary Northline SSO draft"
  })
})

const openNorthlineSsoSession = Effect.fn("AuthTrialSso.openNorthlineSsoSession")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly connection: Redacted.Redacted<string>
  readonly tracked: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const northlineIdp = yield* makeTrialSamlIdp({
    issuer: northlineTrialIssuer,
    commonName: "northline-trial-idp"
  })
  yield* registerSamlProvider({
    origin: input.origin,
    cookies: input.reviewerPrairie,
    providerId: northlineTrialProviderId,
    organizationId: northlineId,
    idp: northlineIdp,
    tracked: input.tracked
  })
  const mark = yield* markSsoVerifiedOnBranch(input.connection)({
    providerIds: [northlineTrialProviderId],
    organizationId: northlineId,
    domain: Redacted.make(ssoDomain)
  })
  yield* holds({ ok: mark.verified === 1, message: "Northline synthetic SAML provider was not marked verified." })
  const northlineSpMetadata = yield* fetchSpMetadata({
    origin: input.origin,
    providerId: northlineTrialProviderId
  })
  const attempt = yield* attemptSamlSignIn({
    origin: input.origin,
    providerId: northlineTrialProviderId,
    serviceProvider: northlineSpMetadata,
    idp: northlineIdp,
    email: ssoMember,
    assertionId: O.none(),
    what: "Northline SAML sign-in"
  })
  yield* holds({
    ok:
      attempt.response.status === 302 &&
      !redirectsWith({ location: locationOf(attempt.response), part: "error" }) &&
      hasSessionCookie(attempt.cookies),
    message: "Northline SAML sign-in did not establish a session."
  })
  yield* assertReadySession({
    origin: input.origin,
    cookies: attempt.cookies,
    memberId: "mem_sso_northline",
    organizationId: northlineId,
    what: "Northline SSO session before Prairie removal"
  })
  return attempt.cookies
})

const verifyPrairieRemovalWithSso = Effect.fn("AuthTrialSso.verifyPrairieRemovalWithSso")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly connection: Redacted.Redacted<string>
  readonly prairieSsoCookies: Cookies.Cookies
  readonly prairieSpMetadata: string
  readonly prairieIdp: SyntheticIdp
  readonly tracked: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const northlineSsoCookies = yield* openNorthlineSsoSession(input)
  yield* Effect.gen(function* () {
    const drafted = yield* openWatchedDraft({
      origin: input.origin,
      prairieSsoCookies: input.prairieSsoCookies
    })
    yield* send({
      origin: input.origin,
      method: "DELETE",
      path: "/api/v1/people/mem_sso_prairie",
      status: 204,
      cookies: input.reviewerPrairie,
      what: "Removing sso-member Prairie membership"
    })
    yield* assertPrairieHttpAndRpcRevoked({
      origin: input.origin,
      prairieSsoCookies: input.prairieSsoCookies,
      drafted
    })
    yield* assertPrairieWatchClosedAndReloginRefused({
      origin: input.origin,
      reviewerPrairie: input.reviewerPrairie,
      prairieSpMetadata: input.prairieSpMetadata,
      prairieIdp: input.prairieIdp,
      drafted
    })
    yield* assertNorthlineKept({ origin: input.origin, northlineSsoCookies })
  }).pipe(Effect.scoped)
})

const run = Effect.gen(function* () {
  const stage = yield* verifiedTrialBranch({ accessOnly: false })
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const northlinePassword = yield* Config.Redacted("AUTH_INTEGRATION_NORTHLINE_PASSWORD")

  const reviewerPrairie = yield* signIn({
    origin,
    email: reviewer,
    password: reviewerPassword,
    what: "Trial reviewer sign-in for SSO"
  }).pipe(
    Effect.flatMap((cookies) =>
      selectOrganization({
        origin,
        cookies,
        organizationId: prairieId,
        what: "Selecting Prairie for Trial reviewer"
      })
    )
  )
  const northlineViewer = yield* signIn({
    origin,
    email: northlineOnly,
    password: northlinePassword,
    what: "Northline viewer sign-in"
  }).pipe(
    Effect.flatMap((cookies) =>
      selectOrganization({
        origin,
        cookies,
        organizationId: northlineId,
        what: "Selecting Northline for viewer refusal check"
      })
    )
  )

  yield* cleanupTrialProviders({
    origin,
    cookies: reviewerPrairie,
    candidateIds: [prairieTrialProviderId, northlineTrialProviderId]
  })
  const tracked = yield* Ref.make<ReadonlyArray<string>>([prairieTrialProviderId, northlineTrialProviderId])

  yield* Effect.gen(function* () {
    const prairieIdp = yield* makeTrialSamlIdp({
      issuer: prairieTrialIssuer,
      commonName: "prairie-trial-idp"
    })
    yield* send({
      origin,
      method: "POST",
      path: "/api/auth/sso/register",
      status: 403,
      cookies: northlineViewer,
      body: samlProviderBody({
        origin,
        providerId: "viewer-denied-saml",
        organizationId: northlineId,
        idp: prairieIdp
      }),
      what: "Refusing non-admin SSO provider registration"
    })
    const registered = yield* registerSamlProvider({
      origin,
      cookies: reviewerPrairie,
      providerId: prairieTrialProviderId,
      organizationId: prairieId,
      idp: prairieIdp,
      tracked
    })
    const verificationToken = Redacted.value(registered.domainVerificationToken)
    yield* holds({
      ok: !registered.domainVerified && Str.isNonEmpty(verificationToken),
      message: "New Prairie SAML provider must start unverified with a TXT verification token."
    })

    yield* verifyPendingRefusals({ origin, reviewerPrairie, idpIssuer: prairieIdp.issuer })
    yield* walkWorkAccountScreen({ origin, reviewerPrairie, connection: stage.connection })

    const prairieSpMetadata = yield* fetchSpMetadata({ origin, providerId: prairieTrialProviderId })
    const prairieSsoCookies = yield* verifySamlSignInAndReplays({
      origin,
      serviceProvider: prairieSpMetadata,
      idp: prairieIdp
    })
    yield* verifyProvisioningRefusals({
      origin,
      reviewerPrairie,
      connection: stage.connection,
      serviceProvider: prairieSpMetadata,
      idp: prairieIdp
    })
    yield* verifyPrairieRemovalWithSso({
      origin,
      reviewerPrairie,
      connection: stage.connection,
      prairieSsoCookies,
      prairieSpMetadata,
      prairieIdp,
      tracked
    })
    yield* Console.log(
      "Verified SSO registration refusal, pending-domain and TXT refusals, WorkAccountSignIn walkthrough, SAML replay and provisioning refusals, and Prairie/Northline removal across HTTP, model RPC, and WebSocket."
    )
  }).pipe(
    Effect.ensuring(
      Effect.gen(function* () {
        const candidateIds = yield* Ref.get(tracked)
        yield* cleanupTrialProviders({ origin, cookies: reviewerPrairie, candidateIds }).pipe(
          Effect.ignore({ log: "Warn", message: "Could not delete synthetic SSO providers during cleanup" })
        )
      })
    )
  )
  const candidateIds = yield* Ref.get(tracked)
  yield* cleanupTrialProviders({
    origin,
    cookies: reviewerPrairie,
    candidateIds
  })
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Verify SSO domain refusals, headless `WorkAccountSignIn`, SAML replay and provisioning refusals, and
 * Prairie/Northline member removal against the deployed integration stage.
 *
 * @category commands
 */
export const authTrialSsoCommand = Command.make("trial-sso", {}, () => run).pipe(
  Command.provide(Layer.mergeAll(FetchHttpClient.layer, cloudflareCredentials, neonCredentials)),
  Command.withDescription("Check step 13's SSO, SAML replay/provisioning, and Prairie removal rows on the stage"),
  example({
    does: "Runs the hosted SAML, WorkAccountSignIn, provisioning, and Prairie/Northline removal checks"
  })
)
