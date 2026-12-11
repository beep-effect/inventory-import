/**
 * On the deployed integration stage, verify step 16's OAuth device authorization grant: denying a code returns
 * `access_denied`, approving without an active organization is refused, approving in Prairie keeps `/device/token`
 * closed, exchanges once for a token that reads `/mcp`, refuses a second exchange with `invalid_grant`, and stops
 * once consent is revoked.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { deviceGrantType, deviceOrganizationRefusal } from "@inventory/access-host/DeviceGrant"
import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  IssuedToken,
  assertMcpListOk,
  assertMcpRefused,
  registerOauthClient,
  revokeAllConsents
} from "./TrialOauth.task.ts"
import {
  decoded,
  holds,
  operator,
  prairieId,
  reviewer,
  selectOrganization,
  send,
  signIn,
  trialOrigin
} from "./TrialSite.task.ts"

class IssuedCode extends S.Opaque<IssuedCode, { readonly brand: unique symbol }>()(
  S.Struct({
    device_code: S.String,
    user_code: S.String
  }).pipe($I.annotate("TrialDeviceIssuedCode", { description: "A device authorization response payload" }))
) {}

class ProtocolError extends S.Opaque<ProtocolError, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String
  }).pipe($I.annotate("TrialDeviceProtocolError", { description: "An OAuth error returned by /oauth2/token" }))
) {}

const requestDeviceCode = Effect.fn("AuthTrialDevice.requestDeviceCode")(function* (input: {
  readonly origin: string
  readonly clientId: string
  readonly what: string
}): Effect.fn.Return<IssuedCode, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/device/code",
    status: 200,
    body: {
      client_id: input.clientId,
      scope: itemsReadScope,
      resource: mcpResourceOf(input.origin)
    },
    what: input.what
  })
  return yield* decoded({ response, schema: IssuedCode, what: input.what })
})

const claimDeviceCode = Effect.fn("AuthTrialDevice.claimDeviceCode")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly userCode: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/auth/device?user_code=${encodeURIComponent(input.userCode)}`,
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
})

const pollDeviceToken = Effect.fn("AuthTrialDevice.pollDeviceToken")(function* (input: {
  readonly origin: string
  readonly deviceCode: string
  readonly clientId: string
  readonly status: number
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  return yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/oauth2/token",
    status: input.status,
    form: {
      grant_type: deviceGrantType,
      device_code: input.deviceCode,
      client_id: input.clientId,
      resource: mcpResourceOf(input.origin)
    },
    what: input.what
  })
})

/** Request a device code, deny it as the Prairie reviewer, and confirm `access_denied`. */
const verifyDeniedDevice = Effect.fn("AuthTrialDevice.verifyDeniedDevice")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly clientId: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const deniedCode = yield* requestDeviceCode({
    origin: input.origin,
    clientId: input.clientId,
    what: "Requesting a device code to deny"
  })
  yield* claimDeviceCode({
    origin: input.origin,
    cookies: input.reviewerPrairie,
    userCode: deniedCode.user_code,
    what: "Claiming the device code before denial"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/device/deny",
    status: 200,
    cookies: input.reviewerPrairie,
    body: { userCode: deniedCode.user_code },
    what: "Denying the device code"
  })
  const rejected = yield* pollDeviceToken({
    origin: input.origin,
    deviceCode: deniedCode.device_code,
    clientId: input.clientId,
    status: 400,
    what: "Exchanging a denied device code"
  })
  const error = yield* decoded({ response: rejected, schema: ProtocolError, what: "Exchanging a denied device code" })
  yield* holds({
    ok: error.error === "access_denied",
    message: "Denying a device code did not return access_denied."
  })
})

/** Confirm approving a device code with no open organization is refused. */
const verifyNoOrgRefusal = Effect.fn("AuthTrialDevice.verifyNoOrgRefusal")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
  readonly userCode: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const operatorCookies = yield* signIn({
    origin: input.origin,
    email: operator,
    password: input.operatorPassword,
    what: "Operator sign-in for device refusal"
  })
  const refused = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/device/approve",
    status: 403,
    cookies: operatorCookies,
    body: { userCode: input.userCode },
    what: "Approving a device code without an open organization"
  })
  const body = yield* refused.text.pipe(Effect.orElseSucceed(() => ""))
  yield* holds({
    ok: Str.includes(deviceOrganizationRefusal)(body),
    message: "Approving a device code without an organization returned an unexpected refusal."
  })
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")

  const signedIn = yield* signIn({ origin, email: reviewer, password: reviewerPassword, what: "Reviewer sign-in" })
  const reviewerPrairie = yield* selectOrganization({
    origin,
    cookies: signedIn,
    organizationId: prairieId,
    what: "Selecting Prairie as reviewer"
  })
  const clientId = yield* registerOauthClient({
    origin,
    cookies: reviewerPrairie,
    name: "Trial device reader",
    grantTypes: ["authorization_code", deviceGrantType],
    what: "Registering the device OAuth client"
  })

  yield* verifyDeniedDevice({ origin, reviewerPrairie, clientId })
  yield* Console.log("Denied device authorization returned access_denied.")

  const approvedCode = yield* requestDeviceCode({
    origin,
    clientId,
    what: "Requesting a device code to approve"
  })
  yield* verifyNoOrgRefusal({ origin, operatorPassword, userCode: approvedCode.user_code })
  yield* Console.log("Refused device approval when no organization was open (HTTP 403).")

  yield* claimDeviceCode({
    origin,
    cookies: reviewerPrairie,
    userCode: approvedCode.user_code,
    what: "Claiming the device code before approval"
  })
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/device/approve",
    status: 200,
    cookies: reviewerPrairie,
    body: { userCode: approvedCode.user_code },
    what: "Approving the device code"
  })
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/device/token",
    status: 404,
    cookies: reviewerPrairie,
    body: { grant_type: deviceGrantType, device_code: approvedCode.device_code, client_id: clientId },
    what: "Closed device session exchange route"
  })
  const exchanged = yield* pollDeviceToken({
    origin,
    deviceCode: approvedCode.device_code,
    clientId,
    status: 200,
    what: "Exchanging the approved device code"
  })
  const token = yield* decoded({
    response: exchanged,
    schema: IssuedToken,
    what: "Exchanging the approved device code"
  })
  yield* assertMcpListOk({
    origin,
    token: token.access_token,
    id: "device-items",
    what: "Listing Prairie items with a device-granted token"
  })
  const reused = yield* pollDeviceToken({
    origin,
    deviceCode: approvedCode.device_code,
    clientId,
    status: 400,
    what: "Reusing the exchanged device code"
  })
  const reuseError = yield* decoded({
    response: reused,
    schema: ProtocolError,
    what: "Reusing the exchanged device code"
  })
  yield* holds({
    ok: reuseError.error === "invalid_grant",
    message: "Reusing a device code did not return invalid_grant."
  })
  yield* revokeAllConsents({ origin, cookies: reviewerPrairie, what: "Revoking device consent" })
  yield* assertMcpRefused({
    origin,
    token: token.access_token,
    id: "device-revoked",
    expectedMessage: "This client's access was revoked.",
    what: "Calling /mcp after device consent revocation"
  })
  yield* Console.log("Approved device code listed /mcp (200), refused reuse (invalid_grant) and respected revocation.")
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Exercise step 16's OAuth device authorization grant against `/mcp` on the deployed stage.
 *
 * @category commands
 */
export const authTrialDeviceCommand = Command.make("trial-device", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription(
    "Check step 16's OAuth device authorization grant, denial, reuse refusal and /mcp read on the integration stage"
  ),
  example({ does: "Approves, denies and exchanges a device authorization grant against /mcp" })
)
