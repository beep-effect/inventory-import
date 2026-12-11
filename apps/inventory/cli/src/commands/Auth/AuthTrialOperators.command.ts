/**
 * On the deployed integration stage, on its seeded accounts only: an organization admin who is not a named
 * operator is refused, unserved admin routes stay closed, self-actions are refused, banning revokes active sessions
 * and blocks sign-in until unbanned, impersonation of a person is marked for at most an hour with password and
 * membership guardrails on both Better Auth and the People API, team audit lines name the operator beside the actor,
 * and ending impersonation returns the operator's own session.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { closedOperatorPaths } from "@inventory/access-host/Operators"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  decoded,
  holds,
  kept,
  northlineOnly,
  operator,
  prairieId,
  refusalOf,
  reviewer,
  selectOrganization,
  send,
  signIn,
  stopImpersonating,
  trialOrigin
} from "./TrialSite.task.ts"

/** The session a cookie opens, as far as this check reads it. */
class Opened extends S.Opaque<Opened, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.Struct({
      userId: S.String,
      impersonatedBy: S.OptionFromOptionalNullOr(S.String),
      impersonatorName: S.OptionFromOptionalNullOr(S.String),
      createdAt: S.DateTimeUtcFromString,
      expiresAt: S.DateTimeUtcFromString
    }).pipe(S.annotateKey({ description: "The session the cookie opens" })),
    user: S.Struct({ id: S.String }).pipe(S.annotateKey({ description: "Whom the session signs in" }))
  }).pipe($I.annotate("Opened", { description: "The session a cookie on the stage opens" }))
) {}

export declare namespace Opened {
  /**
   * The session as Better Auth answers it.
   *
   * @category models
   */
  export interface Encoded {
    readonly session: {
      readonly userId: string
      readonly impersonatedBy?: string | null | undefined
      readonly impersonatorName?: string | null | undefined
      readonly createdAt: string
      readonly expiresAt: string
    }
    readonly user: { readonly id: string }
  }
}

class OperatorMembershipRefusal extends S.Opaque<OperatorMembershipRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    _tag: S.Literal("Forbidden"),
    detail: S.Struct({ _tag: S.String }).pipe(
      S.annotateKey({ description: "The tagged reason the role write was refused" })
    )
  }).pipe($I.annotate("OperatorMembershipRefusal", { description: "A People API 403 Forbidden envelope" }))
) {}

class TrialTeam extends S.Opaque<TrialTeam, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String
  }).pipe($I.annotate("TrialTeam", { description: "A team returned by the Inventory people API" }))
) {}

class TrialActivity extends S.Opaque<TrialActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    actorId: S.String,
    actorName: S.String,
    action: S.String,
    operator: S.OptionFromOptionalNullOr(S.String)
  }).pipe($I.annotate("TrialActivity", { description: "An activity row returned by the Inventory activity API" }))
) {}

const TrialActivities = S.Array(TrialActivity)
const NullBody = S.Null

/** One Better Auth POST route expected to answer with a status and refusal code. */
interface ExpectedRefusal {
  readonly path: string
  readonly body: unknown
  readonly status: number
  readonly code: string
  readonly what: string
  readonly challenge?: boolean
}

const expectRefusals = Effect.fn("AuthTrialOperators.expectRefusals")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly checks: ReadonlyArray<ExpectedRefusal>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  for (const check of input.checks) {
    const response = yield* send({
      origin: input.origin,
      method: "POST",
      path: check.path,
      status: check.status,
      cookies: input.cookies,
      body: check.body,
      challenge: check.challenge === true,
      what: check.what
    })
    const refusal = yield* refusalOf({ response, what: check.what })
    yield* holds({
      ok: refusal.code === check.code,
      message: `${check.what} returned ${refusal.code} instead of ${check.code}.`
    })
  }
})

/** Verify a non-operator organization admin is refused across operator routes. */
const verifyOrgAdminRefused = Effect.fn("AuthTrialOperators.verifyOrgAdminRefused")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const admin = yield* signIn({
    origin: input.origin,
    email: reviewer,
    password: input.reviewerPassword,
    what: "The admin's sign-in"
  })
  yield* expectRefusals({
    origin: input.origin,
    cookies: admin,
    checks: [
      {
        path: "/api/auth/admin/impersonate-user",
        body: { userId: "usr_dana" },
        status: 403,
        code: "OPERATOR_FORBIDDEN",
        what: "An organization admin's sign-in as Dana"
      },
      {
        path: "/api/auth/admin/ban-user",
        body: { userId: "usr_northline_only", banReason: "Unauthorized admin ban" },
        status: 403,
        code: "OPERATOR_FORBIDDEN",
        what: "An organization admin's ban"
      },
      {
        path: "/api/auth/admin/revoke-user-sessions",
        body: { userId: "usr_northline_only" },
        status: 403,
        code: "OPERATOR_FORBIDDEN",
        what: "An organization admin's session revocation"
      }
    ]
  })
  yield* Console.log("An organization admin who is not a named operator was refused (HTTP 403 OPERATOR_FORBIDDEN).")
})

/** Verify closed admin routes return 404 and self-ban / self-impersonate are refused for the named operator. */
const verifyClosedAndSelfRefusals = Effect.fn("AuthTrialOperators.verifyClosedAndSelfRefusals")(function* (input: {
  readonly origin: string
  readonly own: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  for (const path of closedOperatorPaths) {
    yield* send({
      origin: input.origin,
      method: "POST",
      path: `/api/auth${path}`,
      status: 404,
      cookies: input.own,
      body: { userId: "usr_dana" },
      what: `Closed operator route ${path}`
    })
  }
  yield* expectRefusals({
    origin: input.origin,
    cookies: input.own,
    checks: [
      {
        path: "/api/auth/admin/ban-user",
        body: { userId: "usr_operator" },
        status: 400,
        code: "OPERATOR_FORBIDDEN",
        what: "An operator banning their own account"
      },
      {
        path: "/api/auth/admin/impersonate-user",
        body: { userId: "usr_operator" },
        status: 403,
        code: "OPERATOR_FORBIDDEN",
        what: "An operator impersonating their own account"
      }
    ]
  })
})

/** Verify session revocation, ban refusal on get-session and email sign-in, and unban restoration. */
const verifyBanAndSessionRevocation = Effect.fn("AuthTrialOperators.verifyBanAndSessionRevocation")(function* (input: {
  readonly origin: string
  readonly own: Cookies.Cookies
  readonly northlinePassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const northlineSession = yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member sign-in before revocation"
  })
  const beforeRevokeResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: northlineSession,
    what: "Northline member session before revocation"
  })
  const beforeRevoke = yield* decoded({
    response: beforeRevokeResponse,
    schema: Opened,
    what: "Northline member session before revocation"
  })
  yield* holds({
    ok: beforeRevoke.user.id === "usr_northline_only",
    message: "Northline member sign-in did not open usr_northline_only."
  })

  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/revoke-user-sessions",
    status: 200,
    cookies: input.own,
    body: { userId: "usr_northline_only" },
    what: "Revoking Northline member sessions"
  })
  const afterRevokeResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: northlineSession,
    what: "Northline member session after revocation"
  })
  yield* decoded({
    response: afterRevokeResponse,
    schema: NullBody,
    what: "Revoking Northline member sessions did not clear their active session"
  })

  const northlineBeforeBan = yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member sign-in before ban"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/ban-user",
    status: 200,
    cookies: input.own,
    body: { userId: "usr_northline_only", banReason: "Integration check" },
    what: "Banning Northline member"
  })
  yield* Effect.gen(function* () {
    const afterBanResponse = yield* send({
      origin: input.origin,
      method: "GET",
      path: "/api/auth/get-session",
      status: 200,
      cookies: northlineBeforeBan,
      what: "Northline member session after ban"
    })
    yield* decoded({
      response: afterBanResponse,
      schema: NullBody,
      what: "Banning Northline member did not revoke their active session"
    })
    yield* expectRefusals({
      origin: input.origin,
      cookies: Cookies.empty,
      checks: [
        {
          path: "/api/auth/sign-in/email",
          body: { email: northlineOnly, password: Redacted.value(input.northlinePassword) },
          status: 403,
          code: "BANNED_USER",
          challenge: true,
          what: "Signing in as a banned account"
        }
      ]
    })
  }).pipe(
    Effect.onError(() =>
      send({
        origin: input.origin,
        method: "POST",
        path: "/api/auth/admin/unban-user",
        status: 200,
        cookies: input.own,
        body: { userId: "usr_northline_only" },
        what: "Cleaning up Northline member ban"
      }).pipe(Effect.ignore)
    )
  )

  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/unban-user",
    status: 200,
    cookies: input.own,
    body: { userId: "usr_northline_only" },
    what: "Unbanning Northline member"
  })
  yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member sign-in after unban"
  })
})

/** Verify marked 1-hour impersonation, password and membership guardrails, team audit attribution, and stop. */
const verifyImpersonationAndAudit = Effect.fn("AuthTrialOperators.verifyImpersonationAndAudit")(function* (input: {
  readonly origin: string
  readonly own: Cookies.Cookies
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const started = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/impersonate-user",
    status: 200,
    cookies: input.own,
    body: { userId: "usr_reviewer" },
    what: "The operator's sign-in as Trial reviewer"
  })
  const asReviewer = kept({ held: input.own, response: started })
  const openedResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: asReviewer,
    what: "The session opened as Trial reviewer"
  })
  const opened = yield* decoded({
    response: openedResponse,
    schema: Opened,
    what: "The session opened as Trial reviewer"
  })
  const impersonationMillis = pipe(
    DateTime.distance(opened.session.createdAt, opened.session.expiresAt),
    Duration.toMillis
  )
  yield* holds({
    ok:
      opened.user.id === "usr_reviewer" &&
      opened.session.userId === "usr_reviewer" &&
      O.exists(opened.session.impersonatedBy, (by) => by === "usr_operator") &&
      O.exists(opened.session.impersonatorName, (name) => name === "Trial operator") &&
      impersonationMillis > 55 * 60 * 1000 &&
      impersonationMillis <= 60 * 60 * 1000 + 5_000,
    message: "The impersonated session did not record the operator or the one-hour expiry bound."
  })

  const asReviewerPrairie = yield* selectOrganization({
    origin: input.origin,
    cookies: asReviewer,
    organizationId: prairieId,
    what: "Selecting Prairie while impersonating Trial reviewer"
  })
  yield* expectRefusals({
    origin: input.origin,
    cookies: asReviewerPrairie,
    checks: [
      {
        path: "/api/auth/admin/impersonate-user",
        body: { userId: "usr_dana" },
        status: 403,
        code: "OPERATOR_FORBIDDEN",
        what: "Nested impersonation while signed in as a person"
      },
      {
        path: "/api/auth/change-password",
        body: {
          currentPassword: Redacted.value(input.reviewerPassword),
          newPassword: "AnotherLongPassword123!"
        },
        status: 403,
        code: "OPERATOR_CANNOT_SET_PASSWORD",
        what: "Changing password while impersonating a person"
      },
      {
        path: "/api/auth/organization/update-member-role",
        body: { memberId: "mem_dana", role: "viewer" },
        status: 403,
        code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP",
        what: "Changing membership on Better Auth while impersonating an admin"
      },
      {
        path: "/api/auth/organization/invite-member",
        body: { email: "nobody@inventory-trial.invalid", role: "viewer", organizationId: prairieId },
        status: 403,
        code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP",
        what: "Inviting a member on Better Auth while impersonating an admin"
      }
    ]
  })

  const peopleRoleResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/mem_dana/role",
    status: 403,
    cookies: asReviewerPrairie,
    body: { role: "viewer" },
    what: "Changing membership on People API while impersonating an admin"
  })
  const peopleRefusal = yield* decoded({
    response: peopleRoleResponse,
    schema: OperatorMembershipRefusal,
    what: "Changing membership on People API while impersonating an admin"
  })
  yield* holds({
    ok: peopleRefusal.detail._tag === "OperatorMembership",
    message: `People API refused role change with ${peopleRefusal.detail._tag} instead of OperatorMembership.`
  })

  const createdTeamResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/teams",
    status: 200,
    cookies: asReviewerPrairie,
    body: { name: "Operator audit team" },
    what: "Creating a temporary Prairie team while impersonating an admin"
  })
  const createdTeam = yield* decoded({
    response: createdTeamResponse,
    schema: TrialTeam,
    what: "Creating a temporary Prairie team while impersonating an admin"
  })
  yield* send({
    origin: input.origin,
    method: "DELETE",
    path: `/api/v1/people/teams/${createdTeam.id}`,
    status: 204,
    cookies: asReviewerPrairie,
    what: "Deleting the temporary Prairie team while impersonating an admin"
  })

  const activityResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/activity",
    status: 200,
    cookies: asReviewerPrairie,
    what: "Reading Prairie activity after team actions while impersonating"
  })
  const entries = yield* decoded({
    response: activityResponse,
    schema: TrialActivities,
    what: "Reading Prairie activity after team actions while impersonating"
  })
  yield* holds({
    ok: A.some(
      entries,
      (entry) =>
        entry.actorId === "mem_reviewer" &&
        entry.actorName === "Trial reviewer" &&
        (entry.action === "CreatedTeam" || entry.action === "DeletedTeam") &&
        O.exists(entry.operator, (name) => name === "Trial operator")
    ),
    message: "Prairie activity did not name Trial operator beside Trial reviewer."
  })

  const returned = yield* stopImpersonating({
    origin: input.origin,
    cookies: asReviewerPrairie,
    what: "Ending the sign-in as Trial reviewer"
  })
  const backResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: returned,
    what: "The operator's own session after"
  })
  const back = yield* decoded({
    response: backResponse,
    schema: Opened,
    what: "The operator's own session"
  })
  yield* holds({
    ok:
      back.user.id === "usr_operator" &&
      O.isNone(back.session.impersonatedBy) &&
      O.isNone(back.session.impersonatorName),
    message: "Ending the sign-in as Trial reviewer did not return the operator cleanly."
  })
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")
  const northlinePassword = yield* Config.Redacted("AUTH_INTEGRATION_NORTHLINE_PASSWORD")

  yield* verifyOrgAdminRefused({ origin, reviewerPassword })
  const own = yield* signIn({
    origin,
    email: operator,
    password: operatorPassword,
    what: "The operator's sign-in"
  })
  yield* verifyClosedAndSelfRefusals({ origin, own })
  yield* verifyBanAndSessionRevocation({ origin, own, northlinePassword })
  yield* verifyImpersonationAndAudit({ origin, own, reviewerPassword })
  yield* Console.log(
    "Verified operator refusals, closed admin routes, session revocation, ban/unban, marked 1-hour impersonation guardrails, and activity attribution."
  )
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Refuse an organization admin's sign-in as a person and record the named operator's on the deployed stage.
 *
 * @category commands
 */
export const authTrialOperatorsCommand = Command.make("trial-operators", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 12's admin rows on the integration stage's seeded accounts"),
  example({ does: "Refuses an organization admin and records the named operator's sign-in as Dana" })
)
