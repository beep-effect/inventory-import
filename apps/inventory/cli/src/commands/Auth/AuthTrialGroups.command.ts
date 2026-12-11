/**
 * On the deployed integration stage, verify teams, team permissions and defined roles: non-admin team creation is
 * refused, Prairie admins create, rename, populate, trim and delete a team while cross-organization membership is
 * refused, an overstepping defined role is refused, and granting `team-creator` restricts Prairie team updates and
 * deletions without affecting Northline until the grant is revoked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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
import {
  decoded,
  holds,
  northlineId,
  postRefusedAsDanaOnNorthline,
  prairieId,
  refusalOf,
  selectOrganization,
  send,
  signInReviewerPrairie,
  trialCredentials
} from "./TrialSite.task.ts"

class TrialTeam extends S.Opaque<TrialTeam, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String,
    members: S.Array(S.String)
  }).pipe($I.annotate("TrialTeam", { description: "A team returned by the Inventory people API" }))
) {}

const TrialTeams = S.Array(TrialTeam)

class TrialDefinedRole extends S.Opaque<TrialDefinedRole, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    base: S.String
  }).pipe($I.annotate("TrialDefinedRole", { description: "A defined role returned by the Inventory people API" }))
) {}

const TrialDefinedRoles = S.Array(TrialDefinedRole)

class TrialRoleGrant extends S.Opaque<TrialRoleGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: S.String,
    name: S.String
  }).pipe($I.annotate("TrialRoleGrant", { description: "A defined-role grant returned by the Inventory people API" }))
) {}

const TrialRoleGrants = S.Array(TrialRoleGrant)

class OrgTeamAnswer extends S.Opaque<OrgTeamAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String,
    organizationId: S.String
  }).pipe($I.annotate("OrgTeamAnswer", { description: "A team created through Better Auth organization routes" }))
) {}

/** Verify non-admin team creation is refused on both entry points. */
const verifyNonAdminTeamRefusals = Effect.fn("AuthTrialGroups.verifyNonAdminTeamRefusals")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* postRefusedAsDanaOnNorthline({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    path: "/api/v1/people/teams",
    body: { name: "Refused team" },
    what: "A non-admin team creation on the API"
  })
  yield* postRefusedAsDanaOnNorthline({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    path: "/api/auth/organization/create-team",
    body: { name: "Refused org team", organizationId: northlineId },
    what: "A non-admin team creation on Better Auth"
  })
})

/** Verify team CRUD, membership changes and cross-organization refusals on both entry points. */
const verifyTeamsLifecycle = Effect.fn("AuthTrialGroups.verifyTeamsLifecycle")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const created = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/teams",
    status: 200,
    cookies: input.reviewerPrairie,
    body: { name: "Trial floor" },
    what: "Creating a Prairie team"
  })
  const team = yield* decoded({ response: created, schema: TrialTeam, what: "Creating a Prairie team" })
  yield* holds({
    ok: team.name === "Trial floor" && A.isReadonlyArrayEmpty(team.members),
    message: "The created Prairie team did not return its expected name and empty membership list."
  })

  const renamedResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: `/api/v1/people/teams/${team.id}`,
    status: 200,
    cookies: input.reviewerPrairie,
    body: { name: "Trial warehouse" },
    what: "Renaming the Prairie team"
  })
  const renamed = yield* decoded({ response: renamedResponse, schema: TrialTeam, what: "Renaming the Prairie team" })
  yield* holds({ ok: renamed.name === "Trial warehouse", message: "Renaming the Prairie team did not persist." })

  const addedResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: `/api/v1/people/teams/${team.id}/members`,
    status: 200,
    cookies: input.reviewerPrairie,
    body: { memberId: "mem_reviewer" },
    what: "Adding the reviewer to the Prairie team"
  })
  const added = yield* decoded({
    response: addedResponse,
    schema: TrialTeam,
    what: "Adding the reviewer to the Prairie team"
  })
  yield* holds({
    ok: A.contains(added.members, "mem_reviewer"),
    message: "Adding the reviewer to the Prairie team did not include mem_reviewer."
  })

  yield* send({
    origin: input.origin,
    method: "POST",
    path: `/api/v1/people/teams/${team.id}/members`,
    status: 404,
    cookies: input.reviewerPrairie,
    body: { memberId: "mem_northline_only" },
    what: "Refusing a Northline-only member on a Prairie team via API"
  })
  const crossOrgAuth = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/add-team-member",
    status: 400,
    cookies: input.reviewerPrairie,
    body: { teamId: team.id, userId: "usr_northline_only" },
    what: "Refusing a Northline-only member on a Prairie team via Better Auth"
  })
  const crossOrgRefusal = yield* refusalOf({
    response: crossOrgAuth,
    what: "Refusing a Northline-only member on a Prairie team via Better Auth"
  })
  yield* holds({
    ok: crossOrgRefusal.code === "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
    message: "Adding a non-member to a team returned an unexpected refusal code."
  })

  const removedResponse = yield* send({
    origin: input.origin,
    method: "DELETE",
    path: `/api/v1/people/teams/${team.id}/members/mem_reviewer`,
    status: 200,
    cookies: input.reviewerPrairie,
    what: "Removing the reviewer from the Prairie team"
  })
  const removed = yield* decoded({
    response: removedResponse,
    schema: TrialTeam,
    what: "Removing the reviewer from the Prairie team"
  })
  yield* holds({
    ok: !A.contains(removed.members, "mem_reviewer"),
    message: "Removing the reviewer from the Prairie team left mem_reviewer present."
  })

  yield* send({
    origin: input.origin,
    method: "DELETE",
    path: `/api/v1/people/teams/${team.id}`,
    status: 204,
    cookies: input.reviewerPrairie,
    what: "Deleting the Prairie team"
  })
  const listedResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/people/teams",
    status: 200,
    cookies: input.reviewerPrairie,
    what: "Listing Prairie teams after deletion"
  })
  const teams = yield* decoded({
    response: listedResponse,
    schema: TrialTeams,
    what: "Listing Prairie teams after deletion"
  })
  yield* holds({
    ok: !A.some(teams, (entry) => entry.id === team.id),
    message: "The deleted Prairie team still appeared in GET /api/v1/people/teams."
  })
})

/** Verify overstepping roles are refused, then define `team-creator` and grant it to the Prairie reviewer. */
const defineAndGrantRole = Effect.fn("AuthTrialGroups.defineAndGrantRole")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/roles",
    status: 409,
    cookies: input.reviewerPrairie,
    body: {
      name: "overstep-editor",
      base: "editor",
      permissions: { organization: [], member: [], invitation: [], team: ["create"], ac: [] }
    },
    what: "Refusing a defined role beyond its base"
  })

  const definedResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/roles",
    status: 200,
    cookies: input.reviewerPrairie,
    body: {
      name: "team-creator",
      base: "admin",
      permissions: { organization: [], member: [], invitation: [], team: ["create"], ac: [] }
    },
    what: "Defining the team-creator role on Prairie"
  })
  const defined = yield* decoded({
    response: definedResponse,
    schema: TrialDefinedRole,
    what: "Defining the team-creator role on Prairie"
  })
  yield* holds({
    ok: defined.name === "team-creator" && defined.base === "admin",
    message: "The defined team-creator role did not return its expected name and base."
  })

  const rolesResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/people/roles",
    status: 200,
    cookies: input.reviewerPrairie,
    what: "Listing Prairie defined roles"
  })
  const roles = yield* decoded({
    response: rolesResponse,
    schema: TrialDefinedRoles,
    what: "Listing Prairie defined roles"
  })
  yield* holds({
    ok: A.some(roles, (entry) => entry.name === "team-creator"),
    message: "Listing Prairie defined roles did not return team-creator."
  })

  const grantedResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/people/roles/grants",
    status: 200,
    cookies: input.reviewerPrairie,
    body: { memberId: "mem_reviewer", name: "team-creator" },
    what: "Granting team-creator to the Prairie reviewer"
  })
  const granted = yield* decoded({
    response: grantedResponse,
    schema: TrialRoleGrant,
    what: "Granting team-creator to the Prairie reviewer"
  })
  yield* holds({
    ok: granted.memberId === "mem_reviewer" && granted.name === "team-creator",
    message: "Granting team-creator did not return the expected grant."
  })

  const grantsResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/people/roles/grants",
    status: 200,
    cookies: input.reviewerPrairie,
    what: "Listing Prairie defined-role grants"
  })
  const grants = yield* decoded({
    response: grantsResponse,
    schema: TrialRoleGrants,
    what: "Listing Prairie defined-role grants"
  })
  yield* holds({
    ok: A.some(grants, (entry) => entry.memberId === "mem_reviewer" && entry.name === "team-creator"),
    message: "Listing Prairie defined-role grants did not include mem_reviewer."
  })
})

/** Require a Better Auth team write to fail with HTTP 403 `DEFINED_ROLE_TEAM`. */
const assertTeamRefusalCode = Effect.fn("AuthTrialGroups.assertTeamRefusalCode")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly path: string
  readonly body: unknown
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: input.path,
    status: 403,
    cookies: input.cookies,
    body: input.body,
    what: input.what
  })
  const refusal = yield* refusalOf({ response, what: input.what })
  yield* holds({
    ok: refusal.code === "DEFINED_ROLE_TEAM",
    message: `${input.what} returned an unexpected refusal code.`
  })
})

/** Verify `team-creator` allows team creation on Prairie while blocking updates and deletes. */
const verifyScopedPrairieTeam = Effect.fn("AuthTrialGroups.verifyScopedPrairieTeam")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const createdResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/create-team",
    status: 200,
    cookies: input.reviewerPrairie,
    body: { name: "Scoped Prairie team" },
    what: "Creating a Prairie team under the team-creator grant"
  })
  const prairieTeam = yield* decoded({
    response: createdResponse,
    schema: OrgTeamAnswer,
    what: "Creating a Prairie team under the team-creator grant"
  })
  yield* holds({
    ok: prairieTeam.organizationId === prairieId,
    message: "The scoped Prairie team did not belong to Prairie."
  })

  yield* assertTeamRefusalCode({
    origin: input.origin,
    cookies: input.reviewerPrairie,
    path: "/api/auth/organization/update-team",
    body: { teamId: prairieTeam.id, data: { name: "Blocked rename" } },
    what: "A restricted Prairie team update"
  })
  yield* assertTeamRefusalCode({
    origin: input.origin,
    cookies: input.reviewerPrairie,
    path: "/api/auth/organization/remove-team",
    body: { teamId: prairieTeam.id },
    what: "A restricted Prairie team delete"
  })
  return prairieTeam.id
})

/** Verify the same reviewer retains full team permissions in Northline while restricted in Prairie. */
const verifyNorthlineUnaffected = Effect.fn("AuthTrialGroups.verifyNorthlineUnaffected")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const reviewerNorthline = yield* selectOrganization({
    origin: input.origin,
    cookies: input.reviewerPrairie,
    organizationId: northlineId,
    what: "Selecting Northline as reviewer"
  })
  const createdResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/create-team",
    status: 200,
    cookies: reviewerNorthline,
    body: { name: "Northline open team" },
    what: "Creating a Northline team"
  })
  const northlineTeam = yield* decoded({
    response: createdResponse,
    schema: OrgTeamAnswer,
    what: "Creating a Northline team"
  })
  yield* holds({
    ok: northlineTeam.organizationId === northlineId,
    message: "The Northline team did not belong to Northline."
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/update-team",
    status: 200,
    cookies: reviewerNorthline,
    body: { teamId: northlineTeam.id, data: { name: "Northline renamed team" } },
    what: "Renaming the Northline team"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/remove-team",
    status: 200,
    cookies: reviewerNorthline,
    body: { teamId: northlineTeam.id },
    what: "Deleting the Northline team"
  })
  return reviewerNorthline
})

/** Revoke the Prairie grant and verify full admin team update and removal work again. */
const revokeAndRestorePrairieTeam = Effect.fn("AuthTrialGroups.revokeAndRestorePrairieTeam")(function* (input: {
  readonly origin: string
  readonly reviewerNorthline: Cookies.Cookies
  readonly prairieTeamId: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const backOnPrairie = yield* selectOrganization({
    origin: input.origin,
    cookies: input.reviewerNorthline,
    organizationId: prairieId,
    what: "Returning to Prairie as reviewer"
  })
  yield* send({
    origin: input.origin,
    method: "DELETE",
    path: "/api/v1/people/roles/grants/mem_reviewer",
    status: 204,
    cookies: backOnPrairie,
    what: "Revoking team-creator from the Prairie reviewer"
  })
  const grantsResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/people/roles/grants",
    status: 200,
    cookies: backOnPrairie,
    what: "Reading Prairie grants after revocation"
  })
  const grants = yield* decoded({
    response: grantsResponse,
    schema: TrialRoleGrants,
    what: "Reading Prairie grants after revocation"
  })
  yield* holds({
    ok: !A.some(grants, (entry) => entry.memberId === "mem_reviewer"),
    message: "The revoked grant still appeared on mem_reviewer."
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/update-team",
    status: 200,
    cookies: backOnPrairie,
    body: { teamId: input.prairieTeamId, data: { name: "Prairie restored team" } },
    what: "Updating the Prairie team after revoking the defined role"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/remove-team",
    status: 200,
    cookies: backOnPrairie,
    body: { teamId: input.prairieTeamId },
    what: "Deleting the Prairie team after revoking the defined role"
  })
})

const verify = Effect.gen(function* () {
  const { origin, reviewerPassword, operatorPassword } = yield* trialCredentials

  yield* verifyNonAdminTeamRefusals({ origin, operatorPassword })
  yield* Console.log(
    "Refused non-admin team creation on /api/v1/people/teams and /api/auth/organization/create-team (HTTP 403)."
  )

  const reviewerPrairie = yield* signInReviewerPrairie({ origin, password: reviewerPassword })
  yield* verifyTeamsLifecycle({ origin, reviewerPrairie })
  yield* Console.log("Verified team create, rename, member add/remove, cross-organization refusal and delete.")

  yield* defineAndGrantRole({ origin, reviewerPrairie })
  const prairieTeamId = yield* verifyScopedPrairieTeam({ origin, reviewerPrairie })
  const reviewerNorthline = yield* verifyNorthlineUnaffected({ origin, reviewerPrairie })
  yield* revokeAndRestorePrairieTeam({ origin, reviewerNorthline, prairieTeamId })
  yield* Console.log(
    "Verified defined role refusal, grant, Prairie restriction (DEFINED_ROLE_TEAM), Northline independence and revocation."
  )
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Exercise teams, team permissions and defined roles on Prairie and Northline on the deployed stage.
 *
 * @category commands
 */
export const authTrialGroupsCommand = Command.make("trial-groups", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription(
    "Check teams, team permissions and defined roles on Prairie and Northline on the integration stage"
  ),
  example({ does: "Verifies teams, team permissions, cross-org refusals and defined roles" })
)
