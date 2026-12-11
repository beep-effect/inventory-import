/**
 * On the deployed integration stage, the seeded reviewer renames Prairie through `/api/auth/organization/update`,
 * reads the new name back from `get-full-organization`, `organization/list` and `/api/v1/identity/session`, sees a
 * non-admin refused (`403`) while `/api/auth/organization/delete` stays closed (`404`), and restores Prairie's name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { decoded, holds, kept, refusalOf, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

const operator = "operator@inventory-trial.invalid"
const reviewerId = "usr_reviewer"
const prairieId = "org_prairie"
const northlineId = "org_northline"
const originalName = "Prairie"
const northlineName = "Northline"
const renamedName = "Prairie Updated"

/** An organization record returned by Better Auth's update or list endpoints. */
class OrganizationRecord extends S.Opaque<OrganizationRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The organization's identifier" })),
    name: S.String.pipe(S.annotateKey({ description: "The organization's name" }))
  }).pipe($I.annotate("OrganizationRecord", { description: "An organization returned by Better Auth" }))
) {}

export declare namespace OrganizationRecord {
  /**
   * The organization record as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
  }
}

/** A full organization payload with its linked members. */
class FullOrganization extends S.Opaque<FullOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The organization's identifier" })),
    name: S.String.pipe(S.annotateKey({ description: "The organization's name" })),
    members: S.Array(
      S.Struct({
        userId: S.String.pipe(S.annotateKey({ description: "The linked user's identifier" }))
      })
    ).pipe(S.annotateKey({ description: "The linked members belonging to the organization" }))
  }).pipe($I.annotate("FullOrganization", { description: "The full organization returned by Better Auth" }))
) {}

export declare namespace FullOrganization {
  /**
   * The full organization as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly members: ReadonlyArray<{ readonly userId: string }>
  }
}

/** A signed-in session state with an active organization, as far as this check reads it. */
class ReadySession extends S.Opaque<ReadySession, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("Ready").pipe(S.annotateKey({ description: "The session's settled state" })),
    actor: S.Struct({
      organizationId: S.String.pipe(S.annotateKey({ description: "The active organization's identifier" })),
      organizationName: S.String.pipe(S.annotateKey({ description: "The active organization's name" }))
    }).pipe(S.annotateKey({ description: "The active member for the current organization" }))
  }).pipe($I.annotate("ReadySession", { description: "The ready session state read from /api/v1/identity/session" }))
) {}

export declare namespace ReadySession {
  /**
   * The ready session state as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Ready"
    readonly actor: {
      readonly organizationId: string
      readonly organizationName: string
    }
  }
}

const OrganizationList = S.Array(OrganizationRecord)

/** Select an active organization for the held session cookies. */
const selectOrganization = Effect.fn("AuthTrialOrganization.selectOrganization")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly organizationId: string
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/set-active",
    status: 200,
    cookies: input.cookies,
    body: { organizationId: input.organizationId },
    what: input.what
  })
  return kept({ held: input.cookies, response })
})

/** Read `/api/v1/identity/session` as a settled Ready session. */
const readSession = Effect.fn("AuthTrialOrganization.readSession")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<ReadySession.Encoded, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/identity/session",
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  return yield* decoded({ response, schema: ReadySession, what: input.what })
})

/** Rename Prairie through `/api/auth/organization/update` and verify the echoed row. */
const renamePrairie = Effect.fn("AuthTrialOrganization.renamePrairie")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly name: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/update",
    status: 200,
    cookies: input.cookies,
    body: { organizationId: prairieId, data: { name: input.name } },
    what: input.what
  })
  const updated = yield* decoded({ response, schema: OrganizationRecord, what: input.what })
  yield* holds({
    ok: updated.id === prairieId && updated.name === input.name,
    message: `${input.what} did not echo the expected name.`
  })
})

/** Read Prairie back across `get-full-organization`, `organization/list` and `/api/v1/identity/session`. */
const verifyReadBack = Effect.fn("AuthTrialOrganization.verifyReadBack")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly expectedName: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const full = yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/auth/organization/get-full-organization?organizationId=${prairieId}`,
    status: 200,
    cookies: input.cookies,
    what: "Reading the full organization"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: FullOrganization, what: "The full organization" })))
  yield* holds({
    ok:
      full.id === prairieId &&
      full.name === input.expectedName &&
      A.some(full.members, (member) => member.userId === reviewerId),
    message: "Reading the full organization did not reflect the updated name and reviewer membership."
  })

  const listed = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/organization/list",
    status: 200,
    cookies: input.cookies,
    what: "Listing organizations"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: OrganizationList, what: "The organization list" })))
  const hasPrairie = A.some(listed, (org) => org.id === prairieId && org.name === input.expectedName)
  const hasNorthline = A.some(listed, (org) => org.id === northlineId && org.name === northlineName)
  yield* holds({
    ok: hasPrairie && hasNorthline,
    message: "Listing organizations did not return updated Prairie alongside Northline."
  })

  const session = yield* readSession({
    origin: input.origin,
    cookies: input.cookies,
    what: "The reviewer's session after renaming Prairie"
  })
  yield* holds({
    ok: session.actor.organizationId === prairieId && session.actor.organizationName === input.expectedName,
    message: "Reading /api/v1/identity/session did not return the updated Prairie name."
  })
})

/** Verify a non-admin impersonated session as Dana is refused with 403 when updating Northline. */
const verifyNonAdminRefusal = Effect.fn("AuthTrialOrganization.verifyNonAdminRefusal")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const operatorCookies = yield* signIn({
    origin: input.origin,
    email: operator,
    password: input.operatorPassword,
    what: "The operator's sign-in"
  })
  const impersonated = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/impersonate-user",
    status: 200,
    cookies: operatorCookies,
    body: { userId: "usr_dana" },
    what: "Opening Dana's impersonated session"
  })
  const asDana = kept({ held: operatorCookies, response: impersonated })
  const danaOnNorthline = yield* selectOrganization({
    origin: input.origin,
    cookies: asDana,
    organizationId: northlineId,
    what: "Selecting Northline as Dana"
  })
  const refused = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/update",
    status: 403,
    cookies: danaOnNorthline,
    body: { organizationId: northlineId, data: { name: "Northline Refused" } },
    what: "A non-admin update to Northline"
  })
  const refusal = yield* refusalOf({ response: refused, what: "A non-admin update to Northline" })
  yield* holds({
    ok: refusal.code === "YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION",
    message: "The non-admin organization update returned an unexpected refusal code."
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/stop-impersonating",
    status: 200,
    cookies: danaOnNorthline,
    body: {},
    what: "Stopping Dana's impersonation"
  })
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")
  const signedIn = yield* signIn({
    origin,
    email: reviewer,
    password: reviewerPassword,
    what: "The reviewer's sign-in"
  })
  const cookies = yield* selectOrganization({
    origin,
    cookies: signedIn,
    organizationId: prairieId,
    what: "Selecting Prairie as reviewer"
  })
  const before = yield* readSession({
    origin,
    cookies,
    what: "The reviewer's session before renaming Prairie"
  })
  yield* holds({
    ok: before.actor.organizationId === prairieId && before.actor.organizationName === originalName,
    message: "Prairie did not start with its expected name."
  })

  yield* renamePrairie({ origin, cookies, name: renamedName, what: "Renaming Prairie" })
  yield* verifyReadBack({ origin, cookies, expectedName: renamedName })
  yield* Console.log(
    "Renamed Prairie to Prairie Updated and read it back via get-full-organization, organization/list and /api/v1/identity/session."
  )

  yield* verifyNonAdminRefusal({ origin, operatorPassword })
  yield* Console.log(
    "Refused a non-admin rename of Northline as Dana (HTTP 403 YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION)."
  )

  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/organization/delete",
    status: 404,
    cookies,
    body: { organizationId: prairieId },
    what: "Deleting Prairie"
  })
  yield* Console.log("The organization delete route stayed closed to the reviewer (HTTP 404).")

  yield* renamePrairie({ origin, cookies, name: originalName, what: "Restoring Prairie" })
  const restored = yield* readSession({
    origin,
    cookies,
    what: "The reviewer's session after restoring Prairie"
  })
  yield* holds({
    ok: restored.actor.organizationId === prairieId && restored.actor.organizationName === originalName,
    message: "Prairie's restored name did not read back in /api/v1/identity/session."
  })
  yield* Console.log("Restored Prairie and verified the restored name in /api/v1/identity/session.")
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Rename Prairie, read it back across Better Auth and session endpoints, verify non-admin refusal and closed delete,
 * and restore Prairie's original name on the deployed integration stage.
 *
 * @category commands
 */
export const authTrialOrganizationCommand = Command.make("trial-organization", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 10's organization update and closed delete on the integration stage"),
  example({ does: "Renames Prairie, reads it back, refuses a non-admin and keeps delete closed" })
)
