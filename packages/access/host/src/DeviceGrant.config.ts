/**
 * Device authorization for a client with no browser. Better Auth's OAuth device grant issues the token; this plugin
 * binds that token to the approving member's open organization and to the scopes the code asked for, each one a
 * {@link McpScope}: reading items, proposing to the knowledge model or reading it. The session exchange at
 * `/device/token` stays closed on the declaration that mounts this plugin.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { OAuthClaimExtensionInput } from "@better-auth/oauth-provider"
import { extendOAuthProvider, oauthDeviceAuthorization } from "@better-auth/oauth-provider"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"

import type { McpScope } from "./McpScopes.config.ts"
import { ScopeText } from "./McpScopes.config.ts"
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
 * Said when the code asks for a scope outside {@link McpScope} or a resource this site does not grant.
 *
 * @category constants
 */
export const deviceScopeRefusal = "This code asks for access this site does not grant."

/**
 * Said when the code cannot be stored against the organization.
 *
 * @category constants
 */
export const deviceUnreadable = "This code could not be read."

type ExpectedGrant = {
  readonly scopes: ReadonlyArray<McpScope>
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
  readonly scopes: A.NonEmptyReadonlyArray<McpScope>
}

type GrantRequest = {
  readonly ctx: GenericEndpointContext
  readonly expected: ExpectedGrant
}

const organizationByDeviceCode = MutableHashMap.empty<string, string>()

const refused = (message: string) => Effect.fail(HookRefused.make({ message }))

const unreadable = () => HookRefused.make({ message: deviceUnreadable })

const deviceOrganizationKey = (deviceCode: string): string => `device-org:${deviceCode}`

class SignedIn extends S.Opaque<SignedIn, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({
      id: S.String.pipe(S.annotateKey({ description: "The signed-in member" }))
    }).pipe(S.annotateKey({ description: "The account approving the code" }))
  }).pipe($I.annotate("SignedIn", { description: "A session that names its member" }))
) {}

class WithOrganization extends S.Opaque<WithOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.Struct({
      activeOrganizationId: S.String.pipe(S.annotateKey({ description: "The organization open on this session" }))
    }).pipe(S.annotateKey({ description: "The session" }))
  }).pipe($I.annotate("WithOrganization", { description: "A session with an organization open" }))
) {}

class UserCodeBody extends S.Opaque<UserCodeBody, { readonly brand: unique symbol }>()(
  S.Struct({
    userCode: S.String.pipe(S.annotateKey({ description: "The user code being approved" }))
  }).pipe($I.annotate("UserCodeBody", { description: "The approval request" }))
) {}

class DeviceRow extends S.Opaque<DeviceRow, { readonly brand: unique symbol }>()(
  S.Struct({
    deviceCode: S.String.pipe(S.annotateKey({ description: "The secret the device polls with" })),
    clientId: S.OptionFromOptionalKey(S.String).pipe(S.annotateKey({ description: "The registered client" })),
    oauthClientId: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The OAuth client that owns the code" })
    ),
    scope: S.OptionFromOptionalKey(S.String).pipe(S.annotateKey({ description: "The requested scope" })),
    resources: S.OptionFromOptionalKey(S.Unknown).pipe(S.annotateKey({ description: "The requested resources" })),
    expiresAt: S.Unknown.pipe(S.annotateKey({ description: "When the code expires" }))
  }).pipe($I.annotate("DeviceRow", { description: "One device authorization stored for approval" }))
) {}

class MemberRole extends S.Opaque<MemberRole, { readonly brand: unique symbol }>()(
  S.Struct({
    role: S.NonEmptyString.pipe(S.annotateKey({ description: "The member's role in the organization" }))
  }).pipe($I.annotate("MemberRole", { description: "A membership row with a role" }))
) {}

class DeviceOrganization extends S.Opaque<DeviceOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(S.annotateKey({ description: "The organization the member approved" }))
  }).pipe($I.annotate("DeviceOrganization", { description: "The organization kept for one device code" }))
) {}

class DevicePoll extends S.Opaque<DevicePoll, { readonly brand: unique symbol }>()(
  S.Struct({
    grant_type: S.Literal(deviceGrantType).pipe(S.annotateKey({ description: "The device-code grant" })),
    device_code: S.String.pipe(S.annotateKey({ description: "The device code being exchanged" }))
  }).pipe($I.annotate("DevicePoll", { description: "A device polling for its token" }))
) {}

const textList = (value: unknown): O.Option<ReadonlyArray<string>> =>
  O.firstSomeOf([
    S.decodeUnknownOption(S.Array(S.String))(value),
    S.decodeUnknownOption(S.String)(value).pipe(O.flatMap(S.decodeOption(S.fromJsonString(S.Array(S.String)))))
  ])

/** The scopes a code asks for, when {@link ScopeText} accepts them all. */
const requestedScopes = (device: DeviceRow): O.Option<A.NonEmptyReadonlyArray<McpScope>> =>
  O.flatMap(device.scope, S.decodeOption(ScopeText))

/** The code asks only for scopes this site grants, and for the resource it grants them on. */
const grantMatches = ({ device, expected }: { readonly device: DeviceRow; readonly expected: ExpectedGrant }) =>
  O.exists(
    requestedScopes(device),
    A.every((scope) => A.contains(expected.scopes, scope))
  ) && device.resources.pipe(O.flatMap(textList), O.exists(A.contains(expected.resource)))

const expiresAtOf = (value: unknown): O.Option<Date> =>
  O.firstSomeOf([
    S.decodeUnknownOption(S.Date)(value),
    S.decodeUnknownOption(S.String)(value).pipe(
      O.flatMap(S.decodeOption(S.DateTimeUtcFromString)),
      O.map(DateTime.toDateUtc)
    )
  ])

const bindingOf = (device: DeviceRow): O.Option<DeviceBinding> =>
  O.all({
    expiresAt: expiresAtOf(device.expiresAt),
    clientId: O.orElse(device.oauthClientId, () => device.clientId),
    scopes: requestedScopes(device)
  }).pipe(O.map(({ expiresAt, clientId, scopes }) => ({ deviceCode: device.deviceCode, clientId, expiresAt, scopes })))

const takeOrganization = (deviceCode: string): O.Option<string> => {
  const stored = MutableHashMap.get(organizationByDeviceCode, deviceCode)
  MutableHashMap.remove(organizationByDeviceCode, deviceCode)
  return stored
}

const requireMember = Effect.fn("device.requireMember")(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<O.Option<MemberGrant>, HookRefused> {
  const session = yield* Effect.tryPromise({ try: () => getSessionFromCtx(ctx), catch: unreadable })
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
    catch: unreadable
  })
  if (O.isNone(S.decodeUnknownOption(MemberRole)(row))) return yield* refused(deviceMembershipRefusal)
  return O.some({ userId: signed.value.user.id, organizationId: organization.value.session.activeOrganizationId })
})

const requireDevice = Effect.fn("device.requireDevice")(function* ({
  ctx,
  expected
}: GrantRequest): Effect.fn.Return<O.Option<DeviceBinding>, HookRefused> {
  const body = S.decodeUnknownOption(UserCodeBody)(ctx.body)
  if (O.isNone(body)) return O.none()
  const found = yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne({ model: "deviceCode", where: [{ field: "userCode", value: body.value.userCode }] }),
    catch: unreadable
  })
  const device = S.decodeUnknownOption(DeviceRow)(found)
  if (O.isNone(device)) return O.none()
  if (!grantMatches({ device: device.value, expected })) return yield* refused(deviceScopeRefusal)
  return yield* Effect.fromOption(bindingOf(device.value)).pipe(Effect.asSome, Effect.mapError(unreadable))
})

const guardApproval = Effect.fn("device.guardApproval")(function* (
  request: GrantRequest
): Effect.fn.Return<void, HookRefused> {
  yield* requireMember(request.ctx)
  yield* requireDevice(request)
})

const recordGrant = Effect.fn("device.recordGrant")(function* (
  request: GrantRequest
): Effect.fn.Return<void, HookRefused> {
  const { ctx } = request
  const member = yield* requireMember(ctx)
  const device = yield* requireDevice(request)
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
    catch: unreadable
  })
  yield* Effect.tryPromise({
    try: () =>
      ctx.context.adapter.create({
        model: "oauthConsent",
        data: {
          clientId: device.value.clientId,
          userId: member.value.userId,
          referenceId: member.value.organizationId,
          scopes: A.fromIterable(device.value.scopes),
          createdAt: now,
          updatedAt: now
        }
      }),
    catch: unreadable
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
    catch: unreadable
  })
  const stored = S.decodeUnknownOption(DeviceOrganization)(row)
  if (O.isNone(stored)) return
  MutableHashMap.set(organizationByDeviceCode, poll.value.device_code, stored.value.value)
})

/** Only a {@link deviceGrantType} exchange carries the organization the member approved. */
const claimedOrganization = (input: OAuthClaimExtensionInput): O.Option<string> =>
  S.decodeUnknownOption(DevicePoll)(input.ctx.body).pipe(
    O.filter(() => input.grantType === deviceGrantType),
    O.flatMap((poll) => takeOrganization(poll.device_code))
  )

const approves = (path: string | undefined): boolean => path === "/device/approve"

const polls = (path: string | undefined): boolean => path === "/oauth2/token"

const deviceGrant = (expected: ExpectedGrant): BetterAuthPlugin => ({
  id: "device-grant",
  init(ctx) {
    extendOAuthProvider(ctx, {
      claims: {
        accessToken: (input) =>
          claimedOrganization(input).pipe(
            O.toArray,
            R.fromIterableBy(() => "organization_id")
          )
      }
    })
  },
  hooks: {
    before: [
      {
        matcher: (context) => approves(context.path),
        handler: createAuthMiddleware((ctx) => hook(guardApproval({ ctx, expected })))
      },
      {
        matcher: (context) => polls(context.path),
        handler: createAuthMiddleware((ctx) => hook(rememberOrganization(ctx)))
      }
    ],
    after: [
      {
        matcher: (context) => approves(context.path),
        handler: createAuthMiddleware((ctx) => hook(recordGrant({ ctx, expected })))
      }
    ]
  }
})

/**
 * The OAuth device plugin and the organization binding that rides on it. Codes are approved at
 * {@link deviceApprovalPath}.
 *
 * @category constructors
 */
export const deviceGrantPlugins = (expected: ExpectedGrant): ReadonlyArray<BetterAuthPlugin> => [
  oauthDeviceAuthorization({ verificationUri: deviceApprovalPath }),
  deviceGrant(expected)
]
