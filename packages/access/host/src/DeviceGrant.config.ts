/**
 * Device authorization for a client with no browser. Better Auth's OAuth device grant issues the token; this plugin
 * binds that token to the approving member's open organization and to the same read-only items scope as MCP.
 * The session exchange at `/device/token` stays closed on the declaration that mounts this plugin.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { OAuthClaimExtensionInput } from "@better-auth/oauth-provider"
import { extendOAuthProvider, oauthDeviceAuthorization } from "@better-auth/oauth-provider"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"

import { $I } from "./internal/identity.ts"

/**
 * The page a signed-in member opens to approve a user code.
 *
 * @category constants
 */
export const deviceApprovalPath = "/device"

/**
 * RFC 8628 grant exchanged at the OAuth token endpoint.
 *
 * @category constants
 */
export const deviceGrantType = "urn:ietf:params:oauth:grant-type:device_code"

/**
 * Said when the signed-in member has no organization open.
 *
 * @category constants
 */
export const deviceOrganizationRefusal = "Open an organization, then approve the code."

/**
 * Said when the signed-in person is not a member of the open organization.
 *
 * @category constants
 */
export const deviceMembershipRefusal = "You are not a member of this organization."

/**
 * Said when the code asks for something other than this site's items.
 *
 * @category constants
 */
export const deviceScopeRefusal = "This code is not for reading this organization's items."

/**
 * Said when the code cannot be stored against the organization.
 *
 * @category constants
 */
export const deviceUnreadable = "This code could not be read."

type ExpectedGrant = {
  readonly scope: string
  readonly resource: string
}

type MemberGrant = {
  readonly userId: string
  readonly organizationId: string
}

type DeviceBinding = {
  readonly deviceCode: string
  readonly clientId: string
  readonly expiresAt: Date
}

const organizationByDeviceCode = new Map<string, string>()

const refused = (message: string) => Effect.fail(HookRefused.make({ message }))

const deviceOrganizationKey = (deviceCode: string): string => `device-org:${deviceCode}`

const SignedIn = S.Struct({
  user: S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The signed-in member" }))
  }).pipe(S.annotateKey({ description: "The account approving the code" }))
}).pipe($I.annotate("SignedIn", { description: "A session that names its member" }))

const WithOrganization = S.Struct({
  session: S.Struct({
    activeOrganizationId: S.String.pipe(S.annotateKey({ description: "The organization open on this session" }))
  }).pipe(S.annotateKey({ description: "The session" }))
}).pipe($I.annotate("WithOrganization", { description: "A session with an organization open" }))

const UserCodeBody = S.Struct({
  userCode: S.String.pipe(S.annotateKey({ description: "The user code being approved" }))
}).pipe($I.annotate("UserCodeBody", { description: "The approval request" }))

const DeviceRow = S.Struct({
  deviceCode: S.String.pipe(S.annotateKey({ description: "The secret the device polls with" })),
  clientId: S.String.pipe(S.annotateKey({ description: "The registered client" }), S.optionalKey),
  oauthClientId: S.String.pipe(S.annotateKey({ description: "The OAuth client that owns the code" }), S.optionalKey),
  scope: S.String.pipe(S.annotateKey({ description: "The requested scope" }), S.optionalKey),
  resources: S.Unknown.pipe(S.annotateKey({ description: "The requested resources" }), S.optionalKey),
  expiresAt: S.Unknown.pipe(S.annotateKey({ description: "When the code expires" }))
}).pipe($I.annotate("DeviceRow", { description: "One device authorization stored for approval" }))

const MemberRole = S.Struct({
  role: S.NonEmptyString.pipe(S.annotateKey({ description: "The member's role in the organization" }))
}).pipe($I.annotate("MemberRole", { description: "A membership row with a role" }))

const StoredOrganization = S.Struct({
  value: S.String.pipe(S.annotateKey({ description: "The organization the member approved" }))
}).pipe($I.annotate("StoredOrganization", { description: "The organization kept for one device code" }))

const DevicePoll = S.Struct({
  grant_type: S.Literal(deviceGrantType).pipe(S.annotateKey({ description: "The device-code grant" })),
  device_code: S.String.pipe(S.annotateKey({ description: "The device code being exchanged" }))
}).pipe($I.annotate("DevicePoll", { description: "A device polling for its token" }))

const textList = (value: unknown): O.Option<ReadonlyArray<string>> =>
  O.firstSomeOf([
    S.decodeUnknownOption(S.Array(S.String))(value),
    S.decodeUnknownOption(S.String)(value).pipe(O.flatMap(S.decodeOption(S.fromJsonString(S.Array(S.String)))))
  ])

const resourceMatches = (resources: unknown, resource: string): boolean =>
  O.match(textList(resources), { onNone: () => false, onSome: (listed) => listed.includes(resource) })

const scopeMatches = (scope: O.Option<string>, expected: string): boolean =>
  O.match(scope, { onNone: () => false, onSome: (value) => value === expected })

const clientOf = (row: { readonly oauthClientId?: string; readonly clientId?: string }): O.Option<string> =>
  O.firstSomeOf([O.fromNullishOr(row.oauthClientId), O.fromNullishOr(row.clientId)])

const expiresAtOf = (value: unknown): O.Option<Date> =>
  O.firstSomeOf([
    S.decodeUnknownOption(S.Date)(value),
    S.decodeUnknownOption(S.String)(value).pipe(
      O.flatMap(S.decodeOption(S.DateTimeUtcFromString)),
      O.map(DateTime.toDateUtc)
    )
  ])

const takeOrganization = (deviceCode: string): O.Option<string> => {
  const stored = O.fromNullishOr(organizationByDeviceCode.get(deviceCode))
  organizationByDeviceCode.delete(deviceCode)
  return stored
}

const requireMember = Effect.fn("device.requireMember")(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<O.Option<MemberGrant>, HookRefused> {
  const session = yield* Effect.tryPromise({
    try: () => getSessionFromCtx(ctx),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
  const signed = S.decodeUnknownOption(SignedIn)(session)
  if (O.isNone(signed)) return O.none()
  const organization = S.decodeUnknownOption(WithOrganization)(session)
  if (O.isNone(organization)) return yield* refused(deviceOrganizationRefusal)
  const row = yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne({
        model: "member",
        where: [
          { field: "userId", value: signed.value.user.id },
          { field: "organizationId", value: organization.value.session.activeOrganizationId }
        ]
      }),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
  if (O.isNone(S.decodeUnknownOption(MemberRole)(row))) return yield* refused(deviceMembershipRefusal)
  return O.some({ userId: signed.value.user.id, organizationId: organization.value.session.activeOrganizationId })
})

const requireDevice = Effect.fn("device.requireDevice")(function* (
  ctx: GenericEndpointContext,
  expected: ExpectedGrant
): Effect.fn.Return<O.Option<DeviceBinding>, HookRefused> {
  const body = S.decodeUnknownOption(UserCodeBody)(ctx.body)
  if (O.isNone(body)) return O.none()
  const found = yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne({ model: "deviceCode", where: [{ field: "userCode", value: body.value.userCode }] }),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
  const device = S.decodeUnknownOption(DeviceRow)(found)
  if (O.isNone(device)) return O.none()
  if (!scopeMatches(O.fromNullishOr(device.value.scope), expected.scope)) return yield* refused(deviceScopeRefusal)
  const resources = O.fromNullishOr(device.value.resources)
  if (O.isNone(resources) || !resourceMatches(resources.value, expected.resource))
    return yield* refused(deviceScopeRefusal)
  const expiresAt = expiresAtOf(device.value.expiresAt)
  const clientId = clientOf(device.value)
  if (O.isNone(expiresAt) || O.isNone(clientId)) return yield* refused(deviceUnreadable)
  return O.some({ deviceCode: device.value.deviceCode, clientId: clientId.value, expiresAt: expiresAt.value })
})

const guardApproval = Effect.fn("device.guardApproval")(function* (
  ctx: GenericEndpointContext,
  expected: ExpectedGrant
): Effect.fn.Return<void, HookRefused> {
  yield* requireMember(ctx)
  yield* requireDevice(ctx, expected)
})

const recordGrant = Effect.fn("device.recordGrant")(function* (
  ctx: GenericEndpointContext,
  expected: ExpectedGrant
): Effect.fn.Return<void, HookRefused> {
  const member = yield* requireMember(ctx)
  const device = yield* requireDevice(ctx, expected)
  if (O.isNone(member) || O.isNone(device)) return yield* refused(deviceUnreadable)
  const current = yield* DateTime.now
  const now = DateTime.toDateUtc(current)
  yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.create({
        model: "verification",
        data: {
          identifier: deviceOrganizationKey(device.value.deviceCode),
          value: member.value.organizationId,
          expiresAt: device.value.expiresAt,
          createdAt: now,
          updatedAt: now
        }
      }),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
  yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.create({
        model: "oauthConsent",
        data: {
          clientId: device.value.clientId,
          userId: member.value.userId,
          referenceId: member.value.organizationId,
          scopes: [expected.scope],
          createdAt: now,
          updatedAt: now
        }
      }),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
})

const rememberOrganization = Effect.fn("device.rememberOrganization")(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, HookRefused> {
  const poll = S.decodeUnknownOption(DevicePoll)(ctx.body)
  if (O.isNone(poll)) return
  const row = yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne({
        model: "verification",
        where: [{ field: "identifier", value: deviceOrganizationKey(poll.value.device_code) }]
      }),
    catch: () => HookRefused.make({ message: deviceUnreadable })
  })
  const stored = S.decodeUnknownOption(StoredOrganization)(row)
  if (O.isNone(stored)) return
  organizationByDeviceCode.set(poll.value.device_code, stored.value.value)
})

const organizationClaim = (input: OAuthClaimExtensionInput) =>
  hook(
    Effect.sync(() => {
      if (input.grantType !== deviceGrantType) return {}
      const poll = S.decodeUnknownOption(DevicePoll)(input.ctx.body)
      if (O.isNone(poll)) return {}
      return O.match(takeOrganization(poll.value.device_code), {
        onNone: () => ({}),
        onSome: (organizationId) => ({ organization_id: organizationId })
      })
    })
  )

const approves = (path: string | undefined): boolean => path === "/device/approve"

const polls = (path: string | undefined): boolean => path === "/oauth2/token"

const deviceGrant = (expected: ExpectedGrant): BetterAuthPlugin => ({
  id: "device-grant",
  init(ctx) {
    extendOAuthProvider(ctx, { claims: { accessToken: organizationClaim } })
  },
  hooks: {
    before: [
      {
        matcher: (context) => approves(context.path),
        handler: createAuthMiddleware((ctx) => hook(guardApproval(ctx, expected)))
      },
      {
        matcher: (context) => polls(context.path),
        handler: createAuthMiddleware((ctx) => hook(rememberOrganization(ctx)))
      }
    ],
    after: [
      {
        matcher: (context) => approves(context.path),
        handler: createAuthMiddleware((ctx) => hook(recordGrant(ctx, expected)))
      }
    ]
  }
})

/**
 * The OAuth device plugin and the organization binding that rides on it. Codes are approved at `deviceApprovalPath`.
 *
 * @category constructors
 */
export const deviceGrantPlugins = (expected: ExpectedGrant): ReadonlyArray<BetterAuthPlugin> => [
  oauthDeviceAuthorization({ verificationUri: deviceApprovalPath }),
  deviceGrant(expected)
]
