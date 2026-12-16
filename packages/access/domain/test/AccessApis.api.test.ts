/**
 * The access model's three Apis, as declared: a member's screen may send the change of a role and the removal of a
 * member, the site's server the add of a person, an operator the founding, and together they serve every command of
 * the model once. None is served yet.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"

import { Access } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"

/** The tags of a list of commands, in order. */
const tagsOf = (commands: ReadonlyArray<{ readonly tag: string }>): ReadonlyArray<string> =>
  A.sort(
    A.map(commands, (command) => command.tag),
    Order.String
  )

it("a member's screen may send the change of a role and the removal of a member, and nothing else", () => {
  expect(tagsOf(AccessMemberApi.commands)).toEqual(["ChangeRole", "RemoveMember"])
  // What it serves is those commands alone: no view, stream or query.
  expect(AccessMemberApi.serves).toHaveLength(AccessMemberApi.commands.length)
})

it("an operator may send the founding, and nothing else", () => {
  expect(tagsOf(AccessAdminApi.commands)).toEqual(["FoundOrganization"])
  // What it serves is those commands alone: no view, stream or query.
  expect(AccessAdminApi.serves).toHaveLength(AccessAdminApi.commands.length)
})

it("the site's server may send the add of a person, and nothing else", () => {
  expect(tagsOf(AccessServerApi.commands)).toEqual(["AddMember"])
  // What it serves is that command alone: no view, stream or query.
  expect(AccessServerApi.serves).toHaveLength(AccessServerApi.commands.length)
})

it("together the three Apis serve every command of the model, each once", () => {
  expect(tagsOf(A.flatten([AccessMemberApi.commands, AccessServerApi.commands, AccessAdminApi.commands]))).toEqual(
    tagsOf(Access.commands)
  )
})
