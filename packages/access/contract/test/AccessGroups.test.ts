/**
 * Check which requests in {@link IdentityApi}, {@link PeopleApi} and {@link ActivityApi} require {@link Identity}.
 * The People page distinguishes a missing person (404) from a refusal for the last admin or for an
 * organization that is not set up (both 409). A recorded change
 * whose list is still behind returns 202.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { Identity } from "@inventory/kernel/Identity"

const statuses = (endpoint: Pick<HttpApiEndpoint.Top, "error">): ReadonlyArray<unknown> =>
  A.map(A.fromIterable(endpoint.error), (schema) => schema.ast.annotations?.["httpApiStatus"])

/**
 * The statuses each success declares, on the schema or on its key: an unmarked success declares none, and answers 200.
 */
const successStatuses = (endpoint: Pick<HttpApiEndpoint.Top, "success">): ReadonlyArray<ReadonlyArray<unknown>> =>
  A.map(A.fromIterable(endpoint.success), (schema) =>
    A.filter(
      [schema.ast.annotations?.["httpApiStatus"], schema.ast.context?.annotations?.["httpApiStatus"]],
      P.isNotUndefined
    )
  )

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
        setUp: true,
        add: true,
        setRole: true,
        remove: true,
        directoryChanges: true,
        confirmDirectoryChange: true,
        dismissDirectoryChange: true,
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
      setUp: [503],
      add: [403, 409, 503],
      setRole: [403, 404, 409, 409, 503],
      remove: [403, 404, 409, 409, 503],
      directoryChanges: [503],
      confirmDirectoryChange: [409, 403, 503],
      dismissDirectoryChange: [409, 403, 503],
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

  // A people act the access model recorded before the list showed it answers 202 with the person, never a 409: the
  // admin is not told it failed, so they do not send it again.
  it("answer a recorded act whose list is behind with 202", () => {
    expect({
      add: successStatuses(PeopleApi.endpoints.add),
      setRole: successStatuses(PeopleApi.endpoints.setRole),
      remove: successStatuses(PeopleApi.endpoints.remove)
    }).toEqual({ add: [[202], []], setRole: [[202], []], remove: [[202], [204]] })
  })
})
