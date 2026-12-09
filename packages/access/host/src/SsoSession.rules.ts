/**
 * An SSO callback opens a session in the provider's organization only when the address is on that provider's verified
 * domain and the person is already a current member there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { HookRefused } from "@beep/better-auth/Hooks"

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
      decode: SchemaGetter.split(","),
      encode: SchemaGetter.transform((hosts) => A.join(hosts, ","))
    }
  )
)

const addressHost = S.String.pipe(
  S.decodeTo(hostLabel, {
    decode: SchemaGetter.transform((email) => {
      const at = email.lastIndexOf("@")
      return at < 0 ? "" : email.slice(at + 1)
    }),
    encode: SchemaGetter.forbiddenEncoding
  })
)

/** Whether `email`'s host is the provider's domain or a host under it. */
export const emailUsesProviderDomain = (email: string, domains: string): boolean => {
  const host = S.decodeExit(addressHost)(email)
  const allowed = S.decodeExit(providerHosts)(domains)
  if (Exit.isFailure(host) || Exit.isFailure(allowed)) return false
  return A.some(allowed.value, (domain) => host.value === domain || Str.endsWith(`.${domain}`)(host.value))
}

const isSsoPath = (path: string) => Str.startsWith("/sso/callback/")(path) || Str.startsWith("/sso/saml2/sp/acs/")(path)

interface RowLookup {
  readonly findOne: <A>(query: {
    readonly model: string
    readonly where: ReadonlyArray<{ readonly field: string; readonly value: string }>
  }) => Promise<A | null>
}

const isLookup = (value: unknown): value is RowLookup =>
  P.hasProperty(value, "findOne") && typeof value.findOne === "function"

class SsoRoute extends S.Opaque<SsoRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The authentication route" })),
    params: S.Struct({
      providerId: S.NonEmptyString.pipe(
        S.annotateKey({ description: "The identity provider named by the route" }),
        S.OptionFromOptionalKey
      )
    }).pipe(S.annotateKey({ description: "The route's parameters" }), S.OptionFromOptionalKey),
    context: S.Struct({
      adapter: S.Unknown.pipe(S.annotateKey({ description: "The database adapter for this request" }))
    }).pipe(S.annotateKey({ description: "The request's authentication services" }))
  }).pipe($I.annotate("SsoRoute", { description: "An SSO callback and the adapter it can read" }))
) {}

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
) {}

class StoredEmail extends S.Opaque<StoredEmail, { readonly brand: unique symbol }>()(
  S.Struct({
    email: S.NonEmptyString.pipe(S.annotateKey({ description: "The account's email address" }))
  }).pipe($I.annotate("StoredEmail", { description: "The email address on a stored account" }))
) {}

class CurrentMember extends S.Opaque<CurrentMember, { readonly brand: unique symbol }>()(
  S.Struct({
    removedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the person was removed, if they were" }),
      S.OptionFromNullishOr
    )
  }).pipe($I.annotate("CurrentMember", { description: "A membership row, current while it has no removal time" }))
) {}

interface Prepared {
  readonly adapter: RowLookup
  readonly providerId: string
  readonly userId: string
}

const readRow = <A>(run: () => Promise<A | null>) =>
  Effect.tryPromise({ try: run, catch: (cause) => cause }).pipe(Effect.orDie, Effect.map(O.fromNullishOr))

const providerIdOf = (route: SsoRoute): O.Option<string> => {
  const named = O.flatMap(route.params, (params) => params.providerId)
  const fromPath = route.path.slice(route.path.lastIndexOf("/") + 1)
  const parsed = fromPath.length === 0 || Str.startsWith(":")(fromPath) ? O.none() : O.some(fromPath)
  return O.orElse(named, () => parsed)
}

const prepareSso = Effect.fnUntraced(function* (input: {
  readonly context: unknown
  readonly userId: string
}): Effect.fn.Return<O.Option<Prepared>, HookRefused> {
  const routed = S.decodeUnknownOption(SsoRoute)(input.context)
  if (O.isNone(routed) || !isSsoPath(routed.value.path)) return O.none()
  if (!isLookup(routed.value.context.adapter)) return yield* Effect.fail(HookRefused.make({ message: unnamedProvider }))
  const providerId = yield* Effect.fromOption(providerIdOf(routed.value)).pipe(
    Effect.mapError(() => HookRefused.make({ message: unnamedProvider }))
  )
  return O.some({ adapter: routed.value.context.adapter, providerId, userId: input.userId })
})

const loadProvider = Effect.fnUntraced(function* (
  input: Prepared
): Effect.fn.Return<typeof SsoProviderRow.Type, HookRefused> {
  const row = yield* readRow(() =>
    input.adapter.findOne<unknown>({
      model: "ssoProvider",
      where: [{ field: "providerId", value: input.providerId }]
    })
  )
  return yield* Effect.fromOption(O.flatMap(row, S.decodeUnknownOption(SsoProviderRow))).pipe(
    Effect.mapError(() => HookRefused.make({ message: noProvider }))
  )
})

const loadEmail = Effect.fnUntraced(function* (input: Prepared): Effect.fn.Return<string, HookRefused> {
  const row = yield* readRow(() =>
    input.adapter.findOne<unknown>({ model: "user", where: [{ field: "id", value: input.userId }] })
  )
  const email = O.flatMap(row, S.decodeUnknownOption(StoredEmail))
  return yield* Effect.fromOption(O.map(email, (stored) => stored.email)).pipe(
    Effect.mapError(() => HookRefused.make({ message: noMembership }))
  )
})

const requireMember = Effect.fnUntraced(function* (input: {
  readonly adapter: RowLookup
  readonly userId: string
  readonly organizationId: string
}): Effect.fn.Return<void, HookRefused> {
  const row = yield* readRow(() =>
    input.adapter.findOne<unknown>({
      model: "member",
      where: [
        { field: "userId", value: input.userId },
        { field: "organizationId", value: input.organizationId }
      ]
    })
  )
  const current = O.exists(O.flatMap(row, S.decodeUnknownOption(CurrentMember)), (member) => O.isNone(member.removedAt))
  if (!current) return yield* Effect.fail(HookRefused.make({ message: noMembership }))
})

const organizationForSignIn = Effect.fnUntraced(function* (input: Prepared): Effect.fn.Return<string, HookRefused> {
  const provider = yield* loadProvider(input)
  if (!O.contains(provider.domainVerified, true))
    return yield* Effect.fail(HookRefused.make({ message: domainUnverified }))
  const organizationId = yield* Effect.fromOption(provider.organizationId).pipe(
    Effect.mapError(() => HookRefused.make({ message: noMembership }))
  )
  const email = yield* loadEmail(input)
  if (!emailUsesProviderDomain(email, provider.domain)) {
    return yield* Effect.fail(HookRefused.make({ message: outsideDomain }))
  }
  yield* requireMember({ adapter: input.adapter, userId: input.userId, organizationId })
  return organizationId
})

/**
 * The session change for an SSO callback, or none when this request is not one. A callback that is SSO and is not
 * allowed fails instead of opening the person's earliest organization.
 *
 * @category constructors
 */
export const ssoSession = <Session extends { readonly userId: string }>(input: {
  readonly session: Session
  readonly context: unknown
}): Effect.Effect<O.Option<{ readonly data: Session & { readonly activeOrganizationId: string } }>, HookRefused> =>
  prepareSso({ context: input.context, userId: input.session.userId }).pipe(
    Effect.flatMap((prepared) =>
      O.match(prepared, {
        onNone: () => Effect.succeed(O.none()),
        onSome: (value) =>
          organizationForSignIn(value).pipe(
            Effect.map((activeOrganizationId) => O.some({ data: { ...input.session, activeOrganizationId } }))
          )
      })
    )
  )
