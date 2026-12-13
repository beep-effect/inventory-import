/**
 * On the deployed integration stage, on its seeded accounts only: an organization admin who is not a named
 * operator is refused, unserved admin routes stay closed, self-actions are refused, banning revokes active sessions
 * and blocks sign-in until unbanned, impersonation of a person is marked for at most an hour with password,
 * membership, team and defined-role guardrails on both Better Auth and the People API, import actions written
 * during impersonation record the operator beside the actor on `/api/v1/activity`, and ending impersonation
 * returns the operator's own session.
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
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { closedOperatorPaths } from "@inventory/access-host/Operators"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { TrialImportView, pressImport, pressOf, sendWhileConflict, stageTemporaryImport } from "./TrialImport.task.ts"
import {
  decoded,
  exchange,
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
  S.TaggedStruct("Forbidden", {
    detail: S.TaggedStruct("OperatorMembership", {}).pipe(
      S.annotateKey({ description: "The OperatorMembership refusal reason" })
    )
  }).pipe($I.annotate("OperatorMembershipRefusal", { description: "A People API 403 Forbidden envelope" }))
) {}

class OperatorTrialActivity extends S.Opaque<OperatorTrialActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    actorId: S.String,
    actorName: S.String,
    action: S.String,
    operator: S.OptionFromOptionalNullOr(S.String)
  }).pipe(
    $I.annotate("OperatorTrialActivity", { description: "An activity row returned by the Inventory activity API" })
  )
) {}

const TrialActivities = S.Array(OperatorTrialActivity)
const NullBody = S.Null

const allTrue = (checks: ReadonlyArray<boolean>): boolean => A.every(checks, Boolean)

const isAttributedAction = (input: { readonly entry: OperatorTrialActivity; readonly action: string }): boolean =>
  allTrue([
    input.entry.actorId === "mem_reviewer",
    input.entry.actorName === "Trial reviewer",
    input.entry.action === input.action,
    O.exists(input.entry.operator, (name) => name === "Trial operator")
  ])

const hasAttributedAction = (input: {
  readonly entries: ReadonlyArray<OperatorTrialActivity>
  readonly action: string
}): boolean => A.some(input.entries, (entry) => isAttributedAction({ entry, action: input.action }))

const waitForAttributedActivity = Effect.fn("AuthTrialOperators.waitForAttributedActivity")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly actions: ReadonlyArray<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const read = send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/activity",
    status: 200,
    cookies: input.cookies,
    what: "Reading Prairie activity after import actions while impersonating"
  }).pipe(
    Effect.flatMap((response) =>
      decoded({
        response,
        schema: TrialActivities,
        what: "Reading Prairie activity after import actions while impersonating"
      })
    )
  )
  const entries = yield* read.pipe(
    Effect.repeat({
      schedule: Schedule.spaced("1 second"),
      times: 20,
      until: (rows) => A.every(input.actions, (action) => hasAttributedAction({ entries: rows, action }))
    })
  )
  const missing = A.filter(input.actions, (action) => !hasAttributedAction({ entries, action }))
  yield* holds({
    ok: A.isReadonlyArrayEmpty(missing),
    message: `Prairie activity did not name Trial operator beside Trial reviewer for: ${A.join(missing, ", ")}.`
  })
})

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
      }).pipe(Effect.ignore({ log: "Warn", message: "Could not unban Northline member during cleanup" }))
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

/** Start impersonation as Trial reviewer, assert the marked 1-hour session, and select Prairie. */
const verifyImpersonationStarted = Effect.fn("AuthTrialOperators.verifyImpersonationStarted")(function* (input: {
  readonly origin: string
  readonly own: Cookies.Cookies
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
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
    ok: allTrue([
      opened.user.id === "usr_reviewer",
      opened.session.userId === "usr_reviewer",
      O.exists(opened.session.impersonatedBy, (by) => by === "usr_operator"),
      O.exists(opened.session.impersonatorName, (name) => name === "Trial operator"),
      impersonationMillis > 55 * 60 * 1000,
      impersonationMillis <= 60 * 60 * 1000 + 5_000
    ]),
    message: "The impersonated session did not record the operator or the one-hour expiry bound."
  })
  return yield* selectOrganization({
    origin: input.origin,
    cookies: asReviewer,
    organizationId: prairieId,
    what: "Selecting Prairie while impersonating Trial reviewer"
  })
})

/** Verify nested impersonation, password, membership, team and defined-role guardrails while impersonating. */
const verifyImpersonationGuardrails = Effect.fn("AuthTrialOperators.verifyImpersonationGuardrails")(function* (input: {
  readonly origin: string
  readonly asReviewerPrairie: Cookies.Cookies
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* expectRefusals({
    origin: input.origin,
    cookies: input.asReviewerPrairie,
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
      },
      {
        path: "/api/auth/organization/create-team",
        body: { name: "Refused operator team", organizationId: prairieId },
        status: 403,
        code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP",
        what: "Creating a team on Better Auth while impersonating an admin"
      },
      {
        path: "/api/auth/organization/create-role",
        body: {
          organizationId: prairieId,
          role: "operator-refused-role",
          permission: { organization: ["update"], member: [], invitation: [], team: [], ac: [] },
          additionalFields: { base: "admin" }
        },
        status: 403,
        code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP",
        what: "Creating a defined role on Better Auth while impersonating an admin"
      }
    ]
  })

  const peopleRefusalChecks: ReadonlyArray<{
    readonly path: string
    readonly body: unknown
    readonly what: string
  }> = [
    {
      path: "/api/v1/people/mem_dana/role",
      body: { role: "viewer" },
      what: "Changing membership on People API while impersonating an admin"
    },
    {
      path: "/api/v1/people/teams",
      body: { name: "Refused operator team" },
      what: "Creating a team on People API while impersonating an admin"
    },
    {
      path: "/api/v1/people/roles",
      body: {
        name: "operator-refused-role",
        base: "admin",
        permissions: { organization: [], member: [], invitation: [], team: ["create"], ac: [] }
      },
      what: "Defining a role on People API while impersonating an admin"
    }
  ]

  for (const check of peopleRefusalChecks) {
    const response = yield* send({
      origin: input.origin,
      method: "POST",
      path: check.path,
      status: 403,
      cookies: input.asReviewerPrairie,
      body: check.body,
      what: check.what
    })
    const refusal = yield* decoded({
      response,
      schema: OperatorMembershipRefusal,
      what: check.what
    })
    yield* holds({
      ok: refusal.detail._tag === "OperatorMembership",
      message: `${check.what} failed with ${refusal.detail._tag} instead of OperatorMembership.`
    })
  }
})

/** Verify Prairie upload, confirm, take-back, reopen, and remove while impersonating attribute the operator, then stop. */
const verifyImpersonatedActivityAndStop = Effect.fn("AuthTrialOperators.verifyImpersonatedActivityAndStop")(
  function* (input: {
    readonly origin: string
    readonly asReviewerPrairie: Cookies.Cookies
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    const { uploadId, finished } = yield* stageTemporaryImport({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      keyPrefix: "operator-audit",
      fileName: "operator-audit.csv",
      startWhat: "Starting a temporary Prairie upload while impersonating an admin",
      chunkWhat: "Uploading a temporary Prairie chunk while impersonating an admin",
      finishWhat: "Finishing the temporary Prairie upload while impersonating an admin",
      discardWhat: "Discarding the temporary Prairie upload"
    })
    const stagedPress = yield* pressOf({
      view: finished.success,
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      uploadId,
      what: "Finishing the temporary Prairie upload while impersonating an admin"
    })

    const commitResponse = yield* send({
      origin: input.origin,
      method: "POST",
      path: `/api/v1/imports/${uploadId}/commit`,
      status: 200,
      cookies: input.asReviewerPrairie,
      body: {
        commandId: SecureRandom.uuidV4Unsafe(),
        seen: stagedPress.seen,
        shown: stagedPress.shown,
        revision: finished.success.revision,
        madeOn: {},
        set: {},
        clear: []
      },
      what: "Confirming the temporary Prairie import while impersonating an admin"
    })
    const confirmed = yield* decoded({
      response: commitResponse,
      schema: TrialImportView,
      what: "Confirming the temporary Prairie import while impersonating an admin"
    })
    const confirmedPress = yield* pressOf({
      view: confirmed,
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      uploadId,
      what: "Confirming the temporary Prairie import while impersonating an admin"
    })

    yield* waitForAttributedActivity({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      actions: ["UploadedAFile", "ImportedItems"]
    })

    yield* pressImport({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      uploadId,
      method: "POST",
      pathSuffix: "/take-back",
      initialSeen: confirmedPress.seen,
      commandId: SecureRandom.uuidV4Unsafe(),
      status: 200,
      what: "Taking back the temporary Prairie import while impersonating an admin"
    })

    const reopenedResponse = yield* sendWhileConflict({
      attempt: exchange({
        origin: input.origin,
        method: "POST",
        path: `/api/v1/imports/${uploadId}/reopen`,
        cookies: input.asReviewerPrairie,
        what: "Reopening the temporary Prairie import while impersonating an admin"
      }),
      status: 200,
      what: "Reopening the temporary Prairie import while impersonating an admin"
    })
    const reopened = yield* decoded({
      response: reopenedResponse,
      schema: TrialImportView,
      what: "Reopening the temporary Prairie import while impersonating an admin"
    })
    const reopenedPress = yield* pressOf({
      view: reopened,
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      uploadId,
      what: "Reopening the temporary Prairie import while impersonating an admin"
    })

    yield* pressImport({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      uploadId,
      method: "DELETE",
      pathSuffix: "",
      initialSeen: reopenedPress.seen,
      commandId: SecureRandom.uuidV4Unsafe(),
      status: 204,
      what: "Removing the temporary Prairie import while impersonating an admin"
    })

    yield* waitForAttributedActivity({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
      actions: ["UploadedAFile", "TookBackAnImport", "ReopenedAnImport", "RemovedAnImport"]
    })

    const returned = yield* stopImpersonating({
      origin: input.origin,
      cookies: input.asReviewerPrairie,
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
      ok: allTrue([
        back.user.id === "usr_operator",
        O.isNone(back.session.impersonatedBy),
        O.isNone(back.session.impersonatorName)
      ]),
      message: "Ending the sign-in as Trial reviewer did not return the operator cleanly."
    })
  }
)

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
  const asReviewerPrairie = yield* verifyImpersonationStarted({ origin, own })
  yield* verifyImpersonationGuardrails({ origin, asReviewerPrairie, reviewerPassword })
  yield* verifyImpersonatedActivityAndStop({ origin, asReviewerPrairie })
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
