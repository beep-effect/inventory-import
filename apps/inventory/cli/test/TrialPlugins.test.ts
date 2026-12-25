/**
 * The integration stage's reference, operator, token and key checks pass on the answers the deployed Worker gives and
 * fail, in their own words, on the answer that breaks each row.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as Jwk from "effect/jose/Jwk"
import * as Jwt from "effect/jose/Jwt"
import * as TestClock from "effect/testing/TestClock"

import { agentConfigurationPath, agentListItemsCapability } from "@inventory/access-host/AgentAuth"
import { closedMemberPaths } from "@inventory/access-host/AuthOptions"
import { deviceOrganizationRefusal } from "@inventory/access-host/DeviceGrant"
import { apiKeyItemsPathOf } from "@inventory/access-host/KeyItems"
import { registrationRefusal } from "@inventory/access-host/McpRegistration"
import { closedOperatorPaths } from "@inventory/access-host/Operators"
import { organizationKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialAgentCommand } from "../src/commands/Auth/AuthTrialAgent.command.ts"
import { authTrialDeviceCommand } from "../src/commands/Auth/AuthTrialDevice.command.ts"
import { authTrialGroupsCommand } from "../src/commands/Auth/AuthTrialGroups.command.ts"
import { authTrialKeysCommand } from "../src/commands/Auth/AuthTrialKeys.command.ts"
import { authTrialMcpCommand } from "../src/commands/Auth/AuthTrialMcp.command.ts"
import { authTrialOperatorsCommand } from "../src/commands/Auth/AuthTrialOperators.command.ts"
import { authTrialOrganizationCommand } from "../src/commands/Auth/AuthTrialOrganization.command.ts"
import { authTrialReferenceCommand } from "../src/commands/Auth/AuthTrialReference.command.ts"
import { authTrialTokensCommand } from "../src/commands/Auth/AuthTrialTokens.command.ts"
import { ranAgainst } from "./support/folder.ts"
import { answering, decodeJsonBody, sentRequests, session } from "./support/trialSite.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const origin = `https://${host}`
const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_REVIEWER_PASSWORD: "reviewer-password-for-tests",
  AUTH_INTEGRATION_OPERATOR_PASSWORD: "operator-password-for-tests",
  AUTH_INTEGRATION_NORTHLINE_PASSWORD: "northline-password-for-tests"
}

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

/** Each request's path and the session cookie it carried, after checking it came from the stage's own origin. */
const sentPaths = (fetch: ReturnType<typeof answering>) =>
  A.map(sentRequests(fetch), (request) => {
    expect(request.headers.get("origin")).toBe(origin)
    const { pathname, search } = new URL(request.url)
    return `${pathname}${search}`
  })

const reference = [
  session(),
  () => Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 }),
  () => Response.json({ openapi: "3.1.1", paths: { "/sign-in/email": {} } }),
  () => Response.json({ openapi: "3.1.0", paths: { "/api/v1/system/status": {} } }),
  () => Response.json(null),
  () => Response.json({ status: "ok" }),
  () =>
    Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Correo o contraseña no válidos" }, { status: 401 }),
  () => Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 })
]

it.effect(
  "step 2: reads both documents, the refusal in two languages and the last login mark",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: reference })
    const ran = yield* ranAgainst({ command: authTrialReferenceCommand, words: ["trial-reference"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/sign-in/email",
      "/api/auth/open-api/generate-schema",
      "/api/v1/openapi.json",
      "/api/auth/get-session",
      "/api/v1/system/status",
      "/api/auth/sign-in/email",
      "/api/auth/sign-in/email"
    ])
    const requests = sentRequests(fetch)
    const statusRequest = requests[5]
    const spanishRequest = requests[6]
    assertDefined(statusRequest)
    assertDefined(spanishRequest)
    expect(statusRequest.headers.get("cookie")).toContain("__Secure-inventory.session_token=signed")
    expect(spanishRequest.headers.get("accept-language")).toBe("es")
  })
)

it.effect(
  "step 2: fails when the Spanish refusal reads in English",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: reference,
      overrides: {
        6: () =>
          Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 })
      }
    })
    const ran = yield* ranAgainst({ command: authTrialReferenceCommand, words: ["trial-reference"], env, fetch })
    assertFailure(ran.result, CommandFailed.make({ message: "The Spanish refusal reads in English." }))
  })
)

const tokens = [
  () => Response.json({ keys: [{ kid: "k1", kty: "OKP" }] }),
  session(),
  () => new Response(null, { status: 404 }),
  () => Response.json({ issuer: origin, token_endpoint: `${origin}/api/auth/mcp/token` })
]

it.effect(
  "step 15: reads the key set, the closed token route and the MCP metadata",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: tokens })
    const ran = yield* ranAgainst({ command: authTrialTokensCommand, words: ["trial-tokens"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/jwks",
      "/api/auth/sign-in/email",
      "/api/auth/token",
      "/.well-known/oauth-authorization-server"
    ])
  })
)

it.effect(
  "step 15: fails when the session token route hands out a token",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: tokens, overrides: { 2: () => Response.json({ token: "eyJ" }) } })
    const ran = yield* ranAgainst({ command: authTrialTokensCommand, words: ["trial-tokens"], env, fetch })
    expect(ran.result._tag).toBe("Failure")
  })
)

const issued = { id: "key_1", key: "inv_secret_value", referenceId: "org_prairie" }
const rotated = { id: "key_2", key: "inv_rotated_secret", referenceId: "org_prairie" }
const personal = { id: "key_3", key: "inv_personal_secret", referenceId: "usr_reviewer" }
const wrongOrgRefusal = () => Response.json({ _tag: "ApiKeyRefused", reason: "WrongOrganization" }, { status: 403 })
const invalidKeyRefusal = () => Response.json({ _tag: "ApiKeyRefused", reason: "Invalid" }, { status: 401 })
const itemsOk = () => Response.json({ items: [] })
const keys = [
  session(),
  () => Response.json(issued),
  () => Response.json({ id: issued.id, referenceId: issued.referenceId, start: "inv_" }),
  itemsOk,
  wrongOrgRefusal,
  () => Response.json(rotated),
  () => Response.json({ success: true }),
  () => new Response(null, { status: 404 }),
  invalidKeyRefusal,
  itemsOk,
  () => Response.json({ success: true }),
  invalidKeyRefusal,
  () => Response.json(personal),
  itemsOk,
  wrongOrgRefusal,
  () => Response.json({ success: true }),
  invalidKeyRefusal
]

it.effect(
  "step 17: issues, reads items, rotates, checks cross-organization and personal key refusals, and removes keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: keys })
    const ran = yield* ranAgainst({ command: authTrialKeysCommand, words: ["trial-keys"], env, fetch })
    assertSuccess(ran.result, undefined)
    const readBack = `/api/auth/api-key/get?id=key_1&configId=${organizationKeyConfigId}`
    const prairieItems = apiKeyItemsPathOf("org_prairie")
    const northlineItems = apiKeyItemsPathOf("org_northline")
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/api-key/create",
      readBack,
      prairieItems,
      northlineItems,
      "/api/auth/api-key/create",
      "/api/auth/api-key/delete",
      readBack,
      prairieItems,
      prairieItems,
      "/api/auth/api-key/delete",
      prairieItems,
      "/api/auth/api-key/create",
      prairieItems,
      northlineItems,
      "/api/auth/api-key/delete",
      prairieItems
    ])
  })
)

it.effect(
  "step 17: fails when reading the key back shows its secret",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: keys, overrides: { 2: () => Response.json(issued) } })
    const ran = yield* ranAgainst({ command: authTrialKeysCommand, words: ["trial-keys"], env, fetch })
    assertFailure(ran.result, CommandFailed.make({ message: "Reading the key back showed its secret." }))
  })
)

it.effect(
  "step 17: fails when another organization returns the wrong refusal reason",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: keys,
      overrides: { 4: () => Response.json({ _tag: "ApiKeyRefused", reason: "MemberRemoved" }, { status: 403 }) }
    })
    const ran = yield* ranAgainst({ command: authTrialKeysCommand, words: ["trial-keys"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "The Prairie key was not refused with WrongOrganization on Northline." })
    )
  })
)

it.effect(
  "step 17: fails when a rotated-out key is not refused with HTTP 401",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: keys, overrides: { 8: wrongOrgRefusal } })
    const ran = yield* ranAgainst({ command: authTrialKeysCommand, words: ["trial-keys"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Calling items route with removed key did not return HTTP 401 (got HTTP 403)." })
    )
  })
)

const operatorForbidden = () =>
  Response.json({ code: "OPERATOR_FORBIDDEN", message: "Only a named operator may do this" }, { status: 403 })

const membershipForbidden = () =>
  Response.json(
    { _tag: "Forbidden", detail: { _tag: "OperatorMembership", organization: "Prairie" }, required: "admin" },
    { status: 403 }
  )

const changeMembershipForbidden = () =>
  Response.json({ code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP", message: "Forbidden" }, { status: 403 })

const attributedActivity = (action: string) => ({
  actorId: "mem_reviewer",
  actorName: "Trial reviewer",
  action,
  operator: "Trial operator"
})

const operatorImportView =
  (input: { readonly revision: number; readonly seen: number; readonly shown: string }) => () =>
    Response.json({ revision: input.revision, press: { seen: input.seen, shown: input.shown } })

const unattributedActivity = () =>
  Response.json([
    {
      actorId: "mem_reviewer",
      actorName: "Trial reviewer",
      action: "UploadedAFile",
      operator: null
    }
  ])

const bannedSignIn = () =>
  Response.json({ code: "BANNED_USER", message: "You have been banned from this application." }, { status: 403 })
const takenBack = operatorImportView({ revision: 2, seen: 2, shown: "digest-3" })

const operators = [
  session("admin"),
  operatorForbidden,
  operatorForbidden,
  operatorForbidden,
  session("operator"),
  ...A.map(closedOperatorPaths, () => () => new Response(null, { status: 404 })),
  ...A.map(closedMemberPaths, () => () => new Response(null, { status: 404 })),
  () => Response.json({ code: "OPERATOR_FORBIDDEN", message: "You cannot ban your own account." }, { status: 400 }),
  operatorForbidden,
  session("northline"),
  () =>
    Response.json({
      session: {
        userId: "usr_northline_only",
        impersonatedBy: null,
        impersonatorName: null,
        createdAt: "2026-12-11T10:00:00.000Z",
        expiresAt: "2026-12-18T10:00:00.000Z"
      },
      user: { id: "usr_northline_only" }
    }),
  () => Response.json({ success: true }),
  () => Response.json(null),
  session("northline-before-ban"),
  () => Response.json({ user: { id: "usr_northline_only", banned: true } }),
  () => Response.json(null),
  bannedSignIn,
  () => Response.json({ user: { id: "usr_northline_only", banned: false } }),
  session("northline-restored"),
  session("as-reviewer"),
  () =>
    Response.json({
      session: {
        userId: "usr_reviewer",
        impersonatedBy: "usr_operator",
        impersonatorName: "Trial operator",
        createdAt: "2026-12-11T10:00:00.000Z",
        expiresAt: "2026-12-11T11:00:00.000Z"
      },
      user: { id: "usr_reviewer" }
    }),
  () => Response.json({ id: "org_prairie" }),
  operatorForbidden,
  () => Response.json({ code: "OPERATOR_CANNOT_SET_PASSWORD", message: "Forbidden" }, { status: 403 }),
  changeMembershipForbidden,
  changeMembershipForbidden,
  membershipForbidden,
  membershipForbidden,
  membershipForbidden,
  () => Response.json({ _tag: "Success", success: { id: "imp_audit" } }),
  () => Response.json({ _tag: "Success", success: { seq: 0, rows: 1 } }),
  () => Response.json({ _tag: "Success", success: { revision: 0, press: { seen: 0, shown: "digest-1" } } }),
  operatorImportView({ revision: 1, seen: 1, shown: "digest-2" }),
  () => Response.json([attributedActivity("UploadedAFile"), attributedActivity("ImportedItems")]),
  takenBack,
  operatorImportView({ revision: 3, seen: 3, shown: "digest-4" }),
  () => new Response(null, { status: 204 }),
  () =>
    Response.json([
      attributedActivity("UploadedAFile"),
      attributedActivity("TookBackAnImport"),
      attributedActivity("ReopenedAnImport"),
      attributedActivity("RemovedAnImport")
    ]),
  session("operator-again"),
  () =>
    Response.json({
      session: {
        userId: "usr_operator",
        impersonatedBy: null,
        impersonatorName: null,
        createdAt: "2026-12-11T10:00:00.000Z",
        expiresAt: "2026-12-18T10:00:00.000Z"
      },
      user: { id: "usr_operator" }
    })
]

it.effect(
  "step 12: refuses the admin, closes unserved routes, verifies ban/revoke, marks 1-hour impersonation with guardrails and attributes activity",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: operators })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/admin/ban-user",
      "/api/auth/admin/revoke-user-sessions",
      "/api/auth/sign-in/email",
      ...A.map(closedOperatorPaths, (path) => `/api/auth${path}`),
      ...A.map(closedMemberPaths, (path) => `/api/auth${path}`),
      "/api/auth/admin/ban-user",
      "/api/auth/admin/impersonate-user",
      "/api/auth/sign-in/email",
      "/api/auth/get-session",
      "/api/auth/admin/revoke-user-sessions",
      "/api/auth/get-session",
      "/api/auth/sign-in/email",
      "/api/auth/admin/ban-user",
      "/api/auth/get-session",
      "/api/auth/sign-in/email",
      "/api/auth/admin/unban-user",
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/get-session",
      "/api/auth/organization/set-active",
      "/api/auth/admin/impersonate-user",
      "/api/auth/change-password",
      "/api/auth/organization/create-team",
      "/api/auth/organization/create-role",
      "/api/v1/people/mem_dana/role",
      "/api/v1/people/teams",
      "/api/v1/people/roles",
      "/api/v1/imports/uploads",
      "/api/v1/imports/uploads/imp_audit/chunks",
      "/api/v1/imports/uploads/imp_audit/finish",
      "/api/v1/imports/imp_audit/commit",
      "/api/v1/activity",
      "/api/v1/imports/imp_audit/take-back",
      "/api/v1/imports/imp_audit/reopen",
      "/api/v1/imports/imp_audit",
      "/api/v1/activity",
      "/api/auth/admin/stop-impersonating",
      "/api/auth/get-session"
    ])
  })
)

it.effect(
  "step 12: fails when an organization admin may impersonate",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: operators, overrides: { 1: session("as-dana") } })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    expect(ran.result._tag).toBe("Failure")
  })
)

it.effect(
  "step 12: fails when Better Auth's invitation route is open on the stage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: operators, overrides: { 11: () => Response.json({ id: "inv_open" }) } })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Closed member route /organization/invite-member did not return HTTP 404 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 12: fails when a banned account is allowed to sign in",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const signIn = pipe(
      operators,
      A.findFirstIndex((answer) => answer === bannedSignIn),
      O.getOrThrow
    )
    const fetch = answering({ answers: operators, overrides: { [signIn]: session("banned-allowed") } })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Signing in as a banned account did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 12: fails when People API role change succeeds while impersonating",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: operators,
      overrides: { 37: () => Response.json({ memberId: "mem_dana", role: "viewer" }) }
    })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message:
          "Changing membership on People API while impersonating an admin did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 12: fails when People API team creation succeeds while impersonating",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: operators,
      overrides: { 38: () => Response.json({ id: "team_refused", name: "Refused operator team" }) }
    })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Creating a team on People API while impersonating an admin did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 12: fails when People API role definition succeeds while impersonating",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: operators,
      overrides: { 39: () => Response.json({ name: "operator-refused-role", base: "admin" }) }
    })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Defining a role on People API while impersonating an admin did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 12: fails when import activity lacks operator attribution while impersonating",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: [...A.take(operators, 44), ...A.map(A.range(1, 21), () => unattributedActivity)]
    })
    const ran = yield* Effect.raceFirst(
      ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch }),
      TestClock.adjust("1 second").pipe(Effect.andThen(Effect.yieldNow), Effect.forever)
    )
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Prairie activity did not name Trial operator beside Trial reviewer for: UploadedAFile, ImportedItems."
      })
    )
  })
)

it.effect(
  "step 12: retries take-back after 409 using the refreshed press.seen",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const takeBack = pipe(
      operators,
      A.findFirstIndex((answer) => answer === takenBack),
      O.getOrThrow
    )
    const fetch = answering({
      answers: [
        ...A.take(operators, takeBack),
        () => new Response(null, { status: 409 }),
        operatorImportView({ revision: 1, seen: 7, shown: "digest-refreshed" }),
        ...A.drop(operators, takeBack)
      ]
    })
    const ran = yield* Effect.raceFirst(
      ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch }),
      TestClock.adjust("1 second").pipe(Effect.andThen(Effect.yieldNow), Effect.forever)
    )
    assertSuccess(ran.result, undefined)
    expect(decodeJsonBody(fetch.mock.calls[takeBack]?.[1]?.body).seen).toBe(1)
    expect(decodeJsonBody(fetch.mock.calls[takeBack + 2]?.[1]?.body).seen).toBe(7)
  })
)

const organization = [
  session("reviewer"),
  () => Response.json({ id: "org_prairie" }),
  () => Response.json({ status: "Ready", actor: { organizationId: "org_prairie", organizationName: "Prairie" } }),
  () => Response.json({ id: "org_prairie", name: "Prairie Updated" }),
  () => Response.json({ id: "org_prairie", name: "Prairie Updated", members: [{ userId: "usr_reviewer" }] }),
  () =>
    Response.json([
      { id: "org_prairie", name: "Prairie Updated" },
      { id: "org_northline", name: "Northline" }
    ]),
  () =>
    Response.json({ status: "Ready", actor: { organizationId: "org_prairie", organizationName: "Prairie Updated" } }),
  session("operator"),
  session("as-dana"),
  () => Response.json({ id: "org_northline" }),
  () =>
    Response.json({ code: "YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION", message: "Forbidden" }, { status: 403 }),
  session("operator-again"),
  () => new Response(null, { status: 404 }),
  () => Response.json({ id: "org_prairie", name: "Prairie" }),
  () => Response.json({ status: "Ready", actor: { organizationId: "org_prairie", organizationName: "Prairie" } })
]

it.effect(
  "step 10: renames Prairie, reads it back, refuses a non-admin, keeps delete closed and restores",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: organization })
    const ran = yield* ranAgainst({ command: authTrialOrganizationCommand, words: ["trial-organization"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/organization/set-active",
      "/api/v1/identity/session",
      "/api/auth/organization/update",
      "/api/auth/organization/get-full-organization?organizationId=org_prairie",
      "/api/auth/organization/list",
      "/api/v1/identity/session",
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/organization/set-active",
      "/api/auth/organization/update",
      "/api/auth/admin/stop-impersonating",
      "/api/auth/organization/delete",
      "/api/auth/organization/update",
      "/api/v1/identity/session"
    ])
  })
)

it.effect(
  "step 10: fails when /api/v1/identity/session returns the stale organization name",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: organization,
      overrides: {
        6: () =>
          Response.json({ status: "Ready", actor: { organizationId: "org_prairie", organizationName: "Prairie" } })
      }
    })
    const ran = yield* ranAgainst({ command: authTrialOrganizationCommand, words: ["trial-organization"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Reading /api/v1/identity/session did not return the updated Prairie name." })
    )
  })
)

const signingKey = Jwk.generateKeyPair({ algorithm: "EdDSA", kid: "kid_1" })

/** An access token with the header and claims Better Auth gives one for `/mcp`; the test clock stands at the epoch. */
const issuedToken = Effect.fnUntraced(function* (input: {
  readonly key: Jwk.KeyPair
  readonly claims: S.JsonObject
}): Effect.fn.Return<string, Jwt.JwtError, Signature.Signature> {
  const key = yield* Jwk.importPrivate(input.key.privateKey, "EdDSA")
  const claims = Struct.assign(
    { iss: origin, aud: `${origin}/mcp`, exp: 3600, scope: "items:read", organization_id: "org_prairie" },
    input.claims
  )
  const token = yield* Jwt.sign(S.JsonObject, claims, key, { typ: "at+jwt" })
  return Redacted.value(token)
})

const mcp = ({ token, key }: { readonly token: string; readonly key: Jwk.KeyPair }) => [
  session("operator"),
  session("as-dana"),
  () => Response.json({ id: "org_northline" }),
  () => Response.json({ message: registrationRefusal }, { status: 403 }),
  session("operator-again"),
  session("reviewer"),
  () => Response.json({ id: "org_prairie" }),
  () => Response.json({ client_id: "client_trial_mcp" }, { status: 201 }),
  () => new Response(null, { status: 302, headers: R.singleton("location", "/consent?state=trial-denied") }),
  () => Response.json({ url: "http://127.0.0.1/callback?error=access_denied&state=trial-denied" }),
  () => new Response(null, { status: 302, headers: R.singleton("location", "/consent?state=trial-approved") }),
  () => Response.json({ url: "http://127.0.0.1/callback?code=code_reviewer&state=trial-approved" }),
  () => Response.json({ access_token: token }),
  () => Response.json({ keys: [key.publicKey] }),
  () => Response.json({ error: "invalid_token" }, { status: 401 }),
  () => Response.json({ jsonrpc: "2.0", id: "tools", result: { tools: [{ name: "list_items" }] } }),
  () => Response.json({ jsonrpc: "2.0", id: "reviewer-items", result: { content: [{ type: "text", text: "[]" }] } }),
  () => Response.json([{ id: "consent_1" }]),
  () => Response.json({ success: true }),
  () =>
    Response.json(
      { jsonrpc: "2.0", id: "revoked", error: { code: -32001, message: "This client's access was revoked." } },
      { status: 403 }
    ),
  session("operator-2"),
  session("as-mcp-member"),
  () => Response.json({ id: "org_prairie" }),
  () => new Response(null, { status: 302, headers: R.singleton("location", "/consent?state=member-prairie") }),
  () => Response.json({ url: "http://127.0.0.1/callback?code=code_prairie&state=member-prairie" }),
  () => Response.json({ access_token: "member_prairie_token" }),
  () => Response.json({ jsonrpc: "2.0", id: "member-prairie-ok", result: { content: [{ type: "text", text: "[]" }] } }),
  () => Response.json({ id: "org_northline" }),
  () => new Response(null, { status: 302, headers: R.singleton("location", "/consent?state=member-northline") }),
  () => Response.json({ url: "http://127.0.0.1/callback?code=code_northline&state=member-northline" }),
  () => Response.json({ access_token: "member_northline_token" }),
  () =>
    Response.json({ jsonrpc: "2.0", id: "member-northline-ok", result: { content: [{ type: "text", text: "[]" }] } }),
  session("operator-done"),
  () => new Response(null, { status: 204 }),
  () =>
    Response.json(
      {
        jsonrpc: "2.0",
        id: "member-prairie-removed",
        error: { code: -32001, message: "You are no longer a member of this organization." }
      },
      { status: 403 }
    ),
  () =>
    Response.json({ jsonrpc: "2.0", id: "member-northline-kept", result: { content: [{ type: "text", text: "[]" }] } })
]

layer(cryptoLayer)("step 15: the MCP trial on tokens signed here", (it) => {
  it.effect(
    "step 15: verifies PKCE consent, JWKS, /mcp listing, revocation and member removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Jwt.JwtError, Signature.Signature> {
      const key = yield* signingKey
      const token = yield* issuedToken({ key, claims: {} })
      const fetch = answering({ answers: mcp({ token, key }) })
      const ran = yield* ranAgainst({ command: authTrialMcpCommand, words: ["trial-mcp"], env, fetch })
      assertSuccess(ran.result, undefined)
      expect(A.map(sentPaths(fetch), (path) => A.headNonEmpty(Str.split("?")(path)))).toEqual([
        "/api/auth/sign-in/email",
        "/api/auth/admin/impersonate-user",
        "/api/auth/organization/set-active",
        "/api/auth/oauth2/create-client",
        "/api/auth/admin/stop-impersonating",
        "/api/auth/sign-in/email",
        "/api/auth/organization/set-active",
        "/api/auth/oauth2/create-client",
        "/api/auth/oauth2/authorize",
        "/api/auth/oauth2/consent",
        "/api/auth/oauth2/authorize",
        "/api/auth/oauth2/consent",
        "/api/auth/oauth2/token",
        "/api/auth/jwks",
        "/mcp",
        "/mcp",
        "/mcp",
        "/api/auth/oauth2/get-consents",
        "/api/auth/oauth2/delete-consent",
        "/mcp",
        "/api/auth/sign-in/email",
        "/api/auth/admin/impersonate-user",
        "/api/auth/organization/set-active",
        "/api/auth/oauth2/authorize",
        "/api/auth/oauth2/consent",
        "/api/auth/oauth2/token",
        "/mcp",
        "/api/auth/organization/set-active",
        "/api/auth/oauth2/authorize",
        "/api/auth/oauth2/consent",
        "/api/auth/oauth2/token",
        "/mcp",
        "/api/auth/admin/stop-impersonating",
        "/api/v1/people/mem_mcp_prairie",
        "/mcp",
        "/mcp"
      ])
      const authorizeRequests = A.filter(
        sentRequests(fetch),
        (request) => new URL(request.url).pathname === "/api/auth/oauth2/authorize"
      )
      expect(A.map(authorizeRequests, (request) => request.headers.get("accept"))).toEqual([
        "text/html",
        "text/html",
        "text/html",
        "text/html"
      ])
    })
  )

  it.effect(
    "step 15: fails when revoked MCP token returns an unexpected message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Jwt.JwtError, Signature.Signature> {
      const key = yield* signingKey
      const token = yield* issuedToken({ key, claims: {} })
      const fetch = answering({
        answers: mcp({ token, key }),
        overrides: {
          19: () =>
            Response.json({ jsonrpc: "2.0", id: "revoked", error: { code: -32001, message: "Other" } }, { status: 403 })
        }
      })
      const ran = yield* ranAgainst({ command: authTrialMcpCommand, words: ["trial-mcp"], env, fetch })
      assertFailure(
        ran.result,
        CommandFailed.make({ message: "Calling /mcp after consent revocation returned an unexpected refusal message." })
      )
    })
  )

  it.effect.each([
    {
      token: "signed by another key under the same kid",
      signer: Effect.asSome(signingKey),
      claims: {},
      reason: "Could not verify the signature"
    },
    {
      token: "that has expired",
      signer: Effect.succeedNone,
      claims: { exp: 0 },
      reason: "The exp claim failed validation: expired"
    },
    {
      token: "for another audience",
      signer: Effect.succeedNone,
      claims: { aud: `${origin}/other` },
      reason: "The aud claim failed validation: mismatch"
    }
  ])(
    "step 15: refuses an MCP token $token",
    Effect.fnUntraced(function* ({
      signer,
      claims,
      reason
    }): Effect.fn.Return<void, Jwt.JwtError, Signature.Signature> {
      const key = yield* signingKey
      const other = yield* signer
      const signedBy = O.getOrElse(other, () => key)
      const token = yield* issuedToken({ key: signedBy, claims })
      const fetch = answering({ answers: mcp({ token, key }) })
      const ran = yield* ranAgainst({ command: authTrialMcpCommand, words: ["trial-mcp"], env, fetch })
      assertFailure(
        ran.result,
        CommandFailed.make({
          message: `The issued MCP access token did not verify against the stage's published keys: ${reason}`
        })
      )
    })
  )
})

const device = [
  session("reviewer"),
  () => Response.json({ id: "org_prairie" }),
  () => Response.json({ client_id: "client_trial_device" }, { status: 201 }),
  () => Response.json({ device_code: "dev_denied", user_code: "DENY-1234" }),
  () => Response.json({ userCode: "DENY-1234" }),
  () => Response.json({ success: true }),
  () => Response.json({ error: "access_denied" }, { status: 400 }),
  () => Response.json({ device_code: "dev_approved", user_code: "APPR-5678" }),
  session("operator"),
  () => Response.json({ message: deviceOrganizationRefusal }, { status: 403 }),
  () => Response.json({ userCode: "APPR-5678" }),
  () => Response.json({ success: true }),
  () => new Response(null, { status: 404 }),
  () => Response.json({ access_token: "device_jwt_token" }),
  () => Response.json({ jsonrpc: "2.0", id: "device-items", result: { content: [{ type: "text", text: "[]" }] } }),
  () => Response.json({ error: "invalid_grant" }, { status: 400 }),
  () => Response.json([{ id: "consent_device_1" }]),
  () => Response.json({ success: true }),
  () =>
    Response.json(
      { jsonrpc: "2.0", id: "device-revoked", error: { code: -32001, message: "This client's access was revoked." } },
      { status: 403 }
    )
]

it.effect(
  "step 16: denies, approves, closes /device/token, reads /mcp, refuses reuse and respects revocation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: device })
    const ran = yield* ranAgainst({ command: authTrialDeviceCommand, words: ["trial-device"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/organization/set-active",
      "/api/auth/oauth2/create-client",
      "/api/auth/device/code",
      "/api/auth/device?user_code=DENY-1234",
      "/api/auth/device/deny",
      "/api/auth/oauth2/token",
      "/api/auth/device/code",
      "/api/auth/sign-in/email",
      "/api/auth/device/approve",
      "/api/auth/device?user_code=APPR-5678",
      "/api/auth/device/approve",
      "/api/auth/device/token",
      "/api/auth/oauth2/token",
      "/mcp",
      "/api/auth/oauth2/token",
      "/api/auth/oauth2/get-consents",
      "/api/auth/oauth2/delete-consent",
      "/mcp"
    ])
    const tokenRequest = sentRequests(fetch)[13]
    assertDefined(tokenRequest)
    expect(tokenRequest.headers.get("content-type")).toContain("application/x-www-form-urlencoded")
  })
)

it.effect(
  "step 16: fails when a reused device code returns an unexpected error",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: device,
      overrides: {
        15: () => Response.json({ error: "slow_down" }, { status: 400 })
      }
    })
    const ran = yield* ranAgainst({ command: authTrialDeviceCommand, words: ["trial-device"], env, fetch })
    assertFailure(ran.result, CommandFailed.make({ message: "Reusing a device code did not return invalid_grant." }))
  })
)

const groups = [
  session("operator"),
  session("as-dana"),
  () => Response.json({ id: "org_northline" }),
  () => Response.json({ _tag: "Forbidden" }, { status: 403 }),
  session("operator-again"),
  session("operator-2"),
  session("as-dana-2"),
  () => Response.json({ id: "org_northline" }),
  () => Response.json({ code: "YOU_ARE_NOT_ALLOWED_TO_CREATE_A_TEAM", message: "Forbidden" }, { status: 403 }),
  session("operator-2-again"),
  session("reviewer"),
  () => Response.json({ id: "org_prairie" }),
  () => Response.json({ id: "team_1", name: "Trial floor", members: [] }),
  () => Response.json({ id: "team_1", name: "Trial warehouse", members: [] }),
  () => Response.json({ id: "team_1", name: "Trial warehouse", members: ["mem_reviewer"] }),
  () => Response.json({ _tag: "GroupNotFound" }, { status: 404 }),
  () =>
    Response.json(
      { code: "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION", message: "User is not a member of the organization" },
      { status: 400 }
    ),
  () => Response.json({ id: "team_1", name: "Trial warehouse", members: [] }),
  () => new Response(null, { status: 204 }),
  () => Response.json([]),
  () => Response.json({ _tag: "DefinedRoleRefused" }, { status: 409 }),
  () => Response.json({ name: "team-creator", base: "admin" }),
  () => Response.json([{ name: "team-creator", base: "admin" }]),
  () => Response.json({ memberId: "mem_reviewer", name: "team-creator" }),
  () => Response.json([{ memberId: "mem_reviewer", name: "team-creator" }]),
  () => Response.json({ id: "team_prairie", name: "Scoped Prairie team", organizationId: "org_prairie" }),
  () =>
    Response.json(
      { code: "DEFINED_ROLE_TEAM", message: "That defined role does not include this team change." },
      { status: 403 }
    ),
  () =>
    Response.json(
      { code: "DEFINED_ROLE_TEAM", message: "That defined role does not include this team change." },
      { status: 403 }
    ),
  () => Response.json({ id: "org_northline" }),
  () => Response.json({ id: "team_northline", name: "Northline open team", organizationId: "org_northline" }),
  () => Response.json({ id: "team_northline", name: "Northline renamed team" }),
  () => Response.json({ message: "Team removed successfully." }),
  () => Response.json({ id: "org_prairie" }),
  () => new Response(null, { status: 204 }),
  () => Response.json([]),
  () => Response.json({ id: "team_prairie", name: "Prairie restored team" }),
  () => Response.json({ message: "Team removed successfully." })
]

it.effect(
  "step 11: verifies team permissions, cross-org refusal and defined role lifecycle",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: groups })
    const ran = yield* ranAgainst({ command: authTrialGroupsCommand, words: ["trial-groups"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/organization/set-active",
      "/api/v1/people/teams",
      "/api/auth/admin/stop-impersonating",
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/organization/set-active",
      "/api/auth/organization/create-team",
      "/api/auth/admin/stop-impersonating",
      "/api/auth/sign-in/email",
      "/api/auth/organization/set-active",
      "/api/v1/people/teams",
      "/api/v1/people/teams/team_1",
      "/api/v1/people/teams/team_1/members",
      "/api/v1/people/teams/team_1/members",
      "/api/auth/organization/add-team-member",
      "/api/v1/people/teams/team_1/members/mem_reviewer",
      "/api/v1/people/teams/team_1",
      "/api/v1/people/teams",
      "/api/v1/people/roles",
      "/api/v1/people/roles",
      "/api/v1/people/roles",
      "/api/v1/people/roles/grants",
      "/api/v1/people/roles/grants",
      "/api/auth/organization/create-team",
      "/api/auth/organization/update-team",
      "/api/auth/organization/remove-team",
      "/api/auth/organization/set-active",
      "/api/auth/organization/create-team",
      "/api/auth/organization/update-team",
      "/api/auth/organization/remove-team",
      "/api/auth/organization/set-active",
      "/api/v1/people/roles/grants/mem_reviewer",
      "/api/v1/people/roles/grants",
      "/api/auth/organization/update-team",
      "/api/auth/organization/remove-team"
    ])
  })
)

it.effect(
  "step 11: fails when a restricted team update returns an unexpected refusal code",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: groups,
      overrides: {
        26: () => Response.json({ code: "OTHER", message: "Other" }, { status: 403 })
      }
    })
    const ran = yield* ranAgainst({ command: authTrialGroupsCommand, words: ["trial-groups"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "A restricted Prairie team update returned an unexpected refusal code." })
    )
  })
)

const agentAnswers = [
  () =>
    Response.json({
      provider_name: "inventory",
      endpoints: {
        register: `${origin}/api/auth/agent/register`,
        execute: `${origin}/api/auth/capability/execute`,
        revoke: `${origin}/api/auth/agent/revoke`
      }
    }),
  session(),
  () => Response.json({ hostId: "host_1", status: "active" }),
  () => Response.json({ agent_id: "agent_a", status: "active" }),
  () => Response.json({ error: "capability_not_granted" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_a", added: [agentListItemsCapability] }),
  () => Response.json({ data: { organizationId: "org_prairie", items: [] } }),
  () => Response.json({ error: "constraint_violated" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_u", status: "active" }),
  () => Response.json({ agent_id: "agent_u", added: [agentListItemsCapability] }),
  () => Response.json({ error: "constraint_violated" }, { status: 403 }),
  () => Response.json({ error: "constraint_violated" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_m", status: "active" }),
  () => Response.json({ agent_id: "agent_m", added: [agentListItemsCapability] }),
  () => Response.json({ error: "constraint_violated" }, { status: 403 }),
  () => Response.json({ error: "constraint_violated" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_e", status: "active" }),
  () => Response.json({ agent_id: "agent_e", added: [agentListItemsCapability] }),
  () => Response.json({ error: "capability_not_granted" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_e", status: "revoked" }),
  () => Response.json({ agent_id: "agent_b", status: "active" }),
  () => Response.json({ agent_id: "agent_b", added: [agentListItemsCapability] }),
  () => Response.json({ data: { organizationId: "org_prairie", items: [] } }),
  () => Response.json({ agent_id: "agent_b", status: "revoked" }),
  () => Response.json({ error: "agent_revoked" }, { status: 403 }),
  () => Response.json({ agent_id: "agent_a", status: "revoked" }),
  () => Response.json({ agent_id: "agent_u", status: "revoked" }),
  () => Response.json({ agent_id: "agent_m", status: "revoked" }),
  () => Response.json({ status: "revoked" })
]

const agentAnswersNoExpiry = [...A.take(agentAnswers, 16), ...A.drop(agentAnswers, 20)]

it.effect(
  "step 17: discovers Agent Auth, grants, executes, checks constraint, unconstrained/two-org refusal and revocation without expiry wait",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: agentAnswersNoExpiry })
    const ran = yield* ranAgainst({ command: authTrialAgentCommand, words: ["trial-agent", "--no-expiry"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(A.some(ran.out, Str.includes("short-TTL grant expiry refusal"))).toBe(false)
    expect(sentPaths(fetch)).toEqual([
      agentConfigurationPath,
      "/api/auth/sign-in/email",
      "/api/auth/host/create",
      "/api/auth/agent/register",
      "/api/auth/capability/execute",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/agent/revoke",
      "/api/auth/capability/execute",
      "/api/auth/agent/revoke",
      "/api/auth/agent/revoke",
      "/api/auth/agent/revoke",
      "/api/auth/host/revoke"
    ])
  })
)

it.live(
  "step 17: discovers Agent Auth, grants, executes, checks constraint, unconstrained/two-org refusal, expiry and revocation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: agentAnswers })
    const ran = yield* ranAgainst({ command: authTrialAgentCommand, words: ["trial-agent"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(A.some(ran.out, Str.includes("short-TTL grant expiry refusal (HTTP 403)"))).toBe(true)
    expect(sentPaths(fetch)).toEqual([
      agentConfigurationPath,
      "/api/auth/sign-in/email",
      "/api/auth/host/create",
      "/api/auth/agent/register",
      "/api/auth/capability/execute",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/capability/execute",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/agent/revoke",
      "/api/auth/agent/register",
      "/api/auth/agent/grant-capability",
      "/api/auth/capability/execute",
      "/api/auth/agent/revoke",
      "/api/auth/capability/execute",
      "/api/auth/agent/revoke",
      "/api/auth/agent/revoke",
      "/api/auth/agent/revoke",
      "/api/auth/host/revoke"
    ])
  })
)

it.live(
  "step 17: fails when an expired agent grant still executes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: agentAnswers,
      overrides: { 18: () => Response.json({ error: "other_error" }, { status: 403 }) }
    })
    const ran = yield* ranAgainst({ command: authTrialAgentCommand, words: ["trial-agent"], env, fetch })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "An expired capability grant was not refused with capability_not_granted." })
    )
  })
)

it.effect(
  "step 17: fails when an unconstrained or two-organization grant is not refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const unconstrainedAllowed = answering({
      answers: agentAnswersNoExpiry,
      overrides: { 10: () => Response.json({ error: "other_error" }, { status: 403 }) }
    })
    const first = yield* ranAgainst({
      command: authTrialAgentCommand,
      words: ["trial-agent", "--no-expiry"],
      env,
      fetch: unconstrainedAllowed
    })
    assertFailure(
      first.result,
      CommandFailed.make({ message: "an unconstrained grant was not refused on Prairie with constraint_violated." })
    )

    const twoOrgAllowed = answering({
      answers: agentAnswersNoExpiry,
      overrides: { 15: () => Response.json({ error: "other_error" }, { status: 403 }) }
    })
    const second = yield* ranAgainst({
      command: authTrialAgentCommand,
      words: ["trial-agent", "--no-expiry"],
      env,
      fetch: twoOrgAllowed
    })
    assertFailure(
      second.result,
      CommandFailed.make({ message: "a two-organization grant was not refused on Northline with constraint_violated." })
    )
  })
)

it.effect(
  "step 17: fails when a revoked agent returns the wrong error code",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({
      answers: agentAnswersNoExpiry,
      overrides: { 20: () => Response.json({ error: "capability_not_granted" }, { status: 403 }) }
    })
    const ran = yield* ranAgainst({ command: authTrialAgentCommand, words: ["trial-agent", "--no-expiry"], env, fetch })
    assertFailure(ran.result, CommandFailed.make({ message: "A revoked agent was not refused with agent_revoked." }))
  })
)
