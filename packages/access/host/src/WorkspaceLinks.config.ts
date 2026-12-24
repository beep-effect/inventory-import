/**
 * {@link workspaceLinks} serves personal demo invitations and return sign-in on the site's own Better Auth handler.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import { APIError, createAuthEndpoint, getAuthoritativeSessionFromCtx } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"

import { hook } from "@beep/better-auth/Hooks"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { AccountOnlySession, DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { DemoFoundingShape, DemoInvitationsShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { requireOperator } from "./Operators.config.ts"
import { VerifiedFlag } from "./internal/authRead.ts"
import { namesOperator } from "./internal/operatorEmail.ts"

/**
 * Capabilities supplied to {@link workspaceLinks} for invitations ({@link DemoInvitationsShape}) and founding
 * ({@link DemoFoundingShape}) on a site that is configured to send review mail.
 *
 * @category models
 */
export interface WorkspaceLinks {
  readonly site: URL
  readonly invitations: DemoInvitationsShape
  readonly founding: DemoFoundingShape
  readonly allows: (email: AccountEmail) => boolean
}

const refused = () =>
  APIError.from("BAD_REQUEST", {
    code: "DEMO_LINK_REFUSED",
    message: "That invitation or sign-in link is unavailable. Request a fresh link."
  })

const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "DEMO_LINK_UNAVAILABLE",
    message: "The demo could not open. Try requesting a new link in a minute."
  })

const publicFailure = (cause: unknown) => (DemoEntryRefused.is(cause) ? refused() : unavailable())

const signedOut = Effect.fn("DemoLinks.signedOut")(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, APIError> {
  const session = yield* Effect.tryPromise({
    try: () => getAuthoritativeSessionFromCtx(ctx),
    catch: unavailable
  }).pipe(Effect.map(O.fromNullOr))
  if (O.isSome(session))
    return yield* Effect.fail(
      APIError.from("CONFLICT", { code: "DEMO_ACCOUNT_OPEN", message: "Sign out before opening this link." })
    )
})

const openSession = Effect.fn("DemoLinks.openSession")(function* (input: {
  readonly ctx: GenericEndpointContext
  readonly userId: UserId
  readonly grant: O.Option<DemoGrant>
  readonly links: WorkspaceLinks
  readonly eligible: (email: AccountEmail) => boolean
}): Effect.fn.Return<void, APIError> {
  const { ctx, userId, grant, links, eligible } = input
  const adapter = ctx.context.internalAdapter
  const account = yield* Effect.tryPromise({
    try: () => adapter.findUserById(userId),
    catch: unavailable
  }).pipe(Effect.map(O.fromNullishOr))
  if (O.isNone(account)) return yield* Effect.fail(refused())
  const user = account.value
  if (!O.exists(VerifiedFlag.decodeUnknownOption(user.emailVerified), identity)) return yield* Effect.fail(refused())
  if (!O.exists(AccountEmail.decodeOption(user.email), eligible)) return yield* Effect.fail(refused())

  // The model rereads the completed claim. Never issue a cookie before the membership is available.
  if (O.isSome(grant)) yield* links.founding.found(grant.value).pipe(Effect.mapError(publicFailure))
  const selection = O.isSome(grant) ? { activeOrganizationId: DemoGrant.workspace(grant.value).organizationId } : {}
  const session = yield* Effect.tryPromise({
    try: () => adapter.createSession(user.id, false, selection, true),
    catch: unavailable
  })
  yield* Effect.tryPromise({ try: () => setSessionCookie(ctx, { session, user }), catch: unavailable })
})

const addressBody = S.toStandardSchemaV1(DemoMailbox)
const linkBody = S.toStandardSchemaV1(DemoEntry)

/**
 * The {@link AuthPluginDeclaration} uses {@link WorkspaceLinks} to serve {@link demoPaths}. Issue and revoke verify the
 * operator with {@link requireOperator}. A reviewer can spend only a proof delivered to the bound address. Opening the
 * email's page is inert, including for mail scanners.
 *
 * @category constructors
 */
export const workspaceLinks = ({
  links,
  operators
}: {
  readonly links: WorkspaceLinks
  readonly operators: ReadonlyArray<string>
}): AuthPluginDeclaration => {
  const eligible = (email: AccountEmail) => links.allows(email) && !namesOperator(operators, Redacted.value(email))
  const fromSite = (ctx: GenericEndpointContext) =>
    O.fromUndefinedOr(ctx.request).pipe(
      O.filter((request) => request.headers.get("origin") === links.site.origin),
      Effect.fromOption,
      Effect.mapError(() => APIError.fromStatus("FORBIDDEN"))
    )
  const operator = Effect.fn("DemoLinks.operator")(function* (
    ctx: GenericEndpointContext
  ): Effect.fn.Return<UserId, APIError> {
    yield* fromSite(ctx)
    const actor = yield* requireOperator({ operators, ctx })
    return yield* UserId.decodeEffect(actor.user.id).pipe(Effect.mapError(unavailable))
  })

  const issueDemo = createAuthEndpoint(
    demoPaths.issue,
    { method: "POST", body: addressBody, metadata: { noStore: true } },
    Effect.fn("DemoLinks.issue")(function* (ctx): Effect.fn.Return<{ readonly status: boolean }, APIError> {
      const issuerId = yield* operator(ctx)
      const email = ctx.body.email
      if (!eligible(email)) return yield* Effect.fail(refused())
      yield* links.invitations.issue({ email, issuerId }).pipe(Effect.mapError(publicFailure))
      return { status: true }
    }, hook)
  )
  const revokeDemo = createAuthEndpoint(
    demoPaths.revoke,
    { method: "POST", body: addressBody, metadata: { noStore: true } },
    Effect.fn("DemoLinks.revoke")(function* (ctx): Effect.fn.Return<{ readonly status: boolean }, APIError> {
      yield* operator(ctx)
      yield* links.invitations.revoke(ctx.body.email).pipe(Effect.mapError(publicFailure))
      return { status: true }
    }, hook)
  )
  const requestDemo = createAuthEndpoint(
    demoPaths.request,
    { method: "POST", body: addressBody, metadata: { noStore: true } },
    Effect.fn("DemoLinks.request")(function* (ctx): Effect.fn.Return<{ readonly status: boolean }, APIError> {
      yield* fromSite(ctx)
      if (eligible(ctx.body.email))
        yield* links.invitations
          .request(ctx.body.email)
          .pipe(Effect.catch(() => Effect.logWarning("Could not send a demo sign-in email.")))
      return { status: true }
    }, hook)
  )
  const redeemDemo = createAuthEndpoint(
    demoPaths.redeem,
    { method: "POST", body: linkBody, metadata: { noStore: true } },
    Effect.fn("DemoLinks.redeem")(function* (ctx): Effect.fn.Return<DemoSession | AccountOnlySession, APIError> {
      yield* fromSite(ctx)
      yield* signedOut(ctx)
      const account = yield* links.invitations.redeemAccount(ctx.body.ticket).pipe(Effect.mapError(publicFailure))
      if (O.isSome(account)) {
        yield* openSession({ ctx, userId: account.value, grant: O.none(), links, eligible })
        return AccountOnlySession.make({ accountOnly: true })
      }
      const { grant, firstUse } = yield* links.invitations.redeem(ctx.body.ticket).pipe(Effect.mapError(publicFailure))
      yield* links.invitations
        .withWorkspace({
          grant,
          run: openSession({ ctx, userId: grant.userId, grant: O.some(grant), links, eligible })
        })
        .pipe(
          Effect.catchTags({
            DemoEntryRefused: () => Effect.fail(refused()),
            StorageUnavailable: () => Effect.fail(unavailable())
          })
        )
      const { memberId, organizationId } = DemoGrant.workspace(grant)
      return DemoSession.make({ firstUse, member: Member.key({ id: memberId, organizationId }) })
    }, hook)
  )

  return {
    id: "demo-workspaces",
    stores: PluginStores.Enum.Both,
    disabledPaths: [],
    plugins: [{ id: "demo-workspaces", endpoints: { issueDemo, revokeDemo, requestDemo, redeemDemo } }]
  }
}
