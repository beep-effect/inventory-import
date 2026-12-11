/**
 * The integration stage's reference, operator, token and key checks pass on the answers the deployed Worker gives and
 * fail, in their own words, on the answer that breaks each row.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { organizationKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialKeysCommand } from "../src/commands/Auth/AuthTrialKeys.command.ts"
import { authTrialOperatorsCommand } from "../src/commands/Auth/AuthTrialOperators.command.ts"
import { authTrialOrganizationCommand } from "../src/commands/Auth/AuthTrialOrganization.command.ts"
import { authTrialReferenceCommand } from "../src/commands/Auth/AuthTrialReference.command.ts"
import { authTrialTokensCommand } from "../src/commands/Auth/AuthTrialTokens.command.ts"
import { ranAgainst } from "./support/folder.ts"
import { answering, sentRequests, session } from "./support/trialSite.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const origin = `https://${host}`
const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_REVIEWER_PASSWORD: "reviewer-password-for-tests",
  AUTH_INTEGRATION_OPERATOR_PASSWORD: "operator-password-for-tests"
}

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
const keys = [
  session(),
  () => Response.json(issued),
  () => Response.json({ id: issued.id, referenceId: issued.referenceId, start: "inv_" }),
  () => Response.json({ success: true }),
  () => new Response(null, { status: 404 })
]

it.effect(
  "step 17: issues, reads back without its secret and removes a Prairie key",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: keys })
    const ran = yield* ranAgainst({ command: authTrialKeysCommand, words: ["trial-keys"], env, fetch })
    assertSuccess(ran.result, undefined)
    const readBack = `/api/auth/api-key/get?id=key_1&configId=${organizationKeyConfigId}`
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/api-key/create",
      readBack,
      "/api/auth/api-key/delete",
      readBack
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

const operators = [
  session("admin"),
  () => Response.json({ code: "OPERATOR_FORBIDDEN", message: "Only a named operator may do this" }, { status: 403 }),
  session("operator"),
  session("as-dana"),
  () => Response.json({ session: { userId: "usr_dana", impersonatedBy: "usr_operator" }, user: { id: "usr_dana" } }),
  session("operator-again"),
  () => Response.json({ session: { userId: "usr_operator", impersonatedBy: null }, user: { id: "usr_operator" } })
]

it.effect(
  "step 12: refuses the admin, marks the operator's session as Dana and ends it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = answering({ answers: operators })
    const ran = yield* ranAgainst({ command: authTrialOperatorsCommand, words: ["trial-operators"], env, fetch })
    assertSuccess(ran.result, undefined)
    expect(sentPaths(fetch)).toEqual([
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/sign-in/email",
      "/api/auth/admin/impersonate-user",
      "/api/auth/get-session",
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
