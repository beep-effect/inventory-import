/**
 * The three APIs of {@link Access} serve each command once. {@link AccessMemberApi} lets members read people and
 * the audit trail, change roles and remove members. {@link AccessServerApi} lets the site add people and read
 * {@link OrganizationRecord} to check whether an organization was founded. Only {@link AccessAdminApi} exposes
 * founding to operators.
 *
 * @packageDocumentation
 */

import { expect, expectTypeOf, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import * as Domain from "@alchemy.run/domain"

import { Access, AccessHandlers } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import type * as ActivityHandlers from "@inventory/access-domain/Activity/Activity.handler"
import type { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { OrganizationRecord } from "@inventory/access-domain/Organization/OrganizationRecord.view"
import type { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import type * as GroupsHandlers from "@inventory/access-domain/People/Groups.handler"
import type { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import type * as PeopleHandlers from "@inventory/access-domain/People/People.handler"
import type { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type * as SessionHandlers from "@inventory/access-domain/Session/Session.handler"
import type { CurrentActor } from "@inventory/kernel/Actor"
import type { CurrentAgent } from "@inventory/kernel/Agent"

it("keeps all direct site handlers on the four stores, the member commands, actor, agent and random source", () => {
  // Check every export of these modules, including handlers called outside the HTTP endpoints.
  type Direct = typeof ActivityHandlers & typeof GroupsHandlers & typeof PeopleHandlers & typeof SessionHandlers
  type Stores = AuditTrailStore | GroupStore | PeopleStore | MemberDirectory
  type SiteRequirements = Effect.Services<ReturnType<Direct[keyof Direct]>>
  expectTypeOf<SiteRequirements>().toExtend<
    Stores | MemberCommands | CurrentActor | CurrentAgent | SecureRandom.SecureRandom
  >()
})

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

it("only an operator may send founding and departure", () => {
  expect(tagsOf(AccessAdminApi.commands)).toEqual(["FoundOrganization", "RemoveOrganization"])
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
