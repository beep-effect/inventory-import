/**
 * Prairie's Entra providers on the integration stage: registered once with the bodies the SSO plugin accepts, said to
 * be already there on a second run, their domain marked through the stage's own store, and their sign-in routes read
 * back, with no setting's value printed or named in a failure. Every value here is fake.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { CommandFailed } from "../src/Cli.errors.ts"
import type { MarkVerified } from "../src/commands/Auth/TrialSso.task.ts"
import { entraSettings, registerEntraSso } from "../src/commands/Auth/TrialSso.task.ts"
import type { RanIn } from "./support/folder.ts"
import { ranIn } from "./support/folder.ts"
import { answering, sentRequests, session } from "./support/trialSite.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const origin = `https://${host}`
const tenant = "00000000-0000-4000-8000-000000000001"
const secret = "fake-client-secret-for-tests"
const domain = "example.test"
const metadataUrl = `https://login.microsoftonline.com/${tenant}/federationmetadata/2007-06/federationmetadata.xml`
const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_REVIEWER_PASSWORD: "reviewer-password-for-tests",
  AUTH_INTEGRATION_ENTRA_TENANT_ID: tenant,
  AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_ID: "00000000-0000-4000-8000-000000000002",
  AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_SECRET: secret,
  AUTH_INTEGRATION_ENTRA_SAML_METADATA_URL: metadataUrl,
  AUTH_INTEGRATION_ENTRA_DOMAIN: domain
}

const entityId = `${origin}/api/auth/sso/saml2/sp/metadata?providerId=entra-saml`
const idpMetadata = `<EntityDescriptor entityID="https://sts.windows.net/${tenant}/"></EntityDescriptor>`
const spMetadata = `<EntityDescriptor entityID="${entityId}"><AssertionConsumerService Location="${origin}/api/auth/sso/saml2/sp/acs/entra-saml"/></EntityDescriptor>`
const started = () =>
  Response.json({ url: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`, redirect: true })

const signInChecks = [() => new Response(spMetadata, { status: 200 }), started, started]

const firstRun = [
  session(),
  () => Response.json({ providers: [] }),
  () => Response.json({ providerId: "entra-oidc" }),
  () => new Response(idpMetadata, { status: 200 }),
  () => Response.json({ providerId: "entra-saml" }),
  ...signInChecks
]

const secondRun = [
  session(),
  () => Response.json({ providers: [{ providerId: "entra-oidc" }, { providerId: "entra-saml" }] }),
  ...signInChecks
]

/** A store that records what it was asked to mark and answers as given. */
const store = (answer: { readonly marked: number; readonly verified: number }) => {
  const asked: Array<{ readonly providerIds: ReadonlyArray<string>; readonly organizationId: string }> = []
  const markVerified: MarkVerified = ({ providerIds, organizationId }) =>
    Effect.sync(() => {
      asked.push({ providerIds, organizationId })
      return answer
    })
  return { asked, markVerified }
}

const run = Effect.fnUntraced(function* (input: {
  readonly fetch: typeof globalThis.fetch
  readonly markVerified: MarkVerified
  readonly env?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<RanIn<CommandFailed | Config.ConfigError>, never, Scope.Scope> {
  const http = yield* Layer.build(
    FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch, input.fetch)))
  )
  return yield* ranIn({
    tree: {},
    env: input.env ?? env,
    run: entraSettings.pipe(
      Effect.flatMap((settings) => registerEntraSso({ settings, markVerified: input.markVerified })),
      Effect.provideContext(http)
    )
  })
}, Effect.scoped)

/** Each request as method and address, the stage's own shortened to its path. */
const sent = (fetch: ReturnType<typeof answering>) =>
  A.map(sentRequests(fetch), (request) => `${request.method} ${Str.replace(origin, "")(request.url)}`)

/** Parse the recorded JSON body at one request index. */
const bodyAt = (input: { readonly fetch: ReturnType<typeof answering>; readonly index: number }) =>
  O.match(A.get(sentRequests(input.fetch), input.index), {
    onNone: () => Effect.undefined,
    onSome: (request) => Effect.promise(() => request.json())
  })

const noSettingPrinted = (lines: ReadonlyArray<string>) => {
  const text = A.join(lines, "\n")
  A.forEach([tenant, secret, domain, metadataUrl], (value) => expect(text).not.toContain(value))
}

it.effect(
  "registers both providers for Prairie, marks their domain and reads their sign-in routes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: firstRun })
    const { asked, markVerified } = store({ marked: 2, verified: 2 })
    const ran = yield* run({ fetch, markVerified })
    assertSuccess(ran.result, undefined)
    expect(sent(fetch)).toEqual([
      "POST /api/auth/sign-in/email",
      "GET /api/auth/sso/providers",
      "POST /api/auth/sso/register",
      `GET ${metadataUrl}`,
      "POST /api/auth/sso/register",
      "GET /api/auth/sso/saml2/sp/metadata?providerId=entra-saml",
      "POST /api/auth/sign-in/sso",
      "POST /api/auth/sign-in/sso"
    ])
    const issuer = `https://login.microsoftonline.com/${tenant}/v2.0`
    const oidcBody = yield* bodyAt({ fetch, index: 2 })
    expect(oidcBody).toEqual({
      providerId: "entra-oidc",
      issuer,
      domain,
      organizationId: "org_prairie",
      oidcConfig: {
        clientId: env.AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_ID,
        clientSecret: secret,
        skipDiscovery: true,
        authorizationEndpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
        tokenEndpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
        jwksEndpoint: `https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`,
        userInfoEndpoint: "https://graph.microsoft.com/oidc/userinfo",
        pkce: true
      }
    })
    const samlBody = yield* bodyAt({ fetch, index: 4 })
    expect(samlBody).toEqual({
      providerId: "entra-saml",
      issuer: `https://sts.windows.net/${tenant}/`,
      domain,
      organizationId: "org_prairie",
      samlConfig: {
        entryPoint: `https://login.microsoftonline.com/${tenant}/saml2`,
        idpMetadata: { metadata: idpMetadata },
        spMetadata: { entityID: entityId },
        wantAssertionsSigned: true,
        mapping: { email: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress" }
      }
    })
    const ssoBody = yield* bodyAt({ fetch, index: 6 })
    expect(ssoBody).toEqual({ providerId: "entra-oidc", callbackURL: "/" })
    expect(asked).toEqual([{ providerIds: ["entra-oidc", "entra-saml"], organizationId: "org_prairie" }])
    expect(ran.out).toContain("Registered entra-oidc for Prairie (HTTP 200).")
    expect(ran.out).toContain("The entra-oidc sign-in sends the browser to login.microsoftonline.com.")
    noSettingPrinted([...ran.out, ...ran.err])
  })
)

it.effect(
  "accepts exactly 102400 bytes of multibyte metadata and refuses one more byte",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const overhead = "<!--" + idpMetadata + "-->"
    const padding = 102_400 - overhead.length
    const metadata =
      idpMetadata + "<!--" + Str.repeat("é", Math.floor(padding / 2)) + Str.repeat("a", padding % 2) + "-->"
    const { markVerified } = store({ marked: 2, verified: 2 })
    const fits = answering({ answers: firstRun, overrides: { 3: () => new Response(metadata) } })
    const allowed = yield* run({ fetch: fits, markVerified })
    assertSuccess(allowed.result, undefined)

    const exceeds = answering({ answers: firstRun, overrides: { 3: () => new Response(metadata + " ") } })
    const refused = yield* run({ fetch: exceeds, markVerified })
    assertFailure(
      refused.result,
      CommandFailed.make({ message: "The Entra SAML metadata is larger than the 102400 bytes the SSO plugin accepts." })
    )
    expect(sentRequests(exceeds)).toHaveLength(4)
  })
)

it.effect(
  "a second run registers nothing and says both are already registered",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: secondRun })
    const ran = yield* run({ fetch, markVerified: store({ marked: 0, verified: 2 }).markVerified })
    assertSuccess(ran.result, undefined)
    expect(A.filter(sent(fetch), (line) => Str.includes("register")(line) || Str.includes("federation")(line))).toEqual(
      []
    )
    expect(ran.out).toContain("entra-oidc is already registered for Prairie.")
    expect(ran.out).toContain("entra-saml is already registered for Prairie.")
    expect(ran.out).toContain("Both providers' domain was already marked verified on the integration stage.")
  })
)

it.effect(
  "fails when the store holds fewer than both providers marked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: secondRun })
    const ran = yield* run({ fetch, markVerified: store({ marked: 1, verified: 1 }).markVerified })
    assertFailure(ran.result, CommandFailed.make({ message: "Both providers' domain is not marked verified." }))
  })
)

it.effect(
  "fails when a sign-in does not start at Microsoft",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: secondRun,
      overrides: { 4: () => Response.json({ url: "https://elsewhere.example/sign-in", redirect: true }) }
    })
    const ran = yield* run({ fetch, markVerified: store({ marked: 0, verified: 2 }).markVerified })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "The entra-saml sign-in does not send the browser to login.microsoftonline.com." })
    )
  })
)

it.effect(
  "names a malformed setting by its variable, never by its value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: [] })
    const ran = yield* run({
      fetch,
      markVerified: store({ marked: 0, verified: 0 }).markVerified,
      env: R.set(env, "AUTH_INTEGRATION_ENTRA_TENANT_ID", "not-a-tenant")
    })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "AUTH_INTEGRATION_ENTRA_TENANT_ID is not a valid setting." })
    )
    expect(fetch).not.toHaveBeenCalled()
  })
)

it.effect(
  "refuses a site that is not the integration stage before signing in",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: [] })
    const ran = yield* run({
      fetch,
      markVerified: store({ marked: 0, verified: 0 }).markVerified,
      env: R.set(env, "AUTH_INTEGRATION_TURNSTILE_HOST", "staging.example.com")
    })
    expect(ran.result._tag).toBe("Failure")
    expect(fetch).not.toHaveBeenCalled()
  })
)
