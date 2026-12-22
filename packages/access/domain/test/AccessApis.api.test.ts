/**
 * The three APIs of {@link Access} serve each command once. {@link AccessMemberApi} lets members read people and
 * the audit trail, change roles and remove members. {@link AccessServerApi} lets the site add people and read
 * {@link OrganizationRecord} to check whether an organization was founded. Only {@link AccessAdminApi} exposes
 * founding to operators.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"

import * as Domain from "@alchemy.run/domain"

import { Access, AccessHandlers } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { OrganizationRecord } from "@inventory/access-domain/Organization/OrganizationRecord.view"

/** The tags of a list of commands, in order. */
const tagsOf = (commands: ReadonlyArray<{ readonly tag: string }>): ReadonlyArray<string> =>
  A.sort(
    A.map(commands, (command) => command.tag),
    Order.String
  )

/** The names of the {@link Access} queries an API serves, in order. */
const queriesOf = (serves: ReadonlyArray<unknown>): ReadonlyArray<string> =>
  A.sort(
    A.map(
      A.filter(Access.queries, (query) => A.contains(serves, query)),
      (query) => query.queryName
    ),
    Order.String
  )

it("a member's screen may send the change of a role and the removal of a member, read the people and the audit trail, and nothing else", () => {
  expect(tagsOf(AccessMemberApi.commands)).toEqual(["ChangeRole", "RemoveMember"])
  expect(queriesOf(AccessMemberApi.serves)).toEqual(["AuditTrail", "People"])
  // What it serves is those commands and those two queries alone: no view and no stream.
  expect(AccessMemberApi.serves).toHaveLength(AccessMemberApi.commands.length + 2)
})

it("an operator may send the founding, and nothing else", () => {
  expect(tagsOf(AccessAdminApi.commands)).toEqual(["FoundOrganization"])
  // What it serves is those commands alone: no view, stream or query.
  expect(AccessAdminApi.serves).toHaveLength(AccessAdminApi.commands.length)
})

it("the site's server may send the add of a person and read whether an organization was founded, and nothing else", () => {
  expect(tagsOf(AccessServerApi.commands)).toEqual(["AddMember"])
  expect(AccessServerApi.serves).toContain(OrganizationRecord)
  // What it serves is that command and that view alone: no other view, no stream or query.
  expect(AccessServerApi.serves).toHaveLength(AccessServerApi.commands.length + 1)
})

it("no Api a browser reaches serves whether an organization was founded", () => {
  expect(AccessMemberApi.serves).not.toContain(OrganizationRecord)
})

it("no Api a browser reaches serves the founding", () => {
  expect(tagsOf(AccessMemberApi.commands)).not.toContain("FoundOrganization")
})

it("together the three Apis serve every command of the model, each once", () => {
  expect(tagsOf(A.flatten([AccessMemberApi.commands, AccessServerApi.commands, AccessAdminApi.commands]))).toEqual(
    tagsOf(Access.commands)
  )
})

it.effect("builds every Access handler from the projection and query stores in memory", () =>
  Access.layer(AccessHandlers).pipe(Layer.provide(AccessModelStoresMemory), Layer.provide(Domain.InMemory), Layer.build)
)
