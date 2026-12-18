/**
 * An SSO callback opens a session in the provider's organization only when the address is on that provider's verified
 * domain and the person is already a current member there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { HookRefused } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const domainUnverified = "This organization's domain is not verified yet."
const outsideDomain = "That email address is not on this organization's domain."
const noMembership = "This sign-in does not belong to a current member of this organization."
const unnamedProvider = "This sign-in did not name an identity provider."
const noProvider = "This organization has no identity provider by that name."

const hostLabel = S.NonEmptyString.pipe(
  S.decode(SchemaTransformation.trim()),
  S.decode(SchemaTransformation.toLowerCase()),
  S.check(S.isPattern(/^[a-z0-9.-]+$/))
)

const providerHosts = S.String.pipe(
  S.decodeTo(
    S.Array(hostLabel.pipe(S.annotateKey({ description: "One domain the provider serves" }))).pipe(
      S.annotateKey({ description: "The provider's domains" })
    ),
    {
      decode: SchemaGetter.split({ separator: "," }),
      encode: SchemaGetter.transform((hosts) => A.join(hosts, ","))
    }
  ),
  withStatics((schema) => ({ decodeExit: S.decodeExit(schema) }))
)

// An address without an `@` has no host, so it is refused before its last part is read.
const addressHost = S.String.pipe(
  S.check(S.isPattern(/@/)),
  S.decodeTo(hostLabel, {
    decode: SchemaGetter.transform((email: string) => A.lastNonEmpty(Str.split(email, "@"))),
    encode: SchemaGetter.forbiddenEncoding
  }),
  withStatics((schema) => ({ decodeExit: S.decodeExit(schema) }))
)

/**
 * Whether `email`'s host is the provider's domain or a host under it.
 *
 * @category predicates
 */
const emailUsesProviderDomain: {
  (domains: string): (email: string) => boolean
  (email: string, domains: string): boolean
} = dual(2, (email: string, domains: string): boolean => {
  const host = addressHost.decodeExit(email)
  const allowed = providerHosts.decodeExit(domains)
  if (Exit.isFailure(host) || Exit.isFailure(allowed)) return false
  return A.some(allowed.value, (domain) => host.value === domain || Str.endsWith(`.${domain}`)(host.value))
})

const isSsoPath = (path: string) => Str.startsWith("/sso/callback/")(path) || Str.startsWith("/sso/saml2/sp/acs/")(path)

interface RowQuery {
  readonly model: string
  readonly where: ReadonlyArray<{ readonly field: string; readonly value: string }>
}

class SsoRoute extends S.Opaque<SsoRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The authentication route" })),
    params: S.Struct({
      providerId: S.NonEmptyString.pipe(
        S.annotateKey({ description: "The identity provider named by the route" }),
        S.OptionFromOptionalKey
      )
    }).pipe(S.annotateKey({ description: "The route's parameters" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("SsoRoute", { description: "The authentication route a session is opened on" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

class SsoProviderRow extends S.Opaque<SsoProviderRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The organization this provider signs people into" }),
      S.OptionFromNullishOr
    ),
    domain: S.NonEmptyString.pipe(S.annotateKey({ description: "The domain this provider serves" })),
    domainVerified: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the domain's TXT record has been seen" }),
      S.OptionFromNullishOr
    )
  }).pipe($I.annotate("SsoProviderRow", { description: "A stored identity provider, as the callback reads it" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

class StoredEmail extends S.Opaque<StoredEmail, { readonly brand: unique symbol }>()(
  S.Struct({
    email: S.RedactedFromValue(S.NonEmptyString).pipe(S.annotateKey({ description: "The account's email address" }))
  }).pipe($I.annotate("StoredEmail", { description: "The email address on a stored account" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

// Better Auth hands back only the member fields its organization plugin declares, and `removedAt` is the app's own
// column, so a current member's row may carry no such key at all.
class CurrentMember extends S.Opaque<CurrentMember, { readonly brand: unique symbol }>()(
  S.Struct({
    removedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the person was removed, if they were" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("CurrentMember", { description: "A membership row, current while it has no removal time" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

interface Prepared {
  readonly findOne: (query: RowQuery) => Effect.Effect<unknown>
  readonly providerId: string
  readonly userId: string
}

// The provider named by the route's parameter, or else by the route's last part when that is not a placeholder.
const providerIdOf = (route: SsoRoute): O.Option<string> => {
  const fromPath = O.some(A.lastNonEmpty(Str.split(route.path, "/"))).pipe(
    O.filter((segment) => Str.isNonEmpty(segment) && !Str.startsWith(":")(segment))
  )
  return route.params.pipe(
    O.flatMap((params) => params.providerId),
    O.orElse(() => fromPath)
  )
}

const prepareSso = Effect.fnUntraced(function* (input: {
  readonly context: unknown
  readonly userId: string
  readonly findOne: Prepared["findOne"]
}): Effect.fn.Return<O.Option<Prepared>, HookRefused> {
  const routed = SsoRoute.decodeUnknownOption(input.context)
  if (O.isNone(routed) || !isSsoPath(routed.value.path)) return O.none()
  const providerId = yield* Effect.fromOption(providerIdOf(routed.value)).pipe(
    Effect.mapError(() => HookRefused.make({ message: unnamedProvider }))
  )
  return O.some({ findOne: input.findOne, providerId, userId: input.userId })
})

const loadProvider = Effect.fnUntraced(function* (input: Prepared): Effect.fn.Return<SsoProviderRow, HookRefused> {
  const row = yield* input.findOne({ model: "ssoProvider", where: [{ field: "providerId", value: input.providerId }] })
  return yield* Effect.fromOption(SsoProviderRow.decodeUnknownOption(row)).pipe(
    Effect.mapError(() => HookRefused.make({ message: noProvider }))
  )
})

const loadEmail = Effect.fnUntraced(function* (
  input: Prepared
): Effect.fn.Return<Redacted.Redacted<string>, HookRefused> {
  const row = yield* input.findOne({ model: "user", where: [{ field: "id", value: input.userId }] })
  const email = StoredEmail.decodeUnknownOption(row).pipe(O.map((stored) => stored.email))
  return yield* Effect.fromOption(email).pipe(Effect.mapError(() => HookRefused.make({ message: noMembership })))
})

const requireMember = Effect.fnUntraced(function* (input: {
  readonly findOne: Prepared["findOne"]
  readonly userId: string
  readonly organizationId: string
}): Effect.fn.Return<void, HookRefused> {
  const row = yield* input.findOne({
    model: "member",
    where: [
      { field: "userId", value: input.userId },
      { field: "organizationId", value: input.organizationId }
    ]
  })
  const current = CurrentMember.decodeUnknownOption(row).pipe(O.exists((member) => O.isNone(member.removedAt)))
  if (!current) return yield* HookRefused.make({ message: noMembership })
})

const organizationForSignIn = Effect.fnUntraced(function* (input: Prepared): Effect.fn.Return<string, HookRefused> {
  const provider = yield* loadProvider(input)
  if (!O.contains(provider.domainVerified, true)) return yield* HookRefused.make({ message: domainUnverified })
  const organizationId = yield* Effect.fromOption(provider.organizationId).pipe(
    Effect.mapError(() => HookRefused.make({ message: noMembership }))
  )
  const email = yield* loadEmail(input)
  if (!emailUsesProviderDomain(Redacted.value(email), provider.domain)) {
    return yield* HookRefused.make({ message: outsideDomain })
  }
  yield* requireMember({ findOne: input.findOne, userId: input.userId, organizationId })
  return organizationId
})

/**
 * The session change for an SSO callback, or none when this request is not one. A callback that is SSO and is not
 * allowed fails with {@link HookRefused} instead of opening the person's earliest organization. `findOne` reads one
 * stored row, or null when there is none; the caller makes a failed read a named defect.
 *
 * @category constructors
 */
export const ssoSession = <Session extends { readonly userId: string }>(input: {
  readonly session: Session
  readonly context: unknown
  readonly findOne: (query: RowQuery) => Effect.Effect<unknown>
}): Effect.Effect<O.Option<{ readonly data: Session & { readonly activeOrganizationId: string } }>, HookRefused> =>
  prepareSso({ context: input.context, userId: input.session.userId, findOne: input.findOne }).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.succeedNone,
        onSome: (value) =>
          organizationForSignIn(value).pipe(
            Effect.map((activeOrganizationId) => O.some({ data: { ...input.session, activeOrganizationId } }))
          )
      })
    )
  )
