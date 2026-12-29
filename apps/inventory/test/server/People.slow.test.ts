/**
 * Who may add, promote and remove people, checked through the real handlers and SQL. The users are written
 * straight into the `user` table the way sign-up would, because this file is about membership, not passwords
 * (those are in Auth.http.test.ts).
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as SqlClient from "effect/sql/SqlClient"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { Team } from "@inventory/access-contract/People/values/Team.value"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"

import { modelRoutePrefix } from "../../src/api/Model.contract.ts"
import { TestFetch, answerAs, browser, signInApp, signInStart, siteClient, testOrigin } from "./support/app.ts"
import { Deliveries, FoundedApp } from "./support/foundedPeople.ts"

const reading = { method: "GET", body: O.none(), extra: {} } as const
const removing = { method: "DELETE", body: O.none(), extra: {} } as const
const posting = (body: unknown) => ({ method: "POST", body: O.some(body), extra: {} }) as const

type Visitor = ReturnType<typeof browser>

/** The names in the list as `visitor` reads it, each with its role and email. */
const peopleSeenBy = Effect.fnUntraced(function* (
  visitor: Visitor
): Effect.fn.Return<ReadonlyArray<readonly [string, string, string | null]>, never, TestFetch> {
  const answer = yield* visitor.send("/api/v1/people", reading)
  expect(answer.status).toBe(200)
  const people = yield* answerAs(answer, S.Array(Person))
  return A.map(people, (person) => [person.name, person.role, person.email] as const)
})

/** The names and roles the People page lists for `visitor`: the page reads them from the access model, not over HTTP. */
const listedOnThePage = Effect.fnUntraced(function* (
  visitor: Visitor
): Effect.fn.Return<ReadonlyArray<readonly [string, string]>, never, Scope.Scope | TestFetch> {
  const site = yield* TestFetch
  const access = yield* AccessMemberApi.clientHttp(`${testOrigin}${modelRoutePrefix}/access/member`).pipe(
    Effect.provideService(HttpClient.HttpClient, siteClient(site))
  )
  const headers = {
    origin: testOrigin,
    "sec-fetch-site": "same-origin",
    ...R.getSomes({ cookie: visitor.cookie() })
  }
  const people = yield* access.People({}, { headers }).pipe(Effect.orDie)
  return A.map(people, (person) => [person.name, person.role] as const)
})

/** The rows of the people and the activity as stored, so a refused act can be shown to have written nothing. */
const stored = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const members = yield* sql`SELECT * FROM member ORDER BY id`
  const lines = yield* sql`SELECT * FROM activity ORDER BY id`
  return { members, lines }
}).pipe(Effect.orDie)

const signedInAs = Effect.fnUntraced(function* ({
  address,
  email
}: {
  readonly address: string
  readonly email: string
}): Effect.fn.Return<Visitor, never, TestFetch> {
  const visitor = browser(address)
  const answer = yield* visitor.signIn(email)
  expect(answer.status).toBe(200)
  return visitor
})

layer(FoundedApp, { timeout: "60 seconds" })("people of an organization an operator set up", (it) => {
  it.effect(
    "an admin adds a person who has signed up; nobody else can, and no organization loses its last admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, Deliveries | SqlClient.SqlClient | TestFetch> {
      const { settled } = yield* Deliveries
      const sql = yield* SqlClient.SqlClient
      yield* sql`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
        VALUES ('usr_sam', 'Sam Okafor', 'sam@example.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      yield* sql`INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
        SELECT 'acc_sam', 'usr_sam', 'credential', 'usr_sam', password, createdAt, updatedAt FROM account WHERE id = 'acc_dana'`.pipe(
        Effect.orDie
      )
      const dana = yield* signedInAs({ address: "203.0.113.11", email: "dana@example-works.test" })
      const marcus = yield* signedInAs({ address: "203.0.113.12", email: "marcus@example-works.test" })
      const priya = yield* signedInAs({ address: "203.0.113.13", email: "priya@example-works.test" })
      const elena = yield* signedInAs({ address: "203.0.113.14", email: "elena@sample-supply.test" })
      const act = ({
        by,
        path,
        options
      }: {
        readonly by: Visitor
        readonly path: string
        readonly options: Parameters<Visitor["send"]>[1]
      }) => by.send(path, options).pipe(Effect.tap(() => settled))

      // Everyone in the organization can see who is in it; only an admin can change it.
      const seen = yield* peopleSeenBy(priya)
      expect(seen).toEqual([
        ["Dana Whitfield", "admin", "dana@example-works.test"],
        ["Marcus Oyelaran", "editor", "marcus@example-works.test"],
        ["Priya Raman", "viewer", "priya@example-works.test"]
      ])
      const setUp = yield* dana.send("/api/v1/people/set-up", reading)
      expect(setUp.json).toEqual(OrganizationSetUp.cases.SetUp.make({}))
      const add = posting({ email: "Sam@Example.test", role: "editor" })
      for (const other of [priya, marcus]) {
        const forbidden = yield* act({ by: other, path: "/api/v1/people", options: add })
        expect(forbidden.status).toBe(403)
      }
      const viewerPromotes = yield* act({
        by: priya,
        path: "/api/v1/people/mem_marcus/role",
        options: posting({ role: "admin" })
      })
      expect(viewerPromotes.status).toBe(403)

      // The email is matched whatever its case. An email nobody signed up with is refused in a sentence.
      const added = yield* act({ by: dana, path: "/api/v1/people", options: add })
      expect(added.status).toBe(200)
      const { success: sam } = yield* answerAs(added, S.Struct({ success: Person }))
      expect([sam.name, sam.role, sam.email]).toEqual(["Sam Okafor", "editor", "sam@example.test"])
      // Adding them again with the same role is the same add (a second press); with another role it is the email's
      // problem, answered as data the form shows.
      const again = yield* act({ by: dana, path: "/api/v1/people", options: add })
      expect(again.json).toEqual(added.json)
      const otherRole = yield* act({
        by: dana,
        path: "/api/v1/people",
        options: posting({ email: "sam@example.test", role: "viewer" })
      })
      expect(otherRole.json).toMatchObject({
        failure: {
          kind: "AlreadyMember",
          problem: "Sam Okafor is already in Example Works (test) as an editor.",
          todo: "Change their role in the list instead."
        }
      })
      // As typed, with spaces and capitals: the command's schema drops the spaces and lower-cases it, and the
      // sentence names it that way.
      const unknown = yield* act({
        by: dana,
        path: "/api/v1/people",
        options: posting({ email: "  Nobody@Example.test ", role: "viewer" })
      })
      expect(unknown.json).toMatchObject({
        failure: {
          kind: "NoAccount",
          problem: "Nobody has signed up with nobody@example.test yet.",
          todo: "Ask them to create an account, then add them here."
        }
      })

      // The only admin cannot be demoted or removed, by themselves or by anyone.
      const demoted = yield* act({
        by: dana,
        path: "/api/v1/people/mem_dana/role",
        options: posting({ role: "editor" })
      })
      expect(demoted.status).toBe(409)
      const left = yield* act({ by: dana, path: "/api/v1/people/mem_dana", options: removing })
      expect(left.status).toBe(409)
      // With a second admin, the first can step down.
      const promoted = yield* act({
        by: dana,
        path: `/api/v1/people/${sam.memberId}/role`,
        options: posting({ role: "admin" })
      })
      expect(promoted.json).toMatchObject({ memberId: sam.memberId, role: "admin" })
      const stepped = yield* act({
        by: dana,
        path: "/api/v1/people/mem_dana/role",
        options: posting({ role: "editor" })
      })
      expect(stepped.json).toMatchObject({ memberId: "mem_dana", role: "editor" })
      // Now Dana is an editor and can no longer manage people.
      const noLonger = yield* act({ by: dana, path: "/api/v1/people/mem_priya", options: removing })
      expect(noLonger.status).toBe(403)

      // Sam (now the admin) removes Marcus, who has not acted yet, and then Dana, whose name is on audit lines.
      // The lines stay; the people are gone from the list and their accounts no longer open this organization.
      const samIn = yield* signedInAs({ address: "203.0.113.15", email: "sam@example.test" })
      for (const member of ["mem_marcus", "mem_dana"]) {
        const removed = yield* act({ by: samIn, path: `/api/v1/people/${member}`, options: removing })
        expect(removed.status).toBe(204)
      }
      const kept = yield* peopleSeenBy(samIn)
      expect(A.map(kept, ([name]) => name)).toEqual(["Priya Raman", "Sam Okafor"])
      const gone = yield* sql`SELECT userId, removedAt FROM member WHERE id = 'mem_dana'`.pipe(Effect.orDie)
      expect(gone).toEqual([{ userId: null, removedAt: expect.any(String) }])
      // A removed member cannot be removed twice, and the last admin still cannot remove themselves.
      const twice = yield* act({ by: samIn, path: "/api/v1/people/mem_dana", options: removing })
      expect(twice.status).toBe(404)
      const last = yield* act({ by: samIn, path: `/api/v1/people/${sam.memberId}`, options: removing })
      expect(last.status).toBe(409)

      // Another organization's admin cannot see or touch these members.
      const theirs = yield* peopleSeenBy(elena)
      expect(A.some(theirs, ([name]) => name === "Sam Okafor")).toBe(false)
      const foreign = yield* act({ by: elena, path: `/api/v1/people/${sam.memberId}`, options: removing })
      expect(foreign.status).toBe(404)

      // Each change is in the audit trail, under the name of who made it.
      const trail = yield* samIn.send("/api/v1/activity", reading)
      const lines = yield* answerAs(trail, AuditTrail)
      expect(A.map(lines, (row) => [row.action, row.detail, row.actorName])).toEqual(
        expect.arrayContaining([
          ["AddedPerson", "Sam Okafor as editor", "Dana Whitfield"],
          ["ChangedRole", "Sam Okafor: editor to admin", "Dana Whitfield"],
          ["ChangedRole", "Dana Whitfield: admin to editor", "Dana Whitfield"],
          ["RemovedPerson", "Dana Whitfield (editor)", "Sam Okafor"]
        ])
      )
    })
  )
})

layer(signInApp(signInStart))("people of an organization no operator has set up", (it) => {
  it.effect(
    "shows the list to an admin and a viewer, says it is not set up, and refuses each change without writing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, Scope.Scope | SqlClient.SqlClient | TestFetch> {
      const admin = yield* signedInAs({ address: "203.0.113.16", email: "dana@example-works.test" })
      const viewer = yield* signedInAs({ address: "203.0.113.17", email: "priya@example-works.test" })
      for (const visitor of [admin, viewer]) {
        const seen = yield* peopleSeenBy(visitor)
        expect(A.map(seen, ([name]) => name)).toEqual(["Dana Whitfield", "Marcus Oyelaran", "Priya Raman"])
        const listed = yield* listedOnThePage(visitor)
        expect(listed).toEqual([
          ["Dana Whitfield", "admin"],
          ["Marcus Oyelaran", "editor"],
          ["Priya Raman", "viewer"]
        ])
        const setUp = yield* visitor.send("/api/v1/people/set-up", reading)
        expect(setUp.json).toEqual(OrganizationSetUp.cases.NotSetUp.make({}))
      }
      const before = yield* stored
      const acts = [
        { path: "/api/v1/people", options: posting({ email: "elena@sample-supply.test", role: "viewer" }) },
        { path: "/api/v1/people/mem_marcus/role", options: posting({ role: "viewer" }) },
        { path: "/api/v1/people/mem_marcus", options: removing }
      ]
      for (const { path, options } of acts) {
        const refused = yield* admin.send(path, options)
        expect(refused.status, path).toBe(409)
        expect(refused.json, path).toMatchObject({
          reason: "People can be changed once an operator has set up this organization."
        })
      }
      const after = yield* stored
      expect(after).toEqual(before)
    })
  )

  it.effect(
    "routes team and role writes through Better Auth and records their audit lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, TestFetch> {
      const admin = browser("203.0.113.13")
      const viewer = browser("203.0.113.14")
      expect((yield* admin.signIn("dana@example-works.test")).status).toBe(200)
      expect((yield* viewer.signIn("priya@example-works.test")).status).toBe(200)

      const forbiddenTeam = yield* viewer.send("/api/v1/people/teams", {
        method: "POST",
        body: O.some({ name: "Nope" }),
        extra: {}
      })
      expect(forbiddenTeam.status).toBe(403)

      const createdRes = yield* admin.send("/api/v1/people/teams", {
        method: "POST",
        body: O.some({ name: "Floor" }),
        extra: {}
      })
      expect(createdRes.status).toBe(200)
      const created = yield* answerAs(createdRes, Team)
      expect(created.name).toBe("Floor")

      const renamedRes = yield* admin.send(`/api/v1/people/teams/${created.id}`, {
        method: "POST",
        body: O.some({ name: "Warehouse" }),
        extra: {}
      })
      expect(renamedRes.status).toBe(200)
      const renamed = yield* answerAs(renamedRes, Team)
      expect(renamed.name).toBe("Warehouse")

      const addedRes = yield* admin.send(`/api/v1/people/teams/${created.id}/members`, {
        method: "POST",
        body: O.some({ memberId: "mem_marcus" }),
        extra: {}
      })
      expect(addedRes.status).toBe(200)
      const added = yield* answerAs(addedRes, Team)
      expect(added.members).toEqual(["mem_marcus"])

      const removedRes = yield* admin.send(`/api/v1/people/teams/${created.id}/members/mem_marcus`, {
        method: "DELETE",
        body: O.none(),
        extra: {}
      })
      expect(removedRes.status).toBe(200)
      const removed = yield* answerAs(removedRes, Team)
      expect(removed.members).toEqual([])

      const deletedRes = yield* admin.send(`/api/v1/people/teams/${created.id}`, {
        method: "DELETE",
        body: O.none(),
        extra: {}
      })
      expect(deletedRes.status).toBe(204)

      const listedTeams = yield* admin.send("/api/v1/people/teams", { method: "GET", body: O.none(), extra: {} })
      expect(listedTeams.status).toBe(200)
      expect(listedTeams.json).toEqual([])

      const rolePayload = {
        name: "floor-lead",
        base: "admin",
        permissions: {
          organization: ["update", "delete"],
          member: ["create", "update", "delete"],
          invitation: ["create", "cancel"],
          team: ["create", "update"],
          ac: ["create", "read", "update", "delete"]
        }
      }
      const definedRes = yield* admin.send("/api/v1/people/roles", {
        method: "POST",
        body: O.some(rolePayload),
        extra: {}
      })
      expect(definedRes.status).toBe(200)
      const defined = yield* answerAs(definedRes, DefinedRole)
      expect(defined).toEqual(rolePayload)

      const duplicateRes = yield* admin.send("/api/v1/people/roles", {
        method: "POST",
        body: O.some(rolePayload),
        extra: {}
      })
      expect(duplicateRes.status).toBe(409)

      const grantRes = yield* admin.send("/api/v1/people/roles/grants", {
        method: "POST",
        body: O.some({ memberId: "mem_dana", name: "floor-lead" }),
        extra: {}
      })
      expect(grantRes.status).toBe(200)

      const revokeRes = yield* admin.send("/api/v1/people/roles/grants/mem_dana", {
        method: "DELETE",
        body: O.none(),
        extra: {}
      })
      expect(revokeRes.status).toBe(204)

      const audit = yield* admin.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} })
      expect(audit.status).toBe(200)
      const lines = yield* answerAs(audit, AuditTrail)
      expect(A.map(lines, (row) => [row.action, row.detail, row.actorName])).toEqual(
        expect.arrayContaining([
          ["CreatedTeam", "Floor", "Dana Whitfield"],
          ["RenamedTeam", "Floor to Warehouse", "Dana Whitfield"],
          ["AddedTeamMember", "Marcus Oyelaran to Warehouse", "Dana Whitfield"],
          ["RemovedTeamMember", "Marcus Oyelaran from Warehouse", "Dana Whitfield"],
          ["DeletedTeam", "Warehouse", "Dana Whitfield"],
          ["GrantedDefinedRole", "Dana Whitfield: floor-lead", "Dana Whitfield"],
          ["RevokedDefinedRole", "Dana Whitfield: floor-lead", "Dana Whitfield"]
        ])
      )
    })
  )
})
