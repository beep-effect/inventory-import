/**
 * The access groups as a client meets them: who must be signed in for each request, and the status each refusal
 * answers with, so the People page can tell "that person is gone" (404) from "the last admin cannot go" (409).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { Identity } from "@inventory/kernel/Identity"

const statuses = (endpoint: Pick<HttpApiEndpoint.Top, "error">): ReadonlyArray<unknown> =>
  A.map(A.fromIterable(endpoint.error), (schema) => schema.ast.annotations?.["httpApiStatus"])

const signedIn = (endpoint: Pick<HttpApiEndpoint.Top, "middlewares">): boolean =>
  A.contains(A.fromIterable(endpoint.middlewares), Identity)

describe("the access groups", () => {
  // A person who is not signed in sees the sign-in page, never an organization's people or its audit trail.
  it("ask for a signed-in member on every request but the session", () => {
    expect({
      identity: R.map(IdentityApi.endpoints, signedIn),
      people: R.map(PeopleApi.endpoints, signedIn),
      activity: R.map(ActivityApi.endpoints, signedIn)
    }).toEqual({
      identity: { session: false, members: true, me: true, setLanguage: true },
      people: {
        list: true,
        add: true,
        setRole: true,
        remove: true,
        listTeams: true,
        createTeam: true,
        renameTeam: true,
        deleteTeam: true,
        addTeamMember: true,
        removeTeamMember: true,
        listRoles: true,
        defineRole: true,
        listGrants: true,
        grantRole: true,
        revokeRole: true
      },
      activity: { recent: true }
    })
  })

  it("keep the statuses their refusals answer with", () => {
    expect(R.map(PeopleApi.endpoints, statuses)).toEqual({
      list: [503],
      add: [403, 503],
      setRole: [403, 404, 409, 503],
      remove: [403, 404, 409, 503],
      listTeams: [503],
      createTeam: [403, 503],
      renameTeam: [403, 404, 503],
      deleteTeam: [403, 404, 503],
      addTeamMember: [403, 404, 409, 503],
      removeTeamMember: [403, 404, 503],
      listRoles: [503],
      defineRole: [403, 409, 503],
      listGrants: [503],
      grantRole: [403, 404, 409, 503],
      revokeRole: [403, 404, 503]
    })
  })
})
