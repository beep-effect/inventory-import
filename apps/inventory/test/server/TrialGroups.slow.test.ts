/**
 * PostgreSQL-backed integration trial routes for teams, per-role team creation refusals, cross-organization team
 * membership refusals and dynamic access control (`definedRoleLimits`) isolation between Prairie and Northline.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Cookies from "effect/http/Cookies"

import type { D1Binding } from "@beep/d1/D1"

import type { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { SeededAccounts, TestDatabase } from "./support/app.ts"
import type { TrialApp } from "./support/trialApp.ts"
import { callSite, loginWithOrg, mergeCookies, openTrialApp, readJson } from "./support/trialApp.ts"

class ServerTeamAnswer extends S.Opaque<ServerTeamAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String,
    members: S.Array(S.String)
  })
) {}

class ServerRoleAnswer extends S.Opaque<ServerRoleAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    base: S.String
  })
) {}

class ServerGrantAnswer extends S.Opaque<ServerGrantAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: S.String,
    name: S.String
  })
) {}

class ServerOrgTeamAnswer extends S.Opaque<ServerOrgTeamAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String,
    organizationId: S.String
  })
) {}

class ServerRefusalAnswer extends S.Opaque<ServerRefusalAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String
  })
) {}

const expectNonAdminTeamRefused = Effect.fn("TrialGroupsTest.expectNonAdminTeamRefused")(function* (input: {
  readonly site: TrialApp
  readonly email: string
}): Effect.fn.Return<void> {
  const jar = yield* loginWithOrg({ site: input.site, email: input.email, organizationId: "org_prairie" })
  const cookie = Cookies.toCookieHeader(jar)
  const apiRefused = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/v1/people/teams",
    cookie,
    jsonBody: { name: "Refused API team" }
  })
  expect(apiRefused.status).toBe(403)
  const authRefused = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/organization/create-team",
    cookie,
    jsonBody: { name: "Refused Better Auth team", organizationId: "org_prairie" }
  })
  expect(authRefused.status).toBe(403)
})

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "integration trial teams and defined roles routes",
  (it) => {
    it.effect(
      "refuses editor and viewer team creation on both entry points and serves team CRUD with cross-org refusal",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: true })

        yield* expectNonAdminTeamRefused({ site, email: "marcus@example-works.test" })
        yield* expectNonAdminTeamRefused({ site, email: "priya@example-works.test" })

        const danaJar = yield* loginWithOrg({
          site,
          email: "dana@example-works.test",
          organizationId: "org_prairie"
        })
        const danaCookie = Cookies.toCookieHeader(danaJar)

        const createdRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/v1/people/teams",
          cookie: danaCookie,
          jsonBody: { name: "Trial floor" }
        })
        expect(createdRes.status).toBe(200)
        const team = yield* readJson({ schema: ServerTeamAnswer, response: createdRes })
        expect(team.name).toBe("Trial floor")
        expect(team.members).toEqual([])

        const renamedRes = yield* callSite({
          site,
          method: "POST",
          path: `/api/v1/people/teams/${team.id}`,
          cookie: danaCookie,
          jsonBody: { name: "Trial warehouse" }
        })
        expect(renamedRes.status).toBe(200)
        const renamed = yield* readJson({ schema: ServerTeamAnswer, response: renamedRes })
        expect(renamed.name).toBe("Trial warehouse")

        const addedRes = yield* callSite({
          site,
          method: "POST",
          path: `/api/v1/people/teams/${team.id}/members`,
          cookie: danaCookie,
          jsonBody: { memberId: "mem_marcus" }
        })
        expect(addedRes.status).toBe(200)
        const added = yield* readJson({ schema: ServerTeamAnswer, response: addedRes })
        expect(A.contains(added.members, "mem_marcus")).toBe(true)

        const crossOrgApi = yield* callSite({
          site,
          method: "POST",
          path: `/api/v1/people/teams/${team.id}/members`,
          cookie: danaCookie,
          jsonBody: { memberId: "mem_elena" }
        })
        expect(crossOrgApi.status).toBe(404)

        const crossOrgAuth = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/add-team-member",
          cookie: danaCookie,
          jsonBody: { teamId: team.id, userId: "usr_elena" }
        })
        expect(crossOrgAuth.status).toBe(400)
        const crossOrgRefusal = yield* readJson({ schema: ServerRefusalAnswer, response: crossOrgAuth })
        expect(crossOrgRefusal.code).toBe("USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION")

        const trimmedRes = yield* callSite({
          site,
          method: "DELETE",
          path: `/api/v1/people/teams/${team.id}/members/mem_marcus`,
          cookie: danaCookie
        })
        expect(trimmedRes.status).toBe(200)
        const trimmed = yield* readJson({ schema: ServerTeamAnswer, response: trimmedRes })
        expect(A.contains(trimmed.members, "mem_marcus")).toBe(false)

        const deletedRes = yield* callSite({
          site,
          method: "DELETE",
          path: `/api/v1/people/teams/${team.id}`,
          cookie: danaCookie
        })
        expect(deletedRes.status).toBe(204)

        const listedRes = yield* callSite({
          site,
          method: "GET",
          path: "/api/v1/people/teams",
          cookie: danaCookie
        })
        expect(listedRes.status).toBe(200)
        const listed = yield* readJson({ schema: S.Array(ServerTeamAnswer), response: listedRes })
        expect(A.some(listed, (entry) => entry.id === team.id)).toBe(false)
      })
    )

    it.effect(
      "refuses overstepping defined role and isolates granted team restrictions to the active organization until revoked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: true })
        const reviewerPrairie = yield* loginWithOrg({
          site,
          email: "reviewer@example-works.test",
          organizationId: "org_prairie"
        })
        const prairieCookie = Cookies.toCookieHeader(reviewerPrairie)

        const overstep = yield* callSite({
          site,
          method: "POST",
          path: "/api/v1/people/roles",
          cookie: prairieCookie,
          jsonBody: {
            name: "overstep-editor",
            base: "editor",
            permissions: { organization: [], member: [], invitation: [], team: ["create"], ac: [] }
          }
        })
        expect(overstep.status).toBe(409)

        const definedRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/v1/people/roles",
          cookie: prairieCookie,
          jsonBody: {
            name: "team-creator",
            base: "admin",
            permissions: { organization: [], member: [], invitation: [], team: ["create"], ac: [] }
          }
        })
        expect(definedRes.status).toBe(200)
        const defined = yield* readJson({ schema: ServerRoleAnswer, response: definedRes })
        expect(defined.name).toBe("team-creator")
        expect(defined.base).toBe("admin")

        const rolesRes = yield* callSite({
          site,
          method: "GET",
          path: "/api/v1/people/roles",
          cookie: prairieCookie
        })
        expect(rolesRes.status).toBe(200)
        const roles = yield* readJson({ schema: S.Array(ServerRoleAnswer), response: rolesRes })
        expect(A.some(roles, (entry) => entry.name === "team-creator")).toBe(true)

        const grantedRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/v1/people/roles/grants",
          cookie: prairieCookie,
          jsonBody: { memberId: "mem_reviewer", name: "team-creator" }
        })
        expect(grantedRes.status).toBe(200)
        const granted = yield* readJson({ schema: ServerGrantAnswer, response: grantedRes })
        expect(granted.memberId).toBe("mem_reviewer")
        expect(granted.name).toBe("team-creator")

        const grantsRes = yield* callSite({
          site,
          method: "GET",
          path: "/api/v1/people/roles/grants",
          cookie: prairieCookie
        })
        expect(grantsRes.status).toBe(200)
        const grants = yield* readJson({ schema: S.Array(ServerGrantAnswer), response: grantsRes })
        expect(A.some(grants, (entry) => entry.memberId === "mem_reviewer" && entry.name === "team-creator")).toBe(true)

        const prairieTeamRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/create-team",
          cookie: prairieCookie,
          jsonBody: { name: "Scoped Prairie team" }
        })
        expect(prairieTeamRes.status).toBe(200)
        const prairieTeam = yield* readJson({ schema: ServerOrgTeamAnswer, response: prairieTeamRes })
        expect(prairieTeam.organizationId).toBe("org_prairie")

        const blockedUpdate = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/update-team",
          cookie: prairieCookie,
          jsonBody: { teamId: prairieTeam.id, data: { name: "Blocked rename" } }
        })
        expect(blockedUpdate.status).toBe(403)
        const updateRefusal = yield* readJson({ schema: ServerRefusalAnswer, response: blockedUpdate })
        expect(updateRefusal.code).toBe("DEFINED_ROLE_TEAM")

        const blockedRemove = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/remove-team",
          cookie: prairieCookie,
          jsonBody: { teamId: prairieTeam.id }
        })
        expect(blockedRemove.status).toBe(403)
        const removeRefusal = yield* readJson({ schema: ServerRefusalAnswer, response: blockedRemove })
        expect(removeRefusal.code).toBe("DEFINED_ROLE_TEAM")

        const switchedNorthline = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/set-active",
          cookie: prairieCookie,
          jsonBody: { organizationId: "org_northline" }
        })
        expect(switchedNorthline.status).toBe(200)
        const northlineJar = mergeCookies({ held: reviewerPrairie, response: switchedNorthline })
        const northlineCookie = Cookies.toCookieHeader(northlineJar)

        const northlineTeamRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/create-team",
          cookie: northlineCookie,
          jsonBody: { name: "Northline open team" }
        })
        expect(northlineTeamRes.status).toBe(200)
        const northlineTeam = yield* readJson({ schema: ServerOrgTeamAnswer, response: northlineTeamRes })
        expect(northlineTeam.organizationId).toBe("org_northline")

        const northlineRename = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/update-team",
          cookie: northlineCookie,
          jsonBody: { teamId: northlineTeam.id, data: { name: "Northline renamed team" } }
        })
        expect(northlineRename.status).toBe(200)

        const northlineRemove = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/remove-team",
          cookie: northlineCookie,
          jsonBody: { teamId: northlineTeam.id }
        })
        expect(northlineRemove.status).toBe(200)

        const switchedPrairie = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/set-active",
          cookie: northlineCookie,
          jsonBody: { organizationId: "org_prairie" }
        })
        expect(switchedPrairie.status).toBe(200)
        const backJar = mergeCookies({ held: northlineJar, response: switchedPrairie })
        const backCookie = Cookies.toCookieHeader(backJar)

        const revoked = yield* callSite({
          site,
          method: "DELETE",
          path: "/api/v1/people/roles/grants/mem_reviewer",
          cookie: backCookie
        })
        expect(revoked.status).toBe(204)

        const afterRevokeRes = yield* callSite({
          site,
          method: "GET",
          path: "/api/v1/people/roles/grants",
          cookie: backCookie
        })
        expect(afterRevokeRes.status).toBe(200)
        const afterRevoke = yield* readJson({ schema: S.Array(ServerGrantAnswer), response: afterRevokeRes })
        expect(A.some(afterRevoke, (entry) => entry.memberId === "mem_reviewer")).toBe(false)

        const restoredRename = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/update-team",
          cookie: backCookie,
          jsonBody: { teamId: prairieTeam.id, data: { name: "Prairie restored team" } }
        })
        expect(restoredRename.status).toBe(200)

        const restoredRemove = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/remove-team",
          cookie: backCookie,
          jsonBody: { teamId: prairieTeam.id }
        })
        expect(restoredRemove.status).toBe(200)
      })
    )
  }
)
