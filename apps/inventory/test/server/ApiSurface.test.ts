/**
 * Every endpoint `/api/v1` serves, held against a list written here. An endpoint leaves the HTTP contract when its
 * screen moves to the model's Api; one that stays after its screen moved is a second way to write the same record,
 * past the model's rules. Adding or removing an endpoint fails this test until the list changes with it, and the API
 * document the Worker publishes must name the same operations.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as OpenApi from "effect/http-api/OpenApi"

import { Api } from "../../src/api/v1/Api.contract.ts"

/**
 * Each endpoint `/api/v1` serves, by its group and name (the API document's operation id), with its method and full
 * path. Change this list in the same commit as the contract.
 */
const written = {
  "system.status": "GET /api/v1/system/status",
  "identity.session": "GET /api/v1/identity/session",
  "identity.setLanguage": "PUT /api/v1/identity/language",
  "identity.members": "GET /api/v1/identity/members",
  "identity.me": "GET /api/v1/identity/me",
  "activity.recent": "GET /api/v1/activity",
  "imports.teamChannel": "GET /api/v1/imports/team-channel",
  "imports.setTeamChannel": "PUT /api/v1/imports/team-channel",
  "imports.clearTeamChannel": "DELETE /api/v1/imports/team-channel",
  "imports.open": "GET /api/v1/imports/open",
  "imports.confirmed": "GET /api/v1/imports/confirmed",
  "imports.beginUpload": "POST /api/v1/imports/uploads",
  "imports.putChunk": "PUT /api/v1/imports/uploads/:id/chunks",
  "imports.finishUpload": "POST /api/v1/imports/uploads/:id/finish",
  "imports.discardUpload": "DELETE /api/v1/imports/uploads/:id",
  "imports.get": "GET /api/v1/imports/:id",
  "imports.download": "POST /api/v1/imports/:id/not-imported",
  "imports.recordReviewDownload": "POST /api/v1/imports/:id/review-download",
  "imports.table": "GET /api/v1/imports/:id/table",
  "imports.press": "GET /api/v1/imports/:id/presses/:commandId",
  "imports.commit": "POST /api/v1/imports/:id/commit",
  "imports.takeBack": "POST /api/v1/imports/:id/take-back",
  "imports.reopen": "POST /api/v1/imports/:id/reopen",
  "imports.remove": "DELETE /api/v1/imports/:id",
  "people.list": "GET /api/v1/people",
  "people.writePath": "GET /api/v1/people/write-path",
  "people.add": "POST /api/v1/people",
  "people.setRole": "POST /api/v1/people/:memberId/role",
  "people.remove": "DELETE /api/v1/people/:memberId",
  "people.directoryChanges": "GET /api/v1/people/directory-changes",
  "people.confirmDirectoryChange": "POST /api/v1/people/directory-changes/confirm",
  "people.dismissDirectoryChange": "POST /api/v1/people/directory-changes/dismiss",
  "people.listTeams": "GET /api/v1/people/teams",
  "people.createTeam": "POST /api/v1/people/teams",
  "people.renameTeam": "POST /api/v1/people/teams/:teamId",
  "people.deleteTeam": "DELETE /api/v1/people/teams/:teamId",
  "people.addTeamMember": "POST /api/v1/people/teams/:teamId/members",
  "people.removeTeamMember": "DELETE /api/v1/people/teams/:teamId/members/:memberId",
  "people.listRoles": "GET /api/v1/people/roles",
  "people.defineRole": "POST /api/v1/people/roles",
  "people.listGrants": "GET /api/v1/people/roles/grants",
  "people.grantRole": "POST /api/v1/people/roles/grants",
  "people.revokeRole": "DELETE /api/v1/people/roles/grants/:memberId",
  "assistant.view": "POST /api/v1/assistant/view"
} as const

/** An endpoint as the list reads it: its name, its method and its full path. */
interface Listed {
  readonly identifier: string
  readonly method: string
  readonly path: string
}

/** A group of the assembled contract as the list reads it: its name and its endpoints. */
interface Grouped {
  readonly identifier: string
  readonly endpoints: R.ReadonlyRecord<string, Listed>
}

/** The groups of the contract the Worker serves and the browser's client is derived from. */
const groups: ReadonlyArray<Grouped> = R.values(Api.groups)

/** What the assembled contract serves, in the list's form. */
const served = R.fromEntries(
  A.flatMap(groups, (group) =>
    R.collect(
      group.endpoints,
      (_, endpoint) => [`${group.identifier}.${endpoint.identifier}`, `${endpoint.method} ${endpoint.path}`] as const
    )
  )
)

/** Every method an API document can hold an operation under. */
const methods: ReadonlyArray<OpenApi.OpenAPISpecMethodName> = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace"
]

describe("the endpoints of /api/v1", () => {
  it("are the ones the list names, each at its method and path", () => {
    expect(served).toEqual(written)
  })

  it("are the operations the published API document names", () => {
    const operations = A.flatMap(R.values(OpenApi.fromApi(Api).paths), (item) =>
      A.filterMap(
        methods,
        Filter.fromPredicateOption((method) => O.fromNullishOr(item[method]))
      )
    )
    expect(
      A.sort(
        A.map(operations, (operation) => operation.operationId),
        Order.String
      )
    ).toEqual(A.sort(R.keys(written), Order.String))
  })

  it("hold neither the save of a delta of decisions nor the match of a column, which the model's Api answers", () => {
    expect(
      A.filter(
        R.values(served),
        (endpoint) => Str.endsWith("/decisions")(endpoint) || Str.endsWith("/mapping")(endpoint)
      )
    ).toEqual([])
  })
})
